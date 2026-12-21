# Voidclaim Tycoon — UI-Gamey Spec

**Status:** Spec only, 21 Dec 2026. No code in this document is built. Scope is the GitHub
project only (`game/` in this repo, GitHub `navjota/Voidclaim`). It does not touch, and must
not be applied to, any live Muse space build.
**Budgets (hard, from `VOIDENGINE-SPEC.md` §9):** 60 fps (High/Balanced), ≤90 draw calls
(High; ≤75 Balanced, ≤55 Battery), ≤120k triangles (current expected ≈54k), ≤14 shader
programs, particle caps 900/550/220 alive by tier, no flashing >3/s, no per-frame allocation
in the render loop.
**Art direction (hard, from `ART-BOOK.md`):** gothic-cute-futuristic. P1 cathedrals that
mine (arch is the UI shape), P2 chibi/soft, P3 candle-glow `#FFB347` vs cold void, P4 stained
glass / holo tracery, P5 brass + bone + velvet, P6 cosy, zero grimdark. Glow means
warm/alive/rare only — never on body text, never on every card. Cast signatures are fixed:
Deb plum `#6A2A6E` + violet + rose, Greg indigo `#2A3A7A` + teal/rose constellation, BEEP-3
bone-white + candle-amber arch eye. Every item below names its pillar(s); an item that cannot
name two does not ship.

Effort key: **S** ≤½ day, **M** 1–2 days, **L** 3+ days, for one builder, including the
2D-fallback parity check where noted.

---

## A. Current UI engine assessment

Code reviewed: `game/client/src/App.tsx` (2,901 lines), `game/client/src/game/engine.ts`
(907), `game/client/src/game/fallback2d.ts` (337), `game/client/src/game/audio.ts` (510),
`game/client/src/theme.css` (136), `game/client/src/api.ts` (20).

### A.1 Strengths (keep, build on)

1. **Clean engine boundary already exists.** `EngineApi` (`engine.ts:14–32`) is a small,
   complete interface — `setSector / setSceneState / setRigs / setShipTier / setEventActor /
   setDrill / burst / shake / pause / resume / probe / dispose` — and the 2D fallback
   (`fallback2d.ts:13`) implements the *same* interface. App code never touches a Three
   object. This is the single best structural decision in the UI layer; §B generalises it.
2. **Engine internals are already disciplined.** One pooled particle system (`PMAX = 700`
   ring buffer, pre-allocated `Float32Array`s, one `THREE.Points`, `engine.ts:542–585`),
   shared materials/geometries, palette lerp over 1.2 s with the sky shader baked to a texture
   (Patch 3) instead of evaluated per pixel, idle/battery frame-skip (render every 2nd rAF),
   `pause()` when a sheet/vignette/report covers the scene (`App.tsx` `overlayOpen` effect),
   and `probe()` exposing real draw calls / triangles / fps from `renderer.info`.
   `setRigs`/`setSector`/`setShipTier` early-out when unchanged.
3. **Audio is fully procedural and decoupled by an interface too.** `AudioApi`
   (`audio.ts:25–37`): sector-keyed procedural music/SFX through music/sfx/ui/ambience buses
   into a cathedral convolver reverb, captions fired even when muted (sound-off parity), and
   a rich existing cue vocabulary (`drill` with combo pitch, `buy`, `levelUp`, `haul`,
   `gregSnore/gregSong`, `teacup`, `stamp`, `bell`…).
4. **The art language is already in CSS.** `theme.css` defines the arch shapes
   (`.arch-sheet/.arch-card/.arch-wide/.arch-btn`), `.brass-frame`, `.candle-glow`, and the
   palette tokens matching the art book; App uses them consistently. Existing animation is
   small but well-chosen: `sheet-in`, `toast-in`, `float-up` (floaters), `pulse-cta`,
   `candle-flicker`, all correctly killed by `prefers-reduced-motion` and by the in-game
   `.reduced-motion` class.
5. **Accessibility is not an afterthought:** real `<button>`s, `aria-live` HUD, focus rings,
   ≥48 px targets, a visually-hidden scene-status line, dialog semantics on sheets.

### A.2 Structural problems

1. **THE problem — the 5 Hz rebuild cascade is still the architecture, not a historical bug.**
   The main tick is a `setInterval(…, 200)` (`App.tsx:989–1068`). Every tick it calls
   `setNowMs(Date.now())` **and** `mutate(...)`, and `mutate` (`App.tsx:236–246`) does a full
   `JSON.parse(JSON.stringify(prev))` deep clone of the entire save and calls `setGame`.
   The tick's guard is `if (idleGain > 0 || dt > 0)` — `dt` is always > 0, so this fires
   unconditionally, 5×/second, forever, even at idle with zero rigs. During an expedition it
   additionally does `setExp({ ...e })` most ticks. Consequences:
   - The whole `App()` component — one function spanning roughly lines 144–1984, holding
     ~25 `useState`s — re-renders 5×/s, and so does every sheet/row/button subtree, because
     **nothing is memoised**: there is no `React.memo` anywhere in `App.tsx`, and child
     components (`RigsSheet`, `SkillsSheet`, `TechSheet`, …) receive the *whole* `game`
     object, so every clone invalidates every prop identity every tick.
   - `derived = useMemo(() => derive(game), [game])` recomputes on every clone, i.e. 5×/s.
   - This is exactly the cascade that caused the historical lag. It was made *cheaper*, not
     *removed*. Any new per-frame or per-tick juice built on React state will re-arm it.
     **Rule for everything in §C: juice never goes through `setState` on a timer. Ever.**
