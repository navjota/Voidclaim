# Voidclaim Tycoon v1 — Architecture & Code-Quality Review (Reviewer #4)

Scope: structure, coupling, duplicated work, dead code, and hot-path anti-patterns — **only** where they
have real impact on performance, audio, graphics, or the ability to fix those. Source reviewed is the
shipped artifact `~/workspace/ts-spaces/voidclaim-tycoon-2/` (slug `voidclaim-tycoon-2`). Read-only
review; no game files were modified.

**Headline:** the audio clicks (P1) and the under-optimised graphics (P2) are not two independent
problems. They share one structural root cause — Finding A1 — a React effect in `App.tsx` that
re-synchronises *everything* into the engine and audio modules on *every* game-state change, and the
game state changes 5 times per second by design. Several of the calls that effect makes are
"rebuild the world" operations (rebuild all rig meshes, rebuild the ship, resize the renderer and
reallocate the bloom composer's render targets, regenerate the reverb impulse response). Run at
5 Hz, they saturate the main thread and the GPU, which is exactly the environment in which a
main-thread WebAudio lookahead scheduler clicks and a WebGL scene drops frames. **Fix A1 first; the
specialist reviewers' fixes will not land cleanly until it is fixed.**

---

## A. Module boundaries and coupling — who owns what

Current ownership, as shipped:

| Concern | Owner | Evidence |
|---|---|---|
| Game loop (economy/expedition clock) | `App.tsx` — a 200 ms `setInterval` | `App.tsx:478` |
| Render loop | `engine.ts` / `fallback2d.ts` — own `requestAnimationFrame` | `engine.ts:585–587`, `fallback2d.ts:146–148` |
| Music scheduler | `audio.ts` — a 90 ms `setInterval` with 0.35 s lookahead | `audio.ts:143`, `audio.ts:265` |
| Gamepad poll | `App.tsx` — a third, independent rAF loop | `App.tsx:~866` (gamepad `useEffect`) |
| Game state | React state in `App.tsx` (`useState<GameState>`), mirrored into `gameRef` | `App.tsx:84–86` |
| Expedition state | React state (`exp`) mirrored into `expRef`, mutated imperatively between renders | `App.tsx:91–92`, tick at `App.tsx:505–528` |
| Derived stats | Nobody — recomputed ad hoc by every consumer (see D1) | `logic.ts:33`, call sites throughout `App.tsx` |
| Sector/quality fan-out | `App.tsx` — one effect pushes sector/settings into engine **and** audio | `App.tsx:228–248` |

So there are **four unsynchronised clocks** (200 ms tick, engine rAF, 90 ms audio interval, gamepad
rAF) and **no single owner of "current sector / current settings"** — `App.tsx` fans the same values
out to three modules that each keep their own copy (`PALETTES` in `engine.ts:27–32`, `SECTOR_SKIES`
in `fallback2d.ts:6–11`, `SECTORS` in `audio.ts:15–22`, `SECTORS` names in `data.ts:262–267`).
That fan-out effect is where the architecture fails in practice (A1).

---

## P0 / P1 findings

### A1 — P0: The engine/audio "sync effect" re-runs on every state change and calls rebuild-class operations at 5 Hz

**Evidence.** `App.tsx:228–248`:

```ts
useEffect(() => {
  if (!game) return;
  const e = engineRef.current;
  if (e) {
    e.setSector(game.sector);
    e.setRigs(game.rigs.mk1, game.rigs.mk2, game.rigs.mk3);
    e.setShipTier(game.shipTier);
    e.setReducedMotion(game.settings.reducedMotion);
    e.setBatterySaver(game.settings.batterySaver);
  }
  const a = audioRef.current;
  if (a) {
    a.setSector(game.sector);
    a.setMuted(game.settings.muted);
    a.setCathedral(game.settings.cathedral);
    a.setVolumes(game.settings.music, game.settings.sfx, game.settings.ambience);
    a.setReduced(game.settings.reducedMotion);
  }
}, [game?.sector, game?.rigs.mk1, /* … */ game?.settings.ambience, game]);   // ← `game` itself is a dep
```

The dependency array ends with **`game`**, so the granular deps above it are meaningless: the effect
re-runs whenever the state object identity changes. State identity changes on **every `mutate()`**
(`App.tsx:122–133` always clones), and the main tick mutates unconditionally every 200 ms (see A2).
So this effect fires **5×/second, forever**, and each firing does the following:

1. **`e.setRigs(...)` → full rig rebuild.** `engine.ts:373–385` (`layoutRigs`) removes every rig group
   and calls `buildRig()` (`engine.ts:318–372`) afresh — new `ExtrudeGeometry`, `ShapeGeometry`,
   `CircleGeometry`, `TorusGeometry`, `ConeGeometry`, `CylinderGeometry`, `SphereGeometry` per rig,
   up to 6 rigs, **5 times a second**. That is continuous geometry construction, GC pressure and GPU
   buffer upload on the main thread. Worse, nothing is ever disposed (see A3), so it is also a leak.
2. **`e.setShipTier(...)` → full ship rebuild.** `engine.ts:748–751`: `ship.clear()` plus
   `buildShip(...)` — the entire ship's geometry rebuilt 5×/second, again undisposed.
3. **`e.setBatterySaver(...)` → renderer + composer resize.** `engine.ts:757`:
   `setBatterySaver(v) { batterySaver = v; resize(); }`, and `resize()` (`engine.ts:566–576`) calls
   `renderer.setPixelRatio`, `renderer.setSize` **and `composer?.setSize(w, h)`**. Resizing an
   `EffectComposer` reallocates its render targets. Doing that 5×/second is a standing GPU stall —
   this alone can account for the "graphics not optimised" feel regardless of scene complexity.
   (The 2D fallback has the same shape: `fallback2d.ts:296` → `resize()` sets `canvas.width/height`,
   which clears and reallocates the canvas backing store.)
4. **`a.setSector(...)` → reverb impulse-response regeneration.** `audio.ts:299–306`: every call
   schedules `window.setTimeout(..., 60)` that runs `makeIR(sec)` and assigns `reverb.buffer`.
   `makeIR` (`audio.ts:69–89`) synthesises 2 channels × `t60 × sampleRate` samples — up to
   5.0 s × 48 kHz ≈ **480 000 samples with a per-sample `Math.exp`** — and it is being queued 5×/second.
   That is near-continuous main-thread DSP work competing with the music scheduler's own 90 ms
   interval, plus repeated mid-playback `ConvolverNode.buffer` swaps, which are a textbook source of
   **clicks/discontinuities in the wet signal**. This is the single most probable structural cause of
   the reported audio clicking, and it fires even when the sector has not changed.
5. **`e.setSector(...)` → palette transition restarts.** `engine.ts:737–747` resets `paletteT = 0` on
   every call, so the 1.2 s palette lerp is perpetually restarting (visually mostly harmless because
   `paletteFrom` is re-snapshotted from the same sector, but it keeps the per-frame lerp branch and
   its allocations — A5 — permanently active).

**Impact.** Continuous main-thread + GPU churn at 5 Hz: frame drops in the WebGL scene, GC pauses,
and starvation of the audio scheduler interval — i.e. both user-reported symptoms, from one dep array.

**Fix.** Split this into per-concern effects with honest deps, and make every setter idempotent/cheap:
- `useEffect(..., [game?.sector])` → `engine.setSector` + `audio.setSector` only.
- `useEffect(..., [game?.rigs.mk1, game?.rigs.mk2, game?.rigs.mk3])` → `engine.setRigs` only.
- `useEffect(..., [game?.shipTier])` → `engine.setShipTier` only.
- Settings fields each get their own effect (or one effect keyed on the individual primitives, **without `game`**).
- Defence in depth in the modules themselves: `setSector` early-returns if the sector is unchanged
  (both `engine.ts` and `audio.ts`); `audio.setSector` pre-generates all four IRs once at `unlock()`
  and thereafter only *selects* a cached buffer; `setBatterySaver` early-returns if unchanged and
  never calls `resize()` unconditionally; `layoutRigs` diffs counts instead of rebuilding (see A3).
  With those guards, even a future over-firing effect becomes harmless.

### A2 — P1: The 200 ms main tick deep-clones the entire game state and re-renders the whole app 5×/second, unconditionally

**Evidence.**
- `App.tsx:478–537`: a 200 ms `setInterval` whose body calls `setNowMs(Date.now())` (forces a render)
  and then `mutate(...)` under the guard `if (idleGain > 0 || dt > 0)` (`App.tsx:~489`) — `dt > 0` is
  always true, so the mutation is unconditional, including when the player has no rigs and nothing changed.
- `App.tsx:122–133` (`mutate`): every mutation is `JSON.parse(JSON.stringify(prev))` — a full
  deep clone of the whole `GameState` (skills, perks, tech, sceneViews, seenEvents, flags…) — then a
  `setGame`, which re-renders the single 1 966-line `App` component and all its inline sheet
  components, and re-triggers A1.
- The tick also calls `setExp({ ...e })` on most ticks (`App.tsx:~527`) for expedition progress.
- `saveNow` (`App.tsx:166–176`) does a *second* `JSON.parse(JSON.stringify(s))` per save, and the tick
  sets `dirtyRef.current = true` via every mutate, so the 15 s autosave always has "work" to do.

**Impact.** A guaranteed 5 Hz full-tree React render + deep clone + `derive()` recomputation for the
entire session, in the same main thread that must service the audio scheduler (90 ms interval,
0.35 s lookahead, `audio.ts:143/265`) and the engine's rAF. On a mid-range phone this is the
background load against which every specialist fix has to fight. It also makes profiling misleading:
the engine will look slow partly because React is stealing its frame budget.

**Fix.**
- Accumulate idle credits in a ref and only commit to React state when something *displayed* changes
  materially (e.g. once per second, or when a whole-credit threshold is crossed), or keep a separate
  lightweight `creditsDisplay` state. The economy math does not need React state at 5 Hz.
- Replace JSON clone-on-write with structural sharing: state is a plain object of plain objects —
  `{ ...prev, credits: x, stats: { ...prev.stats, ... } }` per action, or introduce a tiny
  store (zustand-style / `useSyncExternalStore`) so the tick can mutate a ref-owned store and only
  notify subscribers for changed slices.
- Drop `setNowMs` from the tick; drive cooldown labels from a 1 s interval that only exists while a
  sheet/CTA that shows countdowns is mounted.
- Expedition progress bar is already CSS-transitioned (`transition-[width] duration-200`,
  `App.tsx:~1000`); it can be updated at 2 Hz or via a ref-driven DOM style instead of `setExp`.

### A3 — P1: Rebuild paths never dispose GPU resources — geometry leak in engine, compounding A1

**Evidence.** `grep dispose` over `engine.ts` finds only the top-level `dispose()` at
`engine.ts:760–764`, which calls `renderer.dispose()` and disconnects the `ResizeObserver` — nothing
else. Specifically:
- `layoutRigs` (`engine.ts:373–385`) removes rig groups from `rigGroup` but never calls
  `geometry.dispose()` on the ~10 geometries per rig created in `buildRig` (`engine.ts:318–372`).
  (Materials are shared from the `M` table at `engine.ts:96–113`, so those at least are not leaked.)
- `setShipTier` (`engine.ts:748–751`) does `ship.clear()` and rebuilds; the old ship's geometries are
  likewise never disposed.
- Top-level `dispose()` does not traverse the scene disposing geometries/textures, does not dispose
  the `EffectComposer`/bloom render targets, and does not `cancelAnimationFrame` (it relies on the
  `disposed` flag checked at `engine.ts:587` — acceptable, but the rest is not).

**Impact.** At A1's rebuild rate this is an unbounded GPU-memory and buffer-churn leak for the whole
session; even after A1 is fixed, every legitimate rig purchase / ship upgrade leaks. On mobile Safari,
GPU-memory pressure ends in context loss — which the app then "handles" by falling back to 2D (see C2).

**Fix.** Cache geometries: rigs differ only by material/flags, so build the geometry set **once per
mk tier** (3 tiers × the part geometries) and have `layoutRigs` only add/remove groups that reference
cached geometries and shared materials; pool rig groups up to the max of 6. Same for the ship: build
4 tier variants once, toggle visibility / swap the group reference. Add a real teardown traversal in
`dispose()` (geometry, material, texture, composer) for the context-loss swap path.

---

## P1 / P2 — audio structure

### B1 — P1: Audio scheduling lives entirely on the main thread with no isolation from React/engine load

**Evidence.** `audio.ts:143`: `scheduler = window.setInterval(schedule, 90)`;
`audio.ts:260–297` (`schedule`) builds each bar's choir (3 notes × 2 detuned oscillators + filter +
gain + reverb send *per note*, `audio.ts:272–290`), melody and pulses by creating fresh
`OscillatorNode`/`GainNode`/`BiquadFilterNode` graphs at schedule time. `tone()` (`audio.ts:162–189`)
and `noiseBurst()` (`audio.ts:191–209`) similarly allocate nodes — and a **new `AudioBuffer` per
noise burst** (`audio.ts:193–196`, per-sample fill) — on the calling (main) thread. SFX like `drill`
are triggered from React event handlers and the 200 ms tick's call chain.

