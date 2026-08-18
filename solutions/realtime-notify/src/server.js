"use strict";

const http = require("node:http");
const express = require("express");
const { WebSocketServer } = require("ws");
const { port } = require("./config");
const { createEngine } = require("./engine");
const { addSocket, removeSocket, drainPushes } = require("./hub");

function createApp(engine = createEngine()) {
  const app = express();
  app.use(express.json());
  app.locals.engine = engine;

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.get("/inbox", (req, res) => {
    const userId = req.header("x-user-id");
    if (!userId) return res.status(401).json({ error: "x-user-id required" });
    const following = String(req.query.following || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return res.json(engine.inboxFor(userId, { following }));
  });

  app.post("/posts", (req, res) => {
    try {
      const result = engine.publishPost(req.body);
      drainPushes(engine);
      return res.status(result.status === "duplicate_post" ? 200 : 202).json(result);
    } catch (err) {
      return res.status(err.statusCode || 500).json({
        error: err.statusCode === 400 ? "bad_request" : "internal_error",
        message: err.statusCode === 400 ? err.message : "failed to publish",
      });
    }
  });

  app.post("/workers/drain", (_req, res) => {
    const results = engine.processAllBatches();
    drainPushes(engine);
    return res.json({ batches: results.length, results, metrics: engine.metrics });
  });

  app.post("/posts/:id/retract", (req, res) => {
    const result = engine.retract(req.params.id);
    drainPushes(engine);
    if (result.status === "not_found") return res.status(404).json(result);
    return res.json(result);
  });

  app.post("/posts/:id/open", (req, res) => {
    const userId = req.header("x-user-id");
    if (!userId) return res.status(401).json({ error: "x-user-id required" });
    const result = engine.open(userId, req.params.id);
    if (result.status === "not_found") return res.status(404).json(result);
    return res.json(result);
  });

  app.get("/metrics", (_req, res) => res.json(engine.metrics));

  return app;
}

function attachWs(server, engine) {
  const wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws, req) => {
    const url = new URL(req.url, "http://localhost");
    const userId = url.searchParams.get("userId");
    if (!userId) {
      ws.close(4001, "userId required");
      return;
    }
    engine.setOnline(userId);
    addSocket(userId, ws);
    const following = String(url.searchParams.get("following") || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const pending = engine.inboxFor(userId, { following });
    ws.send(JSON.stringify({ type: "catchup", ...pending }));

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "open" && msg.postId) {
          const result = engine.open(userId, msg.postId);
          ws.send(JSON.stringify({ type: "opened", ...result }));
        }
      } catch {
        ws.send(JSON.stringify({ type: "error", message: "invalid message" }));
      }
    });

    ws.on("close", () => {
      removeSocket(userId, ws);
      engine.setOffline(userId);
    });
  });
  return wss;
}

const engine = createEngine();
const app = createApp(engine);
const server = http.createServer(app);
const wss = attachWs(server, engine);

async function start() {
  await new Promise((resolve) => server.listen(port, resolve));
  console.log(`listening on ${port}`);
}

async function shutdown() {
  wss.close();
  await new Promise((resolve) => server.close(resolve));
}

process.on("SIGINT", () => shutdown().then(() => process.exit(0)));
process.on("SIGTERM", () => shutdown().then(() => process.exit(0)));

if (require.main === module) {
  start().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { app, createApp, start, shutdown, server, engine };
