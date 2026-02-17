#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { createServer, IncomingMessage, ServerResponse } from "http";
import { URL } from "url";

const PORT = process.env.KB_MCP_PORT ? parseInt(process.env.KB_MCP_PORT) : 3099;
const KNOWLEDGE_BASE_DIR = path.join(os.homedir(), "ai-knowledge-base");

function getRepoName(cwd: string): string {
  return path.basename(cwd);
}

function getKnowledgeBasePath(repoName: string): string {
  return path.join(KNOWLEDGE_BASE_DIR, repoName, "AGENTS.md");
}

function ensureKnowledgeBaseExists(repoName: string): string {
  const filePath = getKnowledgeBasePath(repoName);
  const dirPath = path.dirname(filePath);

  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }

  if (!fs.existsSync(filePath)) {
    const template = `# ${repoName} - Agent Knowledge Base

> This file contains project-specific knowledge for AI agents working on this repository.
> Agents can freely read and update this file to maintain context across sessions.

---

## Project Overview

<!-- Add project description, architecture, and key concepts -->

---

## Conventions & Patterns

<!-- Document code style, naming conventions, and established patterns -->

---

## Important Files & Locations

<!-- List key files, entry points, and where to find things -->

---

## Common Tasks

<!-- Document how to perform frequent operations -->

---

## Gotchas & Pitfalls

<!-- Things that have caused issues before -->

---

## Session Notes

<!-- Agents can add notes from sessions here -->

`;
    fs.writeFileSync(filePath, template, "utf-8");
  }

  return filePath;
}

