# knowledge-base-mcp

An MCP (Model Context Protocol) server that gives AI agents persistent, per-repository memory via `AGENTS.md` knowledge base files.

Agents can read, write, and append to structured knowledge bases — so context, conventions, and gotchas survive across sessions.

## Features

- **Per-repository knowledge bases** — Each repo gets its own `AGENTS.md` at `~/ai-knowledge-base/<repo-name>/AGENTS.md`
- **Auto-creates on first use** — Initializes with a standard template (Project Overview, Conventions, Gotchas, etc.)
- **Section-aware append** — Add notes to specific sections without clobbering existing content
- **SSE transport** — Connects to OpenCode (or any MCP client) via Server-Sent Events

## Tools

| Tool | Description |
|------|-------------|
| `read_knowledge_base` | Read the full AGENTS.md for a repository |
| `update_knowledge_base` | Replace the entire knowledge base content |
| `append_to_knowledge_base` | Append content to a specific section (preferred for updates) |
| `list_knowledge_bases` | List all available knowledge bases |

## Install

```bash
git clone https://github.com/daankrol/knowledge-base-mcp.git
cd knowledge-base-mcp
npm install
npm run build
```

## Run

```bash
npm start
```

The server starts on port `3099` by default. Override with `KB_MCP_PORT`:

```bash
KB_MCP_PORT=4000 npm start
```

## Add to OpenCode

Add the MCP to your OpenCode config at `~/.config/opencode/opencode.json`:

```jsonc
{
  "mcp": {
    "knowledge-base": {
      "type": "remote",
      "url": "http://localhost:3099/sse"
    }
  }
}
```

Then (optionally) add agent instructions to `~/.config/opencode/AGENTS.md` so the agent knows to use it:

```markdown
## Knowledge Base MCP

You have access to a **Knowledge Base MCP** that provides persistent project memory across sessions.
Knowledge bases are stored per-repository at `~/ai-knowledge-base/<repo-name>/AGENTS.md`.

### Available Tools

| Tool | Purpose |
|------|---------|
| `knowledge-base_read_knowledge_base` | Read the full AGENTS.md for a repo |
| `knowledge-base_append_to_knowledge_base` | Add content to a specific section (preferred for updates) |
| `knowledge-base_update_knowledge_base` | Replace entire knowledge base content (use sparingly) |
| `knowledge-base_list_knowledge_bases` | List all available knowledge bases |

### When to Use

**READ** the knowledge base when:
- Starting work on an unfamiliar part of the codebase
- Unsure about project conventions, patterns, or architecture
- Before asking "how does X work?" — it might be documented

**APPEND** to the knowledge base when:
- Discovering important gotchas or pitfalls
- Establishing new patterns that should be followed
- Documenting debugging solutions that took significant effort
- Recording architectural decisions and their rationale

**UPDATE** (full replace) sparingly — only for major restructuring of the knowledge base.
```

## Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/sse` | GET | SSE connection for MCP clients |
| `/messages` | POST | Message handler (requires `?sessionId=`) |
| `/health` | GET | Health check |

## Knowledge Base Template

On first access, each repo gets an `AGENTS.md` with these sections:

- **Project Overview**
- **Conventions & Patterns**
- **Important Files & Locations**
- **Common Tasks**
- **Gotchas & Pitfalls**
- **Session Notes**

## License

MIT
