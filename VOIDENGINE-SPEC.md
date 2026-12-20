# VoidEngine Spec — Voidclaim Tycoon Graphics Engine
### Local WebGL2 + Three.js, custom GLSL, procedural assets. Gothic-cute-futuristic, candle-glow vs cold void.

**Status:** Engine spec v1, 20 Dec 2026. Spec phase only — no production authorised by this document.
**Written to:** `ART-BOOK.md` (art bible — pillars, palettes §2, materials §6, cohesion gate §8).
**Supersedes:** the *renderer* in `spec/C-ui-graphics.md` (2D canvas VoidEngine), the graphics
paragraph of `ARCHITECTURE.md`, and the "Graphics: C's VoidEngine" line in `BUILD-SPEC.md`.
See §13 Migration for exactly what carries over frozen.
**Direction (Navjot):** a graphics engine that is competitive in technique — realistic shaders and
lighting informed by Unity/Unreal/Blender practice — with its own thorough spec, self-contained in
a Muse space, phone-first. Agreed approach: **local WebGL2 + Three.js, custom GLSL, procedural
assets, no runtime external graphics APIs** (build-time baked textures only if they beat procedural).

**One-sentence architecture:** a small stylised-PBR 3D scene (one hero asteroid, one ship, ≤6 rigs,
instanced field dressing, shader sky) rendered by Three.js with a custom GLSL material library and
a bloom-led post chain, under a DOM arch-sheet UI — every mesh, texture and particle generated in
code at load, nothing fetched at runtime.

**Non-goals (frozen):** no gameplay/economy change, no new systems, no photorealism (art book
anti-pillar: stylised PBR *lighting*, chibi *forms*), no grimdark, no external asset packs, no
runtime AI/image APIs, no multiplayer. Readable at phone size beats detailed — always.

---

## 1. Renderer architecture

### 1.1 Stack and how Three.js is loaded

| Layer | Choice | Why |
|---|---|---|
| GPU API | **WebGL2** (Three.js r163+ is WebGL2-only) | Instancing, HalfFloat render targets for HDR bloom, GLSL ES 3.00 via Three's transpiler |
| Scene graph / renderer | **Three.js, pinned `0.170.0`** (exact pin, never `latest`) | Mature PBR (`MeshStandardMaterial`), shadow maps, PMREM, addons post chain; MIT licence (§14.3) |
| Shaders | Custom GLSL via `onBeforeCompile` injection + standalone `ShaderMaterial` for sky/particles/FX | Keeps Three's lights/shadows/fog in custom materials instead of reimplementing them |
| Assets | 100% procedural geometry + canvas-generated textures | Zero downloads, infinite sector variants, licence-clean (§10, §14) |
| UI | DOM/CSS overlay (art book §3 arch sheets) | Text stays crisp, accessible, translatable; canvas is `aria-hidden` |

**Loading in a Muse space (builder decision tree, in order):**
1. **Preferred — bundled:** if the space build supports npm/Vite, `npm i three@0.170.0` and bundle.
   Tree-shake via named imports (`import { Scene, PerspectiveCamera } from 'three'`). Expected
   min+gzip ≈ 150–190 KB for core + the five addons in §4. This is the only route that is truly
   self-contained and offline-capable, and it is the release build (§14.4).
2. **Fallback — pinned CDN import map** (only if the space cannot bundle): 
   ```html
   <script type="importmap">{"imports":{
     "three":"https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
     "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/"}}</script>
   ```
   This is a *library* fetch, not a graphics API — no scene data leaves the device — but it is a
   runtime network dependency, so it must be treated as a prototype convenience, not the release
   shape. If the CDN fails, the 2D fallback (§9.4) must still boot the game. Builder must record
   which route was used in the build log; coordinator preference is bundled.
3. Never load Three.js from an unpinned or `latest` URL; shader chunk names change between
   releases and `onBeforeCompile` injections (§2.3) are version-sensitive.

**Addons used (only these):** `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass`,
`OutputPass` (post, §4); `SMAAPass` only if MSAA render targets prove unavailable (§4.3).
No `OrbitControls` in production (debug-only, behind `?debug=1`, stripped from release build).

### 1.2 Scene graph

One `Scene`, fixed group hierarchy mirroring spec C's layer table so game code thinks in the same
z-order. Groups are the culling/quality switches (toggle `.visible`, never rebuild).

```
scene
├─ sky            stained-glass nebula dome (§2.4) + star Points (3 layers) + sleepy planet
├─ field          instanced distant asteroids, instanced distant chapel-rig silhouettes,
│                 Greg (event only), Deb's ship (event only)
├─ hero           hero asteroid + ore veins/crystals + ≤6 acolyte-chapel rigs (anchored)
├─ actors         Pebble ship (+ flame, trail), mining laser, haul ore confetti anchors
├─ fx             pooled particle Points systems (§6), impact rings, floating glints
└─ lights         sun (directional+shadow), hemisphere, candle points (budget §3.2), event light
```
- **Coordinate convention:** 1 unit = 1 m-ish; hero asteroid radius ≈ 6 units at origin; ship hovers
  at radius 9–11; camera at z ≈ 26 (§7). Y-up, ship "up" is +Y. All gameplay positions are
  authored in this space; the engine exposes `worldToScreen()` for DOM floaters (§8).
- **Fog:** `FogExp2` with sector sky-bottom colour, density ≈ 0.012 — softens field dressing into
  the void; hero/actors excluded by distance, not by material hacks. Fog colour lerps with sector.
- **Frustum culling** on (default) except sky dome and particle systems (`frustumCulled=false`,
  bounding sphere set manually). Static field instancing: `matrixAutoUpdate=false` after placement.

### 1.3 Render loop

- Single `requestAnimationFrame` loop owned by the engine; game logic subscribes via
  `eng.onFrame(dt, t)` (spec C API shape preserved, §13). `dt` clamped to 50 ms; fixed-step
  accumulator (120 Hz substeps, max 4) only for particle integration — everything else is
  frame-rate-independent easing, so 30 fps battery mode stays correct, just less smooth.
- **Pause conditions:** `visibilitychange` hidden, full-screen sheet open covering >90% viewport,
  or `eng.pause()`. On resume, `dt` reset (no catch-up spiral); idle income is server/save math,
  never frame-counted.
- **Idle throttling:** when state = idle and no expedition/event animating, Balanced/Battery tiers
  render at 30 fps (render every other rAF) — the bobbing scene does not need 60. Any tap,
  expedition start, or sheet close restores full rate for ≥2 s. High tier always 60.
- **Auto-degrade (spec C rule, extended):** rolling average frame time >20 ms over 120 frames →
  step down one quality tier (§4.4), toast-free, settings UI reflects it; two consecutive
  degradations lock the tier for the session. Never auto-*upgrade* mid-session (oscillation).
- **No per-frame allocation** in the loop: reuse `Vector3`/`Color`/`Matrix4` scratch objects;
  particle attributes are pre-allocated typed arrays (§6). GC hitches are a bug class, budgeted §9.

### 1.4 DPR scaling and resize

- `renderer.setPixelRatio(min(devicePixelRatio, dprCap))`; caps per tier: High 2.0, Balanced 1.75,
  Battery 1.25 (floor 1.0). Canvas CSS size = its layout box (top ~55% of portrait column, §8);
  drawing buffer = CSS × DPR. Composer render targets follow the same ratio — bloom at half res
  internally (`UnrealBloomPass` resolution = buffer/2).
- `ResizeObserver` on the canvas container, debounced 100 ms (spec C): update camera aspect,
  renderer + composer size, sky-dome scale, and portrait framing offsets (§7). Orientation change
  to landscape keeps the 520 px column (art book §3); the canvas never stretches under notch/home
  bar — safe-area padding is CSS, the canvas box already excludes it.
- Dynamic resolution (Balanced/High, optional if fps probe §12 shows need): if avg frame >18 ms
  for 3 s, drop DPR in 0.25 steps to floor 1.25 before dropping a whole tier; restore on sector
  change or settings change only.

### 1.5 Context loss and failure handling

- Listen for `webglcontextlost` (preventDefault, stop loop, show DOM "relighting the candles…"
  overlay — cosy copy, never a raw error) and `webglcontextrestored` (rebuild: Three re-uploads
  geometries/textures automatically if `renderer` was not disposed; re-run `applyQuality()` and
  sector palette, resume). All procedural assets are regenerable from seeds, so full rebuild is
  always possible — keep the seed + palette state outside GL objects.
- **WebGL2 unavailable** (old browser, disabled GPU, context creation throws): boot the 2D canvas
  fallback (§9.4) with identical game state and UI. Detection: try creating a `webgl2` context on
  a throwaway canvas before constructing the renderer; `?void2d=1` forces fallback for QA (§12).
