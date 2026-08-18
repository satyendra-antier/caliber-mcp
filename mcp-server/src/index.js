#!/usr/bin/env node
/**
 * Caliber MCP server (manual-token / stdio).
 * Wraps the Caliber HTTP API that accepts CALIBER_TOKEN.
 */
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fs from "node:fs/promises";
import path from "node:path";

const API_URL = (process.env.CALIBER_API_URL || "https://caliber.antiers.work").replace(/\/$/, "");
const TOKEN = process.env.CALIBER_TOKEN;

if (!TOKEN) {
  console.error("CALIBER_TOKEN is required");
  process.exit(1);
}

async function api(method, route, body) {
  const res = await fetch(`${API_URL}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      Accept: "application/json",
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36 CaliberMCP/1.0",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    const err = new Error(json?.error?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.payload = json;
    throw err;
  }
  return json;
}

function ok(data) {
  return {
    content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
  };
}

function fail(err) {
  const payload = err.payload || { message: err.message };
  return {
    content: [{ type: "text", text: JSON.stringify({ error: payload }, null, 2) }],
    isError: true,
  };
}

const tools = [
  {
    name: "caliber_modules",
    description: "List available Project Caliber assessment modules. Optionally filter by team or track.",
    inputSchema: {
      type: "object",
      properties: {
        team: { type: "string", description: "Optional team category filter" },
        track: { type: "string", description: "Optional track/domain filter" },
      },
    },
  },
  {
    name: "caliber_module_detail",
    description:
      "Get the full spec for a single module. Note: Engineering team may block assignment content over MCP — open the Caliber dashboard to read the prompt, then submit via MCP.",
    inputSchema: {
      type: "object",
      properties: {
        moduleId: { type: "string" },
      },
      required: ["moduleId"],
    },
  },
  {
    name: "caliber_submit",
    description:
      "Submit code/answer to a module for AI grading. Prefer content.notes (>=40 chars) plus code and promptLogs. Returns submissionId; poll with caliber_score.",
    inputSchema: {
      type: "object",
      properties: {
        moduleId: { type: "string" },
        answer: { type: "string", description: "Alias for content.notes" },
        code: { type: "string" },
        filePaths: {
          type: "array",
          items: { type: "string" },
          description: "Absolute local file paths to upload as code",
        },
        mergeRequestUrl: { type: "string" },
        promptLogs: {
          type: "array",
          items: {
            type: "object",
            properties: {
              tool: { type: "string" },
              promptText: { type: "string" },
              responseText: { type: "string" },
            },
            required: ["tool", "promptText"],
          },
        },
      },
      required: ["moduleId"],
    },
  },
  {
    name: "caliber_score",
    description: 'Poll grading result for a submission. Re-call every 10–15s until status is "graded".',
    inputSchema: {
      type: "object",
      properties: {
        submissionId: { type: "string" },
      },
      required: ["submissionId"],
    },
  },
  {
    name: "caliber_feedback",
    description: "Detailed per-dimension AI feedback for a graded submission.",
    inputSchema: {
      type: "object",
      properties: {
        submissionId: { type: "string" },
      },
      required: ["submissionId"],
    },
  },
  {
    name: "caliber_my_scores",
    description: "Your current domain scores.",
    inputSchema: { type: "object", properties: {} },
  },
];

const server = new Server(
  { name: "caliber", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args = {} } = request.params;
  try {
    switch (name) {
      case "caliber_modules": {
        const res = await api("GET", "/api/v1/modules");
        let data = res.data || [];
        if (args.team) {
          data = data.filter((m) => (m.teamCategory || "").toLowerCase() === String(args.team).toLowerCase());
        }
        if (args.track) {
          const t = String(args.track).toLowerCase();
          data = data.filter(
            (m) =>
              (m.domainSlug || "").toLowerCase().includes(t) ||
              (m.domain || "").toLowerCase().includes(t)
          );
        }
        return ok({ count: data.length, modules: data });
      }
      case "caliber_module_detail": {
        const res = await api("GET", `/api/v1/modules/${args.moduleId}`);
        return ok(res.data);
      }
      case "caliber_submit": {
        let code = args.code || "";
        if (Array.isArray(args.filePaths) && args.filePaths.length) {
          const parts = [];
          for (const fp of args.filePaths) {
            const abs = path.resolve(fp);
            const body = await fs.readFile(abs, "utf8");
            parts.push(`// ===== FILE: ${abs} =====\n${body}`);
          }
          code = parts.join("\n\n");
        }
        const notes = args.answer || args.notes || "";
        const body = {
          moduleId: args.moduleId,
          content: {
            notes,
            ...(code ? { code } : {}),
          },
          ...(args.mergeRequestUrl ? { mergeRequestUrl: args.mergeRequestUrl } : {}),
          ...(args.promptLogs ? { promptLogs: args.promptLogs } : {}),
        };
        const res = await api("POST", "/api/v1/submissions", body);
        return ok(res.data || res);
      }
      case "caliber_score":
      case "caliber_feedback": {
        const res = await api("GET", `/api/v1/submissions/${args.submissionId}/feedback`);
        return ok(res.data || res);
      }
      case "caliber_my_scores": {
        const res = await api("GET", "/api/v1/users/me/scores");
        return ok(res.data || res);
      }
      default:
        return fail(new Error(`Unknown tool: ${name}`));
    }
  } catch (err) {
    return fail(err);
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