2. **One-file monolith.** All screens, sheets, the event card, the prestige hold-to-confirm,
   settings, help, and the HUD live in `App.tsx`. The sub-components at the bottom
   (from `HowToPlayCard`, line 2049, down) are plain functions in the same file, sharing the
   same import surface and the same re-render fate. There is no file a builder can open that
   is "the buttons" or "the HUD".
3. **Juice is scattered imperative calls, not a system.** A single outcome is expressed as
   3–5 hand-placed calls at each site: e.g. event resolution (`App.tsx:~949`) does
   `sfx(...)` + `engineRef.current?.burst(...)` + `haptic(...)` + `mutate(...)`; prestige
   does `burst("#B18CFF", 90)` + `shake(0.25)`; `drillTap` does `setDrill` + occasional
   `sfx("drill")` + occasional `floater(...)` + `haptic(6)` + `setExp({ ...e })`. Adding,
   tuning, or disabling one effect means editing every call site. Nothing can be playtested
   as a *set*.
4. **Almost no tactile feedback.** Of ~56 `onClick` sites, exactly one element has a press
   state: the DRILL button (`active:scale-[0.98]`, `App.tsx:1858`). No other button scales,
   dips, flashes, or sounds different on press vs. hover; `BuyBtn` (`App.tsx:2255`) changes
   colour only by affordability. Buttons read as web form controls, not game objects.
5. **Numbers are static text.** Credits in the HUD render `fmtCredits(game.credits)`
   directly, so the number *steps* at 5 Hz with no tween, no pop on a big gain, no colour
   pulse; the haul total, offline total and XP lines are likewise plain text. The one
   animated number-adjacent element is the expedition progress bar (`transition-[width]
   duration-200`, driven by the same 5 Hz `setExp`).
6. **DOM floaters are not anchored to the world.** `floater()` (`App.tsx:208–212`) places
   text at `left: 38 + Math.random()*30 %`, `top: 46%` — a random spot in a band, unrelated
   to the ship, the laser impact, or the rig that earned it. `EngineApi` has **no
   `worldToScreen()`**, although `VOIDENGINE-SPEC.md` §8 specifies one. DOM juice therefore
   cannot be diegetic today.
7. **No sound-reactive path.** `audio.ts` has buses and gains but no `AnalyserNode` and no
   level/beat export, so nothing visual can pulse with the cathedral music, Greg's snore, or
   a drill hit. Any "sound-reactive" item must add that tap (§C7).
8. **UI flow state is three independent variables that can disagree.** Screen flow is
   `phase` (idle/flight/mine/event/report) × `sheet` (null/rigs/skills/tech/prestige/help/
   settings) × a pile of booleans/overlays (`vignette`, `offlineReport`, `showContract`,
   `currencyInfo`, `currentEvent`, `report`), plus an `overlayOpen` boolean derived by hand.
   Precedence ("event card beats sheet", "contract beats everything") is encoded in JSX
   ordering and ad-hoc guards (e.g. prestige nav disabled mid-expedition, `App.tsx` SX-08
   comment) rather than in one place. See §B.4.
9. **Minor engine leaks against its own rules:** the mining laser allocates
   `new THREE.Vector3(...)` per frame for its target, and the palette lerp allocates
   `new THREE.Color` per mix per frame during the 1.2 s swap (`engine.ts` animate loop) —
   both violate the spec's no-per-frame-allocation rule and are cheap to fix when touched.
10. **`api.ts` is fine and irrelevant to gameyness** — a 20-line typed RPC proxy. No change
    proposed; it is noted only so nobody goes looking for UI state in it. Persistence stays
    behind it and behind the existing save machinery (SX-01/05/06 guards in `App.tsx`).

---

## B. Target architecture for the UI / gamey layer

Direction from Nav: maximum efficiency and future-proofing, OOP where it genuinely fits —
encapsulation, inheritance, class-based design — kept pragmatic and tied to this codebase,
**not** pattern bingo. This section is the contract every item in §C plugs into.

### B.1 Encapsulated systems behind clean interfaces (generalise what already works)

The `EngineApi` / `AudioApi` pattern — a class or factory behind a small typed interface,
owned by a ref, never reached into — becomes the rule for all five systems. App (or its
successor root) *composes* systems; it does not implement them.

| System | Owns | Interface (shape, names indicative) | Lives in |
|---|---|---|---|
| `Engine` (exists) | Three scene, fallback-2D twin, render loop, ECS world (§B.3) | `EngineApi` as today + `worldToScreen()`, `fx.spawn(presetId, at)` | `game/engine.ts`, `game/fallback2d.ts` |
| `Audio` (exists) | WebAudio graph, buses, reverb, SFX/music | `AudioApi` as today + `getLevel()` (§C7) | `game/audio.ts` |
| `Economy` | Credits/shards/lumen, idle accrual, costs, haul maths | Pure functions today in `game/logic.ts` (`derive`, `baseHaul`…): keep them pure, wrap state mutation in one `Economy.apply(change)` used by the tick | `game/logic.ts` (+ thin wrapper) |
| `Save` | Dirty flag, autosave heartbeat, SX-01/05/06 ordering guards | Extract the save block already in `App.tsx` (`markDirty`, `saveNow`, seq/gen refs) into a `SaveStore` class with `markDirty()`, `flush(reason)`, `adoptResetGeneration()` | new `game/save.ts` |
| `UI` | Screen state machine (§B.4), juice dispatch (§B.5), feature flags (§B.6) | `UISystem` class: `dispatch(uiEvent)`, `state`, `subscribe(fn)` for the few React bindings | new `ui/ui-system.ts` |

