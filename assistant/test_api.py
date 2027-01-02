import os
import json
import unittest
from pathlib import Path
from unittest.mock import patch

# The five notes are not reviewed by a lawyer, so they answer here only.
os.environ["ASSISTANT_TEST_SOURCES"] = "1"

import api
from api import app, httpx, grounded, conversation, gemini_contents


MOCK_MCP = str(Path(__file__).with_name("test_mcp_server.py"))


class ChatTest(unittest.IsolatedAsyncioTestCase):
    async def test_gateway(self):
        questions = []  # what the database counted

        def fake(request):
            if request.url.host == "test.local":
                if request.headers["authorization"] != "Bearer valid":
                    return httpx.Response(401)
                if request.url.path == "/rest/v1/rpc/reserve_ai_call":
                    if len(questions) >= 8:
                        return httpx.Response(400, json={"code": "P0001", "message": "ai_too_fast"})
                    self.assertEqual(json.loads(request.content), {})  # never the question
                    questions.append(1)
                    return httpx.Response(200, json={"left_today": 5})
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
                        self.assertEqual((await send("valid")).json(), {"error": "ai_too_fast"})

    async def test_groq(self):
        def fake(request):
            if request.url.host == "test.local":
                return httpx.Response(200, json={"id": "test-user", "left_today": 1})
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

    async def ask(self, question="ইজারা কী?", reply=None, sources="1", history=None, lost=False):
        """One question. Gives the response and how often the model was asked."""
        asked = []

        def fake(request):
            if request.url.host != "test.local":
                asked.append(request)
                text = json.dumps({"answer": "sample", "sections": ["105"]})
                return httpx.Response(200, json={"candidates": [{"content": {"parts": [{"text": text}]}}]})
            if "reserve_ai_call" in request.url.path:
                if lost:
                    raise httpx.ConnectError("gone")
                return reply or httpx.Response(200, json={"left_today": 3})
            return httpx.Response(200, json={"id": "test-user"})

        with patch.dict(os.environ, VITE_SUPABASE_URL="https://test.local", VITE_SUPABASE_ANON_KEY="anon",
                        MCP_SERVER=MOCK_MCP, GEMINI_API_KEY="fake", ASSISTANT_TEST_SOURCES=sources):
            async with app.router.lifespan_context(app):
                async with httpx.AsyncClient(transport=httpx.MockTransport(fake)) as upstream:
                    app.state.client = upstream
                    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://local") as client:
                        response = await client.post("/chat", headers={"Authorization": "Bearer valid"},
                                                     json={"question": question, "history": history or []})
        return response, len(asked)

    async def test_unreviewed_notes_never_answer(self):
        response, asked = await self.ask(sources="")
        self.assertEqual((response.status_code, response.json(), asked), (503, {"error": "sources"}, 0))
        with patch.dict(os.environ, VERCEL="1"):
            response, asked = await self.ask()  # the test switch does nothing on the website
        self.assertEqual((response.json(), asked), ({"error": "sources"}, 0))

    def test_a_review_counts_only_for_the_same_text(self):
        rows = json.loads((Path(__file__).resolve().parents[1] / "src/data/leaseNotes.json").read_text(encoding="utf-8"))
        review = {"by": "Example Reviewer (test)", "on": "2026-12-01"}
        stored = {"105": dict(rows["105"], review=review), "106": dict(rows["106"], note="other", review=review),
                  "107": rows["107"], "108": dict(rows["108"], review={"by": "", "on": "2026-12-01"})}
        file = Path(self.enterContext(__import__("tempfile").TemporaryDirectory())) / "reviewed.json"
        file.write_text(json.dumps(stored), encoding="utf-8")
        with patch.object(api, "REVIEWED", file), patch.dict(os.environ, ASSISTANT_TEST_SOURCES=""):
            self.assertEqual(list(api.reviewed(rows)), ["105"])

    async def test_no_clear_yes_means_no(self):
        refusal = lambda m, s=400: httpx.Response(s, json={"message": m})
        for reply, expected in [(refusal("ai_off"), (503, "ai_off")), (refusal("ai_budget"), (503, "ai_budget")),
                                (refusal("ai_person_limit"), (429, "ai_person_limit")), (refusal("ai_day_limit"), (429, "ai_day_limit")),
                                (refusal("no such function", 404), (503, "ai_off")), (httpx.Response(200, json={}), (503, "ai_off")),
                                (httpx.Response(200, text="<html>"), (503, "ai_off")), (httpx.Response(200, json=None), (503, "ai_off"))]:
            response, asked = await self.ask(reply=reply)
            self.assertEqual((response.status_code, response.json()["error"], asked), (*expected, 0))
        response, asked = await self.ask(lost=True)
        self.assertEqual((response.status_code, asked), (503, 0))

    async def test_details_of_a_person_stay_here(self):
        for question in ["আমার নম্বর ০১৭১২-৩৪৫৬৭৮, ইজারা কী?", "lease, write to someone@example.test", "মামলা নং ১২/২০২৫"]:
            response, asked = await self.ask(question)
            self.assertEqual((response.status_code, response.json(), asked), (400, {"error": "private"}, 0))
        response, asked = await self.ask(history=[{"question": "call 01712345678", "answer": "x", "sections": ["105"]}])
        self.assertEqual((response.status_code, asked), (400, 0))

    async def test_a_persons_own_affair_is_for_a_lawyer(self):
        for question in ["আমার জমি লিজ দিতে চাই, কী করব?", "Can I sue the landlord?"]:
            response, asked = await self.ask(question)
            self.assertEqual((response.status_code, response.json(), asked), (400, {"error": "case"}, 0))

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
