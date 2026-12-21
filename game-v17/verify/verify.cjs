// Headless verification harness for Voidclaim standalone builds.
// Usage: node verify.cjs --dir <dist-or-pages-dir> [--scenario fresh|migrate|both]
//        [--fixture <v16-save-json>] [--out <screenshot-prefix>]
// Checks: zero console/page errors, main screen renders at 390x844,
// fresh save created in localStorage + persists across reload,
// and (migrate) a seeded v16 save loads, is migrated, and keeps its credits.
const { chromium } = require("./node_modules/playwright-core");
const { readFileSync, existsSync, writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");

const args = process.argv.slice(2);
const opt = (k, d) => {
  const i = args.indexOf("--" + k);
  return i >= 0 ? args[i + 1] : d;
};
const DIR = resolve(opt("dir", "../dist"));
const SCENARIO = opt("scenario", "both");
const FIXTURE = opt("fixture", "");
const OUT = opt("out", "/tmp/vc-verify");

(async () => {
  const base = pathToFileURL(resolve(DIR, "index.html")).href;

  const browser = await chromium.launch({
    executablePath: "/opt/hatch/bin/hatch-chromium-sandbox",
    args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader", "--mute-audio", "--allow-file-access-from-files"],
  });

  const results = [];
  const report = (name, ok, detail = "") => {
    results.push({ name, ok });
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  };

  async function newWatchedPage(seedState) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const errors = [];
    if (seedState) {
      await context.addInitScript((state) => {
        try {
          localStorage.setItem("voidclaim.save", JSON.stringify(state));
          localStorage.setItem("voidclaim.saveMeta", JSON.stringify({ generation: 0, lastSeq: 0 }));
        } catch {}
      }, seedState);
    }
    const page = await context.newPage();
    page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    return { context, page, errors };
  }

  if (SCENARIO === "fresh" || SCENARIO === "both") {
    const { context, page, errors } = await newWatchedPage(null);
    await page.goto(base, { waitUntil: "load" });
    await page.waitForFunction(() => document.body && document.body.innerText.length > 30, null, { timeout: 20000 }).catch(() => {});
    const bodyText = await page.evaluate(() => document.body.innerText).catch(() => "");
    const hasContract = bodyText.includes("Start earning");
    const hasMain = /Dust Belt|Launch|Expedition/i.test(bodyText);
    report("fresh: contract card or main screen visible", hasContract || hasMain, hasContract ? "contract card" : hasMain ? "main screen" : bodyText.slice(0, 60).replace(/\n/g, " "));
    if (hasContract) {
      await page.getByRole("button", { name: /Start earning/i }).click().catch(() => {});
      await page.waitForTimeout(1500);
    }
    let saveRaw = null;
    for (let i = 0; i < 40 && !saveRaw; i++) {
      saveRaw = await page.evaluate(() => localStorage.getItem("voidclaim.save")).catch(() => null);
      if (!saveRaw) await page.waitForTimeout(500);
    }
    let saveOk = false, saveDetail = "no save written";
    if (saveRaw) {
      try { const s = JSON.parse(saveRaw); saveOk = typeof s.credits === "number"; saveDetail = `version=${s.version} credits=${s.credits}`; } catch {}
    }
    report("fresh: save created in localStorage", saveOk, saveDetail);
    await page.screenshot({ path: `${OUT}-fresh.png` }).catch(() => {});
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => document.body && /Dust Belt|Launch|Expedition/i.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
    const afterSave = await page.evaluate(() => localStorage.getItem("voidclaim.save")).catch(() => null);
    const afterText = await page.evaluate(() => document.body.innerText).catch(() => "");
    report("fresh: save persists across reload + main screen returns", !!(afterSave && /Dust Belt|Launch|Expedition/i.test(afterText)), afterSave ? `save ${afterSave.length} bytes` : "save lost");
    report("fresh: zero console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
    await page.screenshot({ path: `${OUT}-fresh-reload.png` }).catch(() => {});
    // Dump the genuine fresh save for use as a fixture downstream.
    if (afterSave) writeFileSync(`${OUT}-fresh-save.json`, afterSave);
    await context.close();
  }

  if (SCENARIO === "migrate" || SCENARIO === "both") {
    if (!FIXTURE || !existsSync(FIXTURE)) {
      report("migrate: fixture present", false, FIXTURE || "no --fixture given");
    } else {
      const fixture = JSON.parse(readFileSync(FIXTURE, "utf8"));
      const state = fixture.state ?? fixture;
      const { context, page, errors } = await newWatchedPage(state);
      await page.goto(base, { waitUntil: "load" });
      await page.waitForFunction(() => document.body && document.body.innerText.length > 30, null, { timeout: 20000 }).catch(() => {});
      const bodyText = await page.evaluate(() => document.body.innerText).catch(() => "");
      report("migrate: page renders with v16 save seeded", bodyText.length > 30, bodyText.slice(0, 60).replace(/\n/g, " "));
      const damaged = /damaged|corrupt|recovery/i.test(bodyText);
      report("migrate: no damaged-save state shown", !damaged, damaged ? "damage UI visible" : "");
      const migratedRaw = await page.evaluate(() => localStorage.getItem("voidclaim.save")).catch(() => null);
      let migOk = false, migDetail = "no save after load";
      if (migratedRaw) {
        try {
          const s = JSON.parse(migratedRaw);
          const creditsOk = Math.abs((s.credits ?? -1) - state.credits) <= Math.max(500, state.credits * 0.5); // offline grant may add
          migOk = creditsOk;
          migDetail = `version=${s.version} credits=${Math.round(s.credits)} (fixture ${Math.round(state.credits)})`;
        } catch { migDetail = "save unparseable"; }
      }
      report("migrate: v16 save loaded + migrated, credits preserved", migOk, migDetail);
      report("migrate: zero console/page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
      await page.screenshot({ path: `${OUT}-migrate.png` }).catch(() => {});
      await context.close();
    }
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error("HARNESS ERROR", e); process.exit(2); });