Rules: a system exposes verbs, never its internals; systems talk to each other only through
the event bus (§B.5) or through the root's explicit wiring; no system imports React except
the UI binding layer. This is what lets the 2D fallback, a future Capacitor shell
(`VOIDENGINE-SPEC.md` §14), or a test harness swap one system without touching the others.

### B.2 Inheritance where there is a real shared contract: DOM gamey elements

DOM UI elements are **few, heterogeneous, long-lived, and accessibility-bound** — the classic
case where a small class hierarchy (mirrored as a React component + hook pair) earns its keep.

```
GameyElement            lifecycle: mount() · animateIn() · interact() · setEnabled(bool) · dispose()
│                       juice hooks (default impls, overridable): pressScale() · hitFlash(colour)
│                       · burst(presetId) · soundCue(cueId)      accessibility: focus ring, aria-live opt-in
├─ Interactable         adds: onPress, disabled/affordability state, haptic pattern
│  ├─ GameyButton       arch-btn + candle/brass variants — replaces every raw <button> styling decision
│  │  ├─ BuyButton      affordability, cost line, "need ₡N more" — succeeds today's BuyBtn
│  │  ├─ DrillButton    hold/repeat press, combo readout — succeeds the one-off DRILL button
│  │  └─ HoldButton     press-and-hold progress (prestige) — succeeds PrestigeSheet's ad-hoc holdTimer
│  └─ ClaimChip / NavTab   toggle semantics (aria-pressed), badge dot
├─ Panel                arch-sheet chrome, drag handle, focus trap, close-on-scrim
│  ├─ SheetPanel        Rigs / Skills / Tech / Prestige / Help / Settings sheets
│  ├─ EventCardPanel    interrupt priority (§B.4), character bust slot
│  └─ ReportPanel       haul + offline reports; animated total slot (§C2)
├─ AnimatedCounter      (§C2) rAF-tweened number, pop-on-delta; NOT React state per frame
└─ FloaterLayer         (§C9) pooled DOM floaters anchored via Engine.worldToScreen()
```

- The base class owns the *lifecycle and the juice defaults exactly once*: animate-in easing,
  press scale (transform only), hit-flash (a `::after` overlay opacity tween), reduced-motion
  collapse (all juice → 120 ms fades), dispose (cancel rAF/timers/listeners). A new button
  kind inherits all of it by saying nothing.
- React binding: each class has a thin component wrapper; the class instance lives in a ref,
  animation runs on rAF/CSS, and React re-renders only on *semantic* change (label, disabled,
  value bucket) — never per animation frame.
