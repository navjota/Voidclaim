# BUILD LOG — Voidclaim Tycoon v17 (improved version)

Build commissioned by Nav, 21 Dec 2026 ("proceed with all of it" — the full
FUN-REVIEW-2026-12-21.md + UI-GAMEY-SPEC.md + CANNIBALISE-PLAN.md package).
Scope: the GitHub project only. The live Muse space (`voidclaim-tycoon-2`)
is not touched. Nothing is pushed to GitHub; all repo changes are local
commits.

**Where things live**
- Buildable source (working copy): `~/workspace/voidclaim-standalone/src`
- Built outputs: `~/workspace/voidclaim-standalone/dist` and `…/pages`
  (regenerate pages with `verify/make-pages.cjs` after each build)
- Repo copy of the improved source: `game-v17/` in this repo (the
  CANNIBALISE-PLAN.md did not name a folder for the improved source, so a
  new `game-v17/` sits beside the archived v16 export in `game/`, which
  stays untouched as the v16 reference)
- Verification harness: `game-v17/verify/verify.cjs` (Playwright, sandbox
  Chromium, 390×844, file://) — fresh-save, persistence, and v16-migration
  scenarios. Migration fixtures: `hidden_files/mustfix-baseline-save.json`
  (rich mid-game v16 save) and `game-v17/verify/fixture-v16-fresh.json`
  (genuine fresh v16 standalone save).

**Baseline (pre-build, v16):** harness 8/8 PASS on `dist`, 4/4 on `pages`.

---

## Phase 1 — Foundation (CANNIBALISE-PLAN order steps 1–2; UI-GAMEY-SPEC §D.1)

### Save-migration registry
- New `client/src/game/migrations.ts`: `MIGRATIONS` registry
  (`1`: additive fill → v2; `2`: additive fill → v3) + `migrateState(raw)`
  running migrations stepwise to `CURRENT_SAVE_VERSION`, never throwing;
  missing/unreadable version is treated as the oldest supported version.
- Save version bumped 2 → 3 (`CURRENT_SAVE_VERSION` in `game/data.ts`;
  `freshState()` stamps 3). The v2→v3 migration deep-fills missing
  top-level fields from `freshState()` defaults without overwriting
  existing fields. One documented exception: a missing `lastSeenEpochMs`
  is filled with `Date.now()` rather than the fresh default `0` — filling
  `0` manufactured a bogus ~₡15k offline grant in testing.
- Wired into both load paths so both backends share it: `sanitizeState`
  (`game/logic.ts`) migrates before clamping and stamps v3; the standalone
  `api.ts` `get_state` migrates the parsed primary and the backup state
  before `clampState`. Migrated saves persist as v3 on first load via the
  existing grant-once restamp.

### Tick split (the 5 Hz rebuild cascade)
- The 200 ms interval now serves only as the expedition clock. Idle
  accrual mutates the GameSession working state in place; React snapshots
  flush at most ~1×/second, or immediately on any player interaction.
  No per-tick deep clone (the only remaining deep clone is the save
  persistence snapshot inside `saveNow`, as before). `setExp` is gone
  from App: the session publishes an expedition slice and the memoised
  `components/ExpeditionChrome.tsx` leaf (`React.memo` +
  `useSyncExternalStore`) is its only consumer, so per-tick progress
  re-renders only that leaf. Idle maths, offline handling, the 15 s
  autosave heartbeat and SX-06 save-ordering semantics are unchanged.

### App.tsx split + GameSession extraction
- `App.tsx`: 2,901 → 1,750 lines (thin shell: state projection, session,
  sheet routing).
- New `game/session.ts`: `GameSession` class owning the working state,
  the live expedition, and an explicit phase-machine transition table
  (`idle/flight/mine/event/report`; illegal transitions are logged
  no-ops; resume re-enters at the marked state).
- New `hooks/useSavePipeline.ts`: the save machinery (dirty flag,
  seq/generation guards, retry, damage/recovery) moved as one intact
  block. New `hooks/useEngineSync.ts`: engine/audio lifecycle and
  scene-state sync.
- Sheets extracted to `sheets/` (Rigs, Skills, Tech, Prestige, Settings,
  Help); shared components to `components/` (EventCard, Row, BuyBtn,
  HomeLoadoutStrip, Toasts, cards, vignettes, ExpeditionChrome).
- Verbatim check: scripted literal diff of the original `App.tsx`
  against all new files — zero missing string literals; How-to-Play and
  vignette text unchanged. `logic.ts` changed only for migration wiring;
  `content.ts`, `engine.ts`, `audio.ts`, `fallback2d.ts` untouched.

### Verification (coordinator re-run after the phase)
- `bun install && bun run build`: succeeds. `bun run typecheck`: only
  the one pre-existing error (`logic.ts` unused `CONSUMABLE_IDS`).
- Harness, `dist`, fresh + migrate (mustfix fixture): **8/8 PASS** —
  fresh save created at version 3; v16 fixture loads and migrates to
  version 3 with credits preserved (₡1,636 → ₡1,638; the +₡2 is ~2 s of
  live idle accrual at the fixture's rig rate).
- Harness, `dist`, migrate with the fresh v16 fixture: **4/4 PASS**.
- Harness, `pages`, fresh: **4/4 PASS**.
- Full expedition spot-check (worker's playwright script, fresh save):
  contract → launch → mining phase → 2 events → haul report (+₡446),
  credits 100 → 546, zero page errors.

### Noted, not done in this phase
- Sheets still receive the whole `game` object as a prop (original prop
  shapes preserved for a behaviour-identical extraction); §D.3
  slice-props for sheets remain available as future work.
- The DRILL combo label in App reads the expedition ref at render time,
  so it refreshes at flush cadence (≤1 s); per-tick combo display is
  Phase 3's combo-meter work (UI-GAMEY-SPEC C6 / FUN-REVIEW item 2).

---

## Phase 2 — Fun improvements (FUN-REVIEW-2026-12-21 §4, items 1–10)

Save version bumped 3 → 4 with `MIGRATIONS[3]` (additive fill:
`rigNames`, `veinPityRuns`, `seededGambleUsed`, `dailyCandle`);
`sanitizeState` shape-checks the new fields; the standalone backend's
seen-event clamp widened 1–14 → 1–21 for the new events.

1. **Events (+7 rows, ids 15–21, pure data):** Deb intro at claim 1
   ("Deb, Introduced"), Greg follow-up "Greg Remembers" gated on
   `seenEvents` via a new optional `requiresSeen` field on `GameEvent`
   (the launch + resume event pools both honour it), and five
   BEEP-3/Guild claim-1/2 events (Loose Candle, Tiny Audit, Drifting
   Hymnal, Stamp Relay, Pebble's Scoop). Every event keeps a safe
   option; actor/SFX routing in App is now speaker-based so the new
   Deb/Greg rows get their scene actors and cues.
2. **DRILL combo visibility:** new memoised `DrillButton` leaf
   (subscribes to the session expedition slice, which now also carries
   `combo`/`taps`/`seed`) — an SVG heat ring around the button fills
   ×1→×2 and drains with the 1.2 s decay, the button gradient shifts
   colour by tier (brass → amber → orange → pink), and the floater
   fires on tier-up (×1.5/×2.0) instead of every 9 taps. Combo maths
   untouched; no timer-driven setState in App.
3. **Seeded first gamble + dice:** the first non-safe choice of a save
   (`stats.events === 0`, once, persisted as `seededGambleUsed`)
   always succeeds, invisibly. Every event resolution shows a dice
   readout in the result pause — "⚄ Mining Lv 1 · 45% · rolled ✓" —
   naming skill, level and chance (safe choices read "no roll needed").
4. **nextGoalText fix:** with 0 rigs, "buy your first rig" now ranks
   above "charter next claim" (affordable and to-go variants); coach
   and Next Goal agree at the graduation moment.
5. **Catch the glint:** 4 tappable ore motes drift across the scene
   during flight (DOM overlay buttons in the memoised
   ExpeditionChrome leaf — chosen over engine motes so the exact same
   tap targets work over WebGL *and* the 2D fallback with zero engine
   work); each tap banks +1% via the existing `tapBonus` accumulator
   and floater system (cap = the existing tap cap; settlement maths
   untouched). Run-1 flight coach caption: "Tap the glints — Pebble's
   scoop is open."
6. **Rich vein theatre:** "Something's glinting…" toast at mine start
   on rich-vein runs; on completion a pink-gold double burst plus the
   `bell` cue as the choir swell (no dedicated choir cue exists in the
   audio vocabulary — bell is the closest existing cue). Pity counter
   `veinPityRuns`: reset on a vein, +1 per vein-less run, at 6 the
   next run is guaranteed a vein.
7. **First-rig christening + rig names:** the haul report's rig button
   buys directly when affordable (sheet only when not). Every rig
   purchase assigns a name from the `RIG_NAMES` chapel-cute list,
   stored per rig in `rigNames`, displayed composed as
   "Pebble Pup No. 1 — 'Marmalade'" in the Rigs sheet, and plays a
   candle-lighting christening beat (overlay + candle/bell cues; the
   rig appears in the home scene via the existing engine rig sync).
   Prestige clears `rigNames` with the rigs.
8. **Offline return rig log:** the offline modal now shows 2–3
   generated log lines (flavour templates + real numbers, christened
   rig names — e.g. a platinum-fleck line worth 12% of the grant);
   the existing 1-in-5 consumable roll at return occasionally adds a
   consumable with its own flavour line. Offline maths untouched.
9. **Prestige next-sector preview:** a "Next sector" card in the
   Prestige sheet (both gated and full views) — gradient art strip
   from the sector palette pair (`SECTOR_ART`), the sector's ore-luck
   line and one evocative sentence, all from the existing `SECTORS`
   data. Presentation only.
10. **Daily Candle:** launching an expedition lights today's candle
    (Australia/Sydney calendar day). A small quiet element sits at the
    scene's bottom-right: lit + flickering when lit today, dim when
    not, with the streak count; at a 7-day streak it pays +1 Choir
    Candle and +5 Lumen and becomes a rose "vigil candle" (cosmetic).
    A missed day just resets the streak — no punishment copy.

### Verification (Phase 2)
- `bun run build`: succeeds. `bun run typecheck`: only the one
  pre-existing `logic.ts` unused-`CONSUMABLE_IDS` error.
- Harness, `dist`, fresh + migrate (mustfix fixture): **8/8 PASS** —
  fresh save created at version 4; v16 fixture chains v2→v3→v4 with
  credits preserved (₡1,636 → ₡1,638, live idle accrual as before).
- Harness, `dist`, migrate with the fresh v16 fixture: **4/4 PASS**
  (v2→v4 chain, credits ₡100 preserved).
- Harness, `pages`, fresh: **4/4 PASS**.
- Scripted playtest (fresh save, 2D fallback, 390×844): **16/16 PASS**
  — Daily Candle element present; 4 glint motes in flight, tap banks
  and consumes one; run-1 glint coach caption; combo ring SVG inside
  DRILL; combo reaches ×2.0; first event dice reads "Mining Lv 1 ·
  45% · rolled ✓" (seeded gamble); haul report reached; direct-buy
  from the report bought Mk1 (₡ credits deducted, `rigNames.mk1`
  stored, save version 4, candle streak 1); rig name "Pebble Pup
  No. 1 — 'Marmalade'" visible in the Rigs sheet; seeded
  post-tutorial save shows "Next: buy your first rig — you can
  afford it." over the claim line; zero page errors.

### Deferrals (Phase 2)
- None. Item 5 uses DOM overlay motes instead of engine motes (reason
  recorded in the item text above); item 6's choir swell uses the
  existing `bell` cue (no choir cue exists).

---

## Phase 3 — Gamey UI (UI-GAMEY-SPEC §B substrate + §C items)

Save version bumped 4 → 5 with `MIGRATIONS[4]` (additive:
`settings.gameyJuice`, default "full", also defaulted inside
`sanitizeState`'s settings merge). Bundle: +0 dependencies; new
modules are `game/bus.ts`, `game/flags.ts`, `game/presets.ts`,
`ui/directors.ts`, `ui/elements.tsx`, `ui/sequence.ts`,
`ui/ui-system.ts`, `components/FloaterLayer.tsx`.

### §B substrate — built
- **Event bus (§B.5):** typed `bus.publish` / `subscribe` in
  `game/bus.ts` with the §B.5 event vocabulary (plus `claim.chartered`,
  `tech.lit`, `glint.caught`, `drill.comboTier`, `offline.collected`).
  `AudioDirector` and `JuiceDirector` (`ui/directors.ts`) are the only
  subscribers; their mapping tables are the cue/effect registries.
  Migrated call sites: launch, drill tap (throttled, as before),
  combo tier-up, glint, event presented/resolved (incl. Greg/Deb/stamp
  character cues), haul + credits.gained, rig/ship/claim/tech buys,
  level-ups, prestige, offline collect, and every GameyButton press.
  Remaining direct `sfx()` calls are cues outside the bus vocabulary
  (powerUp, cantAfford, sheet, uiTap in settings, vignette cues) —
  they were single calls, not clusters.
- **Effect-preset registry (§B.7):** `game/presets.ts` — the six spec
  rows (`haulBurst` 44/#FFB347, rich variant 70/#FF4FD8, `eventGood`
  36, `eventBad` 14, `rigBought` 40, `techLit` 56, `prestige` 90 +
  trauma) plus `claimBurst`, `drillSpark` (≤6), `comboRing`, `glint`,
  `levelUp`. The engine stamps rows into its existing 700-particle
  pool via `EngineApi.spawnPreset`; the 2D fallback reads the same
  rows through the same verb.
- **Feature flags (§B.6):** `game/flags.ts` build flags +
  `settings.gameyJuice` ("full"|"calm"|"off", player control in
  Settings) + `?gamey=` URL override. Flags gate the JuiceDirector and
  systems, never call sites.
- **ECS-in-engine (§B.3):** the preset layer runs over the existing
  particle pool; the animate loop's systems are now named functions —
  `PaletteLerpSystem`, `ParticleIntegrateSystem`,
  `EffectLifetimeSystem` (expires the combo-ring effect entity) —
  alongside the existing inline Bob/Beacon/ActorSlide/Camera work.
  DOM elements stay OOP components (§B.2). The two §A.2.9 per-frame
  allocations are fixed: the laser target is a scratch `Vector3`
  reused per frame, and the palette lerp mixes through scratch
  `THREE.Color`s (`mixInto`) instead of allocating per mix per frame.
- **UI state machine (§B.4) — landed for sheet/event/report
  precedence:** `ui/ui-system.ts` holds the full state set and the
  transition table as data; App routes sheet open/close/replace,
  event presentation (interrupt: an open sheet is closed and does not
  reopen), event resolution, expedition end (report beats sheet) and
  report close through `dispatch()`. Illegal transitions are logged
  no-ops. **Deferred (with reason):** Contract and Vignette are not
  machine states — they are boot/queue overlays whose precedence is
  already total in render order (contract gates boot; vignette
  renders above the offline report, which is the §B.4 queue rule),
  and folding them in meant re-plumbing the boot path for no
  behavioural gain. Popover (currency explainer) likewise stays a
  local overlay: it is non-modal and changes no base state, exactly
  as the spec's own table describes it.

### §C items
- **C1 tactile buttons — built.** `GameyButton`/`BuyButton`/
  `DrillButton`/`HoldButton` over the `.gamey-btn` Interactable base
  (press dip 0.97 + 1 px, hit-flash `::after`, disabled settle,
  `ui.press` published per press). Migrated: nav tabs, the whole CTA
  row (claim chips, power-ups, Launch with the 120 ms spool class,
  Abort, report buttons), contract + offline collect buttons, sheet
  close, all `BuyBtn`s, and Prestige's hold-to-confirm now uses
  `HoldButton` (its ad-hoc timer is gone). Secondary in-sheet buttons
  (perk choices, settings toggles) keep their existing styling —
  they are toggles/choices, not press-to-actuate buttons; noted as a
  partial migration inside sheets.
- **C2 AnimatedCounter — built.** rAF tween through a ref, `React.memo`,
  pop on large gains; used for HUD credits, haul + offline report
  totals (count-up from 0), and rig counts in the Rigs sheet.
- **C3 anchored juice — built.** `worldToScreen()` added to
  `EngineApi` AND `fallback2d` (scratch-vector projection in WebGL; a
  fixed layout map in 2D). `FloaterLayer` is a fixed pool of 8 DOM
  nodes animated via the Web Animations API — zero React state. The
  state-driven floater list is deleted. Anchors: ship / laserImpact /
  rig:i / hud, resolved by App's floater host for the directors.
- **C4 hit-flash + trauma shake — built.** DOM hit-flash lives on the
  Interactable base class. The engine's ad-hoc additive shake is
  replaced by the trauma model inside the camera path (offset =
  trauma² × max, decay 1.6/s), fed from preset rows (`prestige`,
  `haulBurstRich`) — never at call sites; soft fails get the cold
  violet `eventBad` burst and no shake. Reduced motion forces trauma
  to rest.
- **C5 diegetic panels — built.** Panel animate-in variants: sheets
  keep `sheet-in`, the EventCard enters as a dealt card (`.panel-card`:
  rise + 2° settle) with the speaker's signature colour as its arch
  border glow, and haul reports stamp in (`.report-stamp` "APPROVED",
  stamp-in keyframes next to the total).
- **C6 drill & expedition juice — built.** Combo meter as a memoised
  leaf inside ExpeditionChrome (arch bar, tier colours, candle-head
  readout via the slice — no App state); `drillSpark`/`comboRing`
  presets spawned by the JuiceDirector on `drill.tap` (throttled
  every 3rd tap) and combo-tier crossings; the ring is ONE reused
  LineLoop (1 transient draw call, 0 triangles); Launch press spools
  (120 ms compress class) before the phase flips.
- **C7 sound-reactive — built.** AnalyserNodes inline on the music
  bus and the master bus; `AudioApi.getLevel()` returns smoothed RMS
  computed on read from a pre-allocated buffer. One rAF loop in App,
  throttled to ~15 Hz, writes a single `--pulse` var consumed by
  `.candle-glow`. The loop does not start when muted, battery saver,
  reduced motion, or juice off. (Greg's DOM-bust snore sync from the
  spec's M-variant is not built — his bust reaction is CSS-driven via
  C8; the analyser path itself is complete.)
- **C8 character reaction juice — built.** EventCard carries
  `data-reaction` (`present`/`delighted`/`dizzy`/`sleepy`) +
  `data-speaker`; busts (art for Greg/Deb, signature glyph for
  BEEP-3/Guild) animate via one CSS keyframe set per reaction in
  theme.css. App sets the reaction on presentation (Greg: sleepy) and
  resolution (success: delighted; soft fail: dizzy, Greg: sleepy).
- **C9 ceremonies — partial, as spec'd last.** The `Sequence` helper
  (timed steps as data, `play`/`skip`/`dispose`) is built and the
  prestige ceremony runs on it: `prestige.done` (preset burst +
  trauma + cue via the directors) then the shard floater at +650 ms,
  skippable by tapping anywhere (root pointer-down skips). Level-ups
  publish `skill.levelUp` (cue + preset via directors; toast stays in
  App). **Deferred (with reason):** the full engine-side choreography
  (shard-disc orbit, petal-by-petal tracery fill, Deb flyby) — the
  engine has no disc/flyby entities today and building them for one
  ceremony would break the +0 sustained draw-call budget this phase
  held; the palette lerp + preset burst + vignette already carry the
  moment. Reduced-motion collapse is inherited from the preset layer.
- **C10 sheet content juice — built.** Composition of C1–C3 inside
  sheets: BuyButton affordability-edge one-shot pulse (edge detection
  in BuyBtn), tech inspect card fill sweep when a node is lit
  (`.tech-node-lit`), Skills XP bars animate width with the candle dot
  at the head, rig counts tick via AnimatedCounter, rig buys float
  the rig's name from the ship anchor via `rig.bought`.

### Verification (Phase 3)
- `bun run build`: succeeds. `bun run typecheck`: only the one
  pre-existing `logic.ts` unused-`CONSUMABLE_IDS` error.
- Harness, `dist`, fresh + migrate (mustfix fixture): **8/8 PASS**
  (fresh save at version 5; v16 fixture chains v2→v3→v4→v5, credits
  preserved ₡1,636 → ₡1,638). `dist` migrate with the fresh v16
  fixture: **4/4 PASS**. `pages` fresh: **4/4 PASS**.
- **probe() draw calls (390×844, WebGL, fresh save):** Phase-2 build
  idle-home **59 calls / 11,074 tris**, flight **48 / 8,014** →
  Phase-3 build idle-home **59 / 11,074**, flight **48 / 8,014** —
  delta **+0 calls, +0 triangles** in both probes (the combo ring's
  +1 transient call appears only for ~0.7 s on a tier crossing).
  Note: probe() itself was made honest this phase — with the composer
  it previously only ever saw the final fullscreen pass (1 call);
  the engine now sets `info.autoReset = false` and resets once per
  frame, and the Phase-2 baseline above was measured with the same
  probe fix applied to a scratch copy of the Phase-2 commit, so the
  comparison is like-for-like. A `window.__vcProbe` QA hook exposes
  `probe()` to the harness.
- Scripted pass (2D fallback, 390×844): **16/16 PASS** — contract,
  nav tabs, launch CTA and sheet buy buttons carry the gamey base;
  combo meter visible in mine; event card shows `data-reaction`
  present → delighted with the dealt-card variant; dice readout
  intact; expedition completes; report stamp lands; the anchored
  +₡ floater spawns in the pool; direct rig buy works; save is
  version 5 with `gameyJuice: "full"`; `?gamey=off` loads with zero
  errors; zero page errors throughout.

### Deferrals (Phase 3)
- §B.4 machine: Contract/Vignette/Popover states (reason above).
- C1: secondary in-sheet toggle/choice buttons not migrated to
  GameyButton (reason in the C1 entry).
- C7: Greg bust snore-sync micro-animation (analyser path built).
- C9: engine-side prestige choreography beyond the Sequence-driven
  bus ceremony (reason in the C9 entry).

---

## Tuning patch — DRILL combo (2026-12-21 11:52 AEDT)

Source: Nav playtest feedback, 21 Dec 2026 — "more engaging to reward
repeated taps and higher drilling speeds especially earlier on in the
game. The boost stopping at 2x is a little annoying."

Scope: local only (standalone src + repo `game-v17/` sync). Live Muse
space untouched; nothing pushed to GitHub.

### What changed (new shared module `game/combo.ts`)
- **Ceiling ×2 → ×5**, in visible tiers ×1 → ×1.5 → ×2 → ×3 → ×4 → ×5.
  Tier-up juice events now fire at every tier (was ×1.5/×2.0 only).
- **Banded per-tap ramp** (was a flat +0.12/tap): +0.16 below ×1.5,
  +0.12 to ×2, +0.09 to ×3, +0.07 to ×4, +0.055 to ×5. Early game pays
  off fast (×1.5 in ~4 taps, ×2 in ~8); the top takes sustained effort
  (~52 taps to ×5, script-verified).
- **Decay**: grace 1200 ms → 1500 ms; flat −0.8/s drain replaced with
  exponential decay on the excess (rate 0.5/s, excess halves ~every
  1.4 s). Brief pauses barely dent low tiers; ×5 bleeds fastest in
  absolute terms, so the top tier is not free to park on.
- **UI**: DrillButton heat ring now sweeps the full ×1→×5 range with
  tick marks at each tier boundary and a 6-step tier colour ramp
  (was capped at the ×1.9 colour); ExpeditionChrome combo bar uses
  the same fraction/colours. Engine drill glow/shake rescales across
  the whole range (was saturated by ×1.4); drill audio pitch follows
  the combo again via a compressed map (×5 combo → ×2.4 pitch; was
  clamped at ×2).

### Balance
No progression gating added, and none needed: the combo only sets the
RATE at which `tapBonus` accrues — the total tap contribution to a
haul remains hard-capped by `Derived.tapCap` (+25%, +40% with the
existing Wide Drill pick) inside `resolveHaul`. The frozen sim
(`spec/A-economy-sim.py`, re-run) already assumes a good tapper
reaches that cap: active/mixed profiles still mark first rig at
0.8 min and claim 2 at 2.5 min, unchanged. The patch makes the
already-assumed good-tap outcome easier to hit; it cannot exceed it.

### Save compatibility / performance
No save-version bump (still v5): combo is a session float, no new
persisted fields, no migration step required. No new per-frame
allocations (tier ticks are static module data; decay uses Math.exp
on the 200 ms tick, not the render loop); no draw-call changes.

### Verification (headless Chromium, 390×844)
- Standard harness: dist 8/8 PASS, pages 8/8 PASS — fresh save at v5,
  v16 fixture migrates with credits preserved, zero console errors.
- Combo script-test (dist): 7/7 PASS — mine phase reached; combo
  past ×2 (×2 at tap 8–9), ×5.00 cap at 51–52 taps; hands-off decay
  ×5.00 → ×2.10 observed (grace + exponential curve), not wiped to
  ×1; zero console/page errors.
- Typecheck: only the pre-existing `logic.ts` CONSUMABLE_IDS TS6133
  warning, unchanged from the v17 build.

## Tuning patch — expedition departure (2026-12-21 12:49 AEDT)

Nav playtest feedback, 21 Dec 2026: when an expedition starts, the
"Pebble is on her way…" part feels a little slow.

### What caused the slowness
The flight (departure) phase had no timer of its own: it ran until the
expedition clock reached a flat 20% of total duration
(`frac >= 0.2` in the App tick). On the 60 s starter ship that is
**12.0 s** of travel before the DRILL button appears; even the fastest
late-game build (18 s minimum duration) spent 3.6 s. The launch spool
(140 ms) and the engine's flight visuals are not gated on anything —
the fraction was the whole drag. Note the lead-in and the expedition
timer are the same mechanism (one elapsed/duration clock drives
flight, events at 0.4/0.72, and completion), so the fix moves the
flight/mine split *inside* the run: total duration, event timing and
haul maths are untouched, the mine phase simply starts earlier.

### Change
- `game/logic.ts`: new `FLIGHT_MAX_SECONDS = 5` and
  `flightEndFrac(duration) = min(0.2, 5 / duration)`. Flight now ends
  at the historic 20% share OR ~5 s, whichever comes first. Starter
  ship: 12.0 s → 5.0 s (−58%); 45 s ship: 9.0 s → 5.0 s; minimum
  18 s runs keep their 20% (3.6 s), so the send-off never vanishes.
- `App.tsx`: the flight → mine gate uses `flightEndFrac(e.duration)`
  (one line).
- `components/ExpeditionChrome.tsx`: glint-mote spawn delay spread
  tightened 0–1.6 s → 0–0.8 s, so all four "Catch the glint" motes
  are up almost immediately in the shorter flight (they loop for the
  whole phase; each still banks +1% under the same tap cap).

### Save compatibility / performance
No save-version bump (still v5): no new persisted fields; a save
resumed mid-flight just arrives on the first tick if it was already
past the new gate. No draw-call changes, no new per-frame allocations
(one division on the 200 ms tick).

### Verification (headless Chromium, 390×844)
- Standard harness on the final builds: dist 8/8 PASS, pages 8/8
  PASS — fresh save at v5, v16 fixture migrates with credits
  preserved, zero console errors.
- Flight timing probe (virtual clock, progress-bar fraction read at
  the moment the DRILL button appears, starter ship 60 s): before
  build arrives at 20.26% of the run (the old 0.2 gate); patched
  build arrives at 8.68% (the new 5 s gate, 8.33% + step
  granularity). Game-time lead-in 12.0 s → 5.0 s.
- Wall-clock script-test in the same sandbox (noisy, shared CPU):
  before build 13.69 s; patched build 6.4–8.5 s across six runs.
  Behaviour checks PASS throughout: send-off text shown, still
  flying at ~2 s, 4 glint motes present during flight, mine phase
  reached, zero console/page errors.
- Typecheck: only the pre-existing `logic.ts` CONSUMABLE_IDS TS6133
  warning, unchanged.

### Pages push — departure speed-up live (2026-12-21 12:55 AEDT)

Nav approved the push. The tuned pages build was copied into `docs/`
and pushed via the GitHub connector snapshot push: commit `7ee9e4e`
("Update GitHub Pages to Pebble departure speed-up build (flight
capped at 5s, docs/)") — `docs/index.html`, `docs/manifest.webmanifest`,
`docs/assets/index-f97zevfe.js`, `docs/assets/index-rjedqcyp.css`,
`docs/icons/icon.svg`. The stale combo-tuned asset
`docs/assets/index-w2hsz3aq.js` was deleted individually (commit
`68970d3`). Verified live after redeploy: https://navjota.github.io/Voidclaim/
loads, the remote `docs/index.html` references `index-f97zevfe.js`,
the new JS asset serves HTTP 200, and the old `index-w2hsz3aq.js`
returns 404.

### Hotfix — button hitbox offset (2026-12-21 13:09 AEDT)

Nav, playtesting the departure speed-up build live on Pages:
"drill button stopped working", then the key detail — "the buttons
are higher than the hitbox so I have to tap below the button."

#### Root cause

Not the DRILL logic and not the flight gate. The standalone shell
(`client/src/base.css`, unchanged since the standalone port) stacked
three sizes that don't fit: the app root is `position: fixed;
inset: 0; overflow: auto`, its `.hatch-space-root` child was
`min-height: 100dvh` PLUS `padding-bottom: max(--bottom-padding,
safe-area-inset-bottom)`, and the app column inside was `h-dvh`.
On any device with a non-zero bottom safe-area inset (iPhone home
indicator: 34 px), the shell's content was 100dvh + 34 px inside a
100dvh root — **scrollable by exactly 34 px** (measured in-harness
at 390×844 with a simulated 34 px inset: scrollHeight 878 vs
clientHeight 844; setting scrollTop=34 shifts the whole app up
34 px). Once the shell sits scrolled — a stray drag, rubber-banding,
or iOS scroll anchoring — the painted buttons sit ~34 px above
their hit areas and taps only land when aimed below the button,
for every button in the game. DRILL is just the button Nav taps
most, and the shorter 5 s flight put him on it sooner and more
often, which is why it surfaced right after the Pebble patch.

Ruled out with evidence: the DRILL handler and phase gate
(an instrumented probe counted 10/10 pointerdowns and 10/10
clicks delivered at the button's centre; elementFromPoint over
the button's full height returns the button; no ancestor
transforms; floaters/toasts are pointer-events-none or confined
to the scene). Earlier probe "misses" were the run's first event
(0.4 fraction) opening mid-sequence plus combo decay — the game
working as designed.

#### Fix (local commit `0f59b92`)

- `base.css`: root `overflow: auto` → `hidden` (the shell must
  never scroll; sheets keep their own `overflow-y-auto`);
  `.hatch-space-root` `min-height: 100dvh` → `height: 100%`, so
  the safe-area padding insets the app area (border-box) instead
  of adding scrollable overflow below it.
- `App.tsx`: app column `h-dvh` → `h-full`; the three
  loading/error mains `min-h-dvh` → `min-h-full`.
- No game-logic changes; save stays v5.

#### Verification (headless Chromium, 390×844)

- Scroll probe, simulated 34 px inset: scrollable overflow
  34 px → **0**; scrollTop locked at 0; app height 810 px
  (844 − 34, sitting above the inset) instead of 844 + overflow.
- Standard harness on the rebuilt builds: dist 8/8 PASS,
  pages 8/8 PASS — fresh save at v5, v16 fixture migrates with
  credits preserved, zero console errors.
- Upgrade-path resume probes on the fixed pages build:
  mid-mine save resumes and banks 4/4 drill taps (marker taps
  7 → 11); an old-build-style mid-flight save (stage "flight",
  11 s into a 60 s run — already past the new 5 s gate) arrives
  on the first tick and banks 4/4 taps, then presents its
  scheduled 0.4-fraction event normally. Zero console errors.
- Typecheck: only the pre-existing `logic.ts` CONSUMABLE_IDS
  TS6133 warning.

### Pages push — hitbox fix live (2026-12-21 13:56 AEDT)

Nav approved shipping in the same request ("patch a fix asap").
The fixed pages build was copied into `docs/` and pushed via the
GitHub connector snapshot push: commit `a4e0369` ("Update GitHub
Pages to hitbox-fix build…") — `docs/index.html`,
`docs/manifest.webmanifest`, `docs/assets/index-z3w83yxc.js`,
`docs/assets/index-b64pctgr.css`, `docs/icons/icon.svg`. The
stale Pebble-build assets were deleted individually:
`docs/assets/index-f97zevfe.js` (commit `8084f53`) and
`docs/assets/index-rjedqcyp.css` (commit `2769370`). Verified
live after redeploy + CDN propagation:
https://navjota.github.io/Voidclaim/ references
`index-z3w83yxc.js` + `index-b64pctgr.css` (both HTTP 200) and
both old assets return 404. Local bookkeeping commits: source fix
`0f59b92`, hotfix log `3024c71`.

## Feature patch — Resonance Amplifier / overdrive ×25 (2026-12-21 14:23 AEDT)

Nav playtest feedback, 21 Dec 2026: "midgame is a bit slower and
could handle an increase to the tap boost to maybe 25x. But it
should be unlockable."

Scope: local only (standalone src + repo `game-v17/` sync). Live
Muse space untouched; nothing pushed to GitHub.

### The unlock

- **New tech node `combo4` — "Resonance Amplifier"** (combo pane,
  standard combo pricing **10✦ / ₡8,000**), gated on **Tier 2 in
  both Voidglass and Ships** (`COMBO_NEEDS.combo4`) — the two
  tap-drill branches (Prism Drill / Comet Trim). Total Lumen
  investment to reach it is 44✦ (17✦ per branch + the node), at
  ~1–4✦ per expedition a genuine midgame project: far past Nav's
  ₡1,636 early save, well short of Titanium Reach (₡45k) or a T4
  pane (36✦/₡60k). Effect is a new Fx bucket, `overdrive: 1`;
  `derive()` surfaces `Derived.overdrive` + `Derived.comboCeiling`.
- The standalone `api.ts` SX-07 mirror allowlist gained `"combo4"`
  (caught by the behaviour probe: without it the server clamp
  silently stripped the node from seeded saves).

### Combo extension (`game/combo.ts`)

- Ceiling ×5 → **×25 while owned** (`COMBO_MAX_OVERDRIVE`); tier
  juice events extended ×8 / ×12 / ×16 / ×20 / ×25.
- Ramp above ×5 (per-tap gain by band): +0.090 to ×8, +0.075 to
  ×12, +0.062 to ×16, +0.052 to ×20, +0.044 to ×25. Full ×1 → ×25
  ascent ≈ **396 taps** of sustained speed. Bands below ×5 are
  byte-identical to the tuning patch.
- Decay unchanged: the same exponential-on-excess curve (0.5/s)
  now simply has more excess to bleed — ×25 hands-off settles
  through ×6 in ~4.5 s of grace+decay. The expedition clock (and
  decay) still pause during events, as before.
- UI: DrillButton heat ring + ExpeditionChrome combo bar rescale
  to the active ceiling (static tick sets for both ceilings; the
  ×25 set adds ticks at the overdrive tiers); tier colours continue
  past the ×5 pale gold into the voidglass cyan family (×25 =
  white). Drill audio pitch stays clamped at its ×5 map — ×2.4
  pitch is already the top of the sane range. Engine drill glow
  stretches over the ×1→×25 span.

### Why ×25 is real throughput (and how it stays bounded)

Today the combo only changes how FAST tapBonus reaches
`Derived.tapCap`; the cap itself never moves. With the node owned,
the effective cap grows with live combo: **+5 points per combo
point past ×5** (`overdriveCapBonus`), so at ×25 the cap is
**1.25** (base) / **1.40** (max tapCap fx) instead of 0.25 / 0.40.
`App.drillTap` accrues against the live cap; the run tracks
`Expedition.tapCapPeak` (persisted in the SX-05 marker as the new
optional `tapCapPeak` field; pre-patch markers fall back to their
banked tapBonus) and `resolveHaul` settles against the peak — bonus
banked at high combo is never stripped by later decay.

Bounds: (1) the bonus exists only while the combo is held —
decay bleeds it, events freeze but don't feed it; (2) it touches
only the tap slice of a haul — event/pool multipliers, rig income,
idle and offline earnings are all computed exactly as before;
(3) the absolute ceiling is the ×25 combo itself. Idle/offline
income is untouched by construction (tapBonus is active-tap only).

### Sim — before / after

Frozen economy sim (`spec/A-economy-sim.py`, re-run): **identical
marks** before/after (active prestige 65.8 min, mixed 191.5, idle
387.0, idle_offline 1575.0) — it models neither tech nor combo;
its baked "avg incl events/tap" expedition values are what
overdrive now exceeds for active players, quantified below.

Tap-throughput sim (replicates `App.drillTap` accrual against the
real `game/combo.ts`; midgame profile: Titanium Reach base ₡2,600,
yield×price ≈ 2.2, events +15%, 55 s ship, 70 s cycle; continuous
tapping through the mine clock — generous, real play lands a bit
lower). "vs today" = haul tap factor vs a same-build cap-tapper.

| taps/s | peak combo | tap factor (cap 0.25) | vs today | tap factor (cap 0.40) | vs today |
|---|---|---|---|---|---|
| today, any ≥4 | ×5.0 | 1.25 | 1.00× | 1.40 | 1.00× |
| 4 | ×15.9 | 1.80 | **1.44×** | 1.95 | 1.39× |
| 6 | ×21.0 | 2.05 | **1.64×** | 2.20 | 1.57× |
| 8 | ×25.0 | 2.25 | **1.80×** | 2.40 | 1.71× |
| 10 | ×25.0 | 2.25 | **1.80×** | 2.40 | 1.71× |

In credits (cap 0.25 profile): ₡8,223 → ₡11,812 (4 tps) /
₡13,488 (6 tps) / ₡14,801 (8+ tps) per expedition; active income
₡7,048 → ₡10,125 / ₡11,561 / ₡12,686 per minute. Even in the
absurd bound where expeditions were 100% of income and the player
never dropped below ×25, prestige would arrive at most 1.8×
sooner; realistic mixed play sees ~1.2–1.4× on the expedition
share only. That is the requested effect — active midgame play
clearly faster — with idle/offline/prestige structure intact.

### Save compatibility / performance

No save-version bump (still v5): the node lives in the existing
`tech.owned` string array; a v5 save without it derives
`overdrive: false` and every code path reduces to the pre-patch
values (verified headlessly, below). `tapCapPeak` is an optional
SX-05 marker field with a deterministic fallback. No new per-frame
allocations (tier lists/tick sets are static module data; the cap
maths is a few arithmetic ops per tap on the interaction path, not
the render loop); no draw-call changes.

### Verification (headless Chromium, 390×844)

- Standard harness on rebuilt builds: **dist 8/8 PASS, pages 8/8
  PASS** — fresh save at v5, v16 fixture migrates with credits
  preserved, zero console errors. Rich mid-game fixture
  (`hidden_files/mustfix-baseline-save.json`, ₡1,636) migrate
  scenario: 4/4 PASS, credits preserved.
- Behaviour probe (seeded v5 saves, 150 scripted DRILL taps):
  **8/8 PASS** — without the node: combo ×5.0, bonus +25% (cap
  +25%), identical to today. With the node: combo **×12.8**,
  bonus **+64%** with displayed cap **+64%** (0.25 + 7.8 × 0.05,
  exactly the design maths), save stays v5 with `combo4` in
  `tech.owned`, zero console errors.
- Purchase probe: **5/5 PASS** — with T2 in both gate branches the
  node lights for exactly 10✦/₡8,000 (60→50✦, ₡50,000→₡42,000);
  with only one branch at T2 the Light button stays disabled.
- Typecheck: only the pre-existing `logic.ts` CONSUMABLE_IDS
  TS6133 warning, unchanged.

### Pages push — Resonance Amplifier overdrive live (2026-12-21 14:30 AEDT)

Nav approved the push. The overdrive pages build was copied into
`docs/` and pushed via the GitHub connector snapshot push: commit
`626dd13` ("Update GitHub Pages to Resonance Amplifier overdrive
build (unlockable combo x25, docs/)") — `docs/index.html`,
`docs/manifest.webmanifest`, `docs/assets/index-x1a6jgh5.js`,
`docs/assets/index-b64pctgr.css`, `docs/icons/icon.svg`. The CSS
bundle is byte-identical to the hitbox-fix build (same
`index-b64pctgr.css` hash), so the only stale asset was the old JS:
`docs/assets/index-z3w83yxc.js` deleted individually (commit
`8e5c9e6`). Verified live after redeploy:
https://navjota.github.io/Voidclaim/ serves HTTP 200, the remote
`docs/index.html` at head `8e5c9e6` references
`index-x1a6jgh5.js` + `index-b64pctgr.css`, the new JS and CSS
assets serve HTTP 200 on the Pages domain, and the old
`index-z3w83yxc.js` returns 404. Local bookkeeping commits: source
patch `e21436e`, this log entry.

### Repo reconciliation — GitHub canonical (2026-12-21 14:33 AEDT)

The two unrelated histories (14 local commits vs 21 connector snapshot
commits, no common ancestor) are reconciled. Per RECONCILE-PLAN.md, a
branch `reconcile/github-canonical` was built in a throwaway clone:
GitHub `main` history with the full local state grafted on top as
additive commits only (126 files added, 0 modified, 0 deleted —
`game-v17/`, `game/` v16 archive, the 8 `assets/*.webp` binaries the
connector could never push, v17-era root docs, `ui-overhaul/`
screenshots). For this push the branch was refreshed onto the then-
current GitHub tip `8e5c9e6` (overdrive build) and to local `main`
@ `f5d10e8`, then pushed fast-forward over HTTPS using an approved
credential supplied at push time and never stored in the repo:
`8e5c9e6..1d5c1e1`.
Verified post-push: remote `main` tip is `1d5c1e1`; the `docs/`
subtree hash is unchanged at
`dde8f2d5a46ae9677892635f9dde50ee7e03257f`, so the live Pages build
did not change by one byte — https://navjota.github.io/Voidclaim/
still serves `index-x1a6jgh5.js` / `index-b64pctgr.css` with HTTP
200; all 8 WebP art assets are present on GitHub under `assets/`.
GitHub is now the single canonical copy of the repo. First run of
this push stopped on a system execution-risk flag against the
fetched repo content; Nav approved proceeding in plain words and
the second run completed.