**Impact.** There is no structural defence: any main-thread stall > ~350 ms (the lookahead at
`audio.ts:265`) produces a gap; shorter stalls during node-graph construction produce the reported
lag/click feel. A1+A2 guarantee such stalls. The audio reviewer can tune envelopes and voice counts,
but as long as scheduling shares a thread with a 5 Hz React render + geometry rebuild storm, clicks
will recur under load.

**Fix.** (1) Fix A1/A2 — that is the isolation fix available in this architecture. (2) Pre-allocate
the reusable noise buffer once at `unlock()` (one 1 s white-noise buffer, looped/offset per burst)
instead of per-burst allocation. (3) Cache the four sector IRs at unlock (see A1). (4) Consider
raising scheduler lookahead modestly once the main thread is quiet — a DSP decision for the audio
reviewer, enabled by A1/A2.

### B2 — P2: No audio lifecycle on page hide / interruption; `pause()`/`resume()` APIs are dead code

**Evidence.** `grep` shows `engine.pause()` / `engine.resume()` (`engine.ts:758–759`,
`fallback2d.ts:297–298`) and `audio.probe()` (`audio.ts:35`) are **never called anywhere** in
`App.tsx`. `App.tsx:541–547` handles `visibilitychange`/`beforeunload` only to *save*. The engine
happens to self-throttle via `document.hidden` checks inside its rAF (`engine.ts:591`,
`fallback2d.ts:151`), but the audio module has no equivalent: the scheduler interval keeps running
while hidden, `schedule()` keeps advancing `nextBar` (muted/hidden behaviour at `audio.ts:261`), and
the looping ambience source (`audio.ts:211–229`) is never suspended. There is no
`ctx.onstatechange` / `"interrupted"` handling for iOS.

