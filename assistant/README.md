# Legal assistant

## Default browser search

Run npm run dev and sign in. No model or Python gateway is needed. Questions
are matched in the browser against five public unofficial Bengali notes. To
refresh src/data/leaseNotes.json, set MCP_SERVER to the trusted server.py
absolute path and run assistant/export_notes.py with the MCP virtual environment.

## Optional GroqCloud

Use a Free Plan account if eligible. In a separate terminal run

    ./assistant/start.ps1 -Groq -McpDirectory "E:\Career Mission\BD-Law-MCP-Starter\bd-law-mcp"

Enter the secret at the prompt. The gateway defaults to 127.0.0.1:8001. For this local development setup add -GroqPort 8002 to match VITE_ASSISTANT_URL=http://127.0.0.1:8002 in .env.development.local. The optional -MemoryCheck sends two sample questions before startup.
For the frontend set VITE_ASSISTANT_MODE=groq in .env.local and restart Vite.
The /groq endpoint sends the question, recent conversation excerpts and five notes to Groq after authentication.
Remove the mode setting and restart Vite to restore browser search. Never store
provider keys in frontend files. Check provider quotas before use.

## Optional Gemini

Only enable this mode if you accept the provider's pricing. Set
VITE_ASSISTANT_MODE=gemini in .env.local and restart Vite for the /chat endpoint.

Run from the repository root in two PowerShell terminals. The launcher uses the
existing BD-Law MCP Python 3.12 virtual environment and reads the two public
Supabase settings from the Vite environment files. Enter the Gemini key at the
hidden prompt. Never put it in a VITE variable or the tracked root .env.

    ./assistant/start.ps1 -McpDirectory "E:\Career Mission\BD-Law-MCP-Starter\bd-law-mcp"

    npm ci --legacy-peer-deps --ignore-scripts
    npm run dev -- --port 5173 --strictPort

Visit http://localhost:5173/legal-assistant after signing in. Test with fictional
questions. Try "What is a lease?" and check the citation details. Verify that an
unrelated question gives no invented source. Cloud models receive excerpts of up to four previous turns from this page. Clear, logout or refresh resets the context. The page
retains up to 20 turns in memory only. The backend sends the question and five
unofficial notes to Gemini. It checks source IDs, but cannot verify every claim.

For offline tests set MCP_SERVER to the absolute path of server.py, then run
python -m unittest -v test_api from assistant using the MCP environment.
Supabase and Gemini are mocked. The MCP subprocess is real.

## Hosting

Run the Python gateway separately from Vercel. Install assistant/requirements.txt
in the same Python environment as the trusted MCP server. Provide the server,
lookup.py and sections.json together outside the public site. Set MCP_SERVER,
GEMINI_API_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY and SITE_ORIGIN
(exact frontend origin without trailing slash) on this backend. From assistant
run uvicorn api:app --host 0.0.0.0 --port 8000 behind HTTPS. Set the frontend
VITE_ASSISTANT_URL to the HTTPS backend origin and rebuild. Only POST /chat is
needed. The MCP server runs privately over stdio at startup and exits after
loading the five sections. Restart to refresh. The 8 requests/minute per user
limit is per process. Add shared limits before scaling to multiple workers.
Review model privacy settings and legal content before public use.
