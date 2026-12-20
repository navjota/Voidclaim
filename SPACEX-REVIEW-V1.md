# Voidclaim Tycoon — Flight Readiness Review (SpaceX-style board review)

**Board convened:** 21 Dec 2026 (AEDT), at Navjot's request: *"Review whole game as if it were to be checked by spacex elite engineers."*
**Vehicle:** `voidclaim-tycoon-2` — v1 + 3 performance patches + PM P0 fixes, all live. PM P1 fixes were in flight during this review and were not assessed; findings overlapping P1 scope are marked.
**Board:** Chief Engineer (coordinator) + 4 discipline reviewers. Full discipline reports: `spacex-review/01-systems-requirements.md` (SYS), `02-reliability-fmea.md` (REL), `03-software-verification.md` (SW), `04-mission-ops-telemetry.md` (OPS).
**Method:** Read-only. No game code, artifact, or save was edited by this board.

---

## 1. GO / NO-GO poll

| Discipline | Vote | Single biggest reason |
|---|---|---|
| Systems / Requirements | **GO with actions** | The frozen core (economy constants, prestige maths, offline model, event formulae, save schema) traces to spec almost line-for-line; every defect is a bounded enforcement/completeness gap. |
| Reliability / Failure Modes | **NO-GO** | REL-01: the persisted expedition "resume" recovers nothing — on a routine mobile reload the run, its progress, and its launch consumables are silently destroyed while the game announces it resumed. |
| Software / Verification | **NO-GO** | SW-01: the WebGL-failure fallback cannot execute — it requests a 2D context on a canvas that already hosted WebGL, which returns null; the recovery path is dead code in exactly the situations it exists for. Verification coverage is also inadequate (no tests, no CI, typecheck currently red). |
| Mission Ops / Telemetry | **GO with actions** | Tonight's safety came from manual crew discipline compensating for zero telemetry and no save backup; the first corrupted save would be undiagnosable and unrecoverable. |

**BOARD RESULT: NO-GO for the next public release** (two disciplines NO-GO; FRR rules: any NO-GO discipline holds the launch).
**Board clarification:** this is a NO-GO for *wider release*, not a grounding order. The vehicle is cleared to continue current operations — Navjot's own single-player use — because every Critical finding needs either a rare trigger (save corruption), a hardware/driver failure mode not yet observed (WebGL context loss), or a crafted input. The Must-Fix list in §4 closes before any wider release.

---

## 2. Findings (board numbering SX-xx; discipline source IDs in brackets)

### Critical

**SX-01 — Critical — A corrupted save is silently converted to a fresh company and overwritten** [REL-02, OPS-03]
- Evidence: `server/src/actions.ts` `get_state` catches a `JSON.parse` failure and returns `state: null` — indistinguishable from "no save exists." `App.tsx` load effect then substitutes `freshState()`, and autosave overwrites the single row within seconds.
- Scenario: the one save row's JSON is damaged by anything outside the game's control. The server's own header promises it "never wipes a save it half-understands" — for the unparseable case it does exactly that, one step removed. No backup, quarantine, or checksum exists (see SX-03).
- Corrective action (≤3 changes): (1) `get_state` returns a distinct `corrupt: true` signal instead of `state: null` on parse failure; (2) client shows a "save damaged" state and does **not** autosave over it; (3) server preserves the raw corrupt payload in a quarantine field/row when this occurs.

**SX-02 — Critical — The WebGL 2D fallback cannot start on a canvas that has hosted WebGL; context-loss recovery is dead code** [SW-01, SW-06]
- Evidence: `fallback2d.ts:14` — `getContext("2d")!` on the same canvas that already returned a WebGL context. A canvas's context mode is locked for life; the call returns null and the fallback crashes on entry. No `webglcontextrestored` listener exists anywhere; the loss counter never resets. `engine.dispose()` also frees almost nothing (no scene traverse, no composer disposal, no `forceContextLoss`).
- Scenario: a player's GPU/driver drops the WebGL context mid-session (the exact failure the fallback was built for) → the recovery path itself crashes → black screen instead of the graceful 2D mode that audits "verified" (only ever probed via `?void2d=1` on a fresh canvas).
- Corrective action (≤3 changes): (1) mount the fallback on a **new** canvas element; (2) add `webglcontextlost`/`restored` handling with a resetting loss counter; (3) complete `engine.dispose()` (traverse + composer + `forceContextLoss`).