**Impact.** Background battery/CPU burn, and on iOS an interrupted `AudioContext` is only ever resumed
as a side effect of the next `unlock()` call (`audio.ts:93–97`) — i.e. the next pointer-down — with no
user-visible signal. It also means the intended pause path exists in both engine implementations but
was never wired, so "pause when hidden" behaviour differs per module by accident.

**Fix.** In the existing `visibilitychange` handler (`App.tsx:542`): call `engine.pause()/resume()`
and add `audio.suspend()/resume()` wrappers around `ctx.suspend()/resume()`; handle
`ctx.onstatechange` to surface a "tap to relight sound" state if the context lands in `interrupted`.

---

## P2 — engine hot path (structural, not WebGL-expert territory)

### C1 — P2: Per-frame scene-graph name lookups and per-frame allocations in `animate()`

**Evidence.** `engine.ts:624–633`: for every rig, every frame — `rig.getObjectByName("drill")`,
`getObjectByName("beacon")`, `getObjectByName("halo")`. `getObjectByName` is a recursive traversal;
with up to 6 rigs that's up to 18 traversals/frame, plus `ship.getObjectByName("flame")`
(`engine.ts:650`), `greg.getObjectByName("fluke")` (`engine.ts:682`) and three
``greg.getObjectByName(`snore${i}`)`` calls with a **template-string allocation** (`engine.ts:684–687`).
Allocations in the frame loop: the palette lerp closure `mix` creates two `new THREE.Color` per call,
× 8 calls/frame while `paletteT < 1` (`engine.ts:603–616`) — and A1 keeps `paletteT` perpetually < 1;
the mining laser allocates `new THREE.Vector3(2.9, ...)` per frame (`engine.ts:665`).

