# Review 02 — Graphics / WebGL Performance
## Voidclaim Tycoon v1 (shipped artifact `voidclaim-tycoon-2`)

**Reviewer:** #2 — Senior/Staff Graphics / WebGL performance (Reality Labs / Chrome GPU calibre)
**Scope:** READ-ONLY review of shipped code only. No gameplay/fun review. Priority 2 brief: *graphics are nice but not optimised well enough.* Audio clicking is another reviewer's P1 — anything here that steals main-thread/GPU time and could starve audio is flagged, and collected again in §6.
**Files reviewed (line counts verified):** `client/src/game/engine.ts` (774), `client/src/game/fallback2d.ts` (302), `client/src/App.tsx` (1,966), `client/src/theme.css` (131), `client/index.html`, `client/build.mjs`, `client/src/assets/` (cover.jpg 196K, greg-deb.jpg 106K), built bundle `client/dist/assets/index-*.js` (905K, uncompressed on disk). Budgets taken from `VOIDENGINE-SPEC.md` §9.1 / §5.6 / §9 draw-call accounting only; all findings are against shipped code.
**Method:** static count of scene-graph objects, materials, lights, passes and per-frame work from source. No device profiling was available to this reviewer — numbers labelled **[measured-from-code]** are countable in the source; numbers labelled **[estimate]** are engineering estimates from those counts and must be confirmed with `probe()` (§5, F-14) + a phone GPU trace.

---

## 0. Verdict in one paragraph

The geometry and texture budgets are fine — this scene is *not* heavy in triangles or texture memory, and it never will be. It is heavy in **draw calls (≈2× budget), in full-screen fragment work (unconditional bloom + a multi-octave noise sky shader at DPR 2), and — worst of all — in self-inflicted CPU/GPU churn: the React host rebuilds every rig and the entire ship from scratch, allocating brand-new Three.js geometries that are never disposed, roughly five times per second for the whole session.** That churn, not the scene itself, is the single most likely root cause of the "not optimised" feel, and it is also a prime suspect for main-thread contention behind the audio clicking (see §6). Fix F-01/F-02 first; they are small, safe diffs with outsized effect. Then cut draw calls (F-03) and make bloom conditional/cheaper (F-04).

**Single most likely root cause:** the App→engine sync effect (F-01) re-invoking `setRigs()`/`setShipTier()`/`setSector()` on every game-state object identity change — which the game's own 200 ms tick manufactures continuously — causing perpetual geometry re-creation, GPU buffer re-upload and GC pressure on the main thread.

---

## 1. Scorecard vs spec budgets (VOIDENGINE-SPEC §9.1)