- **Composition, explicitly, where inheritance would be forced:** a button's *sound* is not a
  subclass axis (a BuyButton that bells vs. one that stamps is data: `cueId` prop, resolved by
  the bus, §B.5); a panel's *contents* are composed children, not `RigsPanel extends Panel
  extends …` content logic; particle behaviour is **not** in this hierarchy at all (§B.3);
  theming (sector tint, character signature colour) is a composed `ThemeToken` prop, never a
  subclass. If a proposed subclass differs only by a value, it is a prop. If it differs by
  lifecycle or contract, it may be a subclass.

### B.3 ECS where it wins: scene entities and the effect/particle layer

For the 3D/2D scene the class hierarchy is the *wrong* tool, and this spec replaces it there.

**Where ECS replaces the hierarchy:** individual visual effects and scene actors. A burst is
not an `Effect` subclass — at 700 pooled particles and dozens of concurrent bursts, per-object
methods, vtables and allocations are pure cost, and effects differ by *data* (colour, count,
speed, life, sprite, gravity sign), not by behaviour worth subclassing. Likewise rigs, the
ship, Greg and Deb are not `Actor` subclasses: today they are already effectively
data + shared update loops inside `engine.ts` (rig bob/drill/beacon loop, ship state
machine-by-`sceneState`, Greg/Deb slide-in by `actor` flag).

**The ECS shape (inside `Engine`, invisible outside `EngineApi`):**

- **Entities:** integer IDs only. `heroRock`, `ship`, `rig[i]`, `greg`, `deb`, plus transient
  effect entities allocated from a fixed pool.
- **Components (pure data, typed arrays or struct-of-arrays where hot):**
  `Transform {x,y,z,rot,scale}`, `Sprite/MeshRef {meshIndex}`, `Bob {phase, amp, freq}`,
  `Beacon {phase}`, `Particle {pos, vel, life, colour}` (already exists de facto:
  `pPos/pVel/pLife/pCol`), `Lifetime {t, ttl, onExpire: presetId?}`,
  `Anchor {domFloaterId?}` for world→DOM sync.
- **Systems (functions run in fixed order per frame):** `BobSystem`, `BeaconSystem`,
  `DrillSpinSystem`, `ParticleIntegrateSystem` (today's inline loop, named), `ActorSlideSystem`
  (Greg/Deb), `CameraSystem` (framings + trauma shake), `LifetimeSystem` (expires effect
  entities back to the pool), `PaletteLerpSystem`.
- **Effect presets are data, registered, not coded:** see §B.7. Spawning an effect =
  `world.spawnFromPreset("haulBurst", { at: shipPos, colour })`, which stamps components
  from the preset row into pooled slots. Zero allocation, zero new classes per effect.

**Where ECS complements, not replaces:** DOM gamey elements (§B.2) stay OOP — they are few,
need focus/ARIA/lifecycle semantics, and are created/destroyed by user navigation, not by
the frame loop. The bridge is one-way and narrow: an `Interactable` publishes a bus event
(§B.5); a `JuiceSystem` subscribed to it asks the `Engine` to spawn ECS effect entities and
asks a `FloaterLayer` (OOP, DOM) to show an anchored floater. Neither side knows the other's
internals.

**Where each wins, plainly:** ECS wins on anything numerous, short-lived, per-frame, or
data-variant (particles, bursts, rigs' shared motions, ambient motes). OOP wins on anything
singular, stateful-with-a-lifecycle, user-facing, or accessibility-bound (buttons, panels,
counters, the UI state machine itself). Save/Economy stay plain pure functions + one
encapsulating class each — neither ECS nor a hierarchy fits a ledger.

### B.4 State machines for UI screen flow

Replace the `phase × sheet × overlays` variable pile (A.2.8) with **one explicit UI state
machine** owned by `UISystem` (§B.1). Expedition/encounter flow is specified in the plan doc;
this machine is *presentation only* — it decides what is on screen and what may interrupt
what, and it mirrors game phase, never drives it.

**States:** `Boot` · `Contract` (first-run how-to) · `Home` · `Sheet(id)` ·
`ExpeditionChrome(phase)` (HUD/progress/DRILL variants, no panel) · `EventCard` ·
`Report(kind: haul|offline)` · `Vignette(id)` · `Popover(kind: currency)` (non-modal,
overlay-only, does not change the base state).

**Transition table (extract — the spec requires the full table in code as data):**

| From | Event | To | Notes |
|---|---|---|---|
| Boot | save loaded | Home (or Contract if fresh) | Contract is a gate, not a sheet |
| Home | open sheet | Sheet(id) | Engine `pause()` on entry |
| Sheet(a) | open sheet(b) | Sheet(b) | Replace, never stack; one panel at a time, always |
| Sheet(any) | game event fires | EventCard | **Interrupt:** sheet is closed (not suspended), event card wins; on resolve → ExpeditionChrome(mine), sheet does *not* reopen |
| ExpeditionChrome | game event fires | EventCard | Clock already paused by game logic |
| EventCard | choice resolved (+1.9 s result dwell) | ExpeditionChrome(mine) | Dwell is a machine timer, replacing today's hand-rolled `eventTimeoutRef` |
| ExpeditionChrome | expedition ends | Report(haul) | |
| Home | return with offline earnings | Report(offline) | Queued *behind* Vignette if both pending: Vignette → Report |
| Any | vignette triggered | Vignette(id) | Interrupts Sheet/Popover; never interrupts EventCard (queued) |
| Vignette | continue/skip exhausted | previous base state | Vignette is an overlay state with an explicit return |
| Sheet(prestige) | — | — | Guard: enterable only from Home while game phase = idle (today's SX-08 guard, promoted into the table) |
| Any | Esc / scrim / gamepad-B | pop one level | Defined per state in the table; no state may trap the player |

Implementation: a small hand-rolled machine (a transition-table object + `dispatch`), not a
library — bundle discipline (§D.4). Illegal transitions are no-ops that log in dev builds.
Every §C item that opens, closes, or interrupts UI goes through `dispatch`, so precedence is
testable in one place.

### B.5 Event bus / pub-sub for audio cues and juice

Today's scattered `sfx()+burst()+haptic()+floater()` clusters (A.2.3) become **publish-only
game events**; audio, juice, and haptics are independent subscribers. Neither knows the other
exists.

```
type GameBusEvent =
  | { type: "credits.gained"; amount: number; at?: AnchorId; big: boolean }
  | { type: "rig.bought"; rig: RigId }        | { type: "ship.bought" }
  | { type: "drill.tap"; combo: number }      | { type: "drill.comboLost" }
  | { type: "expedition.launched" }           | { type: "expedition.haul"; credits: number; richVein: boolean }
  | { type: "event.presented"; actor: "greg"|"deb"|"beep3"|null }
  | { type: "event.resolved"; success: boolean }
  | { type: "skill.levelUp"; skill: SkillId } | { type: "prestige.done" }
  | { type: "ui.press"; kind: "primary"|"buy"|"tab"|"drill" }   // …extensible by registration