**Impact.** Individually small, but this is unforced per-frame GC/traversal on top of A1/A2; the
`getObjectByName` pattern also makes the frame loop's cost scale with scene-graph size for no reason.

**Fix.** Have `buildRig`/`buildShip`/the Greg block return and cache direct references
(`{ group, drill, beacon, halo }`, `flame`, `fluke`, `snoreDiscs[]`) at build time — a half-hour
refactor that also simplifies A3's pooling. Hoist the laser target into a module-scope temp
(`tmpV`/`tmpV2` already exist at `engine.ts:583–584`), and pre-allocate the two palette `THREE.Color`
temps outside `animate()`.

### C2 — P2: Particle buffers are re-uploaded in full every frame, even when nothing is alive

**Evidence.** `engine.ts:721–736`: the integrate loop runs over all `PMAX = 700` particles every
frame, then unconditionally sets `needsUpdate = true` on **both** the position and colour attributes
(`engine.ts:734–735`) — a full 700×3-float upload of each, every frame, even when `pLife` is all zero.
Colour only ever changes inside `spawn()` (`engine.ts:521–535`), never during integration.

**Fix.** Track a live-count / dirty flag: skip the loop and uploads when no particle is alive; set
`color.needsUpdate` only in `spawn()`; consider `attribute.addUpdateRange` (three 0.170 supports it)
or `setUsage(THREE.DynamicDrawUsage)` on both attributes (currently default static usage, which makes
per-frame uploads the worst-case path for some drivers).

