# FRR Review 03 — Software / Verification Engineering
## Voidclaim Tycoon (`voidclaim-tycoon-2`) — Flight Readiness Review, Reviewer 3 of 4

**Discipline:** Software / verification engineering (flight-software standard).
**Scope read in full:** `client/src/App.tsx` (2,300 lines, post-P1 state), `client/src/game/{engine.ts, audio.ts, logic.ts, data.ts, content.ts, fallback2d.ts}`, `client/src/{api.ts, main.tsx}`, `server/src/{actions.ts, schema.ts}`, plus `CODE-REVIEW-V1.md`, `PM-REVIEW-V1.md`, `CHRONOLOGY.md`, the `audits/` tree (15 runs) and `.harness/` records in the shipped repo.
**Method:** read-only. No file, artifact, or save was edited. One read-only verification action was run: `tsc --noEmit` on both tsconfigs (results in §4).
**Patch verification stance:** the 3 performance patches were verified against the actual post-patch source, line by line — not taken on trust. Where a CODE-REVIEW-V1 finding survives the patches, it is called out as *carried over, unfixed*.

---

## 1. Headline

The Patch 1–3 claims are **substantially true in the code**: the 5 Hz rebuild cascade is genuinely broken (granular sync-effect deps, guarded setters, per-sector IR cache, geometry disposal, composer pixel-ratio sync, sky bake). That work is certified in §5.

However, this review finds **one Critical defect the earlier review never examined**: the WebGL-failure / context-loss fallback — the game's only recovery path — is constructed on the *same canvas element* that has already hosted a WebGL context, and a canvas can only ever have one context type. Both fallback entry points are therefore broken exactly in the situations they exist for (§2, SW-01). Separately, the save path still has no ordering or sequencing, the tick still re-renders the entire React tree 5×/second, a hidden-but-open tab earns almost nothing with no offline reconciliation, and **there is no automated verification of any kind in the repo** — the client typecheck is currently red and nothing runs it.

**FRR vote: NO-GO** (see §6).

---

## 2. Findings

### SW-01 — CRITICAL — The 2D fallback cannot start on a canvas that has hosted WebGL; the context-loss recovery path is dead code
**Evidence:** `App.tsx` boot effect (~L236–247) and context-loss handler (~L239–247); `fallback2d.ts:14` (`const ctx = canvas.getContext("2d")!`).

- Boot path: `createEngine(canvas)` throws → catch calls `createFallback2D(canvas)` on the **same** `<canvas>`. Three.js obtains its context via `canvas.getContext("webgl2")`, which fixes that canvas element's context mode to WebGL for its lifetime — including when context creation itself fails. A later `getContext("2d")` on that element returns `null` per the HTML canvas context-mode rules. `fallback2d.ts` force-unwraps it (`!`), so the first drawing call (`ctx.setTransform` in `frame()`, or any `drawRig` path) throws a TypeError — blank/broken screen, the exact failure the fallback exists to prevent.
- Context-loss path: after 3 losses, `App.tsx` disposes the engine and calls `createFallback2D(canvas)` on the same WebGL canvas — same null context, same crash. Disposing the renderer does not and cannot release the canvas's context mode.
- The fallback **does** work in the one configuration ever probed: `?void2d=1` on a fresh page, where the canvas never touched WebGL. That is the configuration the audits exercised; the two real failure entries were never exercised (and cannot pass).
- Compounding: there is **no `webglcontextrestored` listener anywhere** (grep-verified across `client/src`). `onLost` calls `preventDefault()` — which *enables* restore — but nothing in app code re-initialises on restore, and the `losses` counter never resets, so three *cumulative, individually recovered* losses over a long session still force the (broken) fallback switch.

**Failure scenario:** A player's GPU driver resets / the OS reclaims the GL context three times across a week of play (or WebGL2 creation fails on an older device). The game "relights the candles," switches to a fallback that immediately throws, and the player gets a dead canvas with working HUD — or, on the boot path, a game that never starts on a device class the fallback was built for.
**Corrective action (≤3 changes):**
1. Give the fallback its own canvas: render two stacked canvases (or remount the canvas element with a new React `key`) and hand the *fresh* element to `createFallback2D`.
2. In `createFallback2D`, check the `getContext("2d")` result and throw a *catchable, diagnosable* error instead of force-unwrapping, so App can surface a message rather than crash in the render loop.
3. Add a `webglcontextrestored` handler (re-run `resize`/rebake, reset the loss counter) *or* drop `preventDefault()` and treat first loss as the switch trigger — pick one coherent recovery policy.

