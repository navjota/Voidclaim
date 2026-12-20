# Voidclaim Tycoon v1 — Expert Code Review (Reconciled)

**Game:** Voidclaim Tycoon v1, live artifact slug `voidclaim-tycoon-2`
**Source reviewed:** `~/workspace/ts-spaces/voidclaim-tycoon-2/` — actual shipped code, not specs
(`App.tsx` 1,966 lines · `game/engine.ts` 774 · `game/audio.ts` 455 · `game/fallback2d.ts` 302 · `game/logic.ts` 278 · `game/data.ts` 341 · `game/content.ts` 219 · `server/src/actions.ts` 157)
**Team:** 4 read-only specialist reviewers + coordinator synthesis — Web Audio/DSP (Core Audio / Chrome Audio calibre), Graphics/WebGL (Reality Labs / Chrome GPU calibre), Performance/Runtime (V8 calibre), Architecture (staff-engineer calibre). Full individual reviews: `review/01-audio-review.md`, `review/02-graphics-review.md`, `review/03-runtime-review.md`, `review/04-architecture-review.md`.
**Rules followed:** review only — no game code was edited, nothing was patched.

> Line numbers below were re-verified by the coordinator against the shipped source. Individual reviews occasionally cite lines ±20 off (they were written against the same files in parallel); the coordinator's citations here are the grounded ones for the headline findings.

---

## Chronology of this review (Australia/Sydney, AEDT)

| Time (AEDT, Sun 20 Dec 2026) | Event |
|---|---|
| ~11:42 pm (approx., from the production handover) | Voidclaim Tycoon v1 shipped live as `voidclaim-tycoon-2` |
| 11:50–11:51 pm | Navjot's playtest verdict: *"The game plays well. The audio is clicking and slightly laggy. The graphics are nice but I don't think are optimised well enough."* — this review was commissioned on that verdict |
| 11:54:43 pm | Runtime review completed |
| 11:54:51 pm | Architecture review completed |
| 11:55:04 pm | Graphics review completed |
| 11:55:13 pm | Audio review completed |
| After 11:55 pm (exact time not recorded) | Coordinator reconciliation — this report |

Sequence note: the four reviews were produced in parallel and independently. Their convergence on one root cause (below) was not coordinated — each reviewer found it from their own files.

---

## Executive verdict

**The audio clicking and the under-optimised graphics are not two separate bugs. All four reviewers independently traced both symptoms to one structural defect: a React sync effect that re-runs 5 times per second and, on every run, issues rebuild-class commands to the graphics engine and the audio engine.**

Everything else in this report is real but secondary. The reviewers are unanimous that specialist tuning (audio envelopes, shader work, draw-call cuts) should not be attempted until this defect is fixed, because (a) it will keep producing clicks regardless, and (b) it makes all performance measurement meaningless — you would be measuring the rebuild, not the scene.

---

## ROOT CAUSE — the 5 Hz rebuild cascade (all 4 reviewers, P0)

### The sequence, as it runs in the shipped game (repeats every 200 ms, forever)

1. **Every 200 ms** — the main game tick fires: `setInterval(..., 200)` at `App.tsx:478`. Its mutation guard is `idleGain > 0 || dt > 0`; `dt` is always > 0, so the tick mutates **unconditionally**, even when nothing changed.
2. **Immediately** — `mutate()` (`App.tsx:125`) deep-clones the whole state: `JSON.parse(JSON.stringify(prev))`. The clone itself is cheap (measured: ~4.6 µs; state is only ~1.1–1.4 KB) — its damage is that it creates a **new `game` object identity** 5×/second.
3. **Immediately after** — the engine/audio sync effect (`App.tsx:228–248`) re-runs, because its dependency array ends with the whole `game` object (`App.tsx:248`: `…, game?.settings.ambience, game]`), making the granular field deps above it meaningless. On every run it unconditionally calls, with unchanged values:
   - `engine.setSector`, `engine.setRigs`, `engine.setShipTier`, `engine.setReducedMotion`, `engine.setBatterySaver`
   - `audio.setSector`, `audio.setMuted`, `audio.setCathedral`, `audio.setVolumes`, `audio.setReduced`
   - **None of these setters checks whether its value actually changed.**