- Shader compile failure on a custom material: log, swap that material for plain
  `MeshStandardMaterial` with the same base colour/emissive (scene must never go magenta/black
  because one GLSL injection broke on a driver). Builder tests this path once (§12).

### 1.6 Module structure / file layout (builder)

Portable core vs platform adapter split is mandatory from day one (§14.1) — the layout enforces it.

```
src/
├─ core/                  ← portable, zero platform imports (no Muse, no DOM storage, no fetch)
│  ├─ game/               economy, progression, events, save schema + migrations (specs A/B)
│  └─ engine/             VoidEngine proper
│     ├─ VoidEngine.ts    create(canvas, opts), loop, quality, resize, context loss, API (§1.7)
│     ├─ scene.ts         scene graph, groups, fog, sector palette application/lerp
│     ├─ materials.ts     material library (§2) — one factory per art-book material
│     ├─ shaders.ts       GLSL chunks: rim, flicker, sky, laser, tracery, sparkle, ice (§2.3)
│     ├─ lighting.ts      sun/hemi/candle budget, env map, per-sector rigs (§3)
│     ├─ post.ts          composer chain + quality tiers (§4)
│     ├─ builders/        asteroid.ts rig.ts ship.ts greg.ts ores.ts planet.ts (§5)
│     ├─ particles.ts     pooled Points systems + VFX recipes (§6)
│     ├─ camera.ts        framings, transitions, shake (§7)
│     ├─ palettes.ts      art book §2 tokens + sector palettes (single source of colour)
│     └─ rng.ts           mulberry32 seeded RNG + value-noise (shared with 2D fallback)
├─ ui/                    DOM arch sheets, HUD, icons (SVG), portraits (§8) — platform-thin
├─ fallback2d/            spec C canvas renderer, same scene-state interface (§9.4)
└─ platform/              ← the ONLY place platform code lives (§14.1)
   ├─ adapter.ts          interface: storage, lifecycle, haptics, share, env config
   ├─ claude.ts           Muse space actions (get_state/save_state) — current build
   ├─ web.ts              localStorage/IndexedDB + PWA — browser release
   └─ capacitor.ts        native storage/haptics — app-store release (future, stub now)
```
TypeScript preferred (Three ships types); plain JS acceptable if the space toolchain prefers it —
module boundaries matter, language doesn't. One builder agent owns all of it; no file >~600 lines
without a reason.

### 1.7 Engine public API (game-facing, spec C-compatible shape)

```ts
const eng = VoidEngine.create(canvas, { quality:'auto', reducedMotion:false, onFallback });
eng.setSector('home'|'ice'|'crystal'|'derelict', { deep:false, animateMs:1200 });
eng.setSceneState({ mode:'idle'|'expedition'|'event'|'prestige', claim, rigs:{mk1,mk2,mk3},
                    shipTier, ore, seed });
eng.fx.burst('sparks'|'glints'|'confettiOre'|'ring', worldPos, opts);
eng.fx.laser(from, to, oreColour, intensity);  eng.shake(trauma);   // §6, §7
eng.camera.goTo('home'|'expedition'|'event'|'greg'|'prestige', { durMs });
eng.setQuality('high'|'balanced'|'battery'|'auto');  eng.setReducedMotion(bool);
eng.onFrame((dt,t)=>game.update(dt));  eng.pause(); eng.resume(); eng.destroy();
eng.probe();  // §12: { fps, frameMs, drawCalls, triangles, texturesMB, tier, dpr }
```
Game code never touches Three objects directly. If the game needs a new visual, it is added as an
engine method/state field — this is what keeps the 2D fallback and future ports honest.

---

## 2. Material & shader library

### 2.1 PBR material table (art book §6, now literal)

Art book §6 values were "a material language for shading choices" in the 2D build; in VoidEngine
they become real `MeshStandardMaterial` parameters verbatim. Colour management: renderer
`outputColorSpace = SRGBColorSpace`; all hex colours set via `Color.set(hex)` (Three converts to
linear working space); canvas textures flagged `colorSpace = SRGBColorSpace`.

| Material | Base | Metal | Rough | Emissive (×intensity) | Engine notes |
|---|---|---|---|---|---|
| Blackened brass | `#8A6A34` | 0.9 | 0.35 | — | Env-map dependent (§3.4); filigree trim uses `brass-300 #E8C47C` variant, rough 0.28 |
| Bone-white ceramic | `#F2E6D0` | 0.0 | 0.45 | — | Ship/rig hulls; clearcoat *not* used (cost); warm hemi light does the softness |
| Velvet hull (plum/indigo) | `#6A2A6E` / `#2E1A47` | 0.1 | 0.85 | — | Deb's ship / derelicts; sheen faked by fresnel rim (§2.3), not physical sheen |
| Stained glass | sector pane | 0.0 | 0.15 | pane ×0.9 | Windows: emissive map = rose-window canvas texture (§5.3); sky: custom shader (§2.4) |
| Candle glass / beacon | `#FFB347` | 0.0 | 0.2 | `#FFB347` ×2.2 | >1.0 so bloom threshold catches it (§4.1); flicker shader (§2.3) |
| Hologram tracery | `#6FE7E0`/`#B18CFF` | 0.0 | 0.0 | colour ×1.6, additive, transparent | Custom shader: scanline-free tracery lines, alpha 0.5–0.9, depthWrite off |
| Asteroid rock | sector rock | 0.0 | 0.95 | — | Vertex colours for craters/veins/rim tint (§5.1); flat-ish normals, plump silhouette |
| Ice | `#BFEFFF` | 0.0 | 0.25 | `#6FE7E0` ×0.25 | Subsurface fake (§2.3); transparent 0.92, no transmission pass (cost) |
| Crystal / ores | ore colour (§2.3 art) | 0.0 | 0.1 | colour ×0.7 (Voidcrystal ×1.8) | Faceted flat shading + sparkle shader; rarity = emissive strength |
| Greg's skin | `#2A3A7A` | 0.0 | 0.6 | constellation ×0.5 | Canvas texture: tracery panes on flank; belly lightened in texture + hemi |

Rules carried from art book §6: only brass is truly metallic; only Voidcrystal/candles/holograms
emit strongly; everything player-owned has a warm emissive somewhere; nothing pure black
(`void-900 #0D0A1F` floor) or pure white (`bone-100 #FFF6E8` ceiling) — enforce in `palettes.ts`,
the only file allowed to contain hex literals.

### 2.2 Material construction rules

- **Share materials, clone sparingly:** one material instance per table row per sector tint;
  per-object variation via vertex colours or instance colour, not material clones (each clone =
  program/uniform state, and breaks batching). Flicker phase variation via a per-mesh
  `onBeforeRender` uniform write only for the ≤8 candle meshes.
- **Emissive is the bloom contract:** anything that must glow has emissiveIntensity ≥1.4; anything
  that must not glow stays ≤0.9 with the bloom threshold at 1.0 (§4.1). Diffuse lit by the sun can
  exceed 1.0 on bone ceramic at glancing angles — sun intensity is capped (§3.1) so hulls don't bloom.
- **Transparency discipline:** transparent objects are few and named (holograms, laser, flame,
  particles, ice). `depthWrite:false` + explicit `renderOrder`: sky −10, opaque 0, ice 5,
  hologram 10, laser/flame 20, particles 30. No sorting surprises at phone scale.
- **Procedural micro-textures (canvas, §10):** brass brushed noise (256², roughnessMap only),
  ceramic speckle (256²), rock grain (512², shared all sectors, tinted by vertex colour), Greg
  flank tracery (512×256), rose-window emissive (256²), soft particle sprite (64²). Total texture
  budget §9. No normal maps in v1 — geometry + rim light carries form at this scale; a generated
  rock normal map is the first candidate if a baked texture ever beats procedural (§10).

### 2.3 Custom GLSL shaders

Injection pattern (all lit materials): `material.onBeforeCompile` adds uniforms
(`uTime`, `uRimColour`, `uRimStrength`) and patches `#include <emissivemap_fragment>` to add the
effect into `totalEmissiveRadiance`. This keeps PBR lights, shadows, fog and tone mapping for
free — the Unity/Unreal equivalent is a Shader Graph / Material Function layered on the standard
lit model, not a hand-rolled lighting loop. Standalone `ShaderMaterial` only where lighting is
unwanted (sky, particles, laser, hologram, flame).