**SX-03 — Critical — No telemetry: a bug tonight is undiagnosable** [OPS-01, OPS-12]
- Evidence: grep-verified **0 `console.*` calls** in all client + server source; server actions log nothing; no error IDs, no `onerror` handler, no build stamp (SX-11). Audit/harness records exist only at build time.
- Scenario: a player reports "my save broke." The entire evidence base is their memory plus the current save row — which the failure itself may have already overwritten (SX-01).
- Corrective action (≤3 changes): (1) a minimal client error hook (`window.onerror` + action-failure logging to a server action that appends to a log table/row); (2) server logs each `get_state` parse failure and offline grant (amount + elapsed); (3) show the build version in Settings (with SX-11).

**SX-04 — Critical — Single-row save, no backup anywhere** [OPS-04, OPS-09, OPS-10]
- Evidence: one row (`game_save id=1`) in one `app.db`, overwritten in place on every save. The only copy-out is the player's manual Export JSON — which P1 is about to move behind an "Advanced" disclosure (noted: keep Export reachable; it is currently the only self-repair tool).
- Scenario: SX-01, a save-poisoning patch, or artifact deletion = total, unrecoverable loss of the player's company. Artifact deletion is total data loss by design (OPS-10).
- Corrective action (≤3 changes): (1) server keeps a rolling previous-save copy (write prior `stateJson` to a backup row before overwrite, keep last ~5); (2) `get_state` offers the backup when the primary is corrupt (pairs with SX-01); (3) document the restore procedure in Game Dev Room.

### Major

**SX-05 — Major (× High likelihood) — The "resumed expedition" does not exist** [REL-01, SYS-04]
- Evidence: `App.tsx` `launchExpedition` writes `pendingExpedition` once at launch (frozen launch values; `drillTap`/`chooseEvent` never update it); its only read is the load-effect toast *"Expedition resumed where you left it — same claim, same luck."* Nothing reconstructs a run from it. Relaunch increments `stats.expeditions`, changing the seed — the anti-reroll promise fails both ways.
- Scenario: player launches a 45–75 s expedition, drills, answers an event, phone reloads (eviction/refresh — routine on mobile). Run progress is gone, launch consumables (Drill Bit, Snore Bubble, Borrowed Map, etc.) were already deducted and are not refunded, and the game tells them it resumed.
- Corrective action (≤3 changes): (1) persist run progress (tapBonus, haulMod, eventsDone, xpBank, phase timing) into `pendingExpedition` on every event/drill mutation; (2) rebuild and re-enter the run on load from that marker; (3) interim minimum if (1)–(2) are deferred: refund launch consumables on orphan detection and change the toast copy to tell the truth. **Board position: the copy fix alone does not close this finding for release.**

**SX-06 — Major — Save path has no ordering, sequencing, or working retry** [REL-03, REL-04, SW-02, OPS-06, OPS-11]
- Evidence: `saveNow` clears `dirtyRef` **before** the mutation is sent; `onError` shows *"Save hiccup — will retry"* but nothing retries or re-dirties. Server `storeSave` is an unconditional upsert — no generation/sequence. Concurrent saves can land out of order (older snapshot wins); a pre-reset in-flight save can resurrect a deleted company. (Partial mitigation, noted by REL: in an ongoing session the next mutation usually re-dirties, and forced saves fire on hide/unload — the gap is failed-save → no further mutation → close.)
- Corrective action (≤3 changes): (1) clear `dirtyRef` only on mutation success; on error re-dirty + schedule one retry; (2) add a client save sequence number, server rejects/ignores saves older than the last applied; (3) cancel/invalidate pending saves on reset.