### C3 — P2: Rig bob is integrated, not absolute — frame-rate-dependent drift

**Evidence.** `engine.ts:626`: `rig.position.y += Math.sin(t * 1.4 + phase) * 0.0016 * calm;` — the rig's
Y is *accumulated* from a sine each frame rather than set from its layout base. The layout base Y is
only established in `layoutRigs` (`engine.ts:380`). The accumulated sum's amplitude depends on frame
rate (≈ ±0.07 at 60 fps, double at 30 fps, half at 120 Hz), so rigs bob differently — and can wander
— depending on the device's refresh rate and on the battery-saver frame skip (`engine.ts:592`).
(Contrast the ship, `engine.ts:647–648`, which lerps to a goal and adds a `dt`-scaled bob — the
correct pattern, already in the same function.)

**Fix.** Store `baseY` in `rig.userData` at layout time; set `rig.position.y = baseY + Math.sin(...) * 0.045 * calm`.

### C4 — P2: Error handling around engine creation and context loss is thinner than it looks

**Evidence.**
- `App.tsx:188–198`: the `try { createEngine(canvas) } catch { createFallback2D(canvas) }` only
  catches *synchronous* construction failure. There is no explicit WebGL2 check: `THREE.WebGLRenderer`
  in three 0.170 falls back to WebGL1 or throws depending on path, and `engine.probe()` then reports
  mode `"webgl2"` / `"webgl2+bloom"` unconditionally (`engine.ts:770`) — the mode string the settings
  sheet shows the user can be wrong.
- Context loss: `App.tsx:201–210` counts losses and swaps to the fallback on the 3rd, but (a) there is
  no `webglcontextrestored` listener, so a transient single loss leaves a dead canvas until two more
  occur; (b) the swap calls `engineRef.current.dispose()` — the leaky dispose of A3 — and the boot
  effect's cleanup closure still references the *original* `engine`/`audio` objects
  (`App.tsx:216–222`), so unmount cleanup and the swapped-in fallback are tracked inconsistently;
  (c) `createFallback2D` itself does `canvas.getContext("2d")!` (`fallback2d.ts:15`) — a non-null
  assertion on the last-resort path; if that returns null the fallback throws inside the catch block
  and the game blank-screens, contradicting the module's own header comment ("The game must never
  blank-screen", `fallback2d.ts:1–3`).
- `audio.ts` is better (`unlock()` guards a missing `AudioContext` at `audio.ts:99–101`), but
  `makeIR` and the bus setup use `ctx!` throughout with no guard if context creation partially fails.