4. **Within the same tick** — the graphics damage:
   - `setRigs` → `layoutRigs()` (`engine.ts:344`) removes all rig groups and `buildRig()` (`engine.ts:271`) constructs ~19–23 **brand-new geometries per rig** (up to 6 rigs). Removed geometries are **never disposed** — a continuous GPU-memory leak.
   - `setShipTier` (`engine.ts:~745–748`) does `ship.clear()` + a full `buildShip()` rebuild, also undisposed.
   - `setBatterySaver` → `resize()` (`engine.ts:562`) calls `renderer.setSize` + `composer.setSize` — **reallocating the bloom composer's render targets 5×/second**.
   - `setSector` (`engine.ts:~728–743`) resets `paletteT = 0`, so the 1.2 s palette lerp restarts 5×/second, never completes, and its per-frame `THREE.Color` allocations run permanently.
   - Estimated load (graphics + runtime reviewers, code-derived): ~375 geometry allocations/sec with 3 rigs; ~700 undisposed geometry objects/sec including the ship.
5. **~60 ms after each tick** — the audio damage: `audio.setSector` (`audio.ts:298–303`) has no change-guard, so every call schedules `window.setTimeout(() => { reverb.buffer = makeIR(sec); }, 60)`. See the audio root-cause section below.
6. **Continuously, in parallel** — the whole React tree re-renders 5×/second (no `React.memo` anywhere in `App.tsx`), the gamepad rAF poll and keyboard listener tear down and restart 5×/second (both depend on the ever-new `derived` object), and gain-automation ramps are re-issued to the audio graph 5×/second.

**Estimated total main-thread load (runtime reviewer, iPhone-class estimate): ~55–200 ms per second (5–20% of one core), delivered as bursts on a 200 ms cadence** — precisely the pattern that produces *clicking* (irregular deadline misses) rather than a uniform slowdown. Pure game logic is exonerated by measurement: `derive()` ≈ 6.4 µs/call, state clone ≈ 4.6 µs.

---

## ROOT CAUSE SECTION — Audio clicking (Priority 1)

**Primary cause (audio + runtime + architecture reviewers agree): the cathedral reverb impulse response is regenerated and swapped into the live `ConvolverNode` up to ~5×/second during ordinary play.**

- `makeIR()` (`audio.ts:69–113`) synthesises 2 channels × `sampleRate × t60` samples — 268,800 iterations (Home sector, 2.8 s) to 480,000 (Derelict, 5.0 s) — with 2× `Math.exp` + `Math.random` + a modulo **per sample**, synchronously on the main thread. Measured on a fast server VM: 11–17 ms per IR; estimated 25–60 ms on an iPhone core. At 5 Hz that is a recurring long task.
- Assigning `reverb.buffer` on a **live, ringing** convolver truncates the 2.8–5.0 s reverb tail instantaneously and forces convolution re-partitioning — a waveform discontinuity, i.e. a click, on the wet path. At Cathedral 70%, nearly all audio (music, SFX, ambience) runs through that path.
- The two effects together explain *both* halves of Navjot's verdict: periodic clicks (tail cuts) and "slightly laggy" (main thread repeatedly busy for tens of ms; tap-triggered SFX and the 90 ms music scheduler queue behind it).

**Secondary, deterministic click generators (audio reviewer, P1 — real, but they are not the main complaint):**