```

- `AudioDirector` subscribes: maps event → existing `AudioApi.play` cue (drill combo pitch,
  buy bell arpeggio, Greg/Deb panned cues, level-up bloom). All current cue choices carry over.
- `JuiceDirector` subscribes: maps event → engine ECS preset spawn + DOM floater + haptic
  pattern (haptics are a subscriber too, gated by the existing settings flag).
- Publishers (game logic, `Interactable`s) import only `bus.publish`. Removing all juice =
  unsubscribing one director — which is also exactly how reduced-motion and Battery tiers
  degrade it (§E).
- Discipline: the bus is synchronous, typed, and allocation-light (event objects are small
  literals at human action rates — never published per frame; per-frame signals like drill
  intensity stay on the existing direct `EngineApi.setDrill` channel).

### B.6 Feature flags — ship dark, enable per save / per build

Every §C item ships behind a flag so it can land inert, be playtested, and be rolled back
without a code change:

- **Build flags** (compile-time constants in one `flags.ts`): e.g. `GAMEY_BUTTONS`,
  `ANIMATED_COUNTERS`, `ECS_EFFECTS`, `UI_STATE_MACHINE`. Off = code path unreachable and
  tree-shaken where the bundler allows.
- **Per-save flags** (in the existing settings block of the save, so they sync with the
  player's other settings): user-facing subset only — `settings.gameyJuice: "full"|"calm"|"off"`
  (a single player control, defaulting from reduced-motion), plus dev/QA overrides via the
  existing URL-param convention (`?void2d=1` precedent → `?gamey=off` etc.).
- Flags gate *systems and directors*, not individual call sites: `JuiceDirector` checks one
  flag on subscribe; `GameyButton` checks one flag in the base class. No `if (flag)` litter
  in game logic — publishers publish regardless.

### B.7 Registries and data-driven content (future-proofing)

- **Effect registry:** `EffectPresets: Record<PresetId, PresetRow>` where a row is pure data —
  `{ count, colourFrom, speed, life, spread, gravity, sprite, domFloater? }`. Rows live beside
  the other content tables (`game/content.ts` / `game/data.ts` conventions). A new effect =
  one row + one bus mapping. The existing bursts become the first rows: `haulBurst`
  (`#FFB347`, 44; rich-vein variant `#FF4FD8`, 70), `eventGood` (`#FFD98A`, 36),
  `eventBad` (`#8E86B8`, 14), `rigBought` (`#FFB347`, 40), `techLit` (`#6FE7E0`, 56),
  `prestige` (`#B18CFF`, 90 + shake 0.25).
- **Cue registry:** the `AudioDirector` mapping is likewise a table, so a new SFX is a row in
  `audio.ts`'s cue switch + one mapping row, not a new call site.
- **Element registry:** new DOM gamey elements register a component + base-class choice in
  `ui/elements/index.ts`; new sheets register `{ id, component, guard }` into the state
  machine's table (§B.4) — the machine itself never changes.
- **Content stays data:** ores, events, characters already live as tables (`ORES`, `EVENTS`,
  `SKILLS` in `App.tsx`/`content.ts`); §C items must read colours/shapes/names from those
  tables (e.g. floater colour = `ORES[ore].color`), never hard-code a second copy.

---

## C. The gamey spec items

Each item: what it is · where it lives today · implementation sketch · plugs into (§B) ·
performance cost vs. budgets · effort.

### C1. Tactile button system — every press feels physical
- **What:** Every interactive element gets: press dip (scale 0.96–0.98 + 1 px translateY,
  70 ms in / 140 ms spring-ish out), a candle hit-flash on release for primary/buy actions,
  an affordability "thunk" state (disabled buttons visibly *settle*, not just grey out), and
  a consistent press sound via the bus. DRILL gets the deluxe version: scale pulses with
  combo, button brightens as `setDrill` intensity rises. Pillars P1 (arch buttons), P3.
- **Where today:** `.arch-btn` in `theme.css`; ~56 `onClick` sites; only DRILL has
  `active:scale-[0.98]` (`App.tsx:1858`); `BuyBtn` at `App.tsx:2255`.
- **Implementation:** Build `GameyButton`/`BuyButton`/`DrillButton`/`HoldButton` on the
  `Interactable` base (§B.2) — the juice is CSS transforms/opacity on the base class, press
  publishes `ui.press`. Migrate call sites sheet by sheet (nav tabs + CTA row first, sheets
  second). HoldButton absorbs PrestigeSheet's existing 800 ms hold-to-confirm timer logic.
- **Perf:** Transform/opacity only (compositor, no layout, no paint of the scene). **0 draw
  calls, 0 engine cost.** CSS transitions, no rAF.
- **Effort: M** (base class S; migration is the bulk).