| Shader | Type | Recipe (implementable) | Used on |
|---|---|---|---|
| **Fresnel rim** (house two-tone rim, art §5) | injection | `rim = pow(1−dot(N,V), 2.6)`; warm rim from ship side, cool sector rim opposite: mix by `dot(N, uWarmDir)`; add `rim × colour × strength (0.25–0.5)` to emissive | Rock, velvet hull, ceramic (weak), Greg |
| **Candle flicker** | injection | emissive × `0.92 + 0.08·noise(uTime·2.1 + phase)` + slow 1 Hz beacon pulse variant for rigs; never >3 flashes/s (accessibility) | Candle glass, beacons, windows |
| **Stained-glass nebula sky** | standalone | §2.4 | Sky dome |
| **Mining laser** | standalone | Cylinder (open-ended) + additive shader: white core via `pow(1−abs(uv.x−.5)·2, 3)`, ore-colour edge, scrolling tracery rings `sin(uv.y·40 − uTime·18)`, impact point flare; speed-tap scales radius/uniform intensity | Drill beam |
| **Engine trail / flame** | standalone + particles | Teardrop cone, vertex-shader length flicker ±20%, fragment white→`candle-500`→transparent, additive; holo-cyan tracery ring (torus, hologram shader) at nozzle | Pebble/Deb ships |
| **Hologram tracery** | standalone | Rose-window petal pattern in fragment (polar coords: `sin(atan·petals)`), thin lines via `smoothstep` on distance-to-line, alpha pulse 0.5–0.9, additive, double-sided | Radar ring, skill rings in-scene, Deb monocle prop, prestige ring |
| **Crystal sparkle** | injection | View-dependent glints: `pow(max(dot(reflect(−L,N),V),0), 60)` × facet hash (from world pos) → brief white sparkles as camera/rock moves; emissive pulse for Voidcrystal `×(1.6+0.4·sin(uTime·2))` | Crystals, Platinum/Voidcrystal ores |
| **Ice subsurface fake** | injection | Wrap lighting: `pow(clamp(dot(N,L)·0.5+0.5), 2)` × cyan backlight when light behind ice; fresnel edge whitening; no transmission | Ice Belt rocks/shards |
| **Greg constellation** | injection/texture | Emissive map (tracery panes) × slow breathing `0.45+0.1·sin(uTime·0.5)`; snore bubbles = hologram discs (§6) | Greg |
| **Ore vein glow** | injection | Vertex-colour alpha channel = vein mask; emissive = ore colour × mask × (0.4 + tap pulse) | Hero asteroid veins |
| **Dissolve/arrival** (prestige) | injection | Noise-threshold discard + candle edge glow, driven by uniform 0→1 over ceremony (§6) | Rigs/ship during prestige |

GLSL hygiene: all custom code in `shaders.ts` as named chunks with the uniforms documented;
`material.customProgramCacheKey` set per injection so Three doesn't collide programs; every
injection wrapped so a chunk-name mismatch after a Three upgrade fails to the plain material (§1.5),
not to a broken frame. Shader compile count budget: ≤14 programs total (§9).

### 2.4 Stained-glass nebula sky (signature shader)

Inverted sphere (radius 120, BackSide, depthWrite off, fog off), fragment shader:
1. Vertical gradient sector sky top→bottom (art §2.2 hexes as uniforms).
2. **Panes:** 2–3 octaves of value-noise FBM warped by a low-frequency flow; quantise the field
   into 5–8 soft pane regions (`smoothstep` bands), each tinted from the sector nebula palette
   (3 colours as uniforms, mixed by band index).
3. **Leading:** darken where the quantised field crosses band boundaries
   (`fwidth`-based edge detection, width ~1.5 px) — faint dark tracery curves separating panes,
   alpha low; plus 3–5 large fixed bezier-like arcs faked with rotated sine bands.
4. **Day-cycle drift:** pane field scrolls/rotates ±6° over 90 s (spec C) — light through glass
   moving; paused in reduced-motion/battery.
5. Stars are *not* in the sky shader: 3 `Points` layers (90/55/28, spec C counts) with parallax
   drift and twinkle in the particle shader (§6), so battery tier can cut them independently.
Sector change = lerp all sky uniforms + fog + lights over 1.2 s (§3.5). Deep loops: sky colours
−10% lightness, nebula saturation +10% (art §2.2) applied as uniform transforms, no new palette.

---

## 3. Lighting model

Candle-glow vs cold void (pillar P3) *is* the lighting model: one cool key light, cold ambient
fill, and a small budget of warm point lights where the player owns things. If a screenshot's
warmest pixels aren't on player-owned objects, lighting is wrong.

### 3.1 Light rig (all sectors, intensities in Three r155+ physical-ish units)

| Light | Type | Colour / intensity | Role |
|---|---|---|---|
| Sun (key) | `DirectionalLight`, casts shadow | Sector-tinted near-white (e.g. Home `#FFE8C8`), intensity 2.2 | Form, terminator on planet/rock, the one shadow |
| Sky fill | `HemisphereLight` | Sky = sector nebula mid, ground = `void-800`, intensity 0.55 | Cold ambient; shadow side goes violet, never black |
| Ambient floor | `AmbientLight` 0.12, `void-700` tint | — | Guarantees `void-900` floor rule; prevents crushed blacks on OLED |
| Candle points | `PointLight` × budget §3.2 | `#FFB347`, intensity 14, distance 9, decay 2 | Warm pools on rigs/ship/hero rock; flicker ±6% synced to candle shader |
| Event light | `PointLight` ×1, reused | Event accent (Greg teal, Deb violet, Voidcrystal magenta) | One dramatic accent at a time; intensity animated in/out |
| Environment | PMREM env map (§3.4), `envMapIntensity` 0.35 default, brass 0.9, crystal 0.7 | — | Reflections/specular life, esp. brass + ceramic |

No light probes, no GI, no shadow-casting points (see §11 honest limits). Emissive + bloom (§4)
does the rest of the "glow" work — that division is deliberate and cheap.

### 3.2 Candle point-light budget

Forward rendering cost scales with light count per fragment. **Hard cap: 6 point lights**
(High), 4 (Balanced), 2 (Battery) + sun + hemi + ambient + 1 event = ≤10 lights total, ≤7 in
Battery. Allocation priority: ship canopy (1), hero rig cluster (1 shared, not per-rig), hero
asteroid lantern/vein (1), Deb/Greg event (event light), prestige ring (1), spare. Rigs beyond
the cluster fake it with emissive windows + bloom only — at phone size, indistinguishable.
Lights are pooled and repositioned, never created/destroyed per frame (program recompiles).

### 3.3 Shadows

- One shadow map: sun only, `PCFSoftShadowMap`, 2048² (High) / 1024² (Balanced) / **off**
  (Battery — contact blob shadows: dark radial-gradient discs under ship/rigs, pre-baked sprite).
- Tight orthographic frustum (±11 units around hero asteroid) — texel density where it matters;
  `bias −0.0005`, `normalBias 0.02` (plump low-poly acne control). Shadow camera follows hero
  framing, not the whole field.
- **Cast:** ship, rigs (Mk1–3), crystals, Greg's chapel. **Receive:** hero asteroid, rigs, ship
  hull. Field dressing, sky, particles: neither. `renderer.shadowMap.autoUpdate=false` +
  `needsUpdate=true` only when ship/rigs move materially (expedition phases, rig bought) — idle
  bobbing reuses the map; this is a major battery save.
- Softness is the cosy tell: hard-edged shadows read as menace; PCFSoft + low sun intensity ratio
  (sun:hemi ≈ 4:1) keeps shadows violet-soft, never black.

### 3.4 Environment reflections (procedural env map)

`PMREMGenerator.fromScene()` on a tiny generated scene: cold violet gradient sphere + 3 warm
"window" planes (candle colour) + 1 cyan tracery plane — i.e. the inside of the chapel-void.
Regenerated only on sector change (palette lerp end), 128² cube, cost negligible. This is what
makes blackened brass read as metal and ceramic read as glazed without any HDRI download.
`scene.environment` set once; per-material `envMapIntensity` from §3.1. No `scene.background`
texture — the sky shader (§2.4) is the background.

### 3.5 Per-sector lighting rigs (art book §2.2 moods)

| Sector | Sun | Hemi sky/ground | Fog / sky | Candle behaviour | Mood check |
|---|---|---|---|---|---|
| Home Belt | `#FFE8C8` 2.2, warm dusk angle (low, left) | `#3B2A7A` / `#171233` 0.55 | `#241640`, indigo/rust-rose panes | Standard | Village-church dusk; first candle lit |
| Ice Belt | `#D8F2FF` 2.4, higher, crisper | `#2E7FA8` / `#071423` 0.6 | `#12344D`, cyan/ice/mint panes | **Pop hardest** — raise candle intensity ×1.15, cool everything else | Frosted chapel windows |
| Crystal Drift | `#E6DDFF` 2.0 | `#6A3DF0` / `#140B2E` 0.5 | `#2A1450`, violet/emerald/magenta | Crystals are secondary sources: crystal emissive up, candle standard, UI calm | Jewel-box glow |
| Derelict Graveyard | `#FFD9A0` 2.3, golden-hour low | `#8A6A3A` / `#171208` 0.5 | `#2E2113`, amber-grey/dove/rose | Lanterns on derelicts join candle budget priority | Golden-hour nostalgia, no ghosts |
| Deep loops (4+) | Same ×0.92 | Same, sky −10% L | Nebula sat +10% | Unchanged — candles are the constant | Same places, deeper night |

