"""Rebuild the public, key-free study notes from the trusted local MCP."""
import asyncio
import json
import os
from pathlib import Path

from api import catalogue

if __name__ == "__main__":
    path = Path(__file__).resolve().parents[1] / "src" / "data" / "leaseNotes.json"
    rows = asyncio.run(catalogue(os.environ["MCP_SERVER"]))
    path.write_text(json.dumps(rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
