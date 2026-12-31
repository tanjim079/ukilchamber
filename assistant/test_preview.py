"""Exercise the preview function without any live credentials."""
import json
import os
import unittest
from unittest.mock import patch

from api.groq import app, httpx


class PreviewTest(unittest.IsolatedAsyncioTestCase):
    async def test_preview(self):
        real_client = httpx.AsyncClient

        def mock(request):
            if request.url.host == "supabase.test":
                self.assertEqual(request.headers["authorization"], "Bearer example")
                return httpx.Response(200, json={"id": "fake"})
            self.assertEqual(request.url.host, "api.groq.com")
            self.assertEqual(request.headers["authorization"], "Bearer mock-groq")
            messages = json.loads(request.content)["messages"]
            self.assertEqual(len(messages), 4)
            reply = json.dumps({"answer": "Section 105", "sections": ["105"]})
            return httpx.Response(200, json={"choices": [{"message": {"content": reply}}]})

        def upstream(**kwargs):
            return real_client(transport=httpx.MockTransport(mock), **kwargs)

        self.assertEqual(len(app.state.rows), 5)
        with patch.dict(os.environ, VITE_SUPABASE_URL="https://supabase.test",
                        VITE_SUPABASE_ANON_KEY="public", GROQ_API_KEY="mock-groq"), patch.object(
                            httpx, "AsyncClient", upstream):
            async with real_client(transport=httpx.ASGITransport(app=app),
                                   base_url="https://preview.test") as client:
                self.assertEqual((await client.post("/api/groq")).status_code, 401)
                response = await client.post("/api/groq", headers={"Authorization": "Bearer example"},
                    json={"question": "আরও বলুন", "history": [
                        {"question": "lease", "answer": "sample", "sections": ["105"]}]})
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["sources"][0]["number"], "105")