### SW-02 — MAJOR — Save path has no ordering, sequencing, or retry: concurrent saves can roll progress back, and a pre-reset save can resurrect the deleted company
**Evidence:** `App.tsx` `saveNow` (~L208–222) and `saveMutation` (~L203–207); `server/src/actions.ts` `storeSave` (unconditional upsert, ~L84–96).

- `saveNow` fires `saveMutation.mutate(...)` with no in-flight guard, no sequence number, and no coalescing. Forced saves fire on nearly every player action plus a 15 s heartbeat. Two overlapping POSTs can land at the server out of order; the server upserts whatever arrives last. An older snapshot arriving after a newer one **silently rolls back** credits, purchases, or a prestige.
- `saveNow` sets `dirtyRef.current = false` *before* the request completes. `saveMutation.onError` shows "Save hiccup — will retry," but nothing retries that payload; recovery happens only accidentally, because the tick re-dirties state within 200 ms (see SW-04). If the tab closes after a failed save, the loss is silent.
- Reset race: `SettingsSheet.onReset` awaits `api.reset_game({})` (deletes the row), but any save already in flight from before the reset can land *after* the delete and resurrect the old company; the fresh local state's next save is up to 15 s away (it relies on the tick re-dirtying). Closing the app inside that window restores the "deleted" save on next load.
- Related fragility: every action does `mutate(...)` then synchronously `saveNow(true)`, but `gameRef.current` is only updated *inside* the `setGame` updater. The forced save serialises the new state only because React usually evaluates a lone `useState` updater eagerly; when an update is already queued (e.g. the 200 ms tick landing in the same batch), the forced save can serialise the **pre-action** state. Self-healing via the heartbeat in most cases — except action-then-immediate-close and the import path (SW-03).

**Failure scenario:** Player buys a ship, immediately prestiges, network jitter reorders the two saves; on next load the prestige is gone but the ship money is spent. Or: player resets the company, closes the app, reopens to find the old company back.
**Corrective action (≤3 changes):**
1. Serialise saves client-side: keep a monotonically increasing save sequence + a single in-flight slot with "latest wins pending" coalescing (if a save is in flight, remember the newest snapshot and send it on completion).
2. Have the server reject/ignore a save whose client sequence is older than the stored one (store the sequence inside the state JSON — no schema change needed).
3. Only clear `dirtyRef` in `onSuccess`; on error, leave dirty set so the heartbeat genuinely retries, and make reset cancel/await any in-flight save before deleting.

### SW-03 — MAJOR — Save import is shallow-validated and persisted before it is ever rendered: a malformed import can crash-loop the game
**Evidence:** `SettingsSheet` import handler (`App.tsx` ~L2283–2300); `logic.ts` `sanitizeState` (~L262–298).

- The import accepts any JSON object: if `parsed.app !== "voidclaim-tycoon"`, the *whole parsed object* is treated as state. `sanitizeState` is a shallow spread-merge: it clamps skills and a few scalars but never type-checks the array fields `sceneViews`, `seenEvents`, `tech.owned`, `claimsUnlocked` (beyond non-empty), nor `sector`, `shipTier`, `tech.lumen`, or rig counts.
- A state with e.g. `tech.owned: 42` makes `derive()` throw (`for…of` over a non-iterable) on the very next render; `sceneViews: 42` makes `.includes` throw in the load effect. Because the import handler calls `saveNow(true)` immediately, the poisoned state is **written to the server before it is ever successfully rendered** — every subsequent load re-crashes. The only escape is the reset button, which lives behind the UI that no longer renders. The save is effectively bricked.
- Server-side `clampState` is a partial backstop (rigs/skills/scalars) but does not validate these fields either, so the poisoned row round-trips intact.

**Failure scenario:** A player imports an old/hand-edited/corrupted export (or pastes the wrong JSON). The game white-screens on every launch from then on, including after reinstall of the page, because the bad state is the server save.
**Corrective action (≤3 changes):**
1. In `sanitizeState`, coerce every array field with `Array.isArray(...) ? ... : fallback` (and filter `tech.owned`/`claimsUnlocked` to known ids/numbers), and clamp `sector`, `shipTier`, `tech.lumen`, rig counts to sane ranges — mirror the server's approach for *all* fields.
2. Validate-then-commit on import: run the sanitised state through `derive()` (in a try/catch) *before* `mutate`/`saveNow`; reject with the existing "didn't parse" toast if it throws.
3. Reject imports whose `app` tag is present-but-wrong instead of treating the whole document as state.