### C2. Animated counters — numbers that count, pop, and glow once
- **What:** HUD credits tween toward the true value (fast catch-up, ease-out, ~400 ms) instead
  of stepping at 5 Hz; a gain above a threshold (e.g. a haul, a rig's first ₡) triggers one
  scale-pop (1.0→1.12→1.0) + candle text-glow pulse. Haul/offline report totals count up from
  0 over ~900 ms with the existing `haul` arpeggio. Shard/Lumen chips pop only when their
  value actually changes. Pillars P3, P4 (numbers sit in arch chips).
- **Where today:** HUD header (`App.tsx:~1560–1590`) renders `fmtCredits(game.credits)`
  directly; report totals are static `<p>`s.
- **Implementation:** `AnimatedCounter` (§B.2). It receives the target value as a prop
  (semantic change only), and tweens by writing `textContent` through a **ref** on its own
  rAF — React state is never touched per frame, and the component is `React.memo`ised so the
  5 Hz parent render (until §D.1 lands) re-renders it only when the *target bucket* changes.
  Pop/glow are CSS classes toggled at tween start/end. Subscribes to `credits.gained` for the
  pop decision instead of diffing props.
- **Perf:** One rAF loop per *visible* counter (≤3 on screen), writing text only; stops when
  settled. **0 draw calls.** Explicitly forbidden: implementing this via the 200 ms tick.
- **Effort: M.**

### C3. Anchored juice — floaters and bursts where the thing happened
- **What:** `+₡` floaters, drill-bonus floaters and ore glints rise from the ship, the laser
  impact point, or the bought rig — not from a random band. Haul return gets the spec'd
  confetti-ore moment: engine burst at the ship + a DOM floater carrying the ore's own shape
  glyph and colour from `ORES`. Pillars P3, P5.
- **Where today:** `floater()` random placement (`App.tsx:208`); `EngineApi` lacks
  `worldToScreen` (specified in `VOIDENGINE-SPEC.md` §8, never built); bursts already fire
  at ship/rock positions engine-side.
- **Implementation:** (1) Add `worldToScreen(x,y,z) → {x%, y%} | null` to `EngineApi` and to
  the fallback (fallback: its known 2D layout positions). Engine keeps scratch `Vector3`s —
  no allocation per call. (2) `FloaterLayer` (§B.2): a fixed pool of 8 DOM nodes (the spec C
  pool size), reused round-robin, animated by the existing `float-up` keyframes; spawning
  writes transform/colour/text only. (3) Call sites publish bus events with an `AnchorId`
  (`ship | laserImpact | rig:i | hud`); `JuiceDirector` resolves anchors via `worldToScreen`.
- **Perf:** ≤8 pooled DOM nodes, transform/opacity animation. Engine bursts use the existing
  700-particle pool. **+0 draw calls** (the Points cloud already exists).
- **Effort: M** (engine API + fallback parity is the careful part).

### C4. Hit-flash and screen shake, unified and trauma-based
- **What:** One vocabulary: small win = brief candle flash on the affected panel/card edge;
  big win (rich vein, prestige) = engine shake + a rose-window ring flash on the scene;
  soft fail (event gone wrong) = a *cold* violet dim-pulse, never red, never a shake (P6:
  failure is slapstick, not punishment). Prestige keeps its existing `shake(0.25)`.
- **Where today:** `engine.shake(amount)` exists with an ad-hoc additive model and a hard
  0.6 cap (`engine.ts:845`); flash does not exist in DOM at all.
- **Implementation:** Adopt the trauma model the engine spec already describes
  (`VOIDENGINE-SPEC.md` §7: offset = trauma² × max, decay 1.6/s) inside `CameraSystem` (§B.3),
  fed by `JuiceDirector` from bus events (`event.resolved`, `expedition.haul`,
  `prestige.done`) with per-event trauma values in the effect registry row — not at call
  sites. DOM hit-flash is `GameyElement.hitFlash()` (§B.2): a `::after` overlay in the
  signature colour, opacity keyframed, pointer-events none. Reduced-motion: trauma forced 0,
  flashes become 120 ms fades (base-class default, free for every element).
- **Perf:** Shake is camera math already being done; flash is one composited overlay per
  flashing element, transient. **+0 draw calls, +0 particles.**
- **Effort: S.**

### C5. Diegetic panels — sheets as chapel furniture, with real transitions
- **What:** Sheets stop popping: the arch sheet rises with a slight overshoot and a brass
  "latch" glint on its rose-window handle; switching sheets cross-slides (old slides down,
  new up, 180 ms); the EventCard enters as a *dealt card* — rises + 2° settle rotation —
  with its character's signature colour as the arch border glow (Deb plum, Greg teal-rose,
  BEEP-3 amber). Report panels stamp in: the Guild Clerk's stamp lands (scale 1.6→1.0 +
  `stamp` cue + tiny panel shake of 2 px) next to the total. Pillars P1, P4, P5, P6.
- **Where today:** `.sheet-in` (one 0.28 s rise, used by all sheets identically);
  `EventCard` (`App.tsx:2191`); sheets rendered from the single sheet block
  (`App.tsx:~1930`).
- **Implementation:** All motion lives in `Panel`/`SheetPanel`/`EventCardPanel` (§B.2) as
  `animateIn()` variants selected by a `variant` prop (`sheet | card | report`), driven by
  the UI state machine's transitions (§B.4) so interrupt behaviour (event card over sheet)
  animates correctly by construction. Stamp is a composed child element + bus cue, not a
  Panel subclass (§B.2 composition rule). Keep `max-height`/scroll behaviour exactly as-is.
- **Perf:** Transform/opacity on ≤2 panels at once. Engine is already `pause()`d under
  sheets, so there is GPU headroom to spare during transitions. **+0 draw calls.**
- **Effort: M.**

### C6. Drill & expedition juice — the core loop feels like mining
- **What:** DRILL taps produce: laser-impact spark bursts scaled by combo (already partly
  engine-side), a combo meter that fills as an arch-topped bar with a candle dot at its head
  (art book §3) and *sheds* visible sparks when combo decays, a screen-space ore glint that
  flies to the haul estimate on every 9th tap (today's text floater, upgraded), and at combo
  thresholds (×1.5, ×2.0) a one-shot tracery ring pulse around the ship. Flight phase: the
  Launch button's press triggers a 120 ms "spool" (button compresses, flame scale-up is
  already engine-side) before the phase flips. Pillars P3, P4.
- **Where today:** `drillTap` (`App.tsx:967`); laser + drill sparks in `engine.ts` animate
  loop (`setDrill` intensity, spawn 2–5/tap-frame); progress bar `App.tsx:~1645`.
- **Implementation:** Combo meter is a DOM element updated by the *existing* expedition
  `setExp` path but rendered as a `React.memo` leaf receiving only `{combo, frac}` — and per
  §D.1 it moves to ref-driven updates when the tick is refactored. Bursts/rings are ECS
  presets (`drillSpark`, `comboRing`) spawned by `JuiceDirector` on `drill.tap` (throttled:
  bursts at most every 3rd tap, as today) and on combo-threshold crossings (state kept in
  the director, not in game logic). Ring = reuse the engine's existing hologram-style sprite
  path; if a mesh ring is needed it is **one** reused mesh, toggled visible.
- **Perf:** Bursts draw from the existing particle pool (≤5/frame at the laser today;
  preset caps: `drillSpark` ≤6/spawn). Ring ≤ **+1 draw call** when visible, transient.
  Meter is one DOM node, transform-scaleX updates only.
- **Effort: M.**

