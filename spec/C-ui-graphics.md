# C — UI/UX + Graphics Engine: Voidclaim Tycoon
Phone-first portrait. Frozen constants in `../ARCHITECTURE.md` unchanged.

## 0. Honest scope
Polished 2D canvas, not Switch 2 AAA 3D: no 3D models, ray tracing, native GPU pipeline, or dynamic lighting. Win on composition, colour, motion, particles, glow, and readable silhouettes at phone size. All art procedural (zero image assets, instant load, infinite sector variants).

## 1. VoidEngine (reusable module)
Single file `void-engine.js`, no deps, game-agnostic. Game supplies scene + state; engine owns loop, layers, tweens, particles, input hit-testing on canvas (UI itself is DOM, §4).

```js
const eng = VoidEngine.create(canvas, {dprCap:2, fpsCap:60, reducedMotion:false});
eng.setPalette(PALETTES.dustBelt); eng.addLayer('nebula',10); // z-order
const ship = eng.sprite({draw:drawShip, x,y, scale, rot, alpha, glow});
eng.tween(ship,{x:120,y:80,rot:-.2},{dur:900,ease:'easeInOutCubic',onDone});
eng.burst(x,y,{n:24,kind:'spark',hue:35}); eng.shake(3,180); // px, ms
eng.onFrame(dt=>game.update(dt)); eng.start(); eng.pause(); eng.resize();
eng.setQuality('high'|'battery'); eng.destroy();
```

### Scene graph / layers (back→front, fixed z)
|z|Layer|Contents|Update|
|---|---|---|---|
|0|backdrop|Vertical gradient + nebula blobs + planet|Static offscreen, redraw on palette/resize only|
|10|starsFar|~90 stars, parallax 0.1|Twinkle alpha only|
|20|starsMid|~55 stars, parallax 0.3|Twinkle|
|30|starsNear|~28 stars + rare streak, parallax 0.6|Drift|
|40|field|Distant asteroids (silhouettes, parallax 0.5), rigs anchored|Slow rotate/bob|
|50|actors|Hero asteroid, ship, drill beam|Full anim|
|60|fx|Particles, ore glints, engine trail, floating text|Pool|
|70|vignette|Radial vignette + subtle scanline-free glow|Static offscreen|

Node = `{x,y,scale,rot,alpha,visible,draw(ctx,t),children[]}`; parent transform composes (ship→flame, asteroid→craters/glints, rig→arm/beacon). Cull off-viewport nodes. Camera = `{x,y,zoom}` lerped toward target (expedition: slight push-in 1.0→1.12; event: 1.18 + dim others). Parallax offset = camera × layer factor, stars wrap in tile.

### Procedural art (seeded RNG, mulberry32)
- **Asteroid(seed,r,ore)**: 9–13 vertices, radius jitter 0.72–1.15, smoothed closed curve; base fill palette.rock, top-left rim light arc, 3–6 craters (dark ellipse + light lower rim), facet lines, ore veins = 4–9 glowing dots/short strokes in ore colour (Iron rust, Nickel teal-silver, Titanium ice-blue, Platinum white-violet, Voidcrystal magenta). Hero r≈64–84 CSS px; field r 10–34. Pre-render each asteroid once to offscreen canvas (×DPR), per-frame only `drawImage`+rotate — key perf rule.
- **Ship (Scout→tiers)**: sleek wedge hull (bezier), canopy gradient cyan, wing fins, engine nozzle; tier adds hull length, twin fins, gold trim, bigger nozzle. Flame = layered teardrops (white→cyan→transparent), length flickers ±20%, additive. Banking = rot ∝ vx; bob sin(t). Pre-render hull, draw flame live.
- **Rig**: tripod/frame on asteroid, drill mast, rotating bit, blinking beacon (1Hz), ore hopper that fills; Mk2 = twin arms, Mk3 = ring + dome. Idle rigs small (r≈18) in field layer; count shown as pips, max 6 drawn, rest `+N`.
- **Planet**: offscreen, lower-corner or top-right, r 90–160, radial gradient + terminator shadow + 2–3 band arcs + thin atmosphere rim (additive stroke). **Nebula**: 5–8 huge radial gradients, palette nebula hues, alpha .05–.16, `screen` composite, on backdrop only.
- **Drill beam**: ship→asteroid line, 3px core white + 9px glow stroke ore-colour, jitter ±1px, impact burst + expanding ring. Speed-tap = beam thickens briefly.