### SW-04 — MAJOR — The tick still mutates and re-renders the whole tree at 5 Hz; Patch 1 fixed the engine/audio cascade, not the React storm
**Evidence:** `App.tsx` tick effect (~L529–594), guard at ~L545 (`if (idleGain > 0 || dt > 0)`); `mutate` (~L159–168); keyboard effect (~L912–931) and gamepad effect (~L933–967) dependency arrays.

- `dt` is always > 0, so the tick's mutation guard is vacuous — unchanged from v1. Every 200 ms: a full `JSON.parse(JSON.stringify(state))` clone in `mutate`, a new `game` identity, a `useMemo` recompute of `derive()`, `setNowMs(Date.now())`, and a re-render of the **entire** 2,300-line component tree (no `React.memo` anywhere; open sheets — including the ~38-node SVG tech tree — re-render 5×/second even while the engine is correctly paused behind them).
- Downstream churn the v1 review flagged is still live: `derived` changes identity every tick, so the **keyboard effect removes/re-adds its listener 5×/second** and the **gamepad rAF poll is cancelled and restarted 5×/second**. The gamepad restart resets its `prev[]` button-edge state each time, so a *held* gamepad button re-registers as a fresh press every 200 ms — e.g. holding A through the haul-report dismissal can immediately fire `primaryAction` again and launch an expedition the player didn't ask for.
- The clone itself remains cheap (state ~1.4 KB, measured in v1) — this is a battery/thermal and input-correctness finding, not a return of the 5 Hz *rebuild* cascade: engine and audio setters no longer fire from it (SW-certified, §5). But on the target device class it is a permanent 5 Hz tax for the whole session, and it silently defeats the purpose of the engine's pause-under-sheet optimisation on the CPU side.

**Failure scenario:** Long session on a mid-range phone: sustained warmth/throttling from re-rendering sheets the player is reading; gamepad player holds A to collect a haul and unintentionally launches the next expedition.
**Corrective action (≤3 changes):**
1. Split the tick: keep the 200 ms *simulation* step, but only call `setGame` when a displayed value actually changed by a visible epsilon (credits display floors to whole ₡ — sub-₡ accrual can accumulate in a ref and flush ~1×/s), and drop `setNowMs` to the same cadence except during cooldown countdowns.
2. Remove `derived` from the keyboard/gamepad effect deps (read it via a ref, as is already done for `gameRef`/`phaseRef`) so listeners/poll are installed once.
3. Memoise the sheet components (`React.memo` on the sheet components) so a HUD tick doesn't re-render an open sheet's body.

### SW-05 — MAJOR — A hidden-but-open tab earns almost nothing and is never reconciled: idle accrual is dt-clamped per tick with no elapsed-time correction
**Evidence:** `App.tsx` tick (~L531–545): `dt = Math.min(2, (now - last) / 1000)`; offline grants exist **only** in server `get_state` (`actions.ts` ~L108–141), which runs once at load.

- Browsers throttle a hidden tab's `setInterval` to ~1/minute (or suspend it). Each surviving tick credits at most **2 seconds** of idle income, regardless of how much wall time passed. A tab left open-but-hidden overnight earns roughly 3% of its rig rate, and returning to it triggers no "while you were away" grant — that path only runs on a fresh page load. `stats.playSeconds` undercounts by the same mechanism.
- The visibility handler saves on hide (good), but nothing on `visibilitychange`-to-visible recomputes elapsed earnings; the server's grant-once machinery is unreachable without a reload.

**Failure scenario:** The core idle-game promise — "rigs mine while you're away" — silently fails for the most natural way to be away: switch apps with the game left open. The player returns after 8 hours to ~15 minutes of earnings and no explanation.
**Corrective action (≤3 changes):**
1. Accrue from wall-clock, not tick count: keep a `lastTickWallRef`; on each tick, grant `idlePerSec × min(elapsed, cap)` using real elapsed seconds (the 2 s clamp can stay for *animation/expedition* dt, not for idle income).
2. On `visibilitychange` to visible, run the same correction once (and reuse the existing offline-report UI if the gap exceeded ~2 min).
3. (Optional, defence in depth) Cap the per-tick income correction at the offline cap so a clock change can't mint unbounded credits — the server already clamps the load-time grant the same way.