function createMcpServer(): Server {
  const server = new Server(
    {
      name: "knowledge-base",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  // List available tools
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    return {
      tools: [
        {
          name: "read_knowledge_base",
          description:
            "Read the AGENTS.md knowledge base file for the current repository. Returns the full content of the knowledge base.",
          inputSchema: {
            type: "object",
            properties: {
              repo_name: {
                type: "string",
                description:
                  "Repository name (required). This should be the name of the repository you're working in.",
              },
            },
            required: ["repo_name"],
          },
        },
        {
          name: "update_knowledge_base",
          description:
            "Update the AGENTS.md knowledge base file for the current repository. Use this to add learnings, document patterns, or update project context.",
          inputSchema: {
            type: "object",
            properties: {
              repo_name: {
                type: "string",
                description: "Repository name (required).",
              },
              content: {
                type: "string",
                description: "The new content for the knowledge base file.",
              },
            },
            required: ["repo_name", "content"],
          },
        },
        {
          name: "append_to_knowledge_base",
          description:
            "Append content to a specific section of the AGENTS.md knowledge base. Useful for adding notes without replacing the entire file.",
          inputSchema: {
            type: "object",
            properties: {
              repo_name: {
                type: "string",
                description: "Repository name (required).",
              },
              section: {
                type: "string",
                description:
                  'The section header to append to (e.g., "Session Notes", "Gotchas & Pitfalls")',
              },
              content: {
                type: "string",
                description: "The content to append to the section.",
              },
            },
            required: ["repo_name", "section", "content"],
          },
        },
        {
          name: "list_knowledge_bases",
          description:
            "List all available knowledge bases across all repositories.",
          inputSchema: {
            type: "object",
            properties: {},
            required: [],
          },
        },
      ],
    };
  });

  // List resources (the knowledge base files)
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const resources: Array<{
      uri: string;
      name: string;
      mimeType: string;
      description: string;
    }> = [];

    if (fs.existsSync(KNOWLEDGE_BASE_DIR)) {
      const repos = fs.readdirSync(KNOWLEDGE_BASE_DIR);
      for (const repo of repos) {
        const agentsFile = path.join(KNOWLEDGE_BASE_DIR, repo, "AGENTS.md");
        if (fs.existsSync(agentsFile)) {
          resources.push({
            uri: `knowledge-base://${repo}/AGENTS.md`,
            name: `${repo} Knowledge Base`,
            mimeType: "text/markdown",
            description: `Agent knowledge base for ${repo}`,
          });
        }
      }
    }

    return { resources };
  });

  // Read resource
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const uri = request.params.uri;
    const match = uri.match(/^knowledge-base:\/\/([^/]+)\/AGENTS\.md$/);

    if (!match) {
      throw new Error(`Invalid resource URI: ${uri}`);
    }

    const repoName = match[1];
    const filePath = getKnowledgeBasePath(repoName);

    if (!fs.existsSync(filePath)) {
      throw new Error(`Knowledge base not found for repo: ${repoName}`);
    }

    const content = fs.readFileSync(filePath, "utf-8");

    return {
      contents: [
        {
          uri,
          mimeType: "text/markdown",
          text: content,
        },
      ],
    };
  });

  // Handle tool calls
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    const repoName = args?.repo_name as string;

    switch (name) {
      case "read_knowledge_base": {
        if (!repoName) {
          throw new Error("repo_name is required");
        }
        const filePath = ensureKnowledgeBaseExists(repoName);
        const content = fs.readFileSync(filePath, "utf-8");
        return {
          content: [
            {
              type: "text",
              text: content,
            },
          ],
        };
      }

      case "update_knowledge_base": {
        const content = args?.content as string;
        if (!repoName) {
          throw new Error("repo_name is required");
        }
        if (!content) {
          throw new Error("content is required");
        }
        const filePath = ensureKnowledgeBaseExists(repoName);
        fs.writeFileSync(filePath, content, "utf-8");
        return {
          content: [
            {
              type: "text",
              text: `Knowledge base updated successfully at ${filePath}`,
            },
          ],
        };
      }

      case "append_to_knowledge_base": {
        const section = args?.section as string;
        const content = args?.content as string;
        if (!repoName) {
          throw new Error("repo_name is required");
        }
        if (!section || !content) {
          throw new Error("section and content are required");
        }

        const filePath = ensureKnowledgeBaseExists(repoName);
        let fileContent = fs.readFileSync(filePath, "utf-8");

        // Find the section and append after it
        const sectionRegex = new RegExp(`(## ${section}[^\n]*\n)`, "i");
        const sectionMatch = fileContent.match(sectionRegex);

        if (sectionMatch) {
          const insertPosition = (sectionMatch.index ?? 0) + sectionMatch[0].length;
          // Find next section or end of file
          const nextSectionMatch = fileContent
            .slice(insertPosition)
            .match(/\n## /);
          const insertEnd = nextSectionMatch
            ? insertPosition + (nextSectionMatch.index ?? 0)
            : fileContent.length;

          // Insert content before next section
          const before = fileContent.slice(0, insertEnd);
          const after = fileContent.slice(insertEnd);
          const timestamp = new Date().toISOString().split("T")[0];
          fileContent = `${before}\n### ${timestamp}\n${content}\n${after}`;
        } else {
          // Section not found, append at end
          const timestamp = new Date().toISOString().split("T")[0];
          fileContent += `\n## ${section}\n\n### ${timestamp}\n${content}\n`;
        }

        fs.writeFileSync(filePath, fileContent, "utf-8");
        return {
          content: [
            {
              type: "text",
              text: `Appended to "${section}" section in ${filePath}`,
            },
          ],
        };
      }

      case "list_knowledge_bases": {
        const bases: string[] = [];
        if (fs.existsSync(KNOWLEDGE_BASE_DIR)) {
          const repos = fs.readdirSync(KNOWLEDGE_BASE_DIR);
          for (const repo of repos) {
            const agentsFile = path.join(KNOWLEDGE_BASE_DIR, repo, "AGENTS.md");
            if (fs.existsSync(agentsFile)) {
              const stats = fs.statSync(agentsFile);
              bases.push(`${repo} (modified: ${stats.mtime.toISOString()})`);
            }
          }
        }
        return {
          content: [
            {
              type: "text",
              text:
                bases.length > 0
                  ? `Available knowledge bases:\n${bases.map((b) => `- ${b}`).join("\n")}`
                  : "No knowledge bases found. They will be auto-created when you read/update.",
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  });

  return server;
}

// HTTP Server with SSE transport
async function main() {
  const transports = new Map<string, SSEServerTransport>();

  const httpServer = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url || "/", `http://localhost:${PORT}`);
    
    // CORS headers
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") {
      res.writeHead(200);
      res.end();
      return;
    }

    // Health check endpoint
    if (url.pathname === "/health" && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", server: "knowledge-base-mcp", port: PORT }));
      return;
    }

    // SSE endpoint for new connections
    if (url.pathname === "/sse" && req.method === "GET") {
      console.log(`[${new Date().toISOString()}] New SSE connection`);
      
      const transport = new SSEServerTransport("/messages", res);
      const server = createMcpServer();
      
      transports.set(transport.sessionId, transport);
      
      res.on("close", () => {
        console.log(`[${new Date().toISOString()}] SSE connection closed: ${transport.sessionId}`);
        transports.delete(transport.sessionId);
      });

      await server.connect(transport);
      return;
    }

    // Messages endpoint for client requests
    if (url.pathname === "/messages" && req.method === "POST") {
      const sessionId = url.searchParams.get("sessionId");
      
      if (!sessionId) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Missing sessionId" }));
        return;
      }

      const transport = transports.get(sessionId);
      if (!transport) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Session not found" }));
        return;
      }

      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
      });
      req.on("end", async () => {
        try {
          await transport.handlePostMessage(req, res, body);
        } catch (error) {
          console.error("Error handling message:", error);
          if (!res.headersSent) {
            res.writeHead(500, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "Internal server error" }));
          }
        }
      });
      return;
    }

    // 404 for unknown routes
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Not found" }));
  });

  httpServer.listen(PORT, () => {
    console.log(`Knowledge Base MCP server running on http://localhost:${PORT}`);
    console.log(`  - SSE endpoint: http://localhost:${PORT}/sse`);
    console.log(`  - Messages endpoint: http://localhost:${PORT}/messages`);
    console.log(`  - Health check: http://localhost:${PORT}/health`);
    console.log(`  - Knowledge bases stored at: ${KNOWLEDGE_BASE_DIR}`);
  });
}

main().catch(console.error);
