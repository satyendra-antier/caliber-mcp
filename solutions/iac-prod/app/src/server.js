import http from "node:http";

const PORT = Number(process.env.PORT || 3000);

function ready() {
  return Boolean(
    process.env.DB_HOST &&
      process.env.DB_PASSWORD &&
      process.env.ASSETS_BUCKET,
  );
}

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  if (req.url === "/ready") {
    if (!ready()) {
      res.writeHead(503, { "content-type": "application/json" });
      res.end(JSON.stringify({ ready: false }));
      return;
    }
    res.writeHead(200, { "content-type": "application/json" });
    res.end(
      JSON.stringify({
        ready: true,
        dbHost: process.env.DB_HOST,
        assets: process.env.ASSETS_BUCKET,
      }),
    );
    return;
  }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ service: "caliber-api" }));
});

server.listen(PORT, "0.0.0.0");

function shutdown(signal) {
  console.error(signal);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