**SX-07 — Major — Save import is shallow-validated: economy exploits and a crash-loop brick** [REL-05, REL-06, SW-03, SYS-03]
- Evidence: `logic.ts` `sanitizeState`/`derive` — perks apply with no level gate; `claimsUnlocked`/`selectedClaim` ungated (claim 5 launchable at no prestige); `tech.owned` never deduplicated (duplicate nodes multi-pay respec/prestige Lumen refunds — also reachable in normal play via SX-08); `tech.lumen` unclamped on client **and** server (`Infinity` → stored as `null` → Tech permanently broken); raw timed `flags` importable (permanent ×2 boosts); server `clampState` only clamps scalars, no monotonicity/plausibility (an edited save can carry +300,000% yield within clamps). SW-03 adds: import is persisted before ever being rendered — a malformed import (e.g. `tech.owned: 42`) crash-loops every load and bricks the server save.
- Scenario: an honest player importing a hand-edited, truncated-repaired, or cross-version export can poison or brick their save; a dishonest one can mint the endgame. Import is also the support path for save recovery — it must be safer than the game.
- Corrective action (≤3 changes): (1) deep-validate imports (type/allowlist checks on nested progression fields, dedupe `tech.owned`, clamp `tech.lumen`, finiteness sweep, gate perks/claims by recorded levels/runLifetime); (2) render-validate an imported state in memory before persisting it; (3) server mirrors the nested clamps in `clampState`.

**SX-08 — Major — Prestige mid-expedition leaves the old run alive; it can settle into the new run** [REL-07]
- Evidence: `doPrestigeNow` sets phase idle but never clears `expRef`/`exp`/`currentEvent`; `chooseEvent`'s 1.9 s result timeout does `if (expRef.current) setPhase("mine")` unconditionally. The Prestige sheet is reachable during flight/mine/event phases.
- Scenario: prestige during an event's result pause → the pending timeout revives the pre-prestige expedition inside the new run, on a possibly un-chartered claim, and its haul settles into the new run's `runLifetime` — unearned progress toward the next prestige.
- Corrective action (≤3 changes): (1) `doPrestigeNow` tears down the expedition (clear `expRef`, `exp`, `currentEvent`, pending timeout); (2) guard the result timeout by run generation; (3) disable prestige entry while phase ≠ idle (defence in depth with (1)).

**SX-09 — Major — Most purchases validate a stale snapshot and deduct unconditionally: double-fire double-charges and double-grants** [REL-08, REL-09]
- Evidence: `buyClaim`/`buyShip`/`buyUpgrade`/`lightTech` check the render-time snapshot and deduct inside `mutate()` with no re-check — unlike `buyRig`, which re-checks inside its mutation (the correct pattern, KG-7). `lightTech` pushes the node id unchecked → duplicate nodes feed SX-07's refund bug without any import. Event choices and the offline Collect button have the same shape (async state guards, no synchronous lock).
- Corrective action (≤3 changes): (1) move affordability/ownership re-checks inside the mutation for all four actions (copy the `buyRig` pattern); (2) make `lightTech` idempotent (no-op if already owned); (3) add ref-based synchronous locks to `chooseEvent`/`collectOffline`.