### C7. Sound-reactive elements — the chapel breathes with its music
- **What:** The candle glow on the primary CTA and the HUD credits chip pulses *very*
  subtly (±8% glow intensity) with the music's actual level; Greg's snore visibly rocks his
  DOM bust in his event card on the snore cue's rhythm; during `haul`/`levelUp` arpeggios
  the report/skill glow swells once. Never a visualiser, never strobing — a breathing
  amplitude, capped well under the 3 flashes/s rule. Pillars P3, P6.
- **Where today:** no analyser exists in `audio.ts`; `.candle-flicker` is a fixed CSS
  animation unrelated to the audio.
- **Implementation:** Add one `AnalyserNode` on the music bus + one on master in
  `createAudio`, expose `AudioApi.getLevel(): { music: number; master: number }` (smoothed
  RMS, computed on read). A single rAF "breathing" loop in `UISystem` reads levels at ~15 Hz
  (throttled read, not per frame) and writes **one CSS custom property** (`--pulse`) on the
  root element; `.candle-glow` and friends consume `var(--pulse)` in their shadow alpha.
  No React state, no per-element loops. Muted → level reads 0 → glow rests (captions parity
  is unaffected). Battery/reduced-motion: loop does not start.
- **Perf:** Two analysers = negligible WebAudio cost; one style write at 15 Hz. **+0 draw
  calls, +0 React renders.**
- **Effort: S–M** (S for the analyser + CSS var; M with the Greg-bust sync).

### C8. Character reaction juice — Deb, Greg, BEEP-3 emote in their cards
- **What:** Event cards get a living bust: on presentation, the character does their
  signature micro-animation — Deb's monocle glints (a tracery sparkle sweeps the rose lens),
  Greg's bust bobs and a snore-bubble rose disc floats up, BEEP-3's arch eye blinks to its
  heart-arch "pleased" shape on a successful outcome. On resolution: success = delighted
  bounce + signature-colour burst; soft fail = dizzy sway (P6 slapstick). Uses the four
  reusable expressions from art book §4 — no new expressions invented.
- **Where today:** `EventCard` (`App.tsx:2191`) is static apart from entering; character
  presence in-scene is `setEventActor("greg"|"deb")`; BEEP-3 has no scene actor (bust only,
  per art book).
- **Implementation:** Busts are DOM/SVG inside `EventCardPanel` (§B.2); reactions are a
  `data-reaction` attribute (`present | delighted | dizzy | sleepy`) set from bus events
  (`event.presented`, `event.resolved`), with all motion as CSS keyframes keyed off that
  attribute in `theme.css` — one keyframe set per character signature, defined once.
  In-scene reactions stay engine-side via the existing `setEventActor` + ECS `ActorSlideSystem`.
- **Perf:** CSS transforms on one bust element. **+0 draw calls.**
- **Effort: M** (art/SVG bust polish dominates; mechanics are S).

