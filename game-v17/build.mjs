// Standalone static build for Voidclaim Tycoon.
//
// Replaces @hatch/space-sdk/build's buildClient() with the equivalent direct
// Bun.build call (same entrypoint, outdir layout, production define, asset
// naming and bun-plugin-tailwind), then copies the PWA files (manifest +
// icons) alongside the bundle. Output: ../dist — fully static, no server.

import { cp, rm } from "node:fs/promises";
import { basename, join } from "node:path";
import tailwindPlugin from "bun-plugin-tailwind";

const OUTDIR = "../dist";

await rm(OUTDIR, { force: true, recursive: true });

const result = await Bun.build({
  entrypoints: ["./client/index.html"],
  outdir: OUTDIR,
  minify: true,
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  naming: {
    asset: "assets/[name]-[hash].[ext]",
    chunk: "assets/[name]-[hash].[ext]",
    entry: "[name].[ext]",
  },
  plugins: [tailwindPlugin],
});

if (!result.success) {
  for (const log of result.logs) console.error(log);
  throw new Error("standalone build failed; see logged diagnostics");
}

// Bun writes imported assets to assets/<name>-<hash>.<ext> but emits the
// JS/CSS import URL as a bare ./<name>-<hash>.<ext>; re-prefix to ./assets/
// (same fix the SDK build applied).
const assetFiles = result.outputs
  .filter((o) => o.kind === "asset")
  .map((o) => basename(o.path));
for (const output of result.outputs) {
  if (!/\.(js|css|html)$/.test(output.path)) continue;
  let text = await output.text();
  let changed = false;
  for (const name of assetFiles) {
    const bare = `./${name}`;
    if (text.includes(bare)) {
      text = text.split(bare).join(`./assets/${name}`);
      changed = true;
    }
  }
  if (changed) await Bun.write(output.path, text);
}

// PWA files (referenced by index.html / the manifest, not bundled).
await cp("./client/manifest.webmanifest", join(OUTDIR, "manifest.webmanifest"));
await cp("./client/icons", join(OUTDIR, "icons"), { recursive: true });

console.log(`built ${result.outputs.length} outputs -> ${OUTDIR}`);

// Bun bundles the manifest/icon <link> hrefs into hashed asset paths, but a
// webmanifest's icon URLs resolve relative to the manifest itself — the
// hashed copy under assets/ would point at assets/icons/*, which does not
// exist. Point the HTML at the verbatim copies above instead.
const htmlPath = join(OUTDIR, "index.html");
let html = await Bun.file(htmlPath).text();
html = html
  .replace(/href="\.\/assets\/manifest-[^"]+\.webmanifest"/, 'href="./manifest.webmanifest"')
  .replace(/href="\.\/assets\/apple-touch-icon-[^"]+\.png"/, 'href="./icons/apple-touch-icon.png"')
  .replace(/href="\.\/assets\/icon-192-[^"]+\.png"/, 'href="./icons/icon-192.png"')
  .replace(/href="\.\/assets\/icon-512-[^"]+\.png"/, 'href="./icons/icon-512.png"');
await Bun.write(htmlPath, html);