**Fix.** Probe `canvas.getContext("webgl2")` explicitly before constructing the engine and route to
the fallback deterministically; report the real mode from `renderer.capabilities.isWebGL2`; add a
`webglcontextrestored` handler that resets the loss counter; keep a single mutable ref to "current
renderer implementation" that both the loss handler and the cleanup use; null-check the 2D context
and, if null, render a DOM message instead of throwing.

---

## P2 — duplicated work and dead code

### D1 — P2: `derive()` is recomputed constantly and inconsistently; one render path re-implements it by hand

**Evidence.** `derive()` (`logic.ts:33–94`) walks all owned tech nodes with `TECH_NODES.find` per id
(`logic.ts:40–43`), all upgrades, all perks/capstones. Call sites in `App.tsx` alone: the `useMemo`
at `App.tsx:102` (invalidated by every state change — i.e. 5 Hz, per A2), plus direct calls at
`App.tsx:170` (every `saveNow`), `268` (launch), `342`, `356`, `420`, `460`, `485` (**every tick**,
in addition to the memo), `570`, `598`, `770`. The tick therefore pays for `derive()` at least twice
per 200 ms, and `finishExpedition`'s mutate uses a `derive(st)` on the *pre-finish* outer state for
some grants and a fresh one inside for others (`App.tsx:342–356`). Separately, the render path
re-implements the haul formula by hand at `App.tsx:906–909` (`haulEstimate`) — a partial copy of
`resolveHaul` (`logic.ts:125–146`) that omits `variance` and `priceBoost`, so the HUD estimate and
the actual payout are computed by two different code paths that can drift.

**Fix.** Compute `Derived` once per state version and pass it down (the `useMemo` already exists —
make the tick, `saveNow` and the action callbacks *take it as an argument* instead of re-deriving;
where a callback genuinely mutates first, derive once after mutation). Replace `haulEstimate` with a
`previewHaul(...)` exported from `logic.ts` next to `resolveHaul` so estimate and settlement share code.

### D2 — P2: Sector presentation is defined four times, in four modules, with a manual fan-out

**Evidence.** `engine.ts:27–32` (`PALETTES`), `fallback2d.ts:6–11` (`SECTOR_SKIES`),
`audio.ts:15–22` (`SECTORS` audio), `data.ts:262–267` (`SECTORS` names) — all indexed by
`sector % 4`, all updated via separate imperative calls from the A1 effect. The rig-list construction
is likewise copy-pasted between `engine.ts:376` and `fallback2d.ts:~238`
(`[...Array(Math.min(6, mk3)).fill(3), ...].slice(0, 6)`).

**Impact.** This duplication is *why* A1's fan-out effect exists in its current shape, and it makes
any sector-related specialist change (e.g. the audio reviewer changing per-sector reverb, the WebGL
reviewer changing per-sector palettes) a four-file edit with no compiler help if one site is missed.

**Fix.** One `SECTOR_PRESENTATION` table in `data.ts`/`content.ts` (palette, sky, audio params, name)
imported by all three render/audio modules; one shared `rigLayoutList(mk1, mk2, mk3)` helper in
`logic.ts` used by both engine implementations (they already share the `EngineApi` type — the shared
behaviour should live with it).

### D3 — P2: Dead code and unused surface (small, but it obscures the live paths)

- `engine.pause()/resume()` and `audio.probe()` — defined in both engine implementations and the
  audio API, **never called** (see B2). `engine.probe()` is called exactly once, for its `mode`
  string (`App.tsx:192`); its fps/draw-call data — the only telemetry that could drive adaptive
  quality (E1) — is discarded.
- `fallback2d.setShipTier()` is a deliberate no-op (`fallback2d.ts:293`) — fine, but undocumented at
  the call site, so A1's 5 Hz call looks meaningful when it isn't.
- `saveNow` contains a dead ternary: `App.tsx:171` —
  `d.idlePerSec * ((s.flags.overtimeUntil ?? 0) > Date.now() ? 1 : 1)` — both branches are `1`, while
  the live tick *does* apply ×2 for overtime (`App.tsx:~487`). So the `idleRatePerSec` persisted for
  the server's offline-earnings calc (`server/src/actions.ts:96–100`) silently disagrees with the
  online rate whenever Choir Overtime is active. Not a perf bug — a correctness bug hiding in a
  duplicated formula (see D1); the fix is to compute the persisted rate in one place.
