"""Optional live check using one fixed teaching question. No user data."""
import asyncio
import sys
from pathlib import Path
from api import app, lifespan, generate, grounded, httpx, groq_answer

provider = 'Groq' if '--groq' in sys.argv else 'Gemini'

async def check():
    async with lifespan(app):
        question = "Transfer of Property Act, 1882 এর ধারা ১০৫ অনুযায়ী ইজারা কী?"
        call = groq_answer if provider == "Groq" else generate
        messages = [{"role": "user", "content": question}]
        reply = await call(app.state.client, messages, app.state.rows)
        result = grounded(reply, app.state.rows, question)
        if not any(row["number"] == "105" for row in result["sources"]):
            return "Unexpected response: missing section 105"
        print(result["answer"].encode(sys.stdout.encoding, "replace").decode(sys.stdout.encoding))
        if "--memory" in sys.argv:
            import json
            follow = "এই ধারাটির নম্বর উল্লেখ করে একটি সহজ উদাহরণসহ আরেকটু বিস্তারিত বলুন।"
            messages.extend([{"role": "assistant", "content": json.dumps(reply, ensure_ascii=False)},
                             {"role": "user", "content": follow}])
            second = grounded(await call(app.state.client, messages, app.state.rows), app.state.rows, follow)
            if not any(row["number"] == "105" for row in second["sources"]):
                return "Follow-up missing section 105"
            print(second["answer"].encode(sys.stdout.encoding, "replace").decode(sys.stdout.encoding))
            return f"PASS: {provider} follow-up 105, answer lengths {len(result['answer'])}, {len(second['answer'])}"
        return f"PASS: {provider} and MCP section 105"

if __name__ == "__main__":
    try:
        status = asyncio.run(check())
    except httpx.HTTPStatusError as exc:
        status = provider + " HTTP " + str(exc.response.status_code)
        error = exc.response.json().get("error", {}) if "json" in exc.response.headers.get("content-type", "") else {}
        codes = [d.get("reason", "") for d in error.get("details", []) if isinstance(d, dict)]
        import re
        status += " " + " ".join(c for c in codes if re.fullmatch("[A-Z_]{3,70}", c))
        message = error.get("message", "").lower()
        for term in ("leaked", "blocked", "referrer", "disabled", "permission", "billing", "location", "unregistered", "expired", "invalid", "service account", "suspended", "consumer", "not found", "restriction", "quota", "model", "schema", "reasoning", "decommissioned"):
            if term in message:
                status += " " + term
    except Exception as exc:
        status = "Check failed: " + type(exc).__name__
    print(status)
    Path(__file__).with_name("memory-check.local" if "--memory" in sys.argv else "groq-check.local" if provider == "Groq" else "diagnostic.local").write_text(status, encoding="utf-8")
