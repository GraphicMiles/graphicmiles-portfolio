const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const { execFileSync } = require("node:child_process");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

execFileSync(process.execPath, [path.join(ROOT, "static-build.js")], { cwd: ROOT });

const { createAppServer, resolveFile } = require("../scripts/serve-dist.js");

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

function httpRequest(port, reqPath, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port,
        path: reqPath,
        method: options.method || "GET",
        headers: options.headers || {}
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks)
          });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

test("build excludes root and nested dev/source/SEO artifacts from dist", () => {
  assert.ok(fs.existsSync(path.join(DIST, "index.html")));
  assert.ok(fs.existsSync(path.join(DIST, "404.html")));

  const forbiddenRel = [
    "README.md",
    "package.json",
    "static-build.js",
    "vercel.json",
    "tests",
    "scripts",
    "drop/src",
    "ilee/sitemap.xml",
    "ilee/robots.txt"
  ];
  for (const rel of forbiddenRel) {
    assert.equal(fs.existsSync(path.join(DIST, rel)), false, `unexpected dist/${rel}`);
  }

  const allDistFiles = walkFiles(DIST);
  for (const file of allDistFiles) {
    const rel = path.relative(DIST, file);
    assert.equal(path.basename(file).toLowerCase() === "readme.md", false, `README leaked: ${rel}`);
    assert.equal(/\.(py|sh)$/i.test(file), false, `script leaked: ${rel}`);
  }

  for (const alias of ["m", "ng", "ng/m"]) {
    const aliasHtml = fs.readFileSync(path.join(DIST, "sportybet-demo", alias, "index.html"), "utf8");
    assert.match(aliasHtml, /<base href="\.\.\/(\.\.\/)?" \/>/);
  }
});