| # | Defect | Evidence | Cadence / trigger |
|---|---|---|---|
| A-sec-1 | `noiseBurst()` starts at full gain with no attack ramp, on a buffer whose first sample can be full-scale random → onset click on every noise SFX (`drill`, `launch`, `stamp`, `haul`, …) | `audio.ts:190–225` (esp. gain set at ~218–220) | Every noise SFX; near-constant during drill-tapping |
| A-sec-2 | Ambience loop buffer doesn't wrap: random-walk buffer ends non-zero, loops to ~0 → soft discontinuity | `audio.ts:210–248` (`startAmbience`) | Every 4.0 s, all idle play, 75% wet |
| A-sec-3 | Scheduler schedules notes **in the past** after any stall > 350 ms (no clamp/re-anchor of `nextBar`) → bunched onsets, mid-envelope entries, catch-up clumps after tab-return | `audio.ts:~254–309` (`schedule`) | After any long stall / background-foreground cycle |
| A-sec-4 | No suspend/resume lifecycle: no `visibilitychange`/`pagehide` suspend, no `statechange` listener, `unlock()` only recovers `"suspended"`, never iOS `"interrupted"` | Absence verified by grep across `audio.ts` + `App.tsx`; `unlock()` at `audio.ts:~93–99` | Every tab backgrounding / iOS interruption |
| A-sec-5 | Voice cap unenforced: choir pads bypass the `voices` counter entirely; realistic load 30–50 simultaneous oscillators into one convolver vs the spec's tiered 32/24/16 cap with stealing → render-quantum misses under load | `audio.ts:53`, `183`, `209`, pad block `~270–291` | Worst at prestige / bell stacks |
| A-sec-6 | No `latencyHint: "interactive"` on `new AC()` (`audio.ts:99`) → avoidable tap→sound latency (the "laggy" feel) | `audio.ts:99` | Every tap SFX |

**Explicitly ruled out (audio reviewer, grep-verified — do not spend fix effort here):** no `ScriptProcessorNode`; a single `AudioContext` created once inside a user gesture; no sample-rate mismatch (all buffers use `ctx.sampleRate`); correctly one shared convolver with `normalize=false`; the music scheduler is audio-clock based, not rAF-driven; no feedback-delay instability.

