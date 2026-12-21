// Regenerate the GitHub Pages variant (../pages) from ../dist.
// Pages variant = dist, except: game-art JPEGs are inlined into the JS as
// base64 data URIs (the GitHub connector can only push text files), and the
// PNG icons are replaced by one text SVG icon. All references relative.
// Usage: node make-pages.cjs
const { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } = require("node:fs");
const { join, resolve } = require("node:path");

const ROOT = resolve(__dirname, "..");
const DIST = join(ROOT, "dist");
const PAGES = join(ROOT, "pages");
const TPL = join(ROOT, "verify", "pages-template");

if (!existsSync(join(DIST, "index.html"))) throw new Error("dist/index.html missing — build first");

rmSync(PAGES, { recursive: true, force: true });
mkdirSync(join(PAGES, "assets"), { recursive: true });
mkdirSync(join(PAGES, "icons"), { recursive: true });

// Inline JPEG assets into the JS bundle as data URIs.
const assetFiles = readdirSync(join(DIST, "assets"));
const jpgs = assetFiles.filter((f) => /\.jpe?g$/i.test(f));
let jsName = assetFiles.find((f) => f.endsWith(".js"));
let cssName = assetFiles.find((f) => f.endsWith(".css"));
let js = readFileSync(join(DIST, "assets", jsName), "utf8");
for (const jpg of jpgs) {
  const b64 = readFileSync(join(DIST, "assets", jpg)).toString("base64");
  const uri = `data:image/jpeg;base64,${b64}`;
  const before = js.length;
  js = js.split(`./assets/${jpg}`).join(uri).split(`assets/${jpg}`).join(uri);
  console.log(`inlined ${jpg} (${Math.round(b64.length / 1024)} KB base64, replaced ${before !== js.length ? "refs" : "NONE — check!"})`);
}
writeFileSync(join(PAGES, "assets", jsName), js);
writeFileSync(join(PAGES, "assets", cssName), readFileSync(join(DIST, "assets", cssName)));

// HTML: point icons at the SVG, manifest at the verbatim copy.
let html = readFileSync(join(DIST, "index.html"), "utf8");
html = html
  .replace(/href="\.\/icons\/apple-touch-icon\.png"/, 'href="./icons/icon.svg"')
  .replace(/<link rel="icon"[^>]*>/g, '<link rel="icon" type="image/svg+xml" href="./icons/icon.svg" />');
writeFileSync(join(PAGES, "index.html"), html);
writeFileSync(join(PAGES, "manifest.webmanifest"), readFileSync(join(TPL, "manifest.webmanifest")));
writeFileSync(join(PAGES, "icons", "icon.svg"), readFileSync(join(TPL, "icon.svg")));
console.log(`pages/ regenerated: index.html, assets/${jsName}, assets/${cssName}, manifest.webmanifest, icons/icon.svg`);
