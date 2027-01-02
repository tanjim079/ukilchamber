# Legal assistant

## Default browser search

No sign-in, model or Python gateway is needed. The assistant has two modes that
never mix. "Website help" answers from src/data/help.js. "Legal information"
searches src/data/reviewedNotes.json, which holds only notes that a qualified
lawyer has reviewed (reviewer, date and sources). It is empty until then, and
the page says so and points to the lawyers.

The five older lease notes in src/data/leaseNotes.json were never reviewed. To
see them in development, marked as test examples, set VITE_LEGAL_SOURCES=test.
They are not part of a production build. To refresh
src/data/leaseNotes.json, set MCP_SERVER to the trusted server.py
absolute path and run assistant/export_notes.py with the MCP virtual environment.

## Before any provider

The gateway answers only when all of this is true, and otherwise refuses:

- there are reviewed notes (ASSISTANT_TEST_SOURCES=1 uses the unreviewed ones,
  for tests on your own computer only)
- the question holds no email address, phone or long number, and is not about
  the person's own case
- the database allows the call. reserve_ai_call counts for all servers
  together, per person and in total, and against the monthly budget. It is off
  until the owner sets ai_enabled, ai_max_cost and ai_month_budget in
  private.settings. If the database does not answer, no provider is asked.

## Optional GroqCloud

Use a Free Plan account if eligible. In a separate terminal run

    ./assistant/start.ps1 -Groq -McpDirectory "E:\Career Mission\BD-Law-MCP-Starter\bd-law-mcp"

Enter the secret at the prompt. The gateway defaults to 127.0.0.1:8001. For this local development setup add -GroqPort 8002 to match VITE_ASSISTANT_URL=http://127.0.0.1:8002 in .env.development.local. The optional -MemoryCheck sends two sample questions before startup.
For the frontend set VITE_ASSISTANT_MODE=groq in .env.local and restart Vite.
The /groq endpoint sends the question, recent conversation excerpts and the reviewed notes to Groq after the checks above.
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
retains up to 20 turns in memory only. The backend sends the question and the
reviewed notes to Gemini. It checks source IDs, but cannot verify every claim.

The tests need no MCP_SERVER: they start test_mcp_server.py themselves. Run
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
loading the five sections. Restart to refresh. Limits are kept in the database
(see "Before any provider"), so several workers share them.
Review model privacy settings and legal content before public use.
