# FUN REVIEW — Voidclaim Tycoon (playtest & fun pass)

**Reviewer:** Worker A (playtest subagent) · **Date:** 21 Dec 2026 (AEDT)
**Build played:** standalone build at `~/workspace/voidclaim-standalone/dist` (same game source as `game/`, v16-era), served locally and played in headless Chromium (Playwright, sandbox Chromium) at a 390×844 phone viewport. Source cross-read in `game/client/src/` (`App.tsx`, `game/data.ts`, `game/content.ts`, `game/logic.ts`) plus `PM-REVIEW-V1.md` / `FRR-REVIEW-V1.md` for intent.
**Scope:** review only. No game code touched, nothing committed or pushed, live space untouched.

**Plumbing tags (per Nav's addendum):** each improvement is tagged **(a)** pure data/content in existing tables, **(b)** a new registered class/effect/presentation behind an existing interface, or **(c)** core-loop change (expensive — flagged).

---

## 1. What I actually did

Four scripted play sessions from a fresh profile each time (localStorage save):

1. Dismissed the "How to play" card via **Start earning**, launched **Expedition 1 (Dust Belt, ~60s)**, tapped DRILL through the mining phase, resolved mid-flight events, reached the haul report, and repeated across runs.
2. Completed full expeditions end-to-end (three separate runs): haul reports of **+₡313, +₡435, +₡446** on a ₡300 base — variance, drill bonus and event choices visibly move the number.
3. Opened every bottom-nav sheet: **Rigs** ("Chapel Rigs & Ships"), **Skills**, **Tech**, **Prestige**, **Help**; read the first-rig pricing (₡300 subsidised), ship and workshop walls.
4. Screenshotted first screen, flight, both claim-1 events, the haul report and the sheets (kept in `/tmp/vc-*.png` during the session).

### Honest verification limits

- **Audio not verified.** Headless Chromium was muted and has no audio device. The cathedral-reverb WebAudio design (default 70% reverb, per-event SFX — Greg snore, teacup, audit stamp, drill pitch tracking combo) is confirmed **in source only**, not by ear.
- **First-rig purchase click not completed by script.** My click targeting kept landing on sibling elements (coach text, disabled Mk2 button). I verified the Rigs sheet, the subsidised ₡300 button, pricing and affordability visually, and the `buyRig` code path by reading it (it re-checks affordability inside the mutation — the FRR-verified correct pattern). The purchase itself and the subsequent idle tick were **not** observed live; idle accrual (₡1/s per Mk1 × rigMult, ticked in the main loop) is source-verified.
- **Offline earnings not tested live** (would need clock manipulation); the return report (half rate, 8h cap, Collect button, inspiration banking) is source-verified.
- **3D scene renders** correctly under SwiftShader (software GL) — the asteroid, crystals and Greg event art all appeared. One report-phase screenshot showed a black scene area; likely a SwiftShader capture artefact, **not** confirmed as a real bug.
- Haptics obviously untestable headless.

---

## 2. Playtest findings — the first minutes, as experienced

**First screen (0:00).** The game opens on the "How to play" card — and the card *is* the screen. It's well written (the PM review's Card A text, shipped verbatim) and "Start earning" is a great button, but the gorgeous 3D scene behind it is completely hidden, and the first thing a new player does is *read three numbered paragraphs*. The hook is currently a document, not a moment. Underneath: ₡100, three currency chips (Shards/Lumen at 0, now tappable for explainers — good), Dust Belt selected, Nickel Shoals locked at "₡600 · Mining 2".

**Flight (0:00–0:12 of the run).** Launch works instantly. The first ~20% of the expedition (~12s) is the flight phase: progress bar, "haul ≈ ₡300", and the caption "Pebble is on her way…". The scene is pretty but largely static and there is *nothing to do and nothing to read*. This is the game's first impression of its core verb, and it's dead air (the PM review flagged this pre-P0; it persists).