### Particles (pooled, capped)
Pool 400 objects, no per-frame allocation. Kinds: `spark` (gravity-lite, orange-white, 300–600ms), `glint` (ore colour, star cross, rise+fade), `trail` (cyan, shrink), `dust` (grey, slow), `confetti-ore` (haul return only), `ring`. Additive (`lighter`) for spark/glint/trail only, batched by kind to limit composite switches. Caps: high 320 alive, battery 120, reduced-motion 40 (glints only, no shake/streaks).

### Glow, tweens, juice primitives
- Glow: `shadowBlur` is expensive — allowed ≤6 draws/frame (hero ore, beam core, beacon, CTA-adjacent canvas glint); everything else = pre-baked radial-gradient sprite or double-stroke. Never shadowBlur on particles/text.
- Tweens: `linear, easeOutCubic, easeInOutCubic, easeOutBack(1.4), easeOutElastic-lite`; props x/y/scale/rot/alpha; delay, yoyo, repeat, onDone; cancellable by tag (`eng.killTweens('ship')`). All UI-adjacent motion (counters, bars) uses same easing in DOM via rAF/CSS.
- Shake: trauma 0–1, offset = trauma²×6px max, decays 1.6/s; drill hits +0.08, event reveal +0.25. Off in reduced motion.

### Sector palettes (lerp 1.2s on change; hue-shift slowly ±6° over 90s "day cycle")
|Sector|Sky top→bottom|Nebula|Rock|Accent/ore|
|---|---|---|---|---|
|1 Dust Belt|#0b1026→#1a1430|indigo/rust|#6b5a4e|#e08a4c iron|
|2 Nickel Shoals|#06181f→#0d2b33|teal|#4e625f|#5fd4c4 nickel|
|3 Titanium Reach|#0a1226→#16294d|blue|#5a6a82|#8fc7ff titanium|
|4 Platinum Deep|#140b26→#2a1745|violet|#6a5f7d|#e6ddff platinum|
|5 Voidcrystal Rift|#1a0518→#33082b|magenta|#4a2b45|#ff4fd8 voidcrystal|
|Prestige: Ice Belt|#071423→#12344d|cyan-white|#7d95a8|#bfefff|
|Crystal Drift|#0d1a12→#1d3a24|emerald|#4f6a55|#7dffb0|
|Derelict Graveyard|#14110a→#2b2113|amber-grey|#6e6250|#ffb347|
Text-safe: accents only for icons/numbers ≥18px bold on dark; body text always #f2f4ff / muted #a8b0cc (≥4.5:1 on panel #12172e).

### Performance budget (60fps, mid phone)
Frame ≤16.7ms: JS update ≤4ms, draw ≤8ms, headroom ≥4ms. Draw calls ≤140/frame (stars batched as rects in one path per layer; asteroids/rigs = drawImage). No gradients/shadowBlur created per frame (cache). DPR = min(devicePixelRatio,2); battery saver DPR 1.5. Resize via ResizeObserver, debounce 100ms, rebuild offscreens. Loop: rAF + dt clamp 50ms; pause on `visibilitychange`/panel-fullscreen; auto-degrade: if avg frame >20ms over 120 frames → drop near-star count, particle cap, then DPR 1.5 (toast-free, setting reflects it). Battery saver toggle: 30fps cap, particles 120, no nebula re-render, no day-cycle. Reduced motion (setting or `prefers-reduced-motion`): no shake/parallax drift/streaks, tweens become 120ms fades, ship bobs ±1px, particles minimal. Settings persist in save `settings:{muted,reducedMotion}` (+local battery flag).

## 2. Layout (portrait, one thumb)
```
┌ safe-top ─────────────────┐
│ HUD bar 52px: ₡ credits   │  shards ◆ · sector name
│ +₡/s idle · ore rate chips│
│                           │
│ CANVAS scene 55% height   │  ship/asteroid/rigs, floating +₡
│ (expedition progress arc  │  event card overlays canvas
│  + timer when active)     │
├───────────────────────────┤
│ Context strip 64px:       │  primary CTA (Launch / Drill! /
│ state-dependent, see §3   │  Collect) full-width 56px
│ Action bar 72px+safe-bot: │
│ [🚀 Launch][⛏ Rigs][✦ Skills][◆ Prestige] │  4× ≥64×56px
└ safe-bottom ──────────────┘
```
Use `100dvh`, `env(safe-area-inset-*)` padding; canvas resizes to its box, never under notch/home bar. Landscape/tablet: max-width 520px centred column, side nebula fill — no separate layout. Panels = bottom sheets (max 82dvh, drag-handle, close ✕ 48px, scrim tap closes, swipe-down closes) so scene stays visible above. No long scroll in main view; scroll only inside sheets.

