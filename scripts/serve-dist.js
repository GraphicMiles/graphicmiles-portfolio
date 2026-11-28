#!/usr/bin/env node
/**
 * Minimal static server for the built site.
 *
 * Serves dist/ the way Vercel does: a directory maps to its index.html, an
 * extensionless route resolves foo.html (cleanUrls), and an unknown path
 * returns 404.html with a 404 status. Supports byte-range requests for video.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "dist");
const PORT = Number(process.env.PORT || 4173);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".vtt": "text/vtt; charset=utf-8",
  ".wasm": "application/wasm",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8"
};

function decodeUrlPathname(rawUrl) {
  const rawPath = String(rawUrl || "/").split("?")[0].split("#")[0];
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return null;
  }
}

function resolveFile(rawUrl) {
  const decoded = decodeUrlPathname(rawUrl === "/" ? "/index.html" : rawUrl);
  if (decoded === null || decoded.includes("\0")) return { error: 400, file: null };

  const safeRel = path.posix.normalize("/" + decoded.replace(/\\/g, "/")).slice(1);
  const target = path.resolve(ROOT, safeRel);
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
    return { error: 404, file: null };
  }

  if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
    const index = path.join(target, "index.html");
    return fs.existsSync(index) ? { error: null, file: index } : { error: 404, file: null };
  }

  const asHtml = `${target}.html`;
  if (!fs.existsSync(target) && fs.existsSync(asHtml) && fs.statSync(asHtml).isFile()) {
    return { error: null, file: asHtml };
  }

  if (fs.existsSync(target) && fs.statSync(target).isFile()) {
    return { error: null, file: target };
  }

  return { error: 404, file: null };
}

function sendNotFound(req, res, statusCode = 404) {
  const notFound = path.join(ROOT, "404.html");
  if (statusCode === 404 && fs.existsSync(notFound)) {
    res.writeHead(404, {
      "content-type": TYPES[".html"],
      "cache-control": "no-store"
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(notFound).pipe(res);
    return;
  }
  res.writeHead(statusCode, { "content-type": "text/plain; charset=utf-8" });
  res.end(statusCode === 400 ? "Bad Request" : "404");
}

function createAppServer() {
  return http.createServer((req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405, { "content-type": "text/plain; charset=utf-8", allow: "GET, HEAD" });
      res.end("Method Not Allowed");
      return;
    }

    const { error, file } = resolveFile(req.url || "/");
    if (error || !file) {
      sendNotFound(req, res, error || 404);
      return;
    }

    const stat = fs.statSync(file);
    const contentType = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    const rangeHeader = req.headers.range;

    if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
      const [startStr, endStr] = rangeHeader.replace(/^bytes=/, "").split("-");
      let start = startStr === "" ? 0 : Number(startStr);
      let end = endStr === "" ? stat.size - 1 : Number(endStr);
      if (startStr === "" && endStr !== "") {
        start = Math.max(0, stat.size - Number(endStr));
        end = stat.size - 1;
      }
      if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= stat.size) {
        res.writeHead(416, { "content-range": `bytes */${stat.size}` });
        res.end();
        return;
      }
      end = Math.min(end, stat.size - 1);
      res.writeHead(206, {
        "content-type": contentType,
        "accept-ranges": "bytes",
        "content-range": `bytes ${start}-${end}/${stat.size}`,
        "content-length": end - start + 1,
        "cache-control": "no-store"
      });
      if (req.method === "HEAD") {
        res.end();
        return;
      }
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }

    res.writeHead(200, {
      "content-type": contentType,
      "accept-ranges": "bytes",
      "content-length": stat.size,
      "cache-control": "no-store"
    });
    if (req.method === "HEAD") {
      res.end();
      return;
    }
    fs.createReadStream(file).pipe(res);
  });
}

if (require.main === module) {
  const server = createAppServer();
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`serving ${ROOT} on http://0.0.0.0:${PORT}`);
  });
}

module.exports = { createAppServer, resolveFile, ROOT };