Sector transition: lerp sun/hemi/fog/sky uniforms/rock tint over 1.2 s (spec C), easeInOutCubic;
candle colour/intensity family never lerps away from `#FFB347` (art rule: warm amber is the
player's colour in every sector). Claim flavour (Dust Belt → Voidcrystal Rift) tints rock/veins
toward the claim's ore colour only — sector owns the sky, claim owns the rock (art §2.2).

### 3.6 Tone mapping & colour pipeline

`renderer.toneMapping = ACESFilmicToneMapping`, `toneMappingExposure = 1.05`. ACES gives the
filmic highlight rolloff that makes candle cores bloom softly instead of clipping to white —
the same operator family as Unreal's default filmic curve. With the composer active, tone mapping
+ sRGB conversion happen in `OutputPass` (render targets are linear HalfFloat); without composer
(Battery fallback path, §4.4) the renderer applies them directly. Builder must verify both paths
match visually (§12) — double tone mapping is the classic Three.js bug and washes out the palette.
Palette compliance (§12) is sampled *after* tone mapping: art hexes are inputs, screenshot pixels
will differ by the ACES curve; the check is hue-family + warm/cold ratio, not exact hex equality.

---

## 4. Post-processing chain

### 4.1 Chain (in order)

1. **`RenderPass`** — scene → HalfFloat target (HDR values preserved for bloom thresholding).
2. **`UnrealBloomPass`** — selective-by-threshold bloom: `threshold 1.0, strength 0.55, radius 0.6`.
   Only emissive ≥1.4 surfaces (candle glass ×2.2, Voidcrystal ×1.8, holograms ×1.6, laser core,
   flame) cross the threshold; lit diffuse (sun-capped §2.2) does not. This is the single most
   important post decision: bloom = warm/alive/rare (art glow rules), enforced by material
   emissive discipline, not by layer masking. Half-resolution internally.
3. **`ShaderPass` (VoidGrade)** — one custom pass combining: vignette (deep violet, art §5;
   `smoothstep` radial, strength 0.32), subtle warm/cold split-tone (shadows → `void-800` violet,
   highlights → candle warmth, ±3%), optional film grain (uniform, **off by default**, §4.2),
   optional chromatic fringe at edges (prestige/event only, ≤1.5 px, off in reduced motion).
4. **`OutputPass`** — ACES tone mapping + sRGB (see §3.6).

No depth of field, no motion blur, no SSAO in v1: at portrait phone scale with a centred hero
subject they cost more (perf + readability) than they return. SSAO-lite (baked contact discs,
§3.3 Battery) covers grounding. Revisit only if the fps probe (§12) shows >30% headroom on High.

### 4.2 Anti-aliasing

WebGL2 + composer: the default composer target has no MSAA unless samples are set —
`composer.renderTarget1.samples = 4` (High) / 2 (Balanced) / 0 (Battery), supported in
Three r138+ on WebGL2. That plus DPR ≥1.75 is the AA story; `SMAAPass` is the fallback only if
a target device shows MSAA-target failure, and FXAA is rejected (softens tracery lines, the one
detail that must stay crisp). DOM UI is natively crisp and unaffected.

### 4.3 Film grain & extras

Grain exists as a VoidGrade uniform (`uGrain`, default 0) for a possible future "old charter"
photo mode; shipping default off — grain fights the clean chibi read and costs battery in
compositing. Same for chromatic fringe: ceremony-only, never ambient.

### 4.4 Quality tiers (exact toggles)

Auto-selected first launch from `devicePixelRatio`, `hardwareConcurrency`, and a 60-frame fps
probe (§12); user-overridable in settings; auto-degrade §1.3 steps down only.

| Toggle | High | Balanced | Battery Saver |
|---|---|---|---|
| DPR cap | 2.0 | 1.75 | 1.25 |
| FPS cap | 60 | 60 (30 idle-throttled) | 30 always |
| Bloom | On, half-res | On, half-res | **Off** (emissive + sprite halos fake glow) |
| VoidGrade (vignette/split-tone) | On | On | Vignette only, merged cheap pass or CSS overlay |
| MSAA samples | 4 | 2 | 0 |
| Shadows | 2048 PCFSoft | 1024 PCFSoft | Off → blob discs |
| Candle point lights | 6 | 4 | 2 |
| Particles alive cap | 900 | 550 | 220 |
| Star layers | 90+55+28 | 70+40+18 | 50+0+0, no twinkle |
| Field asteroids (instanced) | 42 | 28 | 16 |
| Hero asteroid detail | Icosahedron detail 4 | detail 3 | detail 3 |
| Sky shader | Full FBM 3 octaves + leading | 2 octaves + leading | Gradient + panes, no leading |
| Day-cycle drift | On | On | Off |
| Env map | PMREM 128² | PMREM 128² | Static, generated once |
| Greg/Deb detail | Full (§5) | Full | Same meshes, fewer particles |

Reduced motion is **orthogonal** to tier (accessibility, not perf): no shake, no parallax drift,
no streaks, tweens → 120 ms fades, ship bob ±1 px equivalent, particles = glints only (spec C
rules, carried verbatim). Battery Saver + reduced motion compose.

---

## 5. Procedural asset generation

All geometry built from Three primitives + seeded displacement at load (<300 ms total budget,
§9); identical seed → identical rock on every device and in the 2D fallback (shared `rng.ts`).
Chibi rule everywhere (pillar P2): plump ovals, one tall accent, silhouette readable at 48 px.

### 5.1 Asteroids

- **Hero:** `IcosahedronGeometry(6, detail)` displaced per-vertex by seeded value-noise FBM
  (3 octaves), radius jitter clamped **0.82–1.12** (art §5 plump loaves; spec C's 0.72–1.15
  tightened). Craters: 3–6 seeded dimples — vertices within crater radius pushed in along normal
  with a raised rim ring; vertex colours: base sector rock, crater floors darker, rim tint warm
  top-left / cool opposite (two-tone rim also in shader §2.3 — vertex colour is the cheap base,
  fresnel is the view-dependent top-up). Ore veins: vertex-colour alpha mask (§2.3) + 4–9 glint
  points. `computeVertexNormals`, smooth shading; Titanium/Crystal claims grow spire-crystals
  (cones, crystal material) from the loaf.
- **Field:** 3 shared displaced geometries (seeds fixed) in one `InstancedMesh` per geometry,
  per-instance matrix (pos/scale/rot) + instance colour (sector rock tint variation ±8%).
  Slow rotation via updating instance matrices every frame for ≤42 instances (cheap) or shader
  time-offset rotation if profiling objects. Distant chapel-rig silhouettes: one merged
  low-poly chapel geometry, `InstancedMesh`, amber window = emissive vertex colour.
- **Sector variants:** same geometry, palette uniforms + material swap: Ice = ice material +
  shard cones; Crystal = rock + crystal clusters (instanced); Derelict = rock + derelict hulls
  (stretched capsule + arch windows, velvet material, lantern point from budget). Claim ≥3 hero
  may carry the tiny arch door / lantern charm (art §5).

### 5.2 Cathedral rigs (acolyte chapels, art §5)

Built by one parametric builder `buildRig(mk)` from primitives — the gothic kit:
- **Pointed arch:** `Shape` (two quadratic curves meeting at a soft point) → `ExtrudeGeometry`
  (depth 0.18, bevel small) for window frames/doors; arch *window* = same shape, flat, stained-
  glass material with rose emissive map.
- **Rose window:** circle disc (stained-glass shader/texture: petal pattern) + torus ring
  (brass) + 6–8 petal spokes (thin boxes/cylinders). One shared geometry, scaled per use
  (rig window, ship canopy, prestige ring, Greg chapel).
- **Buttress legs:** angled tapered boxes / extruded arch profile, brass-tipped feet.
- **Spire drill mast:** cone + cylinder, neon-violet rune band (hologram material, brightens on
  speed-tap, art §5); drill bit = twisted cone (lathe) rotating while mining.
- **Mk1 Pebble Pup:** tripod buttresses, 1 arch window, spire mast, candle beacon. **Mk2 Rock
  Hound:** twin windows, twin drill arms like organ pipes. **Mk3 The Intern:** ring of arches +
  dome rose window + collection-plate hopper that fills with ore glints (instanced ore shapes,
  count ∝ fill). Idle bob = gentle "praying" sine, phase-offset per rig; beacon 1 Hz pulse.
- Max **6 rigs drawn** + `+N` DOM pips (spec C/art rule). Rigs share geometries/materials;
  per-rig cost is transform + beacon phase only.

### 5.3 Pebble ship, Deb's ship, planet

- **Pebble:** hull = sphere scaled to plump egg (bone ceramic), rose-window canopy (disc + brass
  torus, candle emissive), one brass spire antenna, stubby buttress fins (extruded arch profile),
  lace filigree = brass torus seam + 2–3 curl tubes (`TubeGeometry` on a spiral curve) at the
  seam — cut if invisible at phone zoom (art P5). Engine: nozzle cone + flame shader (§2.3) +
  holo tracery ring. Tiers: Pebble II longer hull + twin fins; Certified Rock Enjoyer gold trim
  (brass-300 material swap) + second rose window + tiny bell (lathe). Banking = roll ∝ lateral
  velocity; bob sine. Golden trim also = 400-shard Charter Legend reward — same trim (art §5).
- **Deb's ship:** same builder, plum velvet hull, single magenta rose cockpit, lace filigree,
  brass spire, hanging lantern (candle point from event light). Mirror grammar, rival palette.
- **Sleepy planet:** sphere, canvas gradient texture (sector-tinted bands), terminator from sun
  light for free, atmosphere rim = fresnel injection (cyan/violet), closed-eye face texture
  variant at Home Belt only (art §5). Parallax depth in field group.

### 5.4 Greg (stylised low-poly whale, art §4)

Sphere scaled (long plump body), flattened cone tail fluke, tiny fin cones, belly lightened via
vertex colours, flank constellation = canvas texture (tracery lines + teal/rose panes, emissive
map ×0.5, §2.3), closed happy eyes + smile + rose blush painted in the head region of the texture
(simpler and cuter than geometry at this scale). **Chapel harness:** `buildRig`-kit miniature
chapel on his back (arch windows amber, brass bell, lace straps = torus bands, hanging lanterns).
Swim: slow sine spine bend (vertex-shader bend by x-position, amplitude small) + tail sway;
drifts across at parallax depth during his event; snore bubbles = hologram rose discs (§6).
Never rideable, never harmed, never explained.

### 5.5 Ores by rarity (art §2.3 shapes, fixed forever)

| Ore | Geometry | Material cue |
|---|---|---|
| Iron `#E08A4C` | Chunky displaced icosahedron nugget | Matte, rough 0.9, no emissive — honest rock |
| Nickel `#5FD4C4` | Smooth oval pebble (scaled sphere) | Faint sheen: envMapIntensity 0.6 |
| Titanium `#8FC7FF` | Long shard / spire crystal (stretched octahedron) | Soft edge glow ×0.5 |
| Platinum `#E6DDFF` | Faceted rose-cut gem (lathe/cone combo, flat shading) | Gentle halo ×0.7 + sparkle |
| Voidcrystal `#FF4FD8` | Pointed-arch crystal (extruded arch, tapered) | Pulsing neon ×1.8, inner tracery texture — only neon ore |
| Charter Shard `#B18CFF` | Tiny rose-window disc, brass edge torus | Tracery ring shader |

Ores appear as: vein glints on hero rock, haul confetti (§6), hopper fill, DOM icons (SVG twins
of these silhouettes, §8). Shape + glow + label always accompany colour (accessibility).

### 5.6 Geometry budgets (triangles, on-screen worst case)

| Asset | Tris each | Count | Subtotal |
|---|---|---|---|
| Hero asteroid (detail 4 / 3) | ~5,100 / 1,280 | 1 | 5,100 |
| Field asteroids (instanced) | ~320 | ≤42 | 13,400 |
| Rigs Mk3 worst case | ~2,400 | ≤6 | 14,400 |
| Pebble ship (top tier) | ~3,200 | 1 | 3,200 |
| Deb's ship / Greg+chapel | ~3,000 / ~4,500 | ≤1 each | 7,500 |
| Crystals/ores instanced | ~80 | ≤120 | 9,600 |
| Planet, sky dome, stars | ~1,100 | — | 1,100 |
| Particles (Points, 1 vert each) | — | ≤900 | ~0 |
| **Total** | | | **≈54k tris** (cap 120k, §9) |

This is deliberately tiny — two orders of magnitude under a modern phone GPU's comfort zone.
The budget is spent on *lighting and post*, not polygon count; that is the correct trade for
chibi forms and battery. Instancing summary: field asteroids, distant rigs, crystals, hopper
ore, stars, particles — everything numerous is instanced or Points; everything hero is a
readable named group.

---

## 6. Particles & VFX

One pooled system, three `THREE.Points` clouds (additive sparks/glints, normal-blend dust,
additive trail) + one `InstancedMesh` for ore-shaped confetti. Custom point shader: per-particle
attributes `position, velocity` (CPU-integrated) or GPU-parametric (birth time + velocity,
position computed in vertex shader — preferred: zero per-frame CPU, attribute writes only on
spawn). Size attenuation on, soft round sprite texture, colour + alpha fade by age in fragment.
**Pooling:** fixed buffers sized to tier cap (§4.4); spawn writes into a ring buffer; dead
particles have size 0. No allocation after init, ever.

| Effect | Recipe | Count / life |
|---|---|---|
| Mining sparks | Additive points, ore-colour→white, gravity-lite arc from impact, impact ring (expanding torus/disc, hologram shader, fades) | 14/tap-burst, 300–600 ms; continuous drill = 30/s emitter |
| Ore glints | Star-cross sprite, rise + fade, ore colour; vein glints idle-pulse on hero rock | ≤24 alive, 600–900 ms |
| Ore collection / haul return | Confetti-ore: instanced ore shapes (§5.5) tumbling toward ship + candle sparkles; DOM `+₡` floaters synced (§8) | 40–80 pieces, 1.2 s |
| Thrusters | Flame shader cone (§2.3) + trail points (candle→transparent, shrink) + holo ring pulse on launch | Trail 60/s in flight, 0 idle |
| Speed-tap drill | Laser radius/intensity up (§2.3), rune band brightens, spark rate ×combo, tiny shake (§7) | Per tap, decays 1.2 s (spec C combo) |
| Level-up | Rose-window tracery ring expands from ship (hologram shader), candle sparkles, toast (DOM) | 1 ring + 30 sparkles, 900 ms |
| Prestige ceremony | Charter Shard discs orbit → tracery ring fills petal by petal; old rigs dissolve (§2.3) with lanterns staying lit; sector palette lerp 1.2 s; confetti-ore; Deb's ship flyby with teacup toast (DOM) | ~3.5 s sequence, skippable by tap, reduced-motion = fade + palette swap |
| Events | Greg: snore-bubble rose discs + musical-note tracery when sung to. Deb: lantern sway, race = twin trails. Voidcrystal find: magenta bloom pulse + shard ring. Hermit door: arch door glows on hero rock. BEEP-3: bone orb + arch eye (mini builder, event only) | Event light (§3.1) + ≤60 particles each |
| Ambient | Dust motes drifting in candle light, distant rig beacons (emissive pulse), star twinkle/streak (rare) | ≤40 motes; off in Battery/reduced-motion |

Caps: High 900 / Balanced 550 / Battery 220 / reduced-motion 40 (glints only) alive — spec C's
caps scaled up for GPU points, same spirit. No flashing >3/s anywhere (beacons 1 Hz, pulses slow).

## 7. Camera

Perspective, FOV 44° (portrait; recomputed so horizontal framing holds on narrow phones:
`fov` adjusted by aspect, clamp 40–52°). The camera is a *stage* camera — the player never
orbits in v1; all moves are authored, eased (easeInOutCubic), and interruptible by state change.

| Framing | Position / target | Use |
|---|---|---|
| Home/idle | (0, 3.2, 26) → hero asteroid centre, ship upper-right third, rigs readable | Default; slow 0.4°/10 s sway (off in reduced motion) |
| Expedition fly | Dolly + slight arc following ship to claim rock; field parallax sells speed | Launch → arrive (2.5 s) |
| Expedition mine | Push-in 26→21.5 (spec C zoom 1.0→1.12 equivalent), laser impact centred, ship left-third | Mining + speed-tap |
| Event | Push to 19, subject (Greg/Deb/door) centred, others dimmed via fog/light | Event modal open; scene still visible above sheet |
| Prestige | Slow pull-back 26→32 + rise, shard ring centred | Ceremony (§6) |
| Return/haul | Ease back to home framing as confetti flies to ship | Haul sheet opens |

- **Portrait composition:** hero subject sits in the upper 55% canvas, visual centre at ~38% of
  screen height so bottom sheets (82dvh max, usually ~45%) never cover the ship/rock focal point;
  lookAt target offset Y compensates per sheet state. One-thumb rule untouched: camera never
  demands input.
- **Shake:** trauma model from spec C (offset = trauma² × max, decays 1.6/s; drill hit +0.08,
  event reveal +0.25), applied as camera position/roll jitter ≤0.35 units. **Off** in reduced
  motion; halved in Battery. Never during event choice reading.
- **Transitions:** all framing changes tween 600–1200 ms; sector swap keeps framing (plate 4
  proof: same ship, palette-only change). Resize/orientation re-derives framing, no jump cuts.

## 8. UI integration

- **Layers:** WebGL canvas (top ~55%, `aria-hidden`) + DOM overlay for everything textual/
  interactive. HUD bar, context strip, action bar, bottom sheets exactly per spec C §2–4 layout
  and art book §3 shape language: pointed-arch sheet tops, arch-top pill CTAs (candle fill +
  brass tracery border), arch-niche cards with rose-window medallions, SVG icon set (no emoji),
  serif display + sans body, system font stack (no webfont dependency — also a licensing/portability
  win, §14.3).
- **Character portraits:** DOM `<img>` busts (96–128 px) in event cards/sheets — build-time
  generated plates cropped per character (§10) or, if plates don't crop cleanly, procedural SVG
  busts from the art book §4 grammar (colour signature + prop). Portraits are *not* 3D heads;
  chibi 3D characters are out of scope and would fight readability. Greg/Deb appear in 3D in-scene
  *and* as DOM busts in their event cards.
- **Canvas↔DOM sync:** engine `worldToScreen()` projects ship/impact/rig positions for `+₡`
  floaters (DOM, pooled ×8, spec C), `+N` rig pips, and coachmark anchors. Floaters are DOM so
  they stay crisp over bloom.
- **Touch input:** all game input is DOM buttons (≥48 px, CTA 56, tabs ≥64×56, choices ≥56);
  canvas receives no gameplay taps except optional speed-tap anywhere-on-canvas mirroring the
  DRILL button (same handler, `touch-action:none` on canvas, no scroll hijack). No pinch/orbit
  gestures in v1 — nothing to discover, nothing to break. Haptics via platform adapter (§14.1),
  muted setting kills them.
- **Safe areas:** `100dvh`, `env(safe-area-inset-*)` padding, max-width 520 px column with
  stained-glass nebula CSS/sky fill at sides on larger screens (art §3). Canvas box excludes
  notch/home-bar; sheets scroll internally; 200% text zoom without overlap (spec C §7).
- **Accessibility (carried from spec C §7, unchanged):** contrast ≥4.5:1 body / ≥3:1 large,
  ore shape+label never colour alone, `aria-live` credits/haul/level-up throttled 1 s, real
  `<button>`s, sheet dialog semantics + focus trap, visually-hidden scene status line
  ("Expedition: mining, haul ₡240"), reduced-motion + battery toggles in settings.

## 9. Performance budgets

### 9.1 Budgets (mid phone, e.g. 3-year-old iPhone / mid Android, portrait)

| Budget | High | Balanced | Battery |
|---|---|---|---|
| Frame rate | 60 fps | 60 (30 idle) | 30 |
| Frame time | ≤16.7 ms (JS ≤4, GPU ≤10, headroom ≥2.7) | same | ≤33 ms |
| Draw calls | ≤90 | ≤75 | ≤55 |
| Triangles | ≤120k (expected ~54k, §5.6) | ≤90k | ≤60k |
| Shader programs | ≤14 | ≤14 | ≤10 (no bloom/grade) |
| Texture memory (GPU) | ≤32 MB (expected <10 MB) | ≤32 MB | ≤16 MB |
| JS heap for engine+scene | ≤60 MB | ≤60 MB | ≤45 MB |
| Load to first frame | ≤1.5 s on mid phone (bundle + procedural gen ≤300 ms) | — | — |
| Battery | ≤ ~8%/hour active play target; idle-throttle + shadow-map caching (§3.3) are the levers | lower | lowest |

Draw-call accounting (High worst case): sky 1 + stars 3 + planet 2 + field instanced ~6 +
hero rock/veins/crystals ~8 + rigs 6×~6=36 + ship ~8 + Deb/Greg ~10 + particles 4 + laser/flame 3
+ post passes 4 ≈ 85. If rigs exceed budget, merge each rig's static parts into 2 meshes
(brass / ceramic+glass) — builder measures with `eng.probe()` (§12), not by guessing.

### 9.2 Battery / thermal

The honest cost drivers are DPR, bloom, and sustained 60 fps — all tiered (§4.4). Additional
rules: pause on hidden/full-sheet (§1.3), idle 30 fps throttle, shadow map cached, no per-frame
allocation, particle GPU-parametric. Thermal: auto-degrade (§1.3) doubles as thermal protection;
never fight the OS — if frames slip, step down and stay down for the session.

### 9.3 Reduced motion

Setting or `prefers-reduced-motion`: §4.4 orthogonal rules. Scene must still read by silhouette +
palette with particles near-off (art QA gate 6). Prestige ceremony becomes fade + palette swap.

### 9.4 Fallback 2D canvas mode (WebGL unavailable)

Spec C's 2D VoidEngine, reduced to the essential renderer, sharing game state, palettes
(`palettes.ts`), seeds (`rng.ts`), UI, and save:
- **Still works (must):** full game loop — expeditions, events, rigs, prestige, offline report;
  arch-sheet DOM UI identical; sector palettes; ship/hero asteroid/rigs as pre-rendered offscreen
  sprites (seeded polygon rock, chapel-rig silhouette with arch window, round Pebble) with
  gradient shading per art §6 2D translation; ≤6 `shadowBlur` glows; particles ≤120; 30–60 fps.
- **Degrades:** no true 3D parallax/orbit framing (layer parallax instead), no dynamic lights/
  shadows (baked rim arcs), no bloom (sprite halos), Greg/Deb as 2D sprites, sky = gradient +
  nebula blobs + leading strokes.
- **Trigger:** WebGL2 probe fails, context creation throws, repeated context loss (≥3/session),
  or `?void2d=1`. User sees one cosy line in settings ("2D candlelight mode"), never an error.
  This fallback is also the insurance policy for CDN-load failure (§1.1) and very old devices.

## 10. Asset pipeline

- **Default: procedural.** Every mesh/texture in §5/§2.2 generated in code from seeds + palettes.
  Advantages: zero download, zero licence risk, infinite sector/claim variants, tiny bundle,
  identical on every platform (§14). This is the pipeline; everything else is an exception.
- **Build-time baked textures (only if they beat procedural):** candidates in priority order —
  (1) rock normal/roughness map, (2) Greg flank tracery (if canvas painting looks flat),
  (3) character portrait busts cropped from art plates (§8), (4) stained-glass rose-window
  emissive. Process: generate/paint offline → compress (WebP for colour, PNG only for alpha-
  critical) → ≤512² each, ≤1.5 MB total → checked into repo with provenance note (§14.3) →
  loaded from the app bundle, **never** from a runtime API/CDN. A baked texture must win a
  side-by-side phone screenshot against the procedural version or it doesn't ship.
- **Art book plates** (`assets/art-01…04-*.webp`) are mood/target reference and portrait-crop
  source — not in-game scene textures. The builder translates them into procedural shapes
  (art book status note); literal plate detail at phone size would fail the silhouette test.
- **Compression:** geometry is code (no glTF in v1); textures WebP q80; JS bundle minified +
  gzip/brotli by host; no audio assets (WebAudio synth, spec C §6). Total release payload target
  ≤2.5 MB compressed — instant load is a feature.
- **Blender-style offline asset creation:** noted as an *optional future* route, not required.
  If a future pass wants hand-modelled Greg/ship: model in Blender → export glTF (Draco-compressed)
  → `GLTFLoader` behind the same builder interface (`builders/` returns a `Group` either way).
  Cost if ever done: modelling + UV + texture painting days per hero asset, plus pipeline/licence
  bookkeeping — justified only if procedural silhouettes fail the art QA gate, which §5 is
  designed to pass. Unity/Unreal-style asset stores are rejected: licence + style mismatch.

---

## 11. Honest limits vs Unity / Unreal / Blender

VoidEngine is a focused scene renderer, not a general engine. The comparison Navjot asked for,
without marketing:

**What we match (same techniques, smaller stage):**
- Physically-based materials: metalness/roughness/emissive workflow identical in spirit to
  Unity HDRP/URP Lit and Unreal's material model; art book §6 values would transfer verbatim.
- Dynamic lighting: directional + hemisphere + point lights with shadows (PCFSoft), ACES filmic
  tone mapping (Unreal's default curve family), image-based lighting via PMREM environment
  (the same idea as Unity reflection probes / Unreal sky capture, procedurally generated).
- Custom shaders: GLSL injection ≈ Shader Graph / Material Editor custom nodes layered on the
  standard lit model; fresnel, emissive pulse, dissolve, tracery patterns are standard practice.
- Post-processing: threshold bloom, vignette, split-tone grade, MSAA — the same chain shape as a
  Unity URP Volume or Unreal Post Process Volume, at phone-appropriate settings.
- Instancing, particle pooling, LOD-by-tier, DPR scaling, auto quality degradation — standard
  mobile practice in all three ecosystems.

**What we don't have (and don't need for this scene):**
- **Nanite-style virtualised geometry** (Unreal): we render ~54k tris; Nanite solves billions.
  Irrelevant at chibi scale — our whole scene is one Nanite mesh's rounding error.
- **Lumen-style real-time GI / ray tracing** (Unreal; Unity HDRP RT): no bounce light, no RT
  reflections/shadows. Faked with hemisphere fill, env map, emissive+bloom, blob/contact discs.
  In a dark void with one hero rock, there is almost nothing for GI to bounce *from*.
- **Native pipelines / console certification / asset scale:** no editor, no scene authoring GUI,
  no animation state machines, no physics engine, no audio mixer, no marketplace. One builder
  agent + code is the entire toolchain — a feature for iteration speed, a limit for content volume.
- **Blender's modelling/sculpting/texturing depth:** procedural primitives will never match a
  hand-sculpted Greg. They don't have to: silhouette + palette + lighting carry the read (§5),
  and §10 keeps the glTF door open if that ever changes.
- **AAA character fidelity:** no skinned characters, facial rigs, or cloth. Portraits are DOM
  busts (§8); Greg's swim is a vertex bend. Cosy stylisation is the target, not realism of form —
  "realistic shaders and lighting" applies to *light behaviour*, art book proportions still rule.

**Why that's fine:** the scene is one asteroid, one ship, six chapels and a whale against a
stained-glass sky, viewed portrait on a phone, in a cosy idle game. Every technique that would
visibly improve *that* frame — PBR, dynamic candle lights, soft shadows, HDR bloom, custom
tracery/sky shaders — is in this spec. Everything missing solves problems this game doesn't have,
at battery/download costs it can't afford. Competitive means the frame looks intentional and
polished next to a Unity mobile title's equivalent scene, not that the engine is Unity.

## 12. Builder acceptance tests

All must pass on a real phone viewport (390×844 and 360×740) before the build is called done;
coordinator spot-checks screenshots. `?debug=1` exposes probe overlay + tier/sector switchers.

1. **FPS probe:** `eng.probe()` reports fps/frameMs/drawCalls/tris/textures/tier/dpr. Scripted
   worst case (expedition mining, 6 rigs, particles at cap, speed-tap) holds ≥55 fps High /
   ≥28 fps Battery on the test phone for 60 s; draw calls ≤90; no frame >50 ms after warm-up.
2. **Screenshot-vs-art-book cohesion:** capture home, expedition, event, prestige in each sector;
   run art book §8 gate: 3-second state identification, 48 px silhouette test (ship/rig/Deb/Greg/
   ores 24 px), palette sampling (≥90% pixels in §2 token families post-tonemap, candle-amber
   present on player objects, no pure black/white, no alarm red), contrast ≥4.5:1 body text,
   ≥2 pillars named per screen.
3. **Sector swap test:** same framing in Home/Ice/Crystal/Derelict (+Deep) — layout identical,
   mood distinct, UI/ore/candle colours unchanged (plate 4 reference); lerp 1.2 s, no pop,
   env map + fog + lights all transitioned.
4. **Bloom discipline test:** screenshot with bloom on/off — only candle/Voidcrystal/hologram/
   laser/flame glow; hulls/rock/UI do not. If diffuse blooms, fix sun/emissive, not threshold.
5. **Fallback test:** `?void2d=1` and WebGL-disabled boot — full loop playable (launch → event →
   haul → buy rig → prestige path reachable), UI identical, save round-trips between modes.
6. **Context-loss test:** force via `WEBGL_lose_context` extension in debug — overlay shows,
   restore rebuilds scene with correct sector/state, no save loss.
7. **Phone viewport / layout:** safe areas respected, CTA one-thumb reachable, sheets don't cover
   focal subject, 200% text zoom no overlap, landscape = centred 520 px column.
8. **Reduced-motion + battery test:** particles minimal, no shake/drift/flashing >3/s, 30 fps
   cap honoured, scene still reads (art gate 6).
9. **Tier test:** each tier (§4.4) forced — toggles exactly as table; auto-degrade steps down
   under synthetic load and settings UI reflects it; composer vs direct-render colour match (§3.6).
10. **Load test:** cold load to first interactive frame ≤1.5 s mid phone, payload ≤2.5 MB
    compressed; CDN route (if used) blocked → 2D fallback boots instead of a blank page.
11. **Shader-failure test:** deliberately break one injection in debug — material falls back to
    plain PBR, frame renders, error logged (§1.5).

## 13. Migration note — superseding spec C's 2D VoidEngine

**Superseded by this spec:**
- Renderer: 2D canvas layers/sprites/`shadowBlur` glow → WebGL2/Three.js scene graph, PBR
  materials, dynamic lights, HDR bloom (§1–4). Spec C's layer table survives as the scene-group
  hierarchy (§1.2); its glow budget (≤6 shadowBlur) is replaced by the emissive/bloom contract (§2.2).
- Procedural art methods: canvas-drawn ship/rig/asteroid → primitive-built 3D equivalents (§5),
  same silhouettes the art book already mandated (round Pebble, chapel rigs — art §9 conflicts
  2–3 stand). Asteroid jitter 0.82–1.12 (art §5) applies in 3D displacement.
- Perf numbers: spec C budgets (≤140 draw calls, DPR≤2, particle caps) → §9 budgets (GPU-shaped,
  same intent). Auto-degrade, battery saver, reduced motion: same rules, new toggles (§4.4).
- `ARCHITECTURE.md` "Graphics engine (honest scope)" paragraph and `BUILD-SPEC.md` graphics line:
  replaced by this spec. The honesty survives (§11); the 2D ceiling does not.
- `ART-BOOK.md` status line ("remains polished procedural 2D canvas") and §6 framing ("not a PBR
  renderer"): superseded — §6 values are now literal PBR (§2.1). Anti-pillar "photoreal PBR in
  the 2D build" becomes "no photoreal *forms*; stylised PBR lighting is the house look".

**Frozen / carried over unchanged:**
- All `ARCHITECTURE.md` constants: economy, ore prices, XP curve, prestige maths, claims, costs,
  offline cap, no-fail-state. Save schema v1 (+ `pendingExpedition` amendment) — engine adds no
  required save fields; quality/battery are local settings, `settings:{muted,reducedMotion}` as-is.
- Spec C UI: layout, HUD, states, panels, tutorial, juice timings, accessibility (§8 restates).
- Spec C engine API shape (`create/setPalette→setSector/onFrame/burst/shake/setQuality`) so game
  code written against spec C ports mechanically (§1.7).
- Art book everything else: pillars, palettes, typography, arch UI, characters, Greg canon,
  light lore, cohesion gate. Sector palettes are art §2.2 (spec C claim-skies already superseded
  by art §9.1 — claim tints rock only).
- 2D renderer itself: demoted to fallback (§9.4), not deleted. It remains the WebGL-less path
  and the portability safety net.

**Conflicts flagged for coordinator:** (a) ARCHITECTURE/BUILD-SPEC graphics lines need a one-line
amendment pointing here, or future agents will re-litigate 2D vs 3D; (b) art book status line
likewise; (c) Three.js loading route (bundled vs CDN, §1.1) depends on Muse space toolchain —
builder to confirm at build start, bundled strongly preferred; (d) nothing in specs A/B/D
(economy/progression/QA-fun) conflicts — fun gate D §1 remains acceptance criteria alongside §12.

---

## 14. Release portability

Navjot may one day release Voidclaim Tycoon outside Muse (browser, itch.io, app stores, desktop).
This section keeps that door open *from day one* at near-zero cost now, versus a rewrite later.
Principle: **the game and engine are portable; Muse is one platform adapter among several.**

### 14.1 Export-ready architecture

- **Portable core** (`src/core/`, §1.6): game logic, economy, events, save schema/migrations, and
  the whole VoidEngine. Zero imports from Muse, zero hard-coded endpoints, zero platform storage,
  zero analytics. Core talks to the outside only through the adapter interface and DOM/canvas.
- **Thin platform adapter** (`src/platform/adapter.ts`): the only seam. Interface sketch:
  ```ts
  interface Platform {
    loadSave(): Promise<SaveV1|null>;  storeSave(s: SaveV1): Promise<void>;
    now(): number;                     // server-stamped where available (offline clamp, spec D)
    haptic(ms: number): void;          share?(text: string): Promise<void>;
    env: { build: 'claude'|'web'|'capacitor'|'desktop'; version: string; debug: boolean };
  }
  ```
  Muse adapter wraps space actions (`get_state/save_state/reset`); web adapter uses
  IndexedDB/localStorage; Capacitor adapter uses native storage/haptics plugins. Swapping
  platforms = writing one adapter file + build config. If core code ever needs a platform
  feature, it is added to the interface first — never imported directly.
- **No runtime external APIs** (already the engine rule, §1): no analytics, no ads, no remote
  config, no CDN assets in release builds (Three.js bundled, §1.1). The game runs fully offline
  after first load on every route below. Analytics, if ever wanted, is an adapter-level opt-in
  with consent — default off, and store privacy labels (§14.5) stay clean without it.

### 14.2 Save abstraction

- **Schema:** versioned JSON exactly as `ARCHITECTURE.md` (`version:1`, + `pendingExpedition`),
  owned by `core/game/save.ts` with `migrate(save): SaveCurrent` — every future schema bump ships
  a migration + test fixture of the old shape. Server validation/clamping rules (spec D) become
  pure functions in core, reused by every platform (client-side clamp on web/native, where there
  is no server — acceptable for a single-player cosy game; no leaderboard integrity at stake).
- **Storage per route:** Muse space actions (now) → IndexedDB with localStorage mirror (browser;
  IndexedDB survives better, localStorage is the synchronous fallback) → Capacitor Preferences/
  SQLite (native) → file in app-data dir (desktop). Autosave cadence unchanged (every mutation +
  15 s heartbeat); offline earnings computed from `lastSeenEpochMs` identically everywhere,
  clamped 0–8 h @50% (spec D) — on web/native the clock is the device's, noted honestly in UI copy
  only if it ever matters.
- **Export/import:** settings sheet gains "Export save" (download/copy JSON) and "Import save"
  (paste/file, validated + migrated + clamped, confirm-before-overwrite). This is both a player
  feature and the migration path between Muse → browser → app store. Build it in v1; it costs
  an afternoon and de-risks every route below.

### 14.3 Self-contained, licence-clean assets

- **Procedural everything** (§5, §10): geometry, textures, shaders, synth audio are original code
  — owned outright, no attribution, no expiry. This is the strongest possible licence position
  and a direct consequence of the engine design.
- **Generated art plates** (art book `assets/`, portrait crops §8/§10): keep a provenance log
  (`ASSETS.md`: file, generator/tool, date, prompt summary, terms snapshot). Generated-image
  commercial terms vary by provider and change over time — before any *paid* release, re-check
  the generating service's current terms for the plates actually shipped; if uncertain, re-make
  portraits as procedural SVG busts (§8 fallback) and ship zero generated pixels. Plates used
  only as internal reference carry no shipping risk.
- **Three.js: MIT licence** — commercial use permitted; include the licence notice in the bundle/
  about screen. No other runtime dependencies planned; any added dependency must be MIT/Apache/
  BSD-class and recorded in `ASSETS.md` with version + licence. GPL/AGPL dependencies are banned
  (app-store distribution conflict).
- **Fonts:** system stack only (art §3) — no webfont licensing, no download, native feel per
  platform. Icons: original inline SVG (art §3). Names/lore (Voidclaim, Greg, Deb, Pebble) are
  original to this project; a trademark search is a pre-commercial-release task, not a now task.
- **No ripped assets, ever:** no game rips, no stock packs of unclear origin, no AI outputs
  imitating a living artist's style for shipped art. The art book is the style source.

### 14.4 Browser / PWA route (itch.io, GitHub Pages, Netlify)

- **Build:** Vite production build of core+ui+web adapter → static `dist/` (HTML/JS/CSS/assets,
  ≤2.5 MB compressed, §10). Same build serves every web host.
- **Hosts:** itch.io (HTML5 zip upload, iframe embed — test save persistence inside the iframe
  sandbox; IndexedDB generally works, export/import §14.2 is the backstop), GitHub Pages or
  Netlify/Vercel (static hosting, custom domain optional). No server, no database, no running
  cost beyond optional domain (~US$10–15/yr).
- **PWA:** `manifest.webmanifest` (name, icons 192/512, `display:standalone`, theme `void-900`),
  service worker precaching the bundle (offline play, install prompt on Android/desktop Chrome;
  iOS Safari supports install-to-home-screen with more limits). Cache versioning tied to build
  version; save data is never in the SW cache (IndexedDB, §14.2).
- **Effort estimate:** **2–5 days** from a finished Muse build, assuming §14.7 checklist was
  followed (adapter swap, Vite config, PWA manifest/SW, itch page + screenshots, cross-browser
  QA incl. Safari WebGL2). Without the checklist: 2–4 weeks of untangling. Hosting cost ≈ $0.

### 14.5 App-store route (Capacitor)

- **Approach:** Capacitor wraps the *same* Vite web build in a native shell (WKWebView iOS /
  Android WebView) — no rewrite, engine unchanged. Native plugins only via the adapter
  (storage, haptics, share, status bar/safe areas, splash/icon). WebGL2 in WKWebView is solid
  on modern iOS; test on a real device early — WebView GPU perf is the main risk, mitigated by
  the tier system (§4.4) and 2D fallback (§9.4).
- **Costs (as briefed):** Apple Developer Program **US$99/year**; Google Play developer account
  **US$25 one-time**. Plus a Mac (or CI service) for iOS builds/signing if not already available.
- **Process:** store listings (screenshots — reuse §12 captures; description; age rating —
  cosy, no violence/ads → lowest tiers), privacy labels (Apple) / Data safety (Google): with no
  analytics/accounts/ads, declare "no data collected" honestly; review typically days, with
  possible rejection rounds (guideline 4.2 minimum-functionality is the classic web-wrap risk —
  native haptics, offline play, export/import, and polish are the mitigations; a pure website
  wrapper with no native value gets rejected).
- **IAP/monetisation, if ever:** currently none — no ads/FOMO/premium currency is an art/tone rule
  (art §8) and spec B. If a paid unlock or tip jar is ever added, it must go through StoreKit/
  Play Billing via Capacitor plugins (store commission applies, commonly 15–30% depending on
  programme/tier — verify current rates at the time), plus receipt validation and restore-
  purchases UI. That is a product decision for Navjot, explicitly out of scope now; the adapter
  seam is where it would live.
- **Effort estimate:** **1–3 weeks** part-time from the PWA build (Capacitor setup, icons/splash,
  device QA, listings, review iterations), plus ongoing OS/store policy maintenance a few days
  per year. Android-only first is a cheaper probe (US$25, faster review).

### 14.6 Desktop route (brief)

Tauri (Rust shell, system WebView, ~5–15 MB installer) preferred over Electron (bundled Chromium,
~80–150 MB) for this game's size; both wrap the same web build, adapter gains file-based save.
Worth it only if a Steam/itch desktop release is wanted — Steam adds its own fee/review/distribution
considerations. **Effort: 2–5 days** for Tauri packaging + QA once the web build exists; defer
until there's an audience asking.

### 14.7 "From day one" production checklist (builder, non-negotiable)

- [ ] Core/adapter split enforced (§1.6/§14.1): no Muse imports, endpoints, or storage in `core/`
      or `engine/`; grep-able (`grep -ri "claude\|get_state\|save_state" src/core src/ui` = clean
      outside `platform/claude.ts`).
- [ ] Save schema versioned + `migrate()` + export/import JSON in settings (§14.2) from v1.
- [ ] Asset manifest `ASSETS.md`: every non-procedural asset + dependency with source, licence,
      version (§14.3); procedural assets listed as "generated in code".
- [ ] Build pipeline: Vite (or space equivalent) with env config (`VITE_PLATFORM=claude|web|…`),
      pinned dependency versions, lockfile committed; no hard-coded URLs anywhere in core.
- [ ] Three.js bundled for release shape; CDN only as documented prototype fallback (§1.1).
- [ ] No runtime external calls: no analytics/ads/fonts/APIs; network tab empty after load
      (verify in §12 load test). Analytics optional/off forever unless Navjot decides otherwise.
- [ ] Offline-capable by construction: game boots and plays with network disabled once loaded.
- [ ] Icons/splash source art kept at 1024² master (rose-window medallion) for PWA/store reuse.
- [ ] Version string single-sourced (package.json → UI about + save metadata + SW cache name).
- [ ] This spec + art book + `ASSETS.md` travel with the repo; a future porter needs no chat history.

**Route summary:** Muse space (now, $0) → PWA/itch.io (2–5 days, ~$0) → Capacitor stores
(1–3 weeks, US$99/yr + US$25) → Tauri desktop (2–5 days) if wanted. Each step reuses the previous
build; none requires engine changes if §14.7 holds. The expensive version of every route is the
one where portability is retrofitted — which is why it's in the spec, not a someday note.

---

*End of VoidEngine spec v1. Amendments: edit this file, note date + reason. Builder never invents
a colour, material, light, or platform dependency that isn't here or in the art book.*