**Audio P2s:** whole-bar scheduling bursts (~50–70 nodes created per bar-tick; 90 ms tick / 0.35 s lookahead vs the spec's step scheduling); **zero `disconnect()` calls in the entire audio file** (one-shot voices leave their gains wired to live buses — slow graph creep over long sessions); compressor-as-limiter overshoot on prestige stacks + a duplicate bell fired at `App.tsx:575`; envelope tails hard-stopped at non-zero gain (small); settings ramps re-issued 5×/s (folds into the P0 fix); per-event noise-buffer allocation on the drill-tap path instead of one pooled buffer.

---

## ROOT CAUSE SECTION — Graphics optimisation (Priority 2)

**Primary cause (graphics + runtime + architecture reviewers agree): the scene itself is light — the *churn* is the problem.** Triangles (~30–55k estimated, budget ≤120k) and textures (<1 MB in-scene) are comfortably within budget. What makes the game *feel* unoptimised is the P0 cascade above: geometry re-creation + GPU re-upload + render-target reallocation, 5×/second, forever. **All frame-time measurement taken before the P0 fix is measuring the rebuild, not the scene — re-measure after.**

**Secondary causes (real steady-state costs, in payoff order):**

| # | Defect | Evidence | Estimated impact |
|---|---|---|---|
| G-1 | **Draw calls ≈2× budget.** Counted object-by-object from code: 50 draws with 0 rigs; ~69 with 1 rig; ~123 typical (3 rigs); ~164–188 late (6 rigs); ~195–207 worst case, plus ~12–14 bloom/composer passes — vs the ≤90 budget. Per-rig cost is 19–23 draws vs the spec's assumed ~6; that one assumption error is most of the overrun | `engine.ts:271–342` (`buildRig`), hero gems 16 individual meshes `engine.ts:228–236`, chapel silhouettes 10 meshes `engine.ts:264–269` | ~0.5–1.5 ms/frame CPU submission at ~190 draws; merging rose windows / legs+feet / gems / silhouettes recovers an estimated 55–70 draws |
| G-2 | **Bloom unconditional and mis-wired.** Runs every frame in every state (battery saver off); `composer.setPixelRatio()` never called while `resize()` passes CSS pixels to `composer.setSize`, so composer/canvas buffer sizes can disagree; threshold 0.82 vs the spec's 1.0; `antialias:true` is bypassed on the composer path and composer render-target samples are never set | `engine.ts:540` (bloom construction), `engine.ts:562–571` (`resize`), `engine.ts:~722` (`composer.render()`) | Estimated 2–4 ms GPU/frame — plausibly the largest steady-state GPU item, larger than the scene itself |
| G-3 | **Always-on 60 fps loop.** `engine.pause()` is never called from `App.tsx` (grep-verified) — the scene renders at full DPR + bloom behind full-screen sheets, event cards and reports. No idle 30 fps throttle, no auto-degrade ladder, no dynamic resolution (all specified, none implemented). `document.hidden` *is* honoured | `engine.ts:586–590`, `engine.ts:~758–759`; App.tsx never calls pause | Full GPU cost during long sheet-reading stretches; sustained thermal pressure → throttling later in a session |
| G-4 | **Full-screen sky shader** — ~4 noise evaluations (≈16 sin-hashes) + `atan` per pixel, drawn first under everything at DPR 2, animated so it can never be cached | `engine.ts:53–82` (`SKY_FRAG`), dome at `engine.ts:~138–145` | Estimated 0.5–1.5 ms/frame; fix is to bake it to a texture on palette change |
| G-5 | **Per-frame waste in `animate()`** — ~19–22 `getObjectByName` scene-graph traversals/frame; full 700-particle position+colour buffer re-upload every frame (~16.8 KB/frame, ~1 MB/s) even with zero particles alive; array-literal particle spawns | `engine.ts:627–632`, `650`, `682–685`, `719–720` | ~0.1–0.4 ms/frame average plus periodic minor-GC spikes (spiky load is the audio-relevant property) |
| G-6 | **Scene-wide point lights** — 2 point lights with scene-wide ranges evaluated by every MeshStandard fragment | `engine.ts:~188–198` | ~0.3–0.8 ms/frame fragment ALU |
| G-7 | **The 2D fallback is itself slow** — `shadowBlur` on ~12 glints + every rig/ship per frame (spec cap: ≤6 glows total), per-frame gradients, uncapped sparks. On the weak devices that trigger the fallback, it can be *slower than WebGL* | `fallback2d.ts:80–82`, `103–105`, `211–218`, `248–250` | Fallback fails its one job; also means the fallback must not be used as a "fast mode" control in perf experiments |

**Worth keeping (graphics reviewer):** field asteroids are one `InstancedMesh`; particles are one pooled `Points` (700 cap); materials are shared via the `M` table; shipped code has **zero shadows** — a large saving nobody should "fix" back in without headroom data. The missing PMREM env map likely *caused* the lowered bloom threshold (metals without an env map render near-black, so bloom was made to compensate); a one-time PMREM bake could restore threshold 1.0 at near-zero per-frame cost.

---

## Prioritised findings list (reconciled)

### P0 — fix first, blocks everything else
1. **The 5 Hz rebuild cascade** — sync effect deps include `game` (`App.tsx:228–248`); no setter is idempotent; rig/ship geometries rebuilt and never disposed; composer render targets reallocated; palette lerp never completes. *(All 4 reviewers.)*
2. **Reverb IR regeneration + live buffer swap at 5 Hz** — `audio.ts:298–303` + `makeIR` `audio.ts:69–113`. The audio face of the same cascade, and the direct click mechanism. *(Audio, runtime, architecture.)*

### P1 — fix next
3. Draw calls ≈2× the ≤90 budget (per-part rig construction; unmerged gems/silhouettes). *(Graphics.)*
4. Bloom unconditional, composer pixel-ratio unsynced, threshold 0.82, no MSAA decision on the composer path. *(Graphics.)*
5. Always-on render loop — pause-under-sheet, idle throttle and degrade ladder all unimplemented; `engine.pause()` never called. *(Graphics, architecture.)*
6. Sky shader fragment cost at full DPR. *(Graphics.)*
7. 5 Hz whole-tree React re-render, zero memoisation; `derived` identity churn restarting gamepad/keyboard effects 5×/s. *(Runtime, architecture.)*
8. Audio lifecycle: no visibility suspend, no `interrupted` recovery, past-scheduling after stalls. *(Audio, architecture.)*
9. Deterministic audio clicks: `noiseBurst` no-attack onset; ambience loop discontinuity. *(Audio.)*
10. Voice-cap bypass by choir pads; no `latencyHint: "interactive"`. *(Audio.)*

### P2 — polish pass
11. Per-frame `getObjectByName` traversals, palette `Color` allocations, unconditional particle buffer uploads. *(Graphics, runtime, architecture — all three.)*
12. Deep-clone-on-write as the state pattern (cheap today at ~1.4 KB, but it is the identity-churn mechanism behind P0; will not scale). *(Runtime, architecture.)*
13. Zero `disconnect()` hygiene in audio; whole-bar node bursts; compressor overshoot + duplicate bell. *(Audio.)*
14. Save path: no in-flight coalescing (overlapping saves can race last-writer-wins); server stringifies state twice per upsert; `saveNow` mutates live state in place. Payload size itself is fine (~1.4 KB). *(Runtime.)*
15. 2D fallback performance (`shadowBlur` storm). *(Graphics.)*
16. No WebGL2 pre-flight probe; composer shader failures don't throw, so App's try/catch can't catch the failure it guards. *(Graphics, architecture.)*
17. Single 905 KB JS chunk (~258 KB gzip, measured), Three.js statically imported even for the 2D-fallback path; vignette JPEGs (196 KB + 106 KB) imported eagerly. One-off load cost, not a session cost. *(Runtime, architecture.)*
18. Correctness-adjacent: hand-copied haul formula in the HUD can drift from `logic.ts` settlement; a dead `? 1 : 1` ternary in `saveNow` makes the persisted idle rate disagree with the server's offline-earnings calc during Choir Overtime; rig bob is integrated (frame-rate-dependent) rather than absolute. *(Architecture, runtime.)*
19. Workspace risk: the stale `voidclaim-tycoon/` (v1) directory with its own `app.db` sits next to the live `voidclaim-tycoon-2/` — a future fix session could patch the wrong game. *(Architecture.)*

---

## Where the reviewers agree, and where they differ

**Unanimous (4/4):**
- The P0 cascade is the #1 defect and the first fix. Three reviewers (audio, graphics, runtime) each named it their single most likely root cause for their own symptom; the fourth (architecture) named it the structural blocker for all specialist fixes.
- Measurement before further tuning: fps and click-rate numbers taken on the current build are not trustworthy baselines.
- The scene/simulation *content* is not heavy: triangles, textures, and pure game logic are all within budget / measured negligible.

**Points of difference / nuance (reconciled by the coordinator):**
- **How much of the clicking is "contention" vs "audio code"?** The runtime reviewer initially framed contention as a co-primary suspect, then narrowed it: general main-thread busy-ness (~5–20% of a core) **cannot** by itself defeat the audio scheduler's healthy 350 ms lookahead. The clicking mechanism is specific — it is audio code (`makeIR` + buffer swap) being *triggered* at 5 Hz by the App effect. The audio reviewer agrees: the convolver architecture is correct; only the swap cadence is wrong. **Reconciled position: one defect with an App-side trigger and an audio-side mechanism; fixing either side (effect deps, or a change-guard in `setSector`) breaks the chain, and both should be done as defence in depth.**
- **Deep-clone severity:** runtime rates the JSON clone P1-as-mechanism / negligible-as-cost (measured 4.6 µs); architecture rates the overall tick pattern P1. Reconciled: listed as P2 in itself, P0 as the trigger it enables.
- **Draw calls:** only the graphics reviewer counted them (no other reviewer disputes the count; runtime/architecture explicitly deferred). The ~123 typical / ~195–207 worst-case figures are code-counted, not device-measured.
- **Severity of the geometry leak:** graphics and architecture rate the missing `dispose()` as part of the P0/P1 cluster (it compounds the cascade and persists after it, on every legitimate rig purchase); runtime folds it into the P0 cascade. Reconciled: dispose/caching is bundled into Patch 1's scope below.
- **Estimates vs measurements:** measured on a server VM — `makeIR` 11–17 ms, `derive()` 6.4 µs, clone 4.6 µs, bundle 905 KB / 258 KB gzip, state ~1.1–1.4 KB. Everything device-side (ms/frame for bloom/sky, IR cost 25–60 ms on iPhone) is a code-derived **estimate** and is labelled as such wherever it appears.

---

## Recommended first patches for Navjot's approval (each ≤3 changes, per his patch rule)

> Nothing below has been built. These are approval requests only.

**Patch 1 — "Stop the 5 Hz rebuild" (fixes the root cause of both symptoms)**
1. `App.tsx`: remove the bare `game` from the sync effect's dependency array (the granular field deps already listed are sufficient).
2. `audio.ts` + `engine.ts`: add unchanged-value early returns to the setters (`setSector` both modules, `setRigs`, `setShipTier`, `setBatterySaver`, `setVolumes`/`setCathedral`/`setMuted`), and cache one reverb IR per sector (generate at most once per sector, select thereafter).
3. `engine.ts`: dispose removed geometries in `layoutRigs`/`setShipTier` (traverse + `geometry.dispose()`), so legitimate rebuilds stop leaking.
*Expected: the bulk of the clicking and the rebuild hitch gone; a stable scene that can finally be measured.*

**Patch 2 — "Kill the remaining deterministic clicks" (audio-only, small)**
1. `audio.ts`: give `noiseBurst()` a 2–5 ms attack ramp (and a raised-cosine head on the noise buffer).
2. `audio.ts`: wrap-crossfade the ambience loop buffer so its loop point is continuous.
3. `audio.ts`: `new AC({ latencyHint: "interactive" })`, plus scheduler re-anchor — if `nextBar` has fallen behind `ctx.currentTime`, drop the stale bar instead of scheduling it in the past.
*Expected: no onset clicks on SFX, no 4-second idle tick, no catch-up clump after tab-return; lower tap→sound latency.*

**Patch 3 — "Make the steady-state graphics honest" (after Patch 1, re-measure first)**
1. `engine.ts`: sync `composer.setPixelRatio()` in `resize()` and restore the bloom threshold to 1.0.
2. `App.tsx`/`engine.ts`: wire the existing `engine.pause()`/`resume()` to sheet/vignette/report state, and render every other frame while idle.
3. `engine.ts`: bake the sky shader to a texture on palette change (replaces per-pixel noise with one texture fetch).
*Expected: bloom cost corrected and correctly sized; zero GPU spend while reading sheets; the largest single fragment cost removed. Draw-call merging (rose windows, legs/feet, gems, silhouettes — est. −55 to −70 draws) is the natural Patch 4 once Patch 1–3 measurements are in.*

**Verification sequence for whoever patches (suggested by the reviewers):** after Patch 1, idle the game 60 s and confirm zero `makeIR` calls and zero `reverb.buffer` assignments in steady state, and no 200 ms-cadence main-thread spikes; then background/foreground once and confirm no catch-up burst; then take the first trustworthy fps/draw-call baseline on Navjot's actual phone before Patch 3 is scoped further.

---

*Individual reviews: [01-audio-review.md](sandbox://workspace/space-mining-tycoon/review/01-audio-review.md) · [02-graphics-review.md](sandbox://workspace/space-mining-tycoon/review/02-graphics-review.md) · [03-runtime-review.md](sandbox://workspace/space-mining-tycoon/review/03-runtime-review.md) · [04-architecture-review.md](sandbox://workspace/space-mining-tycoon/review/04-architecture-review.md)*
