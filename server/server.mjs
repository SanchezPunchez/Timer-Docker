import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { openAppDatabase } from "./database.mjs";

const PORT = Number(process.env.PORT ?? 4174);
const HOST = process.env.HOST ?? "0.0.0.0";
const ROOT_DIR = resolve(fileURLToPath(new URL("..", import.meta.url)));
const DIST_DIR = resolve(process.env.APP_DIST_DIR ?? join(ROOT_DIR, "dist"));
const DATA_DIR = resolve(process.env.APP_DATA_DIR ?? join(ROOT_DIR, "server", "data"));
const CORS_ORIGIN = process.env.CORS_ORIGIN?.trim();
const MAX_REQUEST_BYTES = 5_000_000;

const appDatabase = await openAppDatabase({ dataDirectory: DATA_DIR });

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function commonHeaders() {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "same-origin",
    "X-Frame-Options": "SAMEORIGIN",
    ...(CORS_ORIGIN
      ? {
          "Access-Control-Allow-Origin": CORS_ORIGIN,
          "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type, Accept",
          Vary: "Origin",
        }
      : {}),
  };
}

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    ...commonHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(statusCode === 204 ? undefined : JSON.stringify(data));
}

function readRequestJson(request) {
  return new Promise((resolveBody, rejectBody) => {
    let body = "";
    let receivedBytes = 0;

    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      receivedBytes += Buffer.byteLength(chunk);

      if (receivedBytes > MAX_REQUEST_BYTES) {
        const error = new Error("Request body too large");
        error.statusCode = 413;
        rejectBody(error);
        request.destroy();
        return;
      }

      body += chunk;
    });

    request.on("end", () => {
      try {
        resolveBody(body ? JSON.parse(body) : {});
      } catch {
        const error = new Error("Invalid JSON");
        error.statusCode = 400;
        rejectBody(error);
      }
    });

    request.on("error", rejectBody);
  });
}

async function serveStatic(request, response) {
  if (!existsSync(DIST_DIR)) {
    sendJson(response, 404, {
      error: "Frontend build not found. Run npm run build first.",
    });
    return;
  }

  const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);
  const pathname = decodeURIComponent(requestUrl.pathname);
  const requestedFile = pathname === "/" ? "index.html" : pathname.slice(1);
  const normalizedPath = normalize(requestedFile);
  const filePath = resolve(DIST_DIR, normalizedPath);
  const isWithinDist = filePath === DIST_DIR || filePath.startsWith(`${DIST_DIR}${sep}`);

  if (!isWithinDist) {
    sendJson(response, 403, { error: "Forbidden" });
    return;
  }

  try {
    const fileContent = await readFile(filePath);
    const isHashedAsset = pathname.startsWith("/assets/");
    response.writeHead(200, {
      ...commonHeaders(),
      "Content-Type": mimeTypes[extname(filePath)] ?? "application/octet-stream",
      "Cache-Control": isHashedAsset ? "public, max-age=31536000, immutable" : "no-cache",
    });
    response.end(fileContent);
  } catch {
    const indexContent = await readFile(join(DIST_DIR, "index.html"));
    response.writeHead(200, {
      ...commonHeaders(),
      "Content-Type": mimeTypes[".html"],
      "Cache-Control": "no-cache",
    });
    response.end(indexContent);
  }
}

const server = createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url ?? "/", `http://${request.headers.host ?? "localhost"}`);

    if (request.method === "OPTIONS" && CORS_ORIGIN) {
      sendJson(response, 204, {});
      return;
    }

    if (requestUrl.pathname === "/api/health" && request.method === "GET") {
      sendJson(response, 200, { ok: true, storage: "sqlite" });
      return;
    }

    if (requestUrl.pathname === "/api/data" && request.method === "GET") {
      sendJson(response, 200, appDatabase.readAppData());
      return;
    }

    if (requestUrl.pathname === "/api/data" && request.method === "PUT") {
      const body = await readRequestJson(request);
      sendJson(response, 200, appDatabase.writeAppData(body));
      return;
    }

    if (request.method === "GET") {
      await serveStatic(request, response);
      return;
    }

    sendJson(response, 405, { error: "Method not allowed" });
  } catch (error) {
    const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : 500;
    console.error(error);
    sendJson(response, statusCode, {
      error: statusCode === 500 ? "Internal server error" : error.message,
    });
  }
});

server.listen(PORT, HOST, () => {
  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : PORT;
  console.log(`Arbeitszeit Timer läuft auf http://${HOST}:${actualPort}`);
  console.log(`SQLite-Datenbank: ${appDatabase.databasePath}`);
});

function shutdown(signal) {
  console.log(`${signal} empfangen, Server wird beendet.`);
  server.close(() => {
    appDatabase.close();
    process.exit(0);
  });
}

process.once("SIGINT", () => shutdown("SIGINT"));
process.once("SIGTERM", () => shutdown("SIGTERM"));

export { server };
