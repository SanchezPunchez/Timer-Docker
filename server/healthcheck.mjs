import { request } from "node:http";

const port = Number(process.env.PORT ?? 4174);
const healthRequest = request(
  {
    host: "127.0.0.1",
    port,
    path: "/api/health",
    method: "GET",
    timeout: 2_000,
  },
  (response) => {
    response.resume();
    process.exit(response.statusCode === 200 ? 0 : 1);
  }
);

healthRequest.on("timeout", () => healthRequest.destroy(new Error("Healthcheck timeout")));
healthRequest.on("error", () => process.exit(1));
healthRequest.end();