- `recharts` is a declared dependency (`package.json`) with **zero imports** in `client/src/` — it is
  not in the bundle (good), but it is install/maintenance weight; `abilities.equipped`
  (`data.ts:57`) is written by `freshState` and never read anywhere in the client (equip logic is
  hard-coded preference order in `equippedPowerUps`, `App.tsx:~1290`).
- The gamepad rAF loop (`App.tsx:~866`) runs for the whole session even when no gamepad exists —
  `navigator.getGamepads()` every frame plus effect re-subscription on `padName`/`toast` identity
  changes. Gate it on the `gamepadconnected` event instead of polling from mount.

### D4 — P2 (workspace hygiene only): two live-looking artifact dirs

`~/workspace/ts-spaces/voidclaim-tycoon/` and `voidclaim-tycoon-2/` both exist, both are named
"Voidclaim Tycoon" in their `space.json`, and each has its **own `app.db`** (separate saves). Only
`-2` is the shipped game; `-1` still contains a divergent older client (it has `src/void-engine.ts`
where `-2` has `src/game/`). Real risk is limited but concrete: a future fix session that greps or
builds from the wrong directory will patch a game nobody plays, and save-related debugging can read
the wrong `app.db`. Recommend renaming/archiving `-1` (e.g. `voidclaim-tycoon-v1-archived`) — a
workspace action for the parent, not a code change.

---

## E. Quality tiers and build

### E1 — P2: There is exactly one quality knob, it is manual, and the telemetry to automate it is thrown away

**Evidence.** `batterySaver` is the only tier: it frame-skips every other rAF (`engine.ts:592`), caps
DPR at 1.25 (`engine.ts:570`) and disables bloom (`engine.ts:739`). `reducedMotion` reduces some
motion/particle counts but does **not** reduce DPR, bloom, star counts or geometry. Nothing reads
`probe().fps` after boot, so a device that cannot hold 30 fps with bloom gets no automatic relief —
the user must find a settings toggle. There are no tiers for the expensive fixed costs: bloom is
all-or-nothing, the sky shader, planet (40×28 sphere), Greg (32×24 spheres) and 34-instance field are
identical on every device, and DPR caps at 2 even on large tablets (`engine.ts:570`).

**Fix (enabler for the WebGL reviewer).** Introduce a single `QualityTier` (`high | balanced | saver`)
owned in one place (a small module or the engine itself), derived from `batterySaver` +
`reducedMotion` + a rolling fps check via the existing `probe()` (sample every 2 s; drop a tier if
fps < 45 sustained, never auto-raise mid-session). Engine setters take the tier once; per-tier values
for DPR cap, bloom on/off, particle `PMAX`, and star/field counts live in one table. This gives the
specialist graphics fixes a single dial to target instead of three scattered booleans.

### E2 — P2: Build is a single 905 KB chunk; nothing is split or lazily loaded

**Evidence.** `client/build.mjs` (10 lines) delegates entirely to the SDK's `buildClient()` — no
project-level control of splitting/minification (output *is* minified: the shipped
`client/dist/assets/index-*.js` is 905 KB, ≈ 258 KB gzip, in **one** chunk). `App.tsx` statically
imports `engine.ts` (all of three.js + `EffectComposer`/`RenderPass`/`UnrealBloomPass`/`OutputPass`,
`engine.ts:5–9`), `fallback2d.ts`, `audio.ts`, all content tables, and both JPEGs (196 KB + 106 KB in
`client/src/assets/`). So a player who lands on the 2D fallback, or who never opens the Tech sheet,
still downloads and parses the full three.js post-processing stack up front; and `import * as THREE
from "three"` (`engine.ts:5`) means tree-shaking is limited to what the bundler can prove unused
across the namespace import.

**Impact.** Parse/compile of ~900 KB of JS on a phone delays first interaction and competes with
first-frame rendering; it does not cause the in-game clicks/jank (A1/A2 do), so this is P2 — but it
is the reason the game *starts* feeling heavy, and it is cheap to improve.