**SX-10 — Major — The React re-render storm survived Patch 1** [SW-04]
- Evidence: the tick guard (`idleGain > 0 || dt > 0`) is still vacuous, so the whole 2,300-line App tree re-renders 5×/s; `derived` churn restarts the keyboard listener and the gamepad rAF poll 5×/s — a held gamepad button re-fires every 200 ms. Patch 1 genuinely killed the engine/audio setter cascade (verified, §3); it did not fix this layer. (Scheduling note: memoisation work here touches the same render tree as P1-1's Next Goal line — sequence it after P1 lands.)
- Scenario: constant battery/CPU burn on the player's phone for zero state change; gamepad input repeats actions unintentionally.
- Corrective action (≤3 changes): (1) skip the tick state update when nothing changed (real guard on idle gain + phase); (2) stabilise `derived` (memoise on the fields the listeners actually consume); (3) edge-detect gamepad buttons against a persistent ref, not a restarted poll.

**SX-11 — Major — No build version a player or operator can see** [OPS-02]
- Evidence: `package.json` has no version field; `space.json` carries only the platform version. "Version 2" in the product is the *save schema*, not the build. At least 7 live builds shipped tonight are indistinguishable in a bug report.
- Corrective action (≤3 changes): (1) stamp a build version/date into the client bundle at build time; (2) display it in Settings (and include it in Export JSON); (3) record it in the Game Dev Room log entry for each patch (process already exists — add the field).

**SX-12 — Major — Verification coverage is inadequate; nothing would catch tonight's worst defects returning** [SW §4]
- Evidence: zero test files, no CI, the build does not run typecheck — and the client typecheck is **currently red** (2 pre-existing TS6133 errors, `logic.ts:114,126`; server clean, verified by the SW reviewer running `tsc --noEmit`). The 15 `audits/` runs are smoke-only (0 console errors / 0 overflow) and demonstrably cannot detect this game's worst historical defect — the 5 Hz cascade passed them while live. No existing check would catch SX-02, SX-06, or SX-07 regressing.
- Corrective action (≤3 changes): (1) fix the 2 type errors and gate builds on a green typecheck; (2) add one regression probe that counts engine/audio setter invocations + `makeIR` calls over N ticks (the cascade detector); (3) add pure-function unit tests over `logic.ts` (prestige maths, offline grant, `sanitizeState` against hostile fixtures) — `logic.ts` is pure/deterministic and cheap to test.

**SX-13 — Major — Event losses can reach −30% of a haul; the promise is −10%** [SYS-01]
- Evidence: `chooseEvent` caps each event at −10% (code-true), but `resolveHaul`'s accumulated event-mod floor is −0.30 across a 3-event run. Spec and the shipped Help text promise "you can never lose more than 10%."
- Corrective action (≤3 changes): (1) change the `resolveHaul` floor to −0.10 **or** correct the spec/Help copy to "−10% per event, −30% per run" — board recommends fixing the code: the promise is the product's trust line; (2) add the floor value to the `logic.ts` tests from SX-12.

**SX-14 — Major — Charter honours advertised in the UI are mostly unimplemented** [SYS-02]
- Evidence: honours at 25/50/200/400 lifetime shards are advertised on the Prestige sheet; `doPrestige` implements only the 10- and 100-shard thresholds.
- Corrective action (≤3 changes): (1) implement the missing thresholds in `doPrestige` (same pattern as existing checks); (2) until then, remove the unimplemented honours from the sheet copy; (3) — do (1), it's small.

**SX-15 — Major — Deb's Borrowed Map is consumed but its effect is never applied** [SYS-05]
- Evidence: the consumable is deducted at launch; the "one extra event / richer ore" effect exists nowhere in the expedition code.
- Corrective action (≤3 changes): (1) apply the documented effect in expedition setup (extra event slot + ore-tier bias) **or** stop deducting it and remove it from sale; (2) if implemented, cover it in the `logic.ts` tests (SX-12).

**SX-16 — Major — Hidden-but-open tab earns ~3% of rig rate and is never reconciled in-session** [SW-05, REL-12]
- Evidence: tick `dt` is clamped to 2 s per wake-up under browser throttling; idle gain is `idlePerSec × dt` only; the offline grant runs only on page load (`get_state`). An hour in a background tab returns a few minutes of earnings, recoverable only by a reload the UI never suggests. Loss only, never duplication.
- Corrective action (≤3 changes): (1) on `visibilitychange`→visible, compute elapsed from a stored wall-clock stamp and credit the difference (same 50%/cap rules as offline, or direct the player to reload with copy); (2) cap the catch-up by the same server-stamped logic on next save/load.

**SX-17 — Major × Low — Offline grant-once is not transactional** [REL-10]
- Evidence: `get_state` read → compute → restamp/persist is not atomic; concurrent loads (two devices/tabs, retry races) can double-count or lose the grant in interleavings with a live session's `save_state`. Sequential case is sound (restamp-before-return, 120 s threshold — §3).
- Corrective action (≤3 changes): (1) make the grant a conditional update (only grant if `lastSeenEpochMs` still equals the value read); (2) have `save_state` reject a stale `lastSeenEpochMs` lineage (shares the sequence mechanism with SX-06).

### Minor findings (board-accepted, scheduled after Must/Should-Fix)

| Board ref | Finding | Source |
|---|---|---|
| SX-18 | Lumen economy diverges from tech spec both ways (level-up +3✦ missing; un-specced +3/claim present) | SYS-06 |
| SX-19 | Sector ore-mix bias missing; `seenEvents` not reset at prestige | SYS-07 |
| SX-20 | Expedition duration floor ~18 s vs frozen 45–75 s band — intentional change, needs spec re-freeze, not silent drift | SYS-08 |
| SX-21 | Haul variance ±12% vs spec ±25% (documented only in a code comment) | SYS-09 |
| SX-22 | Tech-tree skill/claim/rig gates unenforced; several node effects simplified vs spec | SYS-10 |
| SX-23 | Power-up divergences: Candleflare free-unlock; Greg's Blessing effect substitution | SYS-11 |
| SX-24 | Offline modal threshold 2 min vs spec 5; offline XP capped at 60 min not 8 h | SYS-12 |
| SX-25 | Reset discards settings (spec says preserve); no free Calling switch at prestige | SYS-13 |
| SX-26 | Per-ore haul values split by units, not value — *overlaps P1-2 (haul report, in flight)* | SYS-14 |
| SX-27 | Offline saved rate ignores active boosts (dead `? 1 : 1` ternary; also halved overtime earnings) | REL-11, SW-10 |
| SX-28 | Device-clock changes stretch/expire timed boosts and cooldowns (offline earnings are immune — server clock) | REL-13 |
| SX-29 | Reset leaves stale UI state (offline report/event) and skips the new-player contract — *partially overlaps P1* | REL-14 |
| SX-30 | Server clamps silently truncate legitimate endgame numbers (shards cap 100k vs ~316k projected); client keeps counting in memory | REL-15 |
| SX-31 | No schema-version gate: version is forced to 2, never checked — latent until v3 exists | REL-16 |
| SX-32 | `saveNow` correctness rests on the setState updater having run synchronously (works in practice; eventual persistence via heartbeat) | REL-17 |
| SX-33 | Audio lifecycle: no background suspend, no iOS `interrupted` recovery (carried from CODE-REVIEW-V1 A-sec-4, never patched) | REL-18, SW-07 |
| SX-34 | Audio graph hygiene: choir pads bypass voice cap; zero `disconnect()` calls; unstored IR-swap timeout + palette-lerp jump on rapid sector changes | SW-07, SW-08 |
| SX-35 | Timer/listener hygiene: unremoved `beforeunload` listener; unguarded 1.9 s event timeout (rare soft-lock after reset); prestige hold-timer not cleared on unmount | SW-09 |
| SX-36 | No local save fallback; load failure offers only a retry button | SW-11 |
| SX-37 | Rollback is possible in principle (artifact restore preserves app data; schema stayed v2/back-compat) but **unverified**: version list never enumerated, no test restore ever performed | OPS-05 |
| SX-38 | `get_state` is mutating (grant + restamp) — inspection changes the thing inspected; support procedure undocumented | OPS-07 |
| SX-39 | Patch process is a person, not a system: unwritten rules, manual save-restores after live probing, stale `voidclaim-tycoon/` v1 tree still beside the live one | OPS-08 |
| SX-40 | Event/Collect double-fire before React guards flush (subsumed for purchases by SX-09; these two paths remain) | REL-09 |

---

## 3. Known good — systems the board certifies as flight-proven

**Flight heritage (device-confirmed by Navjot, 21 Dec 2026):** the 3 performance patches closed the 5 Hz cascade, the audio clicking, and the lag — confirmed on the player's actual device ("works better now and no lag"; "audio clicking is gone"). All three patches were re-verified **in the post-patch source** by the SW reviewer: granular sync-effect deps with no bare `game`, every engine/audio setter value-guarded, per-sector reverb IR cache (zero steady-state regeneration), geometry disposal in `layoutRigs`/`setShipTier` with shared materials preserved, noise-burst ramp + ambience crossfade + `latencyHint: "interactive"` + scheduler re-anchor, composer pixel-ratio sync + bloom threshold 1.0, pause-under-overlay, half-rate idle rendering, baked sky texture.

**Requirements traceability (SYS):** ore prices and start state exact vs spec; rig/ship/claim tables exact (including the first-rig subsidy formula); XP curve and (lvl−1)×2% skill effects exact; prestige threshold/shard formula/+3%-per-shard (applied to yield, price *and* rigs), keep/reset lists, and 30% Lumen refund exact; 14 events with safe options, exact check formula `clamp(50+5(lvl−DC),35,95)`, scripted first event, no in-run repeats; tap cap +25% with diminishing returns; power-up pool cap and cooldowns exact; tech tier costs and respec terms exact; save v2 = frozen v1 + specced amendments; 15 s save heartbeat.

**Offline earnings model (REL KG-1/2, verified in `server/src/actions.ts` by the coordinator):** server-clock authority (device clock cannot inflate), negative elapsed clamped to 0, 8–12 h cap enforced server-side regardless of client input, 50% rate, client-reported rate bounded by an independent rig-derived ceiling, grant-once via restamp-before-return with a 120 s minimum threshold. The maths is sound; the residual risks are concurrency (SX-17) and boost under-reporting (SX-27), not the model.

**Save integrity basics (REL KG-3/4/11):** single-row atomic upsert of a complete snapshot (no partial-write path); parseable-but-hostile saves are clamped, not wiped, on both client and server; reset and import are double-tap armed; old exports cannot farm offline time (server restamps on save).

**Expedition integrity (REL KG-5/6/8/9):** monotonic `performance.now()` clock, genuinely paused during events; settlement is single-fire (abort/timer cannot double-settle); prestige boundary arithmetic is exact (≥₡1M gate, exactly 10 shards at exactly ₡1M, no double-fire); loss floors are enforced in settlement code, not just in copy (per-event −10% is code-true — the *cumulative* promise is SX-13).

**`buyRig` (REL KG-7):** the correct purchase pattern — cost, free-rig perk, and balance re-evaluated inside the mutation. SX-09 is "make the other four actions do what `buyRig` already does."

**Operations (OPS):** field-level save baseline captured before every patch and re-verified after; credit deltas honestly attributed to offline grants; approval gates held all night (nothing built unapproved); ≤3-change named patches; grep regression-verification of prior patches after each new one; fresh-save + existing-save dual probing; unexercised items honestly labelled "code evidence only" (e.g. the shard toast); minute-accurate timestamped chronology in Game Dev Room / CHRONOLOGY.md as the log of record.

---

## 4. Required actions before "next launch" (next public release)

### Must-Fix (NO-GO items — launch holds until all close)

1. **SX-01 + SX-04 — Save survival package.** Corrupt saves are quarantined and signalled, never silently overwritten; a rolling backup of the save exists server-side. (One patch train: server `get_state`/`storeSave` + client damaged-save state.)
2. **SX-02 — Fallback that actually falls back.** 2D fallback on a fresh canvas + context lost/restored handling + real `engine.dispose()`.
3. **SX-05 — Expedition resume, for real.** Persist run progress and rebuild the run on load — or, as an interim the board accepts only with a re-poll, refund-and-tell-the-truth. The current toast copy may not ship to new players.
4. **SX-06 — Save ordering + honest retry.** Dirty flag cleared on success only, one scheduled retry, save sequence numbers, reset invalidates in-flight saves.
5. **SX-07 — Import hardening.** Deep validation before persist; nested clamps mirrored server-side. (This is also the support-recovery path — it gates any save-support promise.)
6. **SX-08 — Prestige tears down the expedition.** Small, isolated, economy-affecting: fix with the SX-05 patch train.

### Should-Fix (GO-with-actions — schedule in the next patch trains, in order)

7. **SX-12 — Verification floor.** Green enforced typecheck (fix the 2 errors), cascade regression probe, `logic.ts` unit tests. Cheap, and it protects every fix above.
8. **SX-03 + SX-11 — Minimum telemetry + build stamp.** Error hook, server grant/parse-failure logging, version visible in Settings/Export.
9. **SX-09 — Purchase idempotency.** Copy the `buyRig` pattern to the other four actions.
10. **SX-13 / SX-14 / SX-15 — Promise-keeping.** −10% cumulative cap (code fix), charter honours implemented, Borrowed Map effect implemented (or the item withdrawn from sale).
11. **SX-10 — React tick storm.** After P1 lands (shared render tree).
12. **SX-16 — Background-tab reconciliation.**
13. **SX-17 — Transactional offline grant** (shares SX-06's sequence mechanism).
14. **SX-37 — Prove rollback once.** Enumerate saved versions, perform one test restore of the code, document save behaviour across it.
15. Minors SX-18…SX-40 as filler work per patch train, with SX-20/SX-21 (spec re-freeze for duration/variance) closed by a documentation decision, not code.

**Board sign-off:** Vehicle is sound at its core — the spec-traced economy, the server-stamped offline model, and the patched performance stack are genuinely flight-proven, and tonight's operating discipline was exemplary. The NO-GO is narrow and specific: the game cannot yet survive its own failure modes (corrupt save, dead GPU context, mid-flight reload) and cannot prove a regression hasn't returned. Close the six Must-Fix items and this board reconvenes with a strong expectation of GO.

*— Chief Engineer, FRR Board, 21 Dec 2026 (AEDT). Discipline reports: `spacex-review/01–04`.*