### SW-06 — MAJOR — Engine `dispose()` frees almost nothing; the fallback switch and unmount leak the composer's render targets and every scene resource
**Evidence:** `engine.ts` `dispose()` (~L831–836): disconnects the ResizeObserver, disposes `skyBakeTarget`, calls `renderer.dispose()` — and nothing else.

- Never disposed on teardown: all scene geometries and materials (the shared `M` table, hero/field/rig/ship/greg geometry), `planetTex`, the particle sprite texture, and — largest of all — the **EffectComposer's render targets** (there is no `composer.dispose()` call and the passes are never disposed). `renderer.dispose()` does not free geometries, materials, textures, or composer targets; `renderer.forceContextLoss()` is never called either.
- This is the exact code path SW-01's handler takes before switching to the fallback, and the path taken on every App unmount/remount cycle. On a constrained mobile GPU, repeated engine lifecycles accumulate VRAM that the OS eventually reclaims by killing the context — feeding the SW-01 failure.

**Failure scenario:** Repeated mount/unmount or loss-switch cycles in one page lifetime steadily leak GPU memory until the browser kills the WebGL context — at which point the (broken, SW-01) fallback is the only recovery.
**Corrective action (≤3 changes):**
1. In `dispose()`: traverse the scene disposing every `geometry` and `material` (and material textures), dispose `planetTex`/`pTex` explicitly.
2. Dispose the composer (`composer.dispose()` where available, plus each pass's targets) before `renderer.dispose()`.
3. Call `renderer.forceContextLoss()` last, so the context is actually released on switch/unmount.

### SW-07 — MINOR — Audio lifecycle gaps carried over unfixed from CODE-REVIEW-V1 (A-sec-4, A-sec-5, graph hygiene)
**Evidence:** `audio.ts` `unlock()` (~L124–128), `schedule()` choir block (~L313–336), whole file (grep: **zero** `disconnect()` calls).

- `unlock()` only resumes a `"suspended"` context. There is still no `visibilitychange`/`pagehide` suspend, no `statechange` listener, and no handling of iOS's `"interrupted"` state. After a phone call / Siri interruption, the context can sit in `interrupted` while `probe().running` reports false and every `play()` silently no-ops (captions still fire only in the muted branch) until the next pointer-down happens to call `unlock()` — which won't resume `interrupted` anyway in the current code path (it returns early for any state other than `suspended`).
- Voice cap still bypassed by the choir pads: `schedule()` creates 6 raw oscillators per chord per bar (3 notes × 2 detunes) that never touch the `voices` counter; `tone()` counts per-partial, so the cap of 30 is neither a floor nor a ceiling on real oscillator count. Worst case remains prestige/bell stacks into one convolver.
- One-shot voice gains are still never `disconnect()`ed (0 occurrences in the file). Stopped sources become collectable, but their gain/panner/send chains stay wired to live buses for the life of the context — slow graph creep over long sessions, as flagged in v1.

**Failure scenario:** Player takes a call mid-session; returns to a permanently silent game that still shows "sound on," with no in-game action that recovers audio short of reload.
**Corrective action (≤3 changes):**
1. In `unlock()`, call `resume()` for any non-`running` state (including `interrupted`), and add a `statechange` listener that re-attempts resume on the next user gesture.
2. Count choir-pad oscillators in `voices` (increment on start, decrement in `onended` like `tone()`).
3. In `tone()`/`noiseBurst()` `onended`, `disconnect()` the voice's gain chain.

### SW-08 — MINOR — Rapid sector changes: audio IR timeout is unstored and uncancellable; engine palette lerp restarts from the wrong colour
**Evidence:** `audio.ts` `setSector` (~L344–356) — `window.setTimeout(..., 60)` with no handle; `engine.ts` `setSector` (~L790–807) — `Object.assign(paletteFrom, cur)` copies the *previous target* palette.

- Audio: rapid successive sector changes queue multiple 60 ms timeouts. They fire in order, so the *final* IR is correct — but each intermediate swap still truncates the live convolver tail (one click per queued swap), and a timeout can fire after a *newer* `setSector` has already been applied if calls interleave across the 60 ms window in the other order (prestige → settings-sector preview, etc.). The timeout is also not cleared by `dispose()` (it is guarded by a null-ctx check, so it is safe, just untidy).
- Engine: if a second sector change arrives mid-lerp, `paletteFrom` is set to the previous sector's *target* palette, not the currently displayed interpolated colours — a visible colour jump. Also, sector indices that are palette-identical (sector 4 ≡ sector 0, palettes cycle mod 4 while the guard compares raw indices) trigger a full 1.2 s lerp + per-frame sky rebakes between two identical palettes.

**Failure scenario:** Back-to-back prestiges / rapid sector hops produce an audible reverb click per hop and a sky colour pop — small, but these are the game's flagship "cathedral" moments.
**Corrective action (≤3 changes):**
1. Store the IR-swap timeout id; clear it in `setSector` and `dispose()` before scheduling a new one.
2. Snapshot `paletteFrom` from the *current* uniform/fog/material colours at `setSector` time instead of the previous target.
3. Guard `setSector` on `sector % PALETTES.length` equality so palette-identical sector changes skip the lerp/rebake entirely.

### SW-09 — MINOR — Timer/listener hygiene: one listener is never removed, and two timeouts can fire into a reset game
**Evidence:** `App.tsx` save-on-hide effect (~L596–603); `chooseEvent` timeout (~L501–506); `PrestigeSheet` `holdTimer` (~L2139–2143).

- `window.addEventListener("beforeunload", () => saveNow(true))` uses an anonymous closure; the effect cleanup removes only the `visibilitychange` listener. The `beforeunload` listener leaks for the page lifetime (bounded — the effect's deps are stable, so it registers once — but it is never removable, and its save is a fire-and-forget async POST with no `keepalive`/`sendBeacon` anywhere in the client, so the unload save it exists to make is the one most likely to be aborted by the browser; the `visibilitychange` save is the path that actually works).
- `chooseEvent`'s 1,900 ms result timeout is unstored. If the player resets the company inside that window (Settings is reachable only via nav… the result card covers the scene, but the nav bar remains tappable), the timeout later fires `setPhase("mine")` with `expRef.current === null` — a soft-locked "mine" phase with a DRILL button that does nothing and no path back to idle except reload. Narrow trigger, real dead end.
- `PrestigeSheet`'s hold timer is cleared on pointer-up/leave but not on unmount; a sheet closed mid-hold can still fire `onPrestige` afterwards.

**Failure scenario:** As above — one leaked listener, one rare soft-lock, one post-close prestige.
**Corrective action (≤3 changes):**
1. Name the `beforeunload` handler and remove it in the same cleanup.
2. Store the event-result timeout in a ref; clear it in `finishExpedition`, reset, and the boot effect cleanup; guard its callback with `if (!expRef.current) return`.
3. Clear `holdTimer` in a `PrestigeSheet` unmount effect.

### SW-10 — MINOR — Carried-over correctness nits from CODE-REVIEW-V1 that the patches did not touch
**Evidence:** `App.tsx` `saveNow` (~L214); `server/src/actions.ts` `storeSave` (~L88–95); `App.tsx` haul estimate (~L1094); `engine.ts` animate loop.

- The dead ternary is still there: `s.idleRatePerSec = d.idlePerSec * ((s.flags.overtimeUntil ?? 0) > Date.now() ? 1 : 1)` — both branches are `1`, so during Choir Overtime the *persisted* idle rate (which the server uses for offline earnings) omits the ×2 the live game pays. Players lose half their overtime-boosted offline earnings. (CODE-REVIEW-V1 #18, still open.)
- `saveNow` still mutates the live state object in place (`s.idleRatePerSec = …; s.settings.offlineCapHours = …`) outside `mutate()` — an undocumented side channel between React state and the save payload.
- Server still `JSON.stringify`s the state twice per upsert (insert values + update set). Harmless at 1.4 KB; still free to fix.
- The HUD haul estimate still hand-duplicates the haul formula (`baseHaul × (1+tap) × (1+haulMod) × (1+pool) × richVein`) while omitting `variance` and `priceBoost` from `logic.ts:resolveHaul`. It is labelled "≈", so this is display drift only — but it *will* diverge silently the next time `resolveHaul` changes.
- Engine per-frame waste survives Patch 3: `getObjectByName` traversals per rig per frame (drill/beacon/halo × up to 6 rigs, plus flame/fluke/snores), a `new THREE.Vector3` allocation per frame while mining (laser target), 12 fresh `THREE.Color` objects per frame during palette lerps, and unconditional `needsUpdate` on both particle buffers every frame. Individually small; collectively the steady-state GC pressure Patch 3 was meant to retire.
- Rig bob is still integrated (`rig.position.y += sin(t) * 0.0016 * calm` per *rendered* frame) rather than absolute — amplitude is now frame-rate dependent in a new way since Patch 3 halves the idle render rate.

**Corrective action (≤3 changes per item, all small):** fix the ternary to `? 2 : 1` (or delete it and compute the rate where overtime is applied); move the two persisted fields into the `mutate` clone; stringify once server-side; compute the HUD estimate by calling `resolveHaul` with neutral variance; cache rig sub-object references at build time and hoist the laser target vector.

### SW-11 — MINOR — No client persistence fallback and no load-failure state beyond a retry button
**Evidence:** grep-verified: no `localStorage`/`sessionStorage`/`sendBeacon` anywhere in `client/src` or `server/src`; load path is `useQuery(api.get_state)` with `retry: 2` (`App.tsx` ~L183–188).

- The server row is the *only* copy of the save. If `get_state` fails (network, server 500), the player gets the (well-built) error screen and cannot play at all — there is no cached local state to play against with later reconciliation. Conversely, the server's corrupt-JSON path returns `state: null`, which the client cannot distinguish from "no save exists": it starts a fresh company and the first autosave overwrites the (possibly recoverable) corrupt row — despite the server file's own header promising it "never wipes a save it half-understands."

**Failure scenario:** A transient server error during a commute = no game; a single corrupted write = silent total progress loss presented as a fresh start.
**Corrective action (≤3 changes):**
1. Cache the last-known-good state in `localStorage` on every successful save; on load failure, offer "play offline with your last save" and reconcile on next successful `get_state`.
2. Server: return a distinct `corrupt: true` signal instead of `state: null` for unparseable rows, and have the client refuse to autosave over a corrupt row until the player confirms a reset.

### OVERLAPS P1 (in flight)
- The haul-report hierarchy work (P1-2) touches the same `Report`/`reportWhyLine` code as SW-10's estimate-drift note — **OVERLAPS P1 (in flight)** for the report *display*; the `resolveHaul` single-source fix should ride along with it rather than be done twice.
- The Next Goal line (P1-1, already present in the shipped source at `nextGoalText`) and Settings diet (P1-3) do not conflict with any finding here; SW-04's memoisation change will touch the same render tree the Next Goal line lives in — **OVERLAPS P1 (in flight)** for scheduling only, not for content.

---

## 3. Timers & listeners inventory (complete, grep-verified)

| Site | Mechanism | Cleaned up? |
|---|---|---|
| App tick `setInterval` 200 ms | simulation/autosave | ✅ `clearInterval` in effect cleanup |
| App `visibilitychange` | save on hide | ✅ removed in cleanup |
| App `beforeunload` | save on unload | ❌ anonymous, never removed (SW-09) |
| App `keydown` | input | ✅ removed — but re-registered 5×/s (SW-04) |
| App gamepad rAF poll | input | ✅ cancelled — but restarted 5×/s, edge-state reset (SW-04) |
| App toast/floater/caption/level-up timeouts | UI | ⚠️ unstored; fire harmless setState after unmount at worst |
| App event-result timeout 1,900 ms | event flow | ❌ unstored, unguarded (SW-09) |
| PrestigeSheet hold timer | prestige confirm | ⚠️ cleared on pointer-up/leave, not on unmount (SW-09) |
| Audio scheduler `setInterval` 90 ms | music | ✅ cleared in `dispose()` |
| Audio `setSector` timeout 60 ms | IR swap | ⚠️ unstored; null-guarded after dispose (SW-08) |
| Engine rAF loop | render | ✅ stops via `disposed` flag check |
| Engine `ResizeObserver` | resize | ✅ `disconnect()` in `dispose()` |
| Fallback2D rAF + `ResizeObserver` | render | ✅ both handled in `dispose()` |
| Engine `webglcontextlost` (App) | recovery | ✅ removed in cleanup — but see SW-01 |

No `setInterval`/`setTimeout`/`addEventListener` site exists outside this table.

---

## 4. Verification inventory — what is actually verified, and how

**What exists in the repo:**

| Artefact | What it proves | What it does not prove |
|---|---|---|
| `package.json` scripts: `build`, `build:client`, `build:server`, `typecheck` | The bundle can be produced; a typecheck script *exists* | The build does **not** run the typecheck (Bun transpiles without type-checking) — type errors ship silently |
| `tsc --noEmit` (run by this reviewer, read-only) | **Server: clean. Client: currently RED** — 2 pre-existing errors, `logic.ts:114` and `logic.ts:126` (`'s' is declared but its value is never read`, TS6133, in the haul functions) | Nobody is running it: no CI config, no test script, no pre-commit hook anywhere in the repo |
| `audits/` — 15 timestamped runs (report.json, screenshots desktop/mobile/full, probe-network.json, document-text, act/observe captures) | Latest run (2026-12-20T14-10-51Z): page loads, **0 console errors**, 0 px horizontal overflow at 390 px, no unreachable controls, no broken images | Layout/smoke only. No performance budgets, no frame-time or allocation assertions, no audio assertions, no save round-trip assertions, no failure-path probes. **The 5 Hz cascade passed these audits while it was live.** |
| `.harness/` (last_audit.json, build_progress.json, app-map.md, probe-ui/) | A build/audit harness ran and recorded digests; manual probe sessions happened | Digests record *that* a build was captured, not that any behaviour was asserted |
| Device verification by Navjot (per CHRONOLOGY.md) | Patches 1–2's symptoms (lag, clicking) confirmed gone on the real device; Patch 3 shipped code-verified | Manual, unrepeatable, unrecorded as a test; covers exactly the two symptoms already fixed |
| CODE-REVIEW-V1's verification sequence (idle 60 s, count `makeIR` calls…) | A *procedure was proposed* | It was never turned into an automated check in the repo; nothing re-runs it |

**What does not exist:** any unit/integration/e2e test file (find-verified: zero `*.test.*`/`*.spec.*`, no vitest/jest/playwright config), any economy/balance simulation script in the repo, any CI configuration, any performance regression check, any save-integrity check.

**Concrete gaps where a regression ships silently:**
1. **The 5 Hz cascade can come back tomorrow and nothing would catch it.** One added `game` dep in the sync effect, or one unguarded setter, reinstates the full failure — and the audit suite would still report "0 console errors, pass," exactly as it did while the cascade was live. There is no render-count, setter-call-count, or `makeIR`-count assertion anywhere.
2. **Type regressions ship**: the client typecheck is red *right now* and the build doesn't run it.
3. **Failure paths are unverified by construction**: the audits only ever ran the happy path (working software WebGL, working server). SW-01's broken fallback, SW-03's import brick, and SW-02's save race are all invisible to the existing evidence — each was found by reading code, not by any probe.
4. **Long-session behaviour is unverified**: no soak test (memory growth per SW-06, audio graph creep per SW-07, hidden-tab accrual per SW-05) exists or has ever been run as a recorded probe.
5. **Server actions are unverified**: offline-grant maths, clamp behaviour, and grant-once restamping have no tests; they are correct by inspection (§5) only.

**Verification-coverage verdict: INADEQUATE.** The evidence base is smoke-level (does it load, does it overflow) plus one round of excellent manual expert review. For a game whose two worst historical defects were (a) a performance cascade invisible to its own audits and (b) — per SW-01 — a recovery path that cannot execute, "manual probes + screenshots" is not a verification programme. Minimum viable bar before this could be called verified: (i) typecheck wired into the build and green; (ii) one automated probe that counts engine/audio setter calls and `makeIR` invocations over 60 s idle and fails on regression; (iii) one failure-path probe each for WebGL-unavailable boot, context-loss switch, malformed save import, and save round-trip; (iv) a pure-function test pass over `logic.ts` (`derive`/`resolveHaul`/`sanitizeState`/`doPrestige`) — it is already dependency-free and trivially testable.

---

## 5. Certified known-good (verified in the post-patch source)

**Patch 1 — "Stop the 5 Hz rebuild": VERIFIED.**
- Sync effect (`App.tsx` ~L268–285) dependency array is fully granular — the bare `game` dep is gone.
- Every engine setter guards unchanged values: `setSector`, `setRigs` (count-tuple compare), `setShipTier`, `setBatterySaver`, `setReducedMotion` (`engine.ts` ~L790–830). Every audio setter guards: `setSector`, `setMuted`, `setCathedral` (with clamping), `setVolumes` (triple compare), `setReduced` (`audio.ts` ~L344–380).
- Reverb IRs are cached per sector (`irCache`, `audio.ts` ~L59–62, `cachedIR` ~L115–122): generated at most once per sector, selected thereafter; steady state performs zero `makeIR` calls and zero live-buffer swaps.
- `layoutRigs` and `setShipTier` dispose removed geometries (`disposeGeometries`, `engine.ts` ~L374–380) and correctly do **not** dispose the shared `M` materials.

**Patch 2 — "Kill the remaining deterministic clicks": VERIFIED.**
- `noiseBurst` has both the raised-cosine buffer head and the matching 4 ms gain attack (`audio.ts` ~L221–245).
- Ambience buffer is wrap-crossfaded over a 0.5 s fade (`audio.ts` ~L258–275) — the 4 s loop point is continuous.
- `new AudioContext({ latencyHint: "interactive" })` (`audio.ts` ~L131).
- Scheduler re-anchor (`audio.ts` ~L302–312): stale bars are dropped with the chord counter advanced — no past-scheduling after stalls.

**Patch 3 — "Make steady-state graphics honest": VERIFIED.**
- `composer.setPixelRatio(dpr)` is called in `resize()` alongside `setSize` (`engine.ts` ~L610–620); bloom threshold is back to 1.0 at construction.
- `engine.pause()`/`resume()` are wired to sheet/vignette/report/contract state (`App.tsx` overlay effect ~L295–303); idle and battery-saver rendering is half-rate with dt accumulated across the skipped frame.
- Sky shader is baked to a 1024×512 render target and sampled per frame; rebakes occur only during the 1.2 s palette lerp or on a reduced-motion sector snap — never in steady state.
- Both engines honour `document.hidden`; DPR is capped (2, or 1.25 in battery saver) in both `engine.ts` and `fallback2d.ts`.

**Save/server design (by inspection):**
- Server is the clock authority; offline grant is grant-once (restamp-and-persist before returning, so a lost response can't double-grant on retry), capped (8–12 h), rate-bounded by an independent rig-derived ceiling (`idleRateBound`) rather than trusting the client's reported rate, and `clampState` bounds every currency/skill/rig scalar.
- Load failure has a real user-facing path: error screen with retry (`App.tsx` ~L970–980), `retry: 2` on the query.
- `logic.ts` is pure and deterministic where it matters: `derive`, `resolveHaul` (single source for settlement), `successChance` clamping, `doPrestige`, and seeded expedition RNG are all side-effect-free functions of state.
- Audio architecture fundamentals remain sound (as in v1): single context created in a user gesture, one shared convolver with `normalize = false`, all buffers at `ctx.sampleRate`, audio-clock-based scheduler.
- The forced-2D path (`?void2d=1` on a fresh canvas) and the fallback's own timer/observer cleanup are correct — the fallback is a complete, playable implementation, not a stub. Its defect (SW-01) is purely in how it is *reached* from a WebGL canvas.
- Boot effect cleanup is complete: context-loss listener removed, engine and audio disposed, refs nulled.

---

## 6. FRR vote

### **NO-GO**

**Single biggest reason:** SW-01 — the game's only recovery path for WebGL failure / context loss cannot execute: the 2D fallback is constructed on a canvas whose context mode is already locked to WebGL, so `getContext("2d")` returns null and the fallback crashes on entry, in both of the situations it exists for. A known-broken backup for a known failure mode is a textbook NO-GO in a flight readiness review, regardless of how well the primary path performs — and the primary path (Patches 1–3) is genuinely good.

**Path to GO:** fix SW-01 (fresh canvas element for the fallback + a probe that actually exercises both entry points) and SW-03 (import brick) — both are small, bounded changes. SW-02/SW-04/SW-05 can fly as documented actions with owners if SW-01/SW-03 close, which would make this a GO-with-actions at the next board.

**Verification-coverage verdict (separate, as requested): INADEQUATE** — no automated tests, no CI, client typecheck red and unenforced, audits are smoke-only and demonstrably cannot detect this game's historical worst defect class. See §4 for the minimum viable bar.