**Fix.** `React.lazy`/dynamic `import()` for the sheet components (Tech/Skills are the largest
content consumers) and, more valuable, load the engine implementations dynamically: the boot effect
already chooses engine-vs-fallback at runtime (`App.tsx:184–198`) — make that an
`await import("./game/engine")` / `await import("./game/fallback2d")` so three.js is only fetched
when WebGL is actually used, and the fallback path ships almost no JS. Keep `build.mjs` as the SDK
delegation it is; the splitting has to come from import structure in source, not bundler config.

---

## For the other reviewers

- **Audio DSP reviewer:** before tuning envelopes/voice counts, note that your module's worst enemy is
  upstream: `audio.setSector` is being called 5×/second and regenerates + swaps the convolver IR each
  time (A1.4), and your scheduler shares a main thread with a 5 Hz React render storm (A2, B1).
  Per-burst `AudioBuffer` allocation is at `audio.ts:193–196`; the IR cache/pre-generation fix belongs
  with A1. The `voices > 30` gate in `tone()`/`noiseBurst()` counts per-partial oscillators
  (`audio.ts:184–187`) — worth your eye while you're in there.
- **WebGL reviewer:** the scene itself is modest; the structural costs are (a) rig/ship geometry
  rebuilt 5×/second via A1 with no disposal (A3) — please don't optimise shader/draw-call details
  until rebuild-on-change is real; (b) `composer.setSize` at 5 Hz via `setBatterySaver → resize`
  (A1.3); (c) full particle-buffer uploads per frame (C2); (d) per-frame `getObjectByName` (C1).
  Bloom sizing (`UnrealBloomPass` at fixed 512×512, `engine.ts:543`) and DPR policy are yours; E1
  proposes the tier table to hang them on.
- **Runtime/performance reviewer:** the 200 ms tick + JSON clone-on-write + unconditional re-render
  (A2) is the main-thread budget problem; `derive()` duplication is D1; the gamepad polling loop is
  D3. Note the four independent clocks listed in §A — any frame-budget measurement should attribute
  time across all four.

## Which specialist fixes these findings block or enable

**BLOCKED until A1 is fixed:**
- Any audio click fix that works by tuning the scheduler, envelopes or voice management — IR
  regeneration + buffer swaps at 5 Hz will keep clicking regardless.
- Any graphics optimisation measured by fps — rebuild/resize churn at 5 Hz will swamp the delta and
  make before/after measurements meaningless.
- Any adaptive-quality work (E1) — meaningless while `setBatterySaver` itself is a resize storm.

**ENABLED by these fixes:**
- A1 + A3 (idempotent setters, cached geometries, pooled rigs/ships) → enables the WebGL reviewer to
  profile a stable scene and land bloom/DPR/shader optimisations that actually show up in fps.
- A1 + B1 (IR caching, noise-buffer reuse) → enables the audio reviewer to tune DSP against a quiet
  scheduler; clicks attributable to DSP vs. scheduling become distinguishable for the first time.
- A2 (tick/store restructure) → enables the performance reviewer to set a real frame budget; also
  unblocks React-level wins (memoised sheets) that are pointless at a forced 5 Hz full render.
- E1 (single quality-tier owner) → gives all three reviewers one dial instead of three booleans
  fanned out by hand.
- D1/D2 (single `derive`, single sector table) → removes the drift risk between HUD estimates,
  settled payouts, persisted idle rate and server offline earnings, so balance/DSP/visual changes
  made per-sector behave identically in all four modules.

## The single structural change that would most unlock the audio/graphics fixes

**Make the App→engine/audio synchronisation change-driven and the setters idempotent** — i.e. fix
A1 properly, in both halves: (1) in `App.tsx`, replace the one `game`-dependent sync effect with
narrow effects keyed on the individual values that actually changed; (2) in `engine.ts`/`audio.ts`,
guard every setter (`setSector`, `setRigs`, `setShipTier`, `setBatterySaver`, `setVolumes`,
`setCathedral`) with an unchanged-value early return, cache the four reverb IRs and the rig/ship
geometries so a setter call is a selection, not a construction. After that change, engine and audio
modules only do work when the game state they render actually changes — the main thread goes quiet,
the audio scheduler gets its lookahead back, the GPU stops reallocating, and every specialist fix
the other three reviewers propose becomes measurable and durable.
