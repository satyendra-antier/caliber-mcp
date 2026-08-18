import http from "node:http";

const port = Number(process.env.PORT || 3000);

http
  .get(`http://127.0.0.1:${port}/health`, (res) => {
    process.exit(res.statusCode === 200 ? 0 : 1);
  })
  .on("error", () => process.exit(1));
