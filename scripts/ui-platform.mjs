// Browser route mocks cannot intercept the middleware's session check.
import { createServer } from "node:http";

createServer((req, res) => {
  if (
    req.url === "/v1/users/me" &&
    req.headers.authorization === "Bearer e2e-platform-token"
  ) {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ user: { uid: "e2e" } }));
  } else if (
    req.url === "/v1/worlds" &&
    req.method === "POST" &&
    req.headers.authorization === "Bearer e2e-platform-token"
  ) {
    res.writeHead(201, { "Content-Type": "application/json" });
    req.pipe(res);
  } else {
    res.writeHead(401).end();
  }
}).listen(3101, "127.0.0.1");