### C9. Prestige & level-up ceremonies — sequenced, skippable, one timeline system
- **What:** Prestige becomes the ceremony the engine spec describes (§6 of
  `VOIDENGINE-SPEC.md`): shard discs orbit, tracery ring fills petal by petal, palette lerps,
  Deb flyby — and on the DOM side the Prestige sheet counts shards in with `AnimatedCounter`
  and the HoldButton's release *is* the trigger. Level-ups get the small version: rose-window
  ring pulse in the Skills sheet row + toast. Both are skippable by tap; reduced-motion
  collapses both to fade + palette swap (already the engine spec's rule).
- **Where today:** `doPrestigeNow` fires `burst("#B18CFF", 90)` + `shake(0.25)` and swaps
  state immediately (`App.tsx:~1318`); `setSceneState("prestige")` framing exists in the
  engine but no DOM sequence is choreographed; level-up is a delayed toast + `sfx` only.
- **Implementation:** A tiny `Sequence` helper (composition, §B.2: a class holding timed
  steps, `play()`, `skip()`, `dispose()`) owned by `UISystem`; steps publish bus events and
  call `EngineApi` verbs — the sequence contains *no* rendering code. Ceremony steps and
  timings are a data table (registry, §B.7) so tuning is editing rows. The UI state machine
  gains the ceremony as a sub-state of `Report`/`Home` transition with an explicit
  `skip` event (§B.4).
- **Perf:** All visuals reuse existing engine paths (palette lerp, bursts from pool, camera
  framing). Peak particles ≤90 (today's prestige burst) against the 900 cap. **+0 sustained
  draw calls.**
- **Effort: L** (choreography + skip/queue edge cases; the helper itself is S).

### C10. Sheet content juice — buying and unlocking feel like events, cheaply
- **What:** Inside sheets: buying a rig plays a one-shot "installation" — the row's arch
  medallion flashes candle, a `+1` floater rises from the row, and the rig count ticks with
  `AnimatedCounter`; unlocking a tech node lights its rose-window node (fill sweep along the
  tracery, 300 ms) instead of just changing state; a newly affordable item's BuyButton does
  one soft `pulse-cta` cycle when it *becomes* affordable (not a loop). Skills rows: XP bar
  fill animates to its new width with the candle dot at the head, and a level-up row gets
  the C9 ring pulse. Pillars P1, P3, P4.
- **Where today:** `RigsSheet` (`App.tsx:2331`), `TechSheet` (`App.tsx:2508`, node inspect
  state already local), `SkillsSheet` (`App.tsx:2395`); purchases already publish-worthy
  moments (`buyRig` burst at `App.tsx:~1105`, `lightTech` burst `~1135`).
- **Implementation:** Pure composition of C1/C2/C3 primitives inside the sheet components —
  this item is deliberately *not* new machinery; it is the proof that the base classes and
  registries compose. Affordability-edge detection lives in `BuyButton` (it already computes
  `afford`). Tech fill sweep is an SVG/CSS stroke animation on the existing node element.
- **Perf:** Transient CSS animations inside an already-paused-engine sheet. **+0 draw calls.**
- **Effort: S** (given C1–C3 exist; L if attempted before them — sequencing matters, §F).

---

## D. Optimisation requirements (binding on every §C item)

**D.1 — No per-frame (or per-tick) React state.** Juice runs in exactly three places: the
engine's rAF loop (ECS systems), CSS animations/transitions, or a dedicated rAF loop writing
through refs / CSS custom properties (C2, C7). `setState` is for semantic changes (a value
arrived, a panel opened), never for animation progress. The 200 ms tick + deep-clone `mutate`
(A.2.1) is the cautionary tale: as part of enabling this spec (not optional polish), the tick
should be split so that (a) idle accrual accumulates into refs and flushes to React state at
most ~1/s or on any interaction, and (b) `setExp` during expeditions updates only the memoised
expedition-chrome leaf. Until that split lands, every §C item must still comply on its own —
C2 and C6 are written to.

**D.2 — Pooling, no per-frame allocation.** All particles/effects come from the existing
engine pool (`PMAX 700`) or from new fixed pools (DOM floaters: 8; effect entities: fixed
ring). No `new Vector3/Color/Object` inside any per-frame system — scratch objects are
module-level, as `engine.ts` already does with `tmpV/tmpV2` (and the two known violations in
A.2.9 get fixed when `CameraSystem`/`PaletteLerpSystem` are extracted). No array churn
(`map/filter` allocations) inside systems; iteration is index-based over typed arrays.

**D.3 — Memoisation and derived-state rules.** (i) Sheet/panel components receive *slices*
(`rigs`, `credits`, callbacks), never the whole `game` object, and are wrapped in
`React.memo`. (ii) `derive()` results are memoised on the specific fields they read, not on
object identity of a deep clone. (iii) Inline object/array props and inline closures in the
hot HUD path are hoisted or `useCallback`ed — the HUD re-renders on value changes only.
(iv) Any derived value needed per frame (combo, level, progress fraction) is computed in the
system that owns the frame loop, not in render.

**D.4 — Budget discipline.** Draw calls: this spec's total sustained addition is **≤+1**
(C6's transient ring); everything else is DOM/CSS or the existing particle cloud. Verify with
`engine.probe()` before/after each item lands — a probe regression >2 calls blocks the item.
Triangles: +0 (no new geometry except possibly C6's reused ring, ≤100 tris). Particles:
registry rows must state their count; the sum of concurrent preset caps must stay ≤700
(engine pool) and ≤ tier caps from the engine spec. Textures/shaders: **+0 new shader
programs, +0 new textures** across the whole spec — all juice is materials, sprites and CSS
already in the build. Bundle: no new dependencies (no animation library, no state-machine
library); the state machine, bus, sequence helper and registries are small hand-rolled
modules, target ≤6 KB total gzipped.

**D.5 — Degradation is designed, not accidental.** Battery Saver: C7's loop off, C6 ring
off, particle preset counts read the tier cap. Reduced motion: base-class defaults collapse
all §C motion to ≤120 ms fades, trauma = 0, counters snap. 2D fallback: every engine-side
item must have its fallback expression through the same `EngineApi` (bursts/shake already
exist there; `worldToScreen` must be implemented there too, §C3) — an item that only works
in WebGL does not ship.

---

## E. Performance guardrails summary

| Guardrail | Limit (source) | This spec's total cost |
|---|---|---|
| Frame rate | 60 fps High/Balanced, 30 Battery (`VOIDENGINE-SPEC` §9.1) | No per-frame React; juice is compositor CSS, engine rAF, or ≤15 Hz style writes |
| Draw calls | ≤90 High / ≤75 Balanced / ≤55 Battery | **≤+1 transient** (C6 ring); verify via `probe()` per item |
| Triangles | ≤120k (current ≈54k) | +0 sustained (≤100 transient) |
| Particles alive | 900 / 550 / 220 by tier; engine pool 700 | All bursts from the existing pool; registry rows carry explicit counts |
| Shader programs | ≤14 | +0 |
| Textures | ≤32 MB GPU | +0 |
| Per-frame allocation | Zero in render loop (spec §1.3) | Enforced by ECS typed-array systems + scratch objects (§D.2) |
| React renders | (new, this spec) | Semantic changes only; no timer-driven `setState` for animation (§D.1) |
| Flash rate | ≤3/s, beacons ~1 Hz (accessibility) | C7 pulse is amplitude-breathing, not flashing; flashes are single-shot |
| Bundle | ≤2.5 MB total release (spec §10) | +0 dependencies; new modules ≤6 KB gz |

**Sequencing note:** C1–C4 are the foundation (base classes, counters, anchors, bus wiring for
the events they need) and should be built first, in that order; C10 is free once they exist;
C9 is last. The §B.4 state machine and §B.5 bus can land dark behind flags (§B.6) ahead of
any visible item, and should — they are the pieces everything else plugs into.

*End of spec. Amendments: edit this file, note date + reason; builders never invent a colour,
character, effect value or budget exception that is not in here, `ART-BOOK.md`, or
`VOIDENGINE-SPEC.md`.*
