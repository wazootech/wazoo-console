// Browser route mocks cannot intercept the middleware's session check.
import { createServer } from "node:http";

createServer((req, res) => {
  if (req.headers.authorization === "Bearer unavailable") {
    res.writeHead(503).end();
    return;
  }
  if (req.headers.authorization === "Bearer offline") {
    req.socket.destroy();
    return;
  }
  if (req.url === "/v1/auth/countries") {
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ countries: ["US", "GB", "MX", "ZA"] }));
    return;
  }
  if (req.method === "DELETE" && req.url.startsWith("/v1/auth/api-tokens/")) {
    res.end(JSON.stringify({ path: req.url }));
    return;
  }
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
