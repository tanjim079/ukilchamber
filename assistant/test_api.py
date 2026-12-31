import os
import json
import unittest
from pathlib import Path
from unittest.mock import patch

from api import app, httpx, grounded, conversation, gemini_contents


MOCK_MCP = str(Path(__file__).with_name("test_mcp_server.py"))


class ChatTest(unittest.IsolatedAsyncioTestCase):
    async def test_gateway(self):
        def fake(request):
            if request.url.host == "test.local":
                if request.headers["authorization"] != "Bearer valid":
                    return httpx.Response(401)
                return httpx.Response(200, json={"id": "test-user"})
            self.assertEqual(request.url.host, "generativelanguage.googleapis.com")
            self.assertNotIn("authorization", request.headers)
            self.assertEqual(request.headers["x-goog-api-key"], "fake")
            payload = json.loads(request.content)
            self.assertEqual(payload["contents"][0]["parts"][0]["text"], "ইজারা কী?")
            text = json.dumps({"answer": "sample", "sections": ["105"]})
            return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})

        with patch.dict(os.environ, VITE_SUPABASE_URL="https://test.local",
                        VITE_SUPABASE_ANON_KEY="anon", MCP_SERVER=MOCK_MCP, GEMINI_API_KEY="fake"):
            async with app.router.lifespan_context(app):
                self.assertEqual(len(app.state.rows), 5)
                async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as upstream:
                    app.state.client = upstream
                    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                                  base_url="http://local") as client:
                        async def send(token, q="ইজারা কী?"):
                            return await client.post("/chat", headers={"Authorization": "Bearer "+token},
                                                     json={"question": q})
                        self.assertEqual((await client.post("/chat")).status_code, 401)
                        self.assertEqual((await send("invalid")).status_code, 401)
                        self.assertEqual((await send("valid", " ")).status_code, 400)
                        for _ in range(8):
                            result = await send("valid")
                            self.assertEqual(result.status_code, 200)
                            source = result.json()["sources"][0]
                            self.assertEqual(source["number"], "105")
                            self.assertTrue(source["urls"][0].startswith("https://bdlaws.minlaw.gov.bd/"))
                        self.assertEqual((await send("valid")).status_code, 429)

    async def test_groq(self):
        def fake(request):
            if request.url.host == "test.local":
                return httpx.Response(200, json={"id": "test-user"})
            self.assertEqual(request.url.host, "api.groq.com")
            self.assertEqual(request.headers["authorization"], "Bearer test-key")
            self.assertTrue(json.loads(request.content)["response_format"]["json_schema"]["strict"])
            messages = json.loads(request.content)["messages"]
            self.assertEqual([m["role"] for m in messages], ["system", "user", "assistant", "user"])
            self.assertEqual(messages[-1]["content"], "আরও বলুন")
            body = json.dumps({"answer": "sample", "sections": ["107"]})
            return httpx.Response(200, json={"choices": [{"message": {"content": body}}]})

        with patch.dict(os.environ, VITE_SUPABASE_URL="https://test.local",
                        VITE_SUPABASE_ANON_KEY="anon", MCP_SERVER=MOCK_MCP, GROQ_API_KEY="test-key"):
            async with app.router.lifespan_context(app):
                async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as upstream:
                    app.state.client = upstream
                    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                                  base_url="http://local") as client:
                        result = await client.post("/groq", headers={"Authorization": "Bearer valid"},
                                                   json={"question": "আরও বলুন", "history": [{"question":"section 107", "answer":"Registration", "sections":["107"]}]})
                        self.assertEqual(result.json()["sources"][0]["number"], "107")

    def test_memory(self):
        turn = {"question": "section 107", "answer": "Registration", "sections": ["107"]}
        payload = {"question": "আরও বলুন", "history": [turn]}
        messages = conversation(payload, {"107": {}})
        self.assertEqual([m["role"] for m in messages], ["user", "assistant", "user"])
        self.assertEqual(json.loads(messages[1]["content"])["sections"], ["107"])
        self.assertEqual([m["role"] for m in gemini_contents(messages)], ["user", "model", "user"])
        self.assertEqual(conversation({"question": "new"}, {}), [{"role":"user", "content":"new"}])
        for bad in [[turn]*5, [dict(turn, role="system")], [dict(turn, sections=["999"])], "bad"]:
            with self.assertRaises(ValueError):
                conversation(dict(payload, history=bad), {"107": {}})

    def test_bad_citations(self):
        for answer, numbers, question in [
            ("sample", ["999"], "lease"), ("ধারা ১০৭", ["105"], "lease"),
            ("sample", [], "divorce"), ("sample", ["105"], "কৃষিজমি"),
            ("https://fake.test", ["105"], "lease")
        ]:
            self.assertFalse(grounded({"answer":answer, "sections":numbers},
                                      {"105":{}}, question)["answer"])
