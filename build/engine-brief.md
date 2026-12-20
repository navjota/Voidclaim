# Voidclaim — Engine/Render Brief (1/4)
Frozen spec/art/production; no redesign. Stylised-PBR, chibi, candle vs void, portrait, DOM arch UI over canvas top~55%, ≤520px, canvas `aria-hidden`.

## Three.js: bundle vs CDN
WebGL2, **Three `0.170.0` pin** (never latest). Addons: EffectComposer/Render/UnrealBloom/Shader/OutputPass (+SMAA iff MSAA fails). No prod OrbitControls.
1. **Bundle preferred** if space supports npm/Vite: tree-shake ~150–190KB gzip, offline.
2. **CDN only if impossible:** pinned jsDelivr importmap `three@0.170.0/...`, addons→`examples/jsm/`; failure→2D, never blank. Log route.
Layout `core/{game,engine}`(zero Muse/storage/fetch),`ui/,fallback2d/,platform/{adapter,claude,web}`; engine VoidEngine/scene/materials/shaders/lighting/post/particles/camera/palettes/rng+builders/*. TS pref/JS ok, ≤600 lines/file, palettes.ts sole hex file. API: `create,setSector,setSceneState,fx.burst/laser,shake,camera.goTo,setQuality,setReducedMotion,onFrame,pause/resume,probe,worldToScreen`; game never touches Three.

## Scene composition
One Scene, FogExp2 sector sky-bottom d≈0.012. Hero r≈6 origin, ship r9–11, cam z≈26, Y-up.
`sky`: dome r120 BackSide+stars Points 90/55/28+sleepy planet. `field`: instanced asteroids+chapel silhouettes; Greg/Deb event-only. `hero`: asteroid+veins/crystals+≤6 rigs (+N DOM pips). `actors`: Pebble+flame/trail, laser, confetti anchors. `fx`: pooled Points/rings/glints. `lights`: sun/hemi/ambient/candle pool/event.
Toggle `.visible`, never rebuild. Culling on except sky/particles; static `matrixAutoUpdate=false`. RenderOrder sky−10/opaque0/ice5/holo10/laser20/particles30; transparent depthWrite off. Single rAF dt≤50ms, zero per-frame alloc; pause hidden/>90% sheet; idle Bal/Batt 30fps, interaction→60 ≥2s.

## Procedural builders (seeded mulberry32+noise, gen<300ms; plump, 1 tall accent, 48px silhouette)
- **Asteroid:** Icosahedron(6,detail4/3), 3-oct FBM jitter**0.82–1.12**, 3–6 craters/rims, vertex colour (alpha=vein), 4–9 glints, spire cones, claim≥3 door/lantern. Field 3 geoms instanced ±8%; distant rigs merged. Sector=palette/material+shards/crystals/hulls.
- **Chapel rig** `buildRig(mk)`: pointed-arch Shape→Extrude(0.18); arch window stained-glass+rose emissive; rose=disc+brass torus+6–8 spokes (shared ship/prestige/Greg); buttress legs/brass feet; spire+violet rune band (speed-tap brightens), rotating lathe drill. Mk1 Pup tripod/1 window/beacon; Mk2 Hound twin windows+organ-pipe arms; Mk3 Intern arch ring/dome rose/hopper instanced ore∝fill. Praying bob, 1Hz beacon.
- **Pebble:** scaled-sphere egg ceramic, rose canopy+brass torus, spire antenna, extruded buttress fins, seam torus+2–3 Tube curls (cut if invisible), nozzle+flame+holo ring; II longer/twin fins, Certified brass-300 trim+2nd rose+bell. Deb=same plum/magenta/lantern. Planet bands+terminator+fresnel, sleepy face Home.
- **Greg:** scaled sphere, cone fluke/fins, pale belly, 512×256 flank tracery, painted face/blush; back chapel arches/bell/straps/lanterns; spine-bend sway, snore discs.
- **Ores:** Iron nugget/Nickel oval/Ti octa-shard/Plat rose-cut/Void arch/Shard rose disc. Canvas tex 256² brass/ceramic/rose, rock512², sprite64² sRGB; no normal maps.

## PBR + GLSL priorities
Shared MeshStandardMaterial, no clones. Glow emissive≥1.4, non-glow≤0.9. Brass `#8A6A34` m.9/r.35 (trim `#E8C47C` r.28); ceramic `#F2E6D0` 0/.45; velvet `#6A2A6E/#2E1A47` .1/.85; glass pane 0/.15 em×0.9; candle `#FFB347` 0/.2 em×2.2; hologram `#6FE7E0/#B18CFF` em×1.6 additive; rock sector 0/.95; ice `#BFEFFF` 0/.25 em`#6FE7E0`×0.25 α.92; crystal/ore 0/.1 em×0.7 (Voidcrystal×1.8); Greg `#2A3A7A` 0/.6 em×0.5. Ores Iron`#E08A4C` Nickel`#5FD4C4` Ti`#8FC7FF` Plat`#E6DDFF` Void`#FF4FD8` Shard`#B18CFF`. Floor`#0D0A1F`/ceiling`#FFF6E8`; only brass metallic; warm emissive all player-owned.
`onBeforeCompile`→`totalEmissiveRadiance`+cacheKey; fail→plain PBR. Standalone sky/particles/laser/holo/flame. ≤14 programs.
**P0** sky; rim `pow(1-dot(N,V),2.6)` warm/cool .25–.5; candle flicker `.92+.08noise(2.1t+phase)`+1Hz beacon (<3 flashes/s); laser white-core/ore-edge/scroll rings; flame flicker±20%; hologram polar petal tracery; vein-mask glow. **P1** crystal sparkle/Void pulse, ice wrap-light subsurface, Greg breathing, prestige dissolve. **P2 off-default** grain, fringe≤1.5px ceremony-only.

## Lighting/post
Sun 2.0–2.4 sole shadow; hemi.5–.6; ambient.12; candle Point`#FFB347`I14/d9/decay2 flicker±6%; 1 event point. **Points 6/4/2** High/Bal/Batt, pooled ship>rig-cluster>hero>event>prestige. PMREM128² generated env, regen sector; envInt.35/brass.9/crystal.7. PCFSoft2048/1024/off+blobs, ortho±11, bias−.0005/normal.02, cached shadow.
Post HalfFloat Render→Bloom(thr1,str.55,rad.6,half-res)→VoidGrade(vignette.32,split±3%)→Output ACES1.05+sRGB. MSAA4/2/0; no FXAA/DOF/SSAO; no double-tonemap.

## Sector palettes (1.2s lerp sky/fog/lights/rock/env; candle/UI/ore frozen; claim tints rock only)
Sky gradient+warped FBM2–3oct, 5–8 panes, fwidth leading1.5px, drift±6°/90s off reduced/Batt.
Home sky`#120E2A→#241640` neb`#3B2A7A,#8A4A5E` rock`#6B5A4E/#A88A70` sun`#FFE8C8`2.2 hemi`#3B2A7A/#171233`.55 fog`#241640`.
Ice `#071423→#12344D`; `#2E7FA8,#BFEFFF,#7FE8C8`; `#7D95A8/#D8F2FF`; `#D8F2FF`2.4; `#2E7FA8/#071423`.6; `#12344D`; candles×1.15.
Crystal `#140B2E→#2A1450`; `#6A3DF0,#2FA87A,#C44FD8`; `#4A3A66/#9A7FD8`; `#E6DDFF`2.0; `#6A3DF0/#140B2E`.5; `#2A1450`; crystal em up.
Derelict `#171208→#2E2113`; `#8A6A3A,#6E6250,#A87A6A`; `#6E6250/#C4A87A`; `#FFD9A0`2.3; `#8A6A3A/#171208`.5; `#2E2113`.
Deep4+: sky L−10%, nebula sat+10%, sun×.92.

## Particles
3 pooled Points+instanced confetti; GPU-parametric, ring buffer, no alloc. Cap900/550/220, reduced40.
Sparks14/tap+ring, drill30/s; glints≤24; haul40–80/1.2s+floaters; trail60/s; speed-tap×combo decay1.2s; level ring+30; prestige3.5s orbit→ring→dissolve→lerp→confetti, tap-skip; events≤60; motes≤40.

## Camera/cutscene hooks
FOV44° clamp40–52, authored/no orbit; focal38% height. Tweens600–1200ms. home(0,3.2,26); expedition arc2.5s; mine26→21.5; event19 dim others; prestige26→32+rise; return home. Shake trauma² decay1.6 drill+.08/event+.25, off reduced.
Vignettes=`goTo+setSceneState+fx/shake+setSector+event light`, DOM via worldToScreen, tap-skip, reduced=fades. No engine dialogue state.

## Perf tiers/draw calls/2D fallback
Auto tier DPR/cores/probe; >20ms/120f→down, ×2 locks, never up.
High/Bal/Batt: DPR2/1.75/1.25; fps60/60(30idle)/30; bloom on/on/off(+halo sprites); grade on/on/vignette-only; MSAA4/2/0; shadow2048/1024/off; points6/4/2; particles900/550/220; stars173/128/50; field42/28/16; hero detail4/3/3; sky3oct/2oct/no-leading.
Budgets frame≤16.7ms(≤33 Batt, JS≤4/GPU≤10), tris≤120k/90k/60k (exp~54k), tex≤32MB, heap≤60MB, first frame≤1.5s, payload≤2.5MB.
**Draw calls cap90/75/55; High allocation≈85:** sky1+stars3+planet2+field6+hero8+rigs6×6=36+ship8+Deb/Greg10+particles4+laser/flame3+post4. Probe-measure; over→merge rig statics 2 meshes/rig first.
Context loss: “relighting the candles…”, rebuild seed+palette. **2D trigger:** WebGL2 fail, ≥3 losses, CDN fail, `?void2d=1`; shared state/UI/save, full loop, sprites, ≤6 shadowBlur, particles≤120, save round-trips.

## Builder must decide/flag
1. Probe first: space bundling? Determines bundle/CDN; if CDN confirm importmap CSP/network in iframe. Log route.
2. TS vs JS; dynamic-resolution/SMAA only on probe evidence.
3. Cutscene scripts/timings outside these docs—coordinator supplies; engine hooks only.
4. Portraits plate vs SVG; baked tex only if beats procedural, ≤512²/1.5MB+provenance.
5. Rig-merge if >90 calls; filigree keep/cut + Greg face at 390×844/48px.
Accept §12: ≥55/≥28fps worst-case, art-gate 390×844+360×740, sector/bloom/fallback/context/reduced/load tests.
