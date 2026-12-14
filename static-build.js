const fs = require("fs");
const path = require("path");

const root = __dirname;
const dist = path.join(root, "dist");

function rm(targetPath) {
  fs.rmSync(targetPath, { recursive: true, force: true });
}

const skipRoot = new Set([
  "dist",
  "works",
  "demo-sources",
  "node_modules",
  ".git",
  ".vercel",
  "static-build.js",
  "package.json",
  "package-lock.json",
  "vercel.json",
  // Development-only files must never be copied into dist/, or they get
  // deployed and served publicly.
  "tests",
  "scripts",
  "playwright.config.js",
  "README.md"
]);

// Internal build inputs, repo docs and domain-specific SEO files inside works/
// that should not be published under the portfolio domain.
const skipWorkRelPaths = new Set([
  "drop/src",
  "ilee/sitemap.xml",
  "ilee/robots.txt"
]);

function shouldSkipWorkEntry(workRelPosix, entryName) {
  if (entryName.startsWith(".")) return true;
  if (entryName.toLowerCase() === "readme.md") return true;
  if (/\.(py|sh)$/i.test(entryName)) return true;
  if (skipWorkRelPaths.has(workRelPosix)) return true;
  return false;
}

function copyDirFiltered(src, dest, relFilter) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const name of fs.readdirSync(src)) {
      const childSrc = path.join(src, name);
      if (relFilter && relFilter(childSrc, name)) continue;
      copyDirFiltered(childSrc, path.join(dest, name), relFilter);
    }
    return;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

rm(dist);
fs.mkdirSync(dist, { recursive: true });

for (const name of fs.readdirSync(root)) {
  if (skipRoot.has(name) || name.startsWith(".")) continue;
  copyDirFiltered(path.join(root, name), path.join(dist, name));
}

const worksRoot = path.join(root, "works");
if (fs.existsSync(worksRoot)) {
  for (const slug of fs.readdirSync(worksRoot)) {
    const src = path.join(worksRoot, slug);
    if (!fs.statSync(src).isDirectory() || !fs.existsSync(path.join(src, "index.html"))) continue;

    copyDirFiltered(src, path.join(dist, slug), (childSrc, entryName) => {
      const workRelPosix = path.relative(worksRoot, childSrc).split(path.sep).join("/");
      return shouldSkipWorkEntry(workRelPosix, entryName);
    });

    // All entry aliases load the same app; relative catalog/article URLs
    // resolve from the shared app root rather than /ng/ or /ng/m/.
    if (slug === "sportybet-demo") {
      const entry = fs.readFileSync(path.join(src, "index.html"), "utf8");
      const viewportPattern = /([ \t]*<meta\s+name=["']viewport["'])/i;
      if (!viewportPattern.test(entry)) {
        throw new Error("sportybet-demo/index.html is missing <meta name=\"viewport\"> needed for base alias injection");
      }
      for (const [alias, base] of [["m", "../"], ["ng", "../"], ["ng/m", "../../"]]) {
        const aliasFile = path.join(dist, slug, alias, "index.html");
        fs.mkdirSync(path.dirname(aliasFile), { recursive: true });
        fs.writeFileSync(
          aliasFile,
          entry.replace(viewportPattern, `    <base href="${base}" />\n$1`)
        );
      }
    }
  }
}

console.log("Static build complete -> dist/");
