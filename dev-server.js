try { require("dotenv").config(); } catch (_) {}
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = 8889;
const FUNCTIONS_DIR = path.join(__dirname, "netlify", "functions");
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function serveStatic(res, filePath) {
  const ext = path.extname(filePath);
  const contentType = MIME_TYPES[ext] || "application/octet-stream";
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { "Content-Type": "text/plain" });
      res.end("Not Found");
    } else {
      res.writeHead(200, { "Content-Type": contentType });
      res.end(data);
    }
  });
}

async function runFunction(req, res, funcName) {
  const funcPath = path.join(FUNCTIONS_DIR, funcName + ".js");
  if (!fs.existsSync(funcPath)) {
    res.writeHead(404, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "Function not found" }));
    return;
  }

  Object.keys(require.cache).forEach((key) => {
    if (key.startsWith(FUNCTIONS_DIR)) {
      delete require.cache[key];
    }
  });
  const func = require(funcPath);

  const url = new URL(req.url, `http://localhost:${PORT}`);
  const event = {
    httpMethod: req.method,
    path: url.pathname,
    queryStringParameters: Object.fromEntries(url.searchParams),
    headers: req.headers,
    body: null,
  };

  if (req.method === "POST" || req.method === "PUT" || req.method === "DELETE") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    event.body = Buffer.concat(chunks).toString();
  }

  try {
    const result = await func.handler(event, {});
    res.writeHead(result.statusCode || 200, result.headers || { "Content-Type": "application/json" });
    res.end(typeof result.body === "string" ? result.body : JSON.stringify(result.body));
  } catch (err) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err.message }));
  }
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  const funcMatch = pathname.match(/^\/\.netlify\/functions\/(\w+)$/);
  if (funcMatch) {
    return runFunction(req, res, funcMatch[1]);
  }

  const apiMatch = pathname.match(/^\/api\/(\w+)$/);
  if (apiMatch) {
    return runFunction(req, res, apiMatch[1]);
  }

  let filePath = path.join(PUBLIC_DIR, pathname === "/" ? "index.html" : pathname);
  serveStatic(res, filePath);
});

server.listen(PORT, () => {
  console.log(`\n==================================================`);
  console.log(`🏨 Hotel Booking & Purchase Orders System Server`);
  console.log(`🌐 Running at: http://localhost:${PORT}`);
  console.log(`==================================================\n`);
});
