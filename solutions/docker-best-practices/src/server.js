const http = require("http");

const port = Number(process.env.PORT || 3000);

function send(res, status, body) {
  const json = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(json) });
  res.end(json);
}

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    return send(res, 200, { ok: true });
  }
  if (req.url === "/ready") {
    const db = process.env.DATABASE_URL;
    const stripe = process.env.STRIPE_SECRET_KEY;
    if (!db || !stripe) {
      return send(res, 503, {
        ok: false,
        reason: "DATABASE_URL and STRIPE_SECRET_KEY must be injected at docker run, not baked into the image",
      });
    }
    try {
      return send(res, 200, { ok: true, dbHost: new URL(db).host });
    } catch {
      return send(res, 503, { ok: false, reason: "DATABASE_URL is not a valid URL" });
    }
  }
  send(res, 404, { ok: false });
});

server.listen(port, "0.0.0.0", () => {
  console.log(`listening on ${port} uid=${process.getuid?.()}`);
});

function shutdown(signal) {
  console.log(signal);
  server.close(() => process.exit(0));
}
process.on("uncaughtException", (err) => {
  console.error("uncaughtException", err.message);
  shutdown("uncaughtException");
});
process.on("unhandledRejection", (err) => {
  console.error("unhandledRejection", err);
});