| Budget (High tier) | Spec | Shipped [measured-from-code] | Verdict |
|---|---|---|---|
| Draw calls | ≤90 (spec §9 accounting: ≈85 worst case) | **≈50 with 0 rigs, ≈69 with 1 rig, ≈123 typical mid-game (3 rigs), ≈164–188 late game (6 rigs), ≈195–207 worst case with laser + event actor — see §2** | ❌ ~2× over |
| Triangles | ≤120k, expected ~54k | **[estimate] ~30–55k** scene triangles (hero icosahedron detail 3 = 1,280 tris; planet sphere 40×28 ≈ 2.2k; sky 32×20 ≈ 1.3k; ship hull 28×22 ≈ 1.2k; field = 80-tri geometry × 34 instances) | ✅ within budget |
| Shader programs | ≤14 | **[estimate] ~10–12** (MeshStandard, MeshBasic, PointsMaterial, sky ShaderMaterial + bloom's internal luminosity/blur/composite + OutputPass). Material *instances* ≈28 (F-08), but most MeshStandard instances share one program | ✅ (programs) / ⚠️ (material count) |
| Texture memory | ≤32 MB, expected <10 MB | **[measured] <1 MB** in-scene: one 256×128 CanvasTexture (planet, engine.ts:170–172) + one 64×64 particle sprite (engine.ts:514–524). No env map, no normal/roughness maps at all | ✅ (well under — arguably *too* under, see F-13) |
| Frame rate / frame time | 60 fps, ≤16.7 ms | Not measurable statically; loop is unconditional 60 fps with **no idle throttle, no auto-degrade, no dynamic resolution** (spec §1.3/§1.4/§4.4 all unimplemented — F-05) | ❌ by omission |
| Shadows | 2048² PCFSoft (High) | **None.** Zero `castShadow`/`receiveShadow`/`shadowMap` anywhere in engine.ts (grep-verified) | ⚠️ Spec deviation that *saves* GPU — not a perf finding; noted so nobody "fixes" it blindly (§5) |
| Env map (PMREM) | 128² PMREM, `scene.environment` | **None** (grep-verified: no `PMREMGenerator`, no `scene.environment`) | ⚠️ Same note as shadows; interacts with F-13 |
| Bundle | ≤2.5 MB compressed total payload (spec §10) | **[measured] 905K JS (unminified-on-disk figure as shipped in dist) + 39K CSS + 302K JPGs** | ✅ |

---

## 2. Draw-call accounting [measured-from-code]

Counted by enumerating every `scene.add` / group child that produces a `renderer.render` submission in `createEngine()` (engine.ts). Three.js submits one draw call per visible mesh/points object per pass (materials do not split these meshes further — no multi-material groups are used).

| Group | Objects | Count |
|---|---|---|
| Sky dome (engine.ts:138–145) | 1 ShaderMaterial sphere | 1 |
| Star layers (engine.ts:147–160) | 3 separate `THREE.Points`, 3 separate `PointsMaterial` instances | 3 |
| Planet + ring (engine.ts:173–185) | sphere + torus | 2 |
| Lights | Directional + Hemisphere + Ambient + 2× Point (engine.ts:188–198) | 0 draws (but see F-07) |
| Hero asteroid (engine.ts:224–246) | rock 1 + **16 individual octahedron gem meshes** (loop, engine.ts:228–236) + door 1 + door arch 1 | **19** |
| Asteroid field (engine.ts:249–262) | 1 `InstancedMesh` (34 instances) — *the one correctly instanced system in the file* | 1 |
| Distant chapels (engine.ts:264–269) | loop of 5: cone spire + circle window, **10 separate meshes**, not instanced/merged | 10 |
| **One chapel rig** `buildRig()` (engine.ts:271–342) | body 1 + window 1 (+window2 if Mk≥2) + rose disc 1 + rose torus 1 + **6 spoke boxes** + spire 1 + beacon 1 + legs (3–4 cylinders) + feet (3–4 spheres) + drill 1 (+halo if Mk3) | **Mk1 = 19, Mk2 = 22, Mk3 = 23** |
| Rigs on screen | `layoutRigs()` caps at 6 (engine.ts:346–348) | **114 (6×Mk1) to 138 (6×Mk3)** |
| Pebble ship `buildShip()` (engine.ts:356–399) | hull, canopy, canopy ring, seam, spire, candle, 2×(fin + fin window), flame, nozzle (+bell tier≥2) | 12–13 |
| Deb's ship (engine.ts:406–413) | second full `buildShip()` + lantern; `visible=false` until event — correctly culled when hidden | 0 idle / 14 event |
| Greg (engine.ts:416–458) | body, belly, fluke, 2×(fin+eye+blush)=6, 3×(arch+window)=6, bell, 3 snore tori; hidden until event | 0 idle / 19 event |
| Laser + glow (engine.ts:461–470) | cylinder + sphere, only in `mine` state | 0 / 2 |
| Particles (engine.ts:497–533) | 1 pooled `THREE.Points`, PMAX 700 — correctly pooled | 1 |

**Totals (scene pass only):**

- **Idle, 0 rigs:** 1+3+2+19+1+10+13+1 = **50**
- **Idle, 1×Mk1 rig:** **≈69** — already near the *Balanced* ceiling (≤75) with one rig
- **Typical mid-game, 3 rigs (mixed Mk):** **≈123**
- **Late game, 6 rigs:** **≈164 (all Mk1) to ≈188 (all Mk3)**
- **Worst shipped case, 6×Mk3 + mining laser + Greg event:** **≈195–207**

Then add post (F-04): `EffectComposer` re-renders the whole scene in `RenderPass`, and `UnrealBloomPass` adds **[estimate] ~11–13 fullscreen draws** (5 mip levels × 2 separable-blur passes + luminosity high-pass + composite) plus `OutputPass` 1. `renderer.info.render.calls` reported by `probe()` (engine.ts:766–773) therefore reads **[estimate] ~185–220 per frame** in the worst case — **2.0–2.4× the ≤90 budget.** The spec's own accounting (§9) assumed "rigs 6 × ~6 = 36"; the shipped rig costs 19–23, i.e. **~3.5× the assumed per-rig cost**, and that single assumption error is most of the overrun.

---

## 3. Findings

### F-01 — P0 — App rebuilds all rigs + the ship ~5×/second, forever; geometries never disposed

- **Where:** `client/src/App.tsx:247–272` (sync effect) driving `engine.ts:344–355` `layoutRigs()`, `engine.ts:271–342` `buildRig()`, `engine.ts:745–748` `setShipTier()`, `engine.ts:728–743` `setSector()`.
- **Evidence:** The effect body unconditionally calls `e.setSector(...)`, `e.setRigs(...)`, `e.setShipTier(...)`. Its dependency array ends with **`game`** itself (App.tsx:~251, `..., game?.settings.ambience, game])`. `mutate()` (App.tsx:122–132) creates a new `game` object on every call via `JSON.parse(JSON.stringify(prev))`, and the main tick (App.tsx:478–536) calls `mutate()` inside a **`setInterval(..., 200)`** — unconditionally, because its guard is `if (idleGain > 0 || dt > 0)` and `dt > 0` is always true. Net: **the effect re-fires ≈5 times per second for the entire session**, plus on every user action.
- **What it does wrong, per invocation:**
  - `layoutRigs()` (engine.ts:345) removes every rig group, then `buildRig()` constructs **entirely new** `ExtrudeGeometry`, `ShapeGeometry`, `CircleGeometry`, `TorusGeometry`, `CylinderGeometry`, `SphereGeometry`, `ConeGeometry` objects for every part of every rig (19–23 geometries/rig). The removed rigs' geometries are **never `.dispose()`d** — no dispose call exists anywhere in `layoutRigs`/`buildRig`.
  - `setShipTier()` (engine.ts:746) does `ship.clear()` and rebuilds the whole ship (~12 new geometries) the same way, also undisposed.
  - `setSector()` (engine.ts:728) resets `paletteT = 0`, restarting the 1.2 s palette lerp (which itself allocates, F-09) five times a second — the lerp effectively never completes and its per-frame `new THREE.Color()` churn runs permanently.
- **Impact [estimate, derived from measured counts]:** with 3 rigs ≈ 3×21 + 12 ≈ **75 fresh geometries/second × 5 = ~375 geometry allocations/sec**, each requiring CPU construction (ExtrudeGeometry triangulation is the expensive one) **and a fresh GPU buffer upload on first render**, while the undisposed predecessors accumulate GPU buffers until GC/context pressure reclaims them. Expect **[estimate] 1–4 ms of main-thread time per rebuild tick** (worse with 6 rigs / Mk3 extrudes), i.e. a periodic ~200 ms-cadence hitch, continuous GC pressure, and steadily growing GPU memory during a session. This alone can produce judder on a mid phone even though the steady-state scene is light.
- **Fix (small, do first):**
  1. In App.tsx, drop `game` from the dep array (keep the leaf fields) **and** guard each engine call with a last-sent-value ref so unchanged values are not re-sent.
  2. Defence in depth in the engine: make `layoutRigs()` a no-op when `(mk1,mk2,mk3)` are unchanged, and `setShipTier()`/`setSector()` likewise idempotent on unchanged input.
  3. Cache rig/ship geometries: build the part geometries **once** at module/engine scope (they never vary by instance — only materials/transforms do) and share them across rebuilds; where a rebuild is genuine, traverse-remove with `geometry.dispose()`.

### F-02 — P0 — Same churn class inside the engine: no geometry/material sharing or disposal anywhere

- **Where:** `engine.ts:271–342` `buildRig()`, `engine.ts:356–399` `buildShip()`, `engine.ts:745–748` `setShipTier()`, `engine.ts:760–764` `dispose()`.
- **Evidence:** Every `buildRig`/`buildShip` call news up its geometries inline (e.g. six separate `new THREE.BoxGeometry(0.05, 0.64, 0.03)` spokes, engine.ts:308–312; a new `ExtrudeGeometry` per fin, engine.ts:380). Materials *are* shared via the `M` table (engine.ts:104–124 — good), geometries are not. `dispose()` (engine.ts:760–764) only calls `renderer.dispose()` and disconnects the ResizeObserver: it does not traverse-dispose geometries/materials/textures, and does not dispose the composer's render targets — so the App's context-loss rebuild path (App.tsx:~195–205, dispose → create fallback) and unmount path leak the whole scene's GPU resources each time.
- **Impact [estimate]:** compounds F-01 (every leaked geometry is a live GL buffer until the context dies); on a long session or repeated context loss, this is a slow GPU-memory bleed — the classic pattern behind "gets worse the longer I play."
- **Fix:** hoist all constant geometries into a shared `GEO` table next to `M`; add a `disposeObject()` traverse helper used by `layoutRigs`, `setShipTier`, and `dispose()` (including `composer.renderTarget1/2.dispose()` / bloom targets via `composer.dispose()` where available).

### F-03 — P1 — Draw calls ≈2× budget, driven by per-part rig construction

- **Where:** `engine.ts:271–342` `buildRig()` (19–23 draws/rig), `engine.ts:228–236` (16 hero gem meshes), `engine.ts:264–269` (10 chapel-silhouette meshes), `engine.ts:147–160` (3 star Points where 1 would do).
- **Evidence:** §2 table. The spec (§9) budgeted rigs at ~6 draws each assuming static parts merged into 2 meshes; no merging, instancing or `BufferGeometryUtils.mergeGeometries` is used anywhere except the single field `InstancedMesh` (engine.ts:250).
- **Impact [measured count, estimated cost]:** ≈175–195 scene draws typical-to-worst vs ≤90 budget. On a tile-based mobile GPU each draw is driver + state-change overhead on the main thread; **[estimate] 0.5–1.5 ms/frame CPU** of pure submission cost at ~190 draws, plus lost batching because adjacent same-material parts (6 brass spokes, legs+feet, gems sharing 4 materials in rotation) are separate submissions.
- **Fix (in payoff order):**
  1. **Rose window:** merge disc+torus+6 spokes into 1–2 merged geometries per rig (they never move independently) — saves 6 draws/rig (36 at 6 rigs).
  2. **Legs+feet:** merge into one geometry per rig — saves 5–7 draws/rig.
  3. **Hero gems:** one `InstancedMesh` per gem material (4 draws total) or one merged geometry with vertex colours — saves 12 draws.
  4. **Chapel silhouettes:** merge all 5 spires+windows into 1–2 meshes — saves 8 draws.
  5. **Stars:** one Points with per-point size attribute (custom shader or size attenuation trick) — saves 2 draws.
  - Combined: **[estimate] −55 to −70 draws**, bringing the worst case to ≈120–130 and the typical case under budget; merging rig bodies by material (spec's own fallback plan) closes the rest.

### F-04 — P1 — Bloom is unconditional, full-chain, and mis-sized; no MSAA story on the composer path

- **Where:** `engine.ts:536–547` (composer construction), `engine.ts:540` `new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.6, 0.82)`, `engine.ts:562–571` `resize()`, `engine.ts:722` `composer.render()`.
- **Evidence:**
  - Bloom runs on **every frame in every state** whenever `batterySaver` is off (engine.ts:722) — idle, menus, event cards, report sheets included. There is no quality tier between "full bloom" and "battery off" (spec §4.4 Balanced tier unimplemented).
  - `resize()` calls `composer?.setSize(w, h)` (engine.ts:568) with **CSS pixels**, and `composer.setPixelRatio()` is **never called** (grep-verified) — so after `renderer.setPixelRatio(dpr)` changes (including the battery-saver toggle at engine.ts:~757), the composer's stored pixel ratio is whatever it captured at construction, before the first `resize()` set the renderer's. Render-target size and canvas drawing-buffer size can therefore disagree, causing either a hidden extra scale or a blur/scale mismatch. (The initial `512×512` bloom resolution argument is likewise overwritten by the first `composer.setSize`, so it is dead code, not a cost saving.)
  - Threshold is **0.82** (engine.ts:540) vs spec §4.1's **1.0**. Cost is identical (the pass runs regardless), but at 0.82, sun-lit bone ceramic crosses into bloom, washing the image and forcing the pass to do visible work over large screen areas — a quality bug riding on a fixed cost.
  - `antialias: true` (engine.ts:85) applies to the default framebuffer, which the composer path never draws to; the code never sets `composer.renderTarget1.samples` (spec §4.2 requires 4/2/0 by tier). Whatever AA the shipped build has on the composer path is Three's default, unchosen and unverified.
- **Impact [estimate]:** UnrealBloomPass at canvas resolution ≈ 11–13 fullscreen passes over a DPR-2 buffer (on the user's iPhone 15 Pro Max, canvas ≈430×~500 CSS ⇒ ~860×1000+ backing pixels before the composer's own sizing confusion) ≈ **[estimate] 2–4 ms GPU/frame** on a mid phone — plausibly the largest single *steady-state* GPU line item, larger than the scene itself. It also forces the scene into HalfFloat render targets, doubling scene-pass bandwidth vs direct rendering.
- **Fix:** (a) call `composer.setPixelRatio(dpr)` in `resize()` alongside `setSize(w*dpr…) ` per Three's API (`setSize` takes CSS size + stored ratio — just keep them in sync); (b) restore threshold to 1.0 and rely on the emissive contract (materials already honour it: candle 2.2, crystal 1.6, glass 1.3–1.5 at engine.ts:111–121); (c) set `renderTarget samples = 4` explicitly or drop `antialias:true` and document the choice; (d) add the spec's Balanced tier: bloom at reduced internal resolution / every frame but scene at DPR 1.5, before falling to battery-off; (e) skip composer entirely (direct `renderer.render`) when the scene is fully covered by a sheet — see F-05.

### F-05 — P1 — Render loop is always-on 60 fps: no idle throttle, no sheet/menu pause, no auto-degrade, no dynamic resolution

- **Where:** `engine.ts:586–590` `animate()`, `engine.ts:758–759` `pause()/resume()`, App.tsx (never calls them).
- **Evidence:** `animate()` reschedules `requestAnimationFrame(animate)` unconditionally and renders whenever `!paused && !document.hidden`. `document.hidden` *is* checked (engine.ts:589) — credit where due — so a fully hidden tab does not draw (it still spins an rAF callback doing `clock.getDelta()` per frame, negligible). But: **grep confirms `engine.pause()` is never called from App.tsx** — not when a bottom sheet opens, not when the event card / haul report / offline modal / vignette overlay (all `absolute inset-0 z-40`, App.tsx render) covers the canvas, not ever. Spec §1.3 requires pause on >90%-covering sheets, 30 fps idle throttle in Balanced/Battery, and rolling-average auto-degrade; spec §1.4 requires dynamic DPR stepping. **None of these exist in shipped code.** `batterySaver` frame-skip (engine.ts:591) is the only throttle, and it is a manual user toggle.
- **Impact [estimate]:** the most expensive configuration (DPR 2 + bloom + ~190 draws) runs at full rate during long stretches where the player is *reading a sheet* and the canvas is occluded — pure battery/thermal burn, and sustained thermal pressure is how a phone that starts at 60 fps is throttling (and dropping audio deadlines) ten minutes in. Idle bobbing at 60 fps vs the spec's 30 also doubles idle GPU work for zero visible benefit.
- **Fix:** wire `pause()`/`resume()` to sheet/vignette/report state in App.tsx (the state already exists — `sheet`, `vignette`, `report`, `offlineReport`, `currentEvent`); add the 120-frame rolling frame-time probe (fpsAvg already exists, engine.ts:~578) stepping DPR 2 → 1.75 → 1.5 → bloom-off, latching per session per spec; render every other rAF in `idle` state.

### F-06 — P1 — Full-screen sky shader is the most expensive fragment in the scene, and it runs under everything

- **Where:** `engine.ts:56–82` `SKY_FRAG`, `engine.ts:138–145` (sphere 120 radius, `renderOrder = -10`, `depthWrite:false`).
- **Evidence:** Per fragment: gradient + **four `noise()` evaluations** (each = 4 `hash()` = 4 `sin()`), i.e. the `n` term (2 calls), the second nebula term (1 call at `p*1.4`), plus pane hashing — ≈16 `sin()`-based hashes per pixel — plus `atan()` for the pane coordinates. The dome is drawn first and covers 100% of pixels; every opaque object then overdraws it, so its cost is paid *in addition to* everything else, at DPR-2 resolution, through the bloom chain's HalfFloat target. `uTime` drift (engine.ts:~600) means it can never be cached/static.
- **Impact [estimate]:** on a tile GPU this class of shader is typically **0.5–1.5 ms/frame** at ~0.9–1.7 Mpx — comparable to the entire rest of the scene's fragment cost. It is also the worst possible shader to run at full DPR, because its output is a soft nebula gradient where resolution is invisible.
- **Fix:** render the sky to a small offscreen target once per palette change (e.g. 256×256 equirect or a 512² cubemap-ish bake) and sample it as a plain texture on the dome — cost drops to one texture fetch/pixel; or at minimum cut to 2 noise octaves and move pane leading to the bake. Spec §2.4 wanted FBM panes; a bake *is* the spec-compliant way to afford them on a phone.

### F-07 — P2 — Lighting: 5 lights evaluated by every MeshStandard fragment; point-light ranges are scene-wide

- **Where:** `engine.ts:188–198` (sun + hemi + ambient + `candleLight = PointLight(0xffb347, 260, 34, 2)` + `eventLight = PointLight(…, 40, 2)`), materials table `engine.ts:104–124` (19 shared MeshStandardMaterials).
- **Evidence:** Three.js forward rendering recompiles the standard shader with all scene lights and evaluates both point lights (with physically-correct decay=2 attenuation over distance 34/40 — i.e. effectively the whole visible scene) for **every fragment of every standard material**, including the 34-instance field and the planet. Intensity 260 with decay 2 is the r155+ physical-units style and is not itself wrong, but no light is ever distance-culled per object. Spec §3.2's budget (up to 6 points) was *not* exceeded — shipped has 2 points, within budget — so this is a P2, not a violation: the cost is the *per-fragment* price of the standard material at DPR 2, multiplied by F-04/F-06's pixel counts.
- **Impact [estimate]:** ~0.3–0.8 ms/frame of fragment ALU attributable to the second point light + standard-material complexity across full-screen coverage.
- **Fix:** shrink `candleLight.distance` to ~18 and `eventLight` to ~24 (they only need to kiss the hero/ship cluster); consider `MeshLambertMaterial`/custom cheap material for the distant field + chapel silhouettes, which are fog-faded dressing nobody can inspect.

### F-08 — P2 — ~28 material instances where ~19 were planned; three identical star materials; ad-hoc materials inside builders

- **Where:** `engine.ts:104–124` (`M`, 19 entries), `engine.ts:147–160` (3 functionally identical `PointsMaterial`s), `engine.ts:441–446` (Greg eyes/blush create **4 new materials inside the builder**, two of them `MeshBasicMaterial` with transparency), `engine.ts:173–185` (planet + ring materials).
- **Evidence:** count above. Programs are mostly shared (scorecard), so this is not a program-count breach; the cost is per-draw state changes (uniform uploads, transparent-object sorting for blush/ring/flame/laser/particles/stars) and the loss of any batching across the 16 hero gems, which rotate through only 4 of these materials yet remain 16 submissions (F-03).
- **Impact [estimate]:** minor direct ms; it is the *enabler* of F-03's draw count. Transparent objects (stars ×3, planet ring, blush ×2, flame ×2, laser, particles) also force a sorted transparent pass after opaques — **[measured] ~10 transparent submissions/frame** in idle, more in events.
- **Fix:** one shared star material (vary size via geometry attribute or accept one size); hoist Greg's eye/blush materials into `M`; keep the transparency list explicit and minimal per spec §2.2.

### F-09 — P2 — Per-frame allocations and per-frame scene-graph searches in `animate()`

- **Where:** `engine.ts:586–724` `animate()`.
- **Evidence (each grep/read-verifiable):**
  - `rig.getObjectByName("drill" | "beacon" | "halo")` (engine.ts:627–632) — a **recursive traversal of ~20 nodes, ×3 lookups, × up to 6 rigs, every frame** (~360 node visits/frame), plus `ship.getObjectByName("flame")` (650), `greg.getObjectByName("fluke")` + 3× `snore${i}` template-string lookups (682–686, allocating a string per disc per frame).
  - `new THREE.Vector3(...)` for the laser target **every mining frame** (engine.ts:665), defeating the file's own `tmpV/tmpV2` scratch pattern (583–584).
  - Palette lerp closure `mix = (a,b) => new THREE.Color(a).lerp(new THREE.Color(b), …)` (engine.ts:~608) — **2 allocations per call, ~10 calls/frame** for the lerp's 1.2 s — and thanks to F-01 the lerp restarts ~5×/sec, so this runs near-permanently.
  - `spawn()` writes via `pPos.set([x,y,z], …)` / `pVel.set([...], …)` / `pCol.set([...], …)` (engine.ts:~528–533) — **3 array-literal allocations per particle**; `spawn` is called *every frame* in `flight` (2 particles, engine.ts:~657) and every mining frame (2–5, engine.ts:~675), so this is a steady allocation drip in exactly the states where the player is tapping.
  - Particle buffers: `(pGeo.attributes.position).needsUpdate = true` **and** `color.needsUpdate = true` unconditionally every frame (engine.ts:719–720) — re-uploads **700×3 floats ×2 attributes ≈ 16.8 KB/frame (~1 MB/s at 60 fps)** even when zero particles are alive. Colour never changes after spawn for most particles, so the colour upload is pure waste.
  - Spec §1.3: "No per-frame allocation in the loop" — a stated budget, breached in at least four places.
- **Impact [estimate]:** individually small (tens of µs), collectively a constant GC drip — **[estimate] 0.1–0.4 ms/frame average with periodic minor-GC spikes**; GC spikes are precisely the kind of irregular main-thread stall that presents as *audio clicking* (§6) rather than as a low average fps.
- **Fix:** cache `drill/beacon/halo/flame/fluke/snore[]` references in `userData` at build time; write particle arrays by index, not `set([...])`; reuse a scratch `Color`; only set `needsUpdate` when a spawn or a live particle existed this frame, and drop the colour `needsUpdate` to spawn-time only (with `addUpdateRange` if available).

### F-10 — P2 — DPR handling: cap is right, everything around it is missing

- **Where:** `engine.ts:562–571` `resize()`.
- **Evidence:** `dpr = min(devicePixelRatio, batterySaver ? 1.25 : 2)` — the cap itself matches spec High (2.0). But: no Balanced 1.75 step, no dynamic stepping (F-05), ResizeObserver callback is **not debounced** (spec §1.4: 100 ms debounce) so an orientation change/scroll-resize storm re-runs `renderer.setSize` + `composer.setSize` (full render-target reallocations) per callback, and the composer's pixel ratio is never synced (F-04). `camera.fov` is adjusted for narrow aspect (engine.ts:~570) — good.
- **Impact [estimate]:** steady-state: full DPR-2 cost is the default for 100% of users 100% of the time, including thermally-throttled ones. Resize storms: occasional multi-ms realloc hitches.
- **Fix:** debounce RO to ~100 ms; add the DPR step ladder in F-05; sync composer ratio in the same function.

### F-11 — P2 — 2D fallback is *not* cheap: `shadowBlur` everywhere, per-frame gradients, unbounded spark array

- **Where:** `fallback2d.ts` — `drawRig()` shadowBlur 14 (80–82), `drawShip()` shadowBlur 10 (103–105), ore glints shadowBlur 8 ×12/frame (211–218), mining laser `shadowBlur = 12 + drill*16` (248–250), `frame()` creates a linear gradient + a radial vignette gradient **every frame** (163–167, ~268–272), 130 star arcs/frame, `sparks.splice()` in the render loop (~262), `burst()`/mining push into an **uncapped** `sparks` array (mining pushes with `Math.random() < 0.75` per frame at 60 fps).
- **Evidence:** `CanvasRenderingContext2D.shadowBlur` is one of the most expensive 2D operations (offscreen blur per draw call) and is applied per-rig, per-glint, per-frame here. Spec §9.4 explicitly caps the fallback at "≤6 `shadowBlur` glows"; shipped applies it to ~12 glints + every rig beacon + ship canopy + laser **per frame** — an order of magnitude over its own cap. The fallback also inherits the always-on rAF loop (fallback2d.ts:149–150, hidden-check present, no sheet pause, no battery frame-skip — `battery` only lowers DPR).
- **Impact [estimate]:** on the weak devices that *trigger* the fallback (WebGL2 failure / old hardware), this can run **slower than the WebGL path would have** — the fallback fails its one job. Spark array growth during a long mining phase is bounded only by the 0.7 s lifetime (≈45 alive typical — acceptable, but `burst()` spam is uncapped).
- **Fix:** pre-render glow sprites (radial-gradient offscreen canvases) once and `drawImage` them — the WebGL path already does exactly this for its particle sprite (engine.ts:514–524); cap `shadowBlur` to the vignette only or drop it; cache the two gradients and rebuild only on resize; cap sparks at 120 per spec.

### F-12 — P2 — No WebGL2 pre-flight probe; composer try/catch cannot catch the failure it guards

- **Where:** `engine.ts:536–547`, App.tsx:~186–205 (boot).
- **Evidence:** App constructs `createEngine()` in a try/catch and falls back on throw. But Three r170's `WebGLRenderer` constructor failure modes and, more importantly, **shader-compile/link failures inside `EffectComposer` do not throw** — they log and produce black/wrong frames. Spec §1.5 requires a throwaway-canvas `webgl2` probe *before* constructing the renderer and a per-material fallback on shader failure; neither exists. The shipped code also never implements the spec's custom-shader set at all (no `onBeforeCompile` anywhere — the fresnel/flicker/sparkle injections of spec §2.3 are absent), so this finding is about robustness of what *did* ship, not the missing shaders.
- **Impact:** not a frame-cost finding; a correctness tail-risk on exactly the low-end Android drivers where perf is already worst. One black-screen report costs more than every ms in this review.
- **Fix:** 6-line `canvas.getContext('webgl2')` probe before `createEngine`; keep the existing context-loss counter (App.tsx, ≥3 losses → fallback) — that part is implemented and good.

### F-13 — P3 — Visual budget spent in the wrong places (why it can look "nice but heavy" and still miss spec)

- **Where:** whole engine. **Evidence:** spec §3.3/§3.4/§2.3 budgeted the *look* on shadows, a PMREM env map and fresnel rims. Shipped has **none of them** (grep-verified absences), yet pays for metalness 0.9 brass (engine.ts:107–108) with **no environment map** — metals without an env map render near-black and force the scene to lean on emissive + bloom for all its warmth, which is presumably *why* the bloom threshold was lowered to 0.82 (F-04), spending real GPU to compensate for a missing ~free PMREM (a 128² PMREM from a tiny procedural scene is a one-time, per-sector cost). Meanwhile the two DOM JPEGs (196K + 106K) are decoded only for vignette overlays (App.tsx render, `object-cover opacity-55`) — fine — but they are also the largest non-JS payload and are imported eagerly at bundle scope (App.tsx:23–24), so both decode on first paint whether or not a vignette ever shows.
- **Fix:** generate the spec's PMREM once at boot (one-time ~ms cost, zero per-frame), raise bloom threshold back to 1.0, and lazy-`import()` the vignette art. Net: better look, *less* per-frame cost.

### F-14 — P3 — `probe()` exists but is only read once, for a label

- **Where:** `engine.ts:766–773` `probe()`, App.tsx:192 (`setEngineMode(engine.probe().mode)` — only `.mode` is used, once, at boot).
- **Evidence:** the engine already tracks `fpsAvg` and can report `renderer.info.render.calls`/triangles — the exact instrumentation spec §12 mandates for the auto-degrade loop — and nothing consumes it. Note also that `renderer.info` with a composer reports the *last* pass's counters unless `info.autoReset` is managed, so the draw-call number `probe()` returns today is not trustworthy as-is (another reason §2 of this review counts from code).
- **Fix:** poll `probe()` at 1 Hz in dev/QA builds and log it; set `renderer.info.autoReset = false` and reset manually per frame if the number is to be believed; wire fpsAvg into F-05's degrade ladder.

---

## 4. What is genuinely good (keep it)

- **Field asteroids are a single `InstancedMesh`** (engine.ts:250) and **particles are a single pooled `Points` with pre-allocated typed arrays and a ring-buffer head** (engine.ts:497–533) — the two systems that could have exploded didn't. PMAX 700 is under the spec's High cap of 900.
- **Materials are shared** through the `M` table (engine.ts:104–124); nobody clones materials per object. Emissive intensities honour the bloom contract (≥1.3 for glow items).
- **Geometry budgets are honest:** hero at icosahedron detail 3 (spec Balanced), primitive-based builders, no imported models, <1 MB of in-scene textures, zero runtime fetches.
- **`document.hidden` is honoured** in both renderers (engine.ts:589, fallback2d.ts:150), `dt` is clamped to 50 ms, ResizeObserver is used instead of window-resize polling, DPR is capped (not raw 3× on the user's phone), battery-saver exists and genuinely halves rate + drops bloom + lowers DPR, and Greg/Deb are `visible=false`-culled when off-event.
- **No shadows and no env map** — whatever the spec said, their absence is a large *saving*; do not re-add either without the frame-time headroom proven by F-05/F-14 instrumentation (F-13's PMREM is the one exception: it's a one-off cost).

## 5. Suggested fix order (payoff per unit risk)

1. **F-01/F-02** — guard the sync effect + idempotent setters + shared geometries + dispose. *Highest payoff, smallest diff, fixes a leak.*
2. **F-05** — pause under sheets, idle 30 fps, DPR/bloom degrade ladder. *Free battery and thermal headroom.*
3. **F-04** — composer pixel-ratio sync, threshold 1.0, explicit MSAA samples.
4. **F-03** — merge rose windows, legs, gems, silhouettes. *Gets draw calls under budget.*
5. **F-06** — bake the sky. *Largest single fragment saving after bloom.*
6. F-09, F-10, F-07, F-08, F-11, F-12, F-13, F-14 as a polish pass.

**Expected combined effect [estimate]:** worst-case draws ~195 → ~120 (→ <90 with rig-body merging), steady GPU frame cost down roughly a third to a half on a mid phone, and the ~200 ms-cadence rebuild hitch eliminated entirely.

## 6. For the other reviewers

- **For the runtime/main-thread reviewer (esp. re: audio P1):** the strongest main-thread contention in the whole app lives at the graphics boundary — **F-01**. A `setInterval(200)` (App.tsx:478) that deep-clones state (`JSON.parse(JSON.stringify)`, App.tsx:125), re-renders React, **and** (via the `game`-dep effect) rebuilds all rig/ship geometry with fresh GPU uploads, five times a second, is a periodic main-thread spike train at exactly the cadence that produces *clicking* (irregular deadline misses) rather than a uniform fps drop. Also relevant: App.tsx:~843–876 runs a **second, always-on `requestAnimationFrame` gamepad-poll loop** calling `navigator.getGamepads()` every frame even with no controller connected, and `setExp({...e})` re-renders on the 200 ms tick throughout expeditions. If the audio reviewer needs a first experiment: make the engine setters idempotent / drop `game` from the dep array and re-measure click rate before touching the audio graph.
- **For the audio reviewer specifically:** graphics adds two more irregular-load sources on the shared thread — per-frame particle buffer re-uploads (F-09, ~1 MB/s of attribute uploads even when idle) and GC pressure from `spawn()` array literals + palette-lerp `Color` allocations (F-09). None of these is large; all of them are *spiky*, which is the audio-relevant property. There is **no audio-visual sync mechanism** in the graphics code to break: the engine exposes no frame callback to game/audio code (`onFrame` from spec §1.7 was not implemented), drill glow is driven by `setDrill()` calls from tap handlers, and laser/particle timing is purely visual — so A/V drift findings, if any, will originate on the audio side, not here.
- **For the gameplay/QA reviewer:** `probe().mode` reports `"webgl2+bloom"` whenever a composer exists — including on devices where the composer path may be silently broken (F-12) — and the Settings sheet displays that string (App.tsx:~1897) as the renderer identity. Don't treat it as verification that WebGL2/bloom actually presented a frame.
- **Cross-cutting:** F-11 means any perf comparison that falls back to 2D (old device, `?void2d=1` QA) is **not** a perf floor — the fallback can be slower than WebGL. Flagging so nobody uses it as the "fast mode" control in an experiment.