## 3. HUD & states
- **Credits**: tabular-nums, count-up tween 400ms, `+N` floaters from canvas to counter (DOM, pooled ×8). Format 1.2k/3.4M/1.2B. Idle rate `+₡12/s` under it; offline-return banner (sheet): "While you were away (6h 12m @50%): +₡X — Collect" one tap.
- **Idle state**: CTA `🚀 Launch Expedition — Dust Belt · ~60s`; secondary chip: claim selector (unlocked claims, locked greyed with gate "₡50k + Mining 5").
- **Expedition (45–75s)**: CTA becomes `⛏ DRILL!` (tap = speed-drill, diminishing, combo meter ×1.0–×2.0 decays 1.2s); progress arc + haul-so-far chips (ore icons ×n, live ₡ value); phases labelled Fly→Mine→Event→Return with ship anim each. Cancel = small "Abort (keep 50%)" text button, confirm inline. No fail state.
- **Return**: haul sheet auto-opens: ore rows, prices, total count-up, XP gains per skill with level-up burst, `[Collect ₡X]`; if affordable first/next rig, CTA row "Buy Rig Mk1 — ₡Y" (one tap, stays in sheet).

## 4. Panels
- **Rigs**: card per Mk1/2/3: procedural icon (mini canvas or emoji-free SVG), owned, ₡/s each+total, next cost (×1.15), Buy ×1/×10 toggle, disabled state shows shortfall `Need ₡X more`. Buy = card pulse + rig appears in scene + floater.
- **Skills**: 4 rows (Mining/Piloting/Engineering/Negotiation): level badge, XP bar (xpToNext=50·lvl^1.6), "+2%/lvl → current +N%", next milestone (every 5) text. Level-up anywhere = toast + bar flash.
- **Prestige**: locked: progress to 1,000,000 run lifetime, projected shards `floor(sqrt(lifetime/10000))`; unlocked: what resets/keeps in two columns, shard bonus +3% each, next sector name, hold-to-confirm 800ms button (prevents accidents), celebratory re-palette + confetti-ore.
- **Expedition event modal** (2–3 per run, pauses timer): card slides up over canvas, scene dims, title + 1-line flavour + 2–3 choice buttons ≥56px, each showing outcome hint ("Risky: 60% +40% haul / −15% max") — never >15% haul loss, cosy. Choice → result line + particle burst + auto-resume 900ms. No timer pressure on choice.
- Toasts top-centre below HUD, queue max 2, 2.5s, never block CTA.

## 5. Tutorial — first 2 minutes (no text walls)
0:00 Scene alive (ship bobbing, glinting asteroid), one pulsing CTA + coachmark "Tap to launch 👇" (only coachmark style: pill + arrow, dismiss on tap). 0:05 Flight anim, "Flying to Dust Belt…" 0:12 Mining starts, CTA pulses "Tap DRILL for bonus!" combo teaches itself. ~0:30 First event modal (scripted safe choice, both good). ~0:55 Return haul sheet, Collect. 1:05 If ₡≥rig cost: Rigs tab badge + coachmark "Buy your first rig — it mines while you're away"; else second launch coachmark. 1:30 Rig visible mining in scene, idle ₡/s ticks up — payoff shown, not explained. 2:00 Coachmarks end forever; Skills/Prestige get one-time dot when first relevant (level-up / 10% to prestige). Skip = long-press coachmark; never re-show. All steps state-driven (resume mid-tutorial after reload from save flags/stats).

## 6. Juice / feedback
Tap: CTA scale .97, haptic 10ms (`navigator.vibrate`, muted setting kills it). Drill tap: sparks+ring+tiny shake+combo pop, pitch-rising blip if sound on (WebAudio synth, no assets; muted default until first interaction). Buy: coin floater, card flash, scene rig drop-in bounce. Level-up: ring burst at ship + toast. Event: card easeOutBack, accent edge glow. Numbers always tween, never jump. Every action answers within 100ms visually even if save is async (optimistic UI, reconcile on response).

## 7. Accessibility
Targets ≥48px (CTA 56, tabs 64×56, choices 56, ✕ 48); spacing ≥8px. Contrast ≥4.5:1 body, ≥3:1 large; ore distinguished by icon shape+label, not colour alone. `aria-live=polite` for credits/haul/level-up (throttled 1s); buttons real `<button>`, sheets `role=dialog aria-modal`, focus trap + return focus, Esc closes. Canvas `aria-hidden`, scene described by visually-hidden status line ("Expedition: mining, haul ₡240"). Font ≥14px, system font stack, supports 200% text zoom without overlap (sheets scroll). Reduced motion + battery saver in settings gear (HUD right, 48px) with mute. No flashing >3/s; beacon/glints are slow fades.
