"""Hosted Groq endpoint. Uses reviewed notes only, and answers nothing while there are none."""
import json
import os
from pathlib import Path

from starlette.applications import Starlette
from starlette.routing import Route
from starlette.responses import JSONResponse

from assistant.api import chat, httpx, reviewed


async def hosted_chat(request):
    async with httpx.AsyncClient(timeout=30) as client:
        request.state.client = client
        return await chat(request)


async def readiness(request):
    keys = ("VITE_SUPABASE_URL", "VITE_SUPABASE_ANON_KEY", "GROQ_API_KEY")
    ready = all(os.environ.get(k, "").strip() for k in keys) and len(request.app.state.rows) > 0
    return JSONResponse({"ready": ready}, status_code=200 if ready else 503,
                        headers={"Cache-Control": "no-store"})


app = Starlette(routes=[Route("/api/groq", hosted_chat, methods=["POST"]),
                        Route("/api/groq", readiness, methods=["GET"])])
notes = Path(__file__).resolve().parents[1] / "src" / "data" / "reviewedNotes.json"
app.state.rows = reviewed(json.loads(notes.read_text(encoding="utf-8")))