**Mining + DRILL (~0:12–1:00).** The DRILL button appears and the loop clicks — literally. Scripted tapping reached **+19% to +25% drill bonus** per run; the combo system (combo builds ×1→×2 with fast taps, decays after 1.2s, drill sound pitch follows combo, floaters every 9 taps) is real and makes frantic tapping optimal. But almost none of that is *visible*: the only combo feedback is a small "×1.4" on the button and a floater every 9 taps. The best-designed active mechanic in the game presents as a plain button.

**Events — the best content in the game.** Two events per 60s run (at 40% and 72%). At claim 1 the pool is only three: *The Glinting Rock*, *Greg, Asleep*, *Guild Audit Drone*. The writing is genuinely funny ("A rock glints at you. Politely. Like it knows something."), choices show explicit odds and win/miss stakes, the clock pauses, there's always a safe option, and Greg's event card has beautiful art. Two problems: (1) first-run checks sit at **35–45%** (the success formula's floor region) — a new player's first gamble is a coin-flip weighted against them, and my scripted "Drill the glint" *succeeded* (+25%) but a real player's first taste is more likely than not a soft fail; (2) with only 3 claim-1 events, run 3 is already repeats.

**Haul report (~1:00).** Strong. Big number (+₡435), one plain-language why-line ("Your event choices added +25% — the biggest boost this run."), breakdown collapsed behind a toggle, and a **"Buy first rig — ₡300"** button right there. First haul also pays **+8 Lumen** (1 base + 3 first-claim + 2×2 new events) with the first-earn explainer toast — Lumen arrives fast and explained. One wrinkle: that report rig button *opens the Rigs sheet* rather than buying; the graduation still takes a second step inside a long combined sheet.

**After the first haul — guidance contradicts itself.** The coach line says *"Buy your first rig in Rigs — it mines while you're away."* The permanent Next Goal line simultaneously says *"Next: charter Nickel Shoals (₡600) — ₡187 to go."* (`nextGoalText` ranks next-claim above first-rig.) The player can afford the rig *now* and is being told by one voice to buy it and by another to save past it. This is the single most fixable fun leak in the early game.

**Pacing (measured + source).** Run 1 ≈ ₡313–446 → rig (₡300) affordable immediately. Mining hits Lv 2 within ~1–2 runs, so Nickel Shoals (₡600, haul ₡1,100) is reachable in ~3 minutes. That's a good early cadence. Then the walls get tall fast: Pebble Hauler ₡15k, Mk1 rig #2 ₡3,000, prestige at ₡1M run-lifetime (~an hour per the PM review). Candleflare auto-equips after haul 1 with a "Next unlock: Greg's Blessing" teaser — a nice touch of forward pull.

**Idle vs active.** By design and by the numbers, expeditions are the income (≥₡300/min active) and one Mk1 rig is ₡60/min online, half offline. Early on idle is a *promise*, not an income — which is fine, because the first rig purchase is really the player buying the *idea* of the company. The risk is the opposite of most idle games: active play is so much better paid that rigs can feel like a tax on the way to claims until rig counts grow.

**Clarity of next goal.** Post-tutorial, the Next Goal line is always present and concrete — except for the contradiction above, and except that it only ever names *one* thing (claim/perk/rig/prestige) with no sense of "or just launch again", which is usually the right answer.

---

## 3. Verdict against the pillar — "simple surface, exciting depth"

The surface is now genuinely simple (the P0/P1 onboarding fixes landed and it shows). The depth is real. What's missing is neither — it's **theatre**: the game's best systems (drill combo, rich veins, events, the first rig, prestige sectors) all *happen*, but several of them happen *quietly*. The improvements below are mostly about making existing depth loud, plus feeding the one content pool (claim-1 events) that runs dry fastest.

---

## 4. Improvements FOR FUN — prioritised by fun-per-effort

### 1. More claim-1/2 events, including a Deb introduction and one Greg follow-up
- **What:** 6–8 new events in the `EVENTS` table: a Deb intro at claim 1 (she currently can't appear until claim 2, so the game's best character arrives late), 3–4 new claim-1/2 BEEP-3/Guild bits, and one chained follow-up (Greg remembers the lullaby — a `seenEvents`-gated variant).
- **Why it's fun:** Events are the highest-charm-per-second content in the game and the only real *decisions*. Three claim-1 events across every early run is the fastest route to "I've seen this" fatigue.
- **Effort:** S–M (writing, no engineering).
- **Plumbing:** **(a)** pure data — new rows fit the existing `GameEvent`/`EventChoice` interface; the follow-up uses the existing `seenEvents` field.
- **Cannibalises:** Nothing. Dilutes the repeat rate of the existing three.

### 2. Make the DRILL combo visible: heat ring, rising pitch you can see, sparks
- **What:** Surface the combo system that already exists (×1→×2, 1.2s decay): a heat/combo ring around the DRILL button that fills and drains, button colour shifting with tier, particle sparks scaling with combo, and the floater on tier-up instead of every 9 taps.
- **Why it's fun:** Drilling is the core verb, tapped ~40 times a run. Right now optimal play (keep the combo hot) is undiscoverable; making the combo *legible* turns button-mashing into a rhythm skill with a visible skill ceiling.
- **Effort:** S–M (presentation only; combo maths untouched).
- **Plumbing:** **(b)** new presentation behind the existing `drillTap`/combo interface in `App.tsx` + `engine.setDrill` hooks that already exist.
- **Cannibalises:** The every-9-taps text floater and the tiny "×N" on the button label.

### 3. Seed the first gamble: run-1 risky choice always lands, and show the dice
- **What:** On the very first event of a new save, the first non-safe choice succeeds (seeded, invisible). Add a quick dice/coin-flip visual on every check resolution that names the skill ("Mining Lv 2 · 45% · rolled ✓").
- **Why it's fun:** A first gamble that lands teaches "risk pays here" and hooks the loop; a first gamble that fails at a displayed 45% teaches "this game is rigged". The dice visual converts an opaque percentage into a moment of suspense on every event thereafter.
- **Effort:** S.
- **Plumbing:** **(a)** data/seed handling for run 1 (expedition seeds already exist) + a small result visual in the existing event-result pause.
- **Cannibalises:** Pure RNG on exactly one choice per save; the plain-text result line gets the dice treatment instead.

### 4. Fix the two-voice guidance conflict after haul 1
- **What:** In `nextGoalText`, rank "buy your first rig" above "charter next claim" until the player owns ≥1 rig (arguably ≥3, while rigs are still the story). Coach and Next Goal should never disagree.
- **Why it's fun:** The graduation moment (first haul in hand) is where a confused player stalls. One voice, one obvious next tap, momentum preserved.
- **Effort:** S (priority reorder in one derived function).
- **Plumbing:** **(b)** behaviour change behind the existing `nextGoalText` interface; no new state.
- **Cannibalises:** The claim-first priority order currently in `nextGoalText` branch (a).

### 5. Flight phase: "Catch the glint" — give the 12 dead seconds a job
- **What:** During flight, 3–4 ore motes/glints drift across the scene; tapping one banks +1% haul each (cap +4%) or a few XP. Coach caption on run 1: "Tap the glints — Pebble's scoop is open."
- **Why it's fun:** Kills the only dead air in the loop, teaches tapping *before* DRILL matters, and makes the ship feel flown rather than waited-for. The first 60 seconds gain a second verb.
- **Effort:** M.
- **Plumbing:** **(c) core-loop change — flagged expensive.** New interaction inside the flight phase of the expedition state machine (mitigation: it can ride the existing `tapBonus` accumulator and floater system, so the *settlement* maths is untouched; the new work is spawn/hit-testing in the flight phase only).
- **Cannibalises:** The static "Pebble is on her way…" beat.

### 6. Rich vein: telegraph it, stage it, guarantee a first taste
- **What:** When a run has a rich vein (8% base chance, ×1.5), show "something's glinting…" at mine start so the player drills with hope; on completion, a pink-gold crystal burst + choir swell (audio hook exists in spirit) instead of one text line. Add a pity counter: no vein in 6 runs → next run has one.
- **Why it's fun:** Jackpots only work if players *anticipate* them. Currently the best random moment in the economy is announced in the same tone as everything else, and an unlucky new player may never see one in session 1.
- **Effort:** M.
- **Plumbing:** **(b)** presentation + a pity counter behind the existing `richVein` flag on the expedition object (one new persisted field on the run marker).
- **Cannibalises:** The flat "rich vein!" text in the estimate line and report.

### 7. First rig = christening, and let players name their rigs
- **What:** The report's "Buy first rig" button buys directly when affordable (sheet only if not). Any rig purchase plays a short candle-lighting beat in the home scene with the rig appearing in it. Each rig gets a generated name from a chapel-cute name list ("Pebble Pup No. 3 — 'Biscuit'"), shown in the Rigs sheet and used in the offline log (item 8).
- **Why it's fun:** The first rig is the game's graduation and its idle promise made flesh; today it's a row in a spreadsheet. Named rigs are attachment, and attachment is retention.
- **Effort:** M.
- **Plumbing:** **(b)** celebration/presentation registered on the existing `buyRig` action + scene actor; names are **(a)** a data list, stored per-rig (small state addition).
- **Cannibalises:** The report button's open-the-sheet behaviour; part of the combined "Chapel Rigs & Ships" sheet's anonymity.

### 8. Offline return: the rigs tell you what happened
- **What:** Replace the bare offline number with a 2–3 line rig log generated from flavour templates + real numbers: "'Biscuit' found a platinum fleck at hour 3 · Greg drifted past, said nothing · +₡X". Occasionally (reuse the expedition's 1-in-5 consumable drop roll) a rig brings back a consumable: "Deb left a Choir Candle on the step. No note."
- **Why it's fun:** The offline report is the game's daily re-entry hook. A number informs; a tiny story *welcomes back* — and it's the only place the idle fantasy ("my company lives without me") gets narrated.
- **Effort:** S.
- **Plumbing:** **(a)** flavour template rows + **(b)** reuse of the existing consumable-drop roll at collect time. No change to offline maths (50%, 8h cap untouched).
- **Cannibalises:** The plain "+₡X for Yh" offline modal text.

### 9. Prestige needs a face: preview the next sector
- **What:** In the Prestige sheet, show a "Next sector: Ice Belt" preview card — colour swatch/art strip, its +5% ore-luck line, one evocative sentence ("Vast bright reverb, candle-glow on blue ice") — under the progress bar. Data already exists in `SECTORS`.
- **Why it's fun:** ₡1M is an abstract wall an hour away; a *place* with colours and a perk is a destination. Players grind toward pictures, not numbers.
- **Effort:** S.
- **Plumbing:** **(a)** presentation of existing `SECTORS` data; no mechanics.
- **Cannibalises:** The progress-bar-only prestige sheet.

### 10. The Daily Candle: a streak that fits the fiction
- **What:** A candle on the home screen lights when you launch at least one expedition that day; a 7-day streak pays a consumable + 5 Lumen and the candle becomes a "vigil candle" (pure cosmetic prestige). Miss a day, candle goes out, no punishment messaging.
- **Why it's fun:** The game has no daily heartbeat, and its fiction is *made* of candles. A gentle, loss-free streak gives the idle loop a reason to be opened daily — the moment offline earnings matter most.
- **Effort:** M.
- **Plumbing:** **(b)** new small system registered behind existing state (`lastSeenEpochMs`, `flags`, toast infra already exist); deliberately *not* a core-loop change.
- **Cannibalises:** Nothing existing. Adds one small home-screen element — keep it quiet, per the pillar.

---

## 5. What NOT to spend on (fun-wise)

- **More systems.** Skills/perks/tech/callings/power-ups/consumables/ships/claims/prestige is already a lot of depth for the surface. Every item above feeds existing systems rather than adding new ones (the Daily Candle is the only new system, and it's a metronome, not a mechanic).
- **More currencies or a second tap verb.** The drill is enough; make it sing (item 2) before adding anything beside it.
- **Longer expeditions for "value".** 60s is right. The problem was never length — it's that 12 of those seconds are empty (item 5).

*End of review. No code was modified; this file is the only artefact produced.*
