"""Local stand-in for the legal-notes MCP server. Test use only.

Serves the notes already exported to src/data/leaseNotes.json over stdio,
so the tests need no other server, network access or setting.
"""
import json
from pathlib import Path
from typing import Any

try:
    from mcp.server.mcpserver import MCPServer as Server
except ImportError:
    from mcp.server.fastmcp import FastMCP as Server

NOTES = json.loads((Path(__file__).resolve().parents[1] / "src/data/leaseNotes.json").read_text(encoding="utf-8"))
server = Server("test-notes")


@server.tool()
def get_section(act_id: str, section: str) -> dict[str, Any]:
    note = NOTES[section]
    return {"status": "ok", "act_title": note["title"], "source_checked_on": note["checked"],
            "section": {"number": note["number"], "urls": note["urls"],
                        "note_bn": note["note"], "topic_bn": note["topic"]}}


if __name__ == "__main__":
    server.run()