test("serve-dist handles malformed URLs, traversal attempts, cleanUrls and video byte ranges", async () => {
  assert.equal(resolveFile("/../package.json").file, null);
  assert.equal(resolveFile("/..%2fpackage.json").file, null);
  assert.equal(resolveFile("/%E0%A4%A").error, 400);

  const server = createAppServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();

  try {
    const badUri = await httpRequest(port, "/%E0%A4%A");
    assert.equal(badUri.statusCode, 400);

    const home = await httpRequest(port, "/");
    assert.equal(home.statusCode, 200);
    assert.match(home.headers["content-type"], /text\/html/);

    const cleanRoute = await httpRequest(port, "/atelier-drop-case-study");
    assert.equal(cleanRoute.statusCode, 200);
    assert.match(cleanRoute.body.toString("utf8"), /Atelier Drop/);

    const missing = await httpRequest(port, "/does-not-exist-route");
    assert.equal(missing.statusCode, 404);
    assert.match(missing.body.toString("utf8"), /Page not found/);

    const postRes = await httpRequest(port, "/", { method: "POST" });
    assert.equal(postRes.statusCode, 405);

    const videoRange = await httpRequest(port, "/rewind/media/rewind-preview.mp4", {
      headers: { Range: "bytes=0-63" }
    });
    assert.equal(videoRange.statusCode, 206);
    assert.equal(videoRange.headers["content-type"], "video/mp4");
    assert.equal(videoRange.body.length, 64);
    assert.match(videoRange.headers["content-range"], /^bytes 0-63\/\d+$/);

    const badRange = await httpRequest(port, "/rewind/media/rewind-preview.mp4", {
      headers: { Range: "bytes=999999999-999999999" }
    });
    assert.equal(badRange.statusCode, 416);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("root stylesheet obeys Flexbox-only rule, Inter Tight font priority and WCAG AA contrast", () => {
  const css = fs.readFileSync(path.join(ROOT, "css/styles.css"), "utf8");

  assert.equal(/display\s*:\s*inline-grid|display\s*:\s*grid|grid-template-/i.test(css), false);
  assert.match(css, /--font-sans:\s*"Inter Tight"/);

  function srgbToLin(c) {
    const n = c / 255;
    return n <= 0.04045 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
  }
  function lum([r, g, b]) {
    return 0.2126 * srgbToLin(r) + 0.7152 * srgbToLin(g) + 0.0722 * srgbToLin(b);
  }
  function hex(h) {
    const clean = h.replace("#", "");
    return [
      parseInt(clean.slice(0, 2), 16),
      parseInt(clean.slice(2, 4), 16),
      parseInt(clean.slice(4, 6), 16)
    ];
  }
  function blend(fg, alpha, bg) {
    return fg.map((c, idx) => Math.round(c * alpha + bg[idx] * (1 - alpha)));
  }
  function contrast(c1, c2) {
    const l1 = lum(c1);
    const l2 = lum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }

  const inkLeadMatch = css.match(/--ink-lead:\s*rgba\(\s*0,\s*0,\s*0,\s*([0-9.]+)\s*\)/);
  const inkMutedMatch = css.match(/--ink-muted:\s*(#[0-9a-fA-F]{6})/);
  const inkTabIdleMatch = css.match(/--ink-tab-idle:\s*(#[0-9a-fA-F]{6})/);
  const inkFooterMatch = css.match(/--ink-footer:\s*(#[0-9a-fA-F]{6})/);

  assert.ok(inkLeadMatch && inkMutedMatch && inkTabIdleMatch && inkFooterMatch);

  const white = [255, 255, 255];
  assert.ok(contrast(blend([0, 0, 0], Number(inkLeadMatch[1]), white), white) >= 4.5);
  assert.ok(contrast(hex(inkMutedMatch[1]), white) >= 4.5);
  assert.ok(contrast(hex(inkMutedMatch[1]), hex("#f7f7f6")) >= 4.5);
  assert.ok(contrast(hex(inkTabIdleMatch[1]), hex("#f2f2f2")) >= 4.5);
  assert.ok(contrast(hex(inkFooterMatch[1]), white) >= 4.5);
});

test("internal links, secondary-page markup hygiene, role consistency and works noindex", () => {
  function existsInDist(urlPath, fromDir = "/") {
    const clean = urlPath.split("#")[0].split("?")[0];
    if (!clean) return true;
    const abs = clean.startsWith("/") ? clean : path.posix.join(fromDir, clean);
    const target = path.join(DIST, abs);
    if (fs.existsSync(target)) {
      return fs.statSync(target).isDirectory()
        ? fs.existsSync(path.join(target, "index.html"))
        : true;
    }
    return fs.existsSync(`${target}.html`);
  }

  const portfolioPages = [
    "index.html",
    "404.html",
    "projects/index.html",
    "atelier-drop-case-study.html",
    "tessera-product-page.html",
    "demos/index.html"
  ];

  for (const relPage of portfolioPages) {
    const html = fs.readFileSync(path.join(DIST, relPage), "utf8");
    const fromDir = "/" + path.posix.dirname(relPage);
    for (const m of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const ref = m[1];
      if (/^(https?:|mailto:|tel:|#|data:)/i.test(ref)) continue;
      assert.ok(existsInDist(ref, fromDir), `broken reference ${ref} in ${relPage}`);
    }
    assert.equal(/Junior Full-Stack/i.test(html), false, `stale role in ${relPage}`);

    if (relPage !== "index.html") {
      assert.equal(/data-reveal/.test(html), false, `dead data-reveal in ${relPage}`);
      assert.equal(/\/js\/main\.js/.test(html), false, `unused main.js in ${relPage}`);
    }
  }

  const mainJs = fs.readFileSync(path.join(DIST, "js/main.js"), "utf8");
  for (const m of mainJs.matchAll(/(?:image|liveUrl|secondaryUrl):\s*"(\/[^"]+)"/g)) {
    assert.ok(existsInDist(m[1], "/"), `broken path ${m[1]} in js/main.js`);
  }

  // Every deployed HTML inside works/ except /demos/index.html must carry noindex.
  for (const file of walkFiles(DIST)) {
    if (!file.endsWith(".html")) continue;
    const rel = path.relative(DIST, file).split(path.sep).join("/");
    if (portfolioPages.includes(rel)) continue;
    const html = fs.readFileSync(file, "utf8");
    assert.match(
      html,
      /<meta\s+(?=[^>]*name=["']robots["'])(?=[^>]*content=["'][^"']*noindex)[^>]*>/i,
      `missing noindex in dist/${rel}`
    );
  }
});

test("roadlydemo stays unbundled for fast streaming and every asset resolves", () => {
  const roadlyHtmlPath = path.join(DIST, "roadlydemo/index.html");
  const roadlyAuthPath = path.join(DIST, "roadlydemo/auth.html");
  assert.ok(fs.existsSync(roadlyHtmlPath));
  assert.ok(fs.existsSync(roadlyAuthPath));

  const roadlyHtml = fs.readFileSync(roadlyHtmlPath, "utf8");
  const roadlyAuth = fs.readFileSync(roadlyAuthPath, "utf8");

  assert.ok(Buffer.byteLength(roadlyHtml) < 300 * 1024, "roadlydemo/index.html should stay < 300 KB");
  assert.equal(/data:[^"')\s]+;base64,/i.test(roadlyHtml), false, "base64 bloat in roadlydemo/index.html");
  assert.equal(/data:[^"')\s]+;base64,/i.test(roadlyAuth), false, "base64 bloat in roadlydemo/auth.html");
  assert.equal(/loading="lazy"/i.test(roadlyHtml), false, "roadlydemo scroll-measured images must not be lazy-gated");

  // Aspect-ratio / container-sized images (e.g. .safety__photo with aspect-ratio: 1 and no height: auto)
  // must NOT receive presentational HTML width/height attributes that stretch their rendered height.
  for (const cls of ["safety__photo", "notice__avatar", "coverage__city-image"]) {
    for (const m of roadlyHtml.matchAll(new RegExp(`<img\\b[^>]*\\bclass="${cls}"[^>]*>`, "g"))) {
      assert.equal(/\b(?:width|height)=/i.test(m[0]), false, `unexpected width/height attribute on .${cls}`);
    }
  }

  // .safety__media must act as a true circular clip mask so .safety__photo never bleeds edges.
  assert.match(
    roadlyHtml,
    /\.safety__media\s*\{[^}]*aspect-ratio:\s*1;[^}]*overflow:\s*hidden;[^}]*border-radius:\s*50%;/s,
    "missing circular clip mask on .safety__media"
  );

  for (const doc of [roadlyHtml, roadlyAuth]) {
    for (const m of doc.matchAll(/(\/roadlydemo\/[A-Za-z0-9_./-]+)/g)) {
      const rel = m[1].replace(/\/$/, "/index.html");
      assert.ok(
        fs.existsSync(path.join(DIST, rel)) || fs.existsSync(path.join(DIST, `${rel}.html`)),
        `missing roadlydemo asset ${m[1]}`
      );
    }
  }
});

