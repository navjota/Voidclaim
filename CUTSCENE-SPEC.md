# Voidclaim Tycoon — Cutscene System Spec
### In-engine scenes in VoidEngine (WebGL2 + Three.js). No pre-rendered video, ever.

**Status:** Cutscene spec v1, 20 Dec 2026. Planning/spec only — no production authorised.
**Direction (Navjot):** cutscenes are staged live in VoidEngine, reusing the gameplay scene,
cast, ships and rigs — not video files, not a separate cinematic renderer.
**Written to:** `ART-BOOK.md` (gothic-cute-charming-futuristic; cast Founder / Miner / Pilot /
Engineer / Deb / Greg the space whale; sectors Ice Belt / Crystal Drift / Derelict Graveyard),
`VOIDENGINE-SPEC.md` (camera §7, particles §6, budgets §9: 60 fps, ≤90 draw calls, ≤120k tris),
`BUILD-SPEC.md`, `ARCHITECTURE.md` (expeditions 45–75 s with 2–3 event decisions, prestige),
spec B (14 events), spec C (layout/HUD), spec D (fun gate). Audio is owned by
`SOUND-DESIGN-SPEC.md` (parallel); §10 defines only the cue interface.

**One-sentence architecture:** a data-driven timeline director (`CutsceneDirector`) plays
authored shots over the *existing* VoidEngine scene — same hero asteroid, ship, rigs, sky and
HUD — adding only procedural chibi puppets (§5), an arch-matte frame, and a dialogue arch-sheet;
gameplay state is never forked, only paused, dimmed, or left running underneath (§2.4).

**Non-goals (frozen):** no economy/progression change, no voice acting in v1, no skinned
characters / facial rigs / cloth simulation, no cutscene-only hero assets (§9.3), no fail state,
no unskippable scene longer than 6 s, no scene that delays a decision past spec D's cadence.

---

## 1. Design principles

1. **The scene is the cutscene.** A cutscene is a camera move + puppet gestures + dialogue over
   the live scene, not a place the game goes. Sector palette, rig count, ship tier and Greg's
   presence are whatever gameplay already built — the player's own charter is the set.
2. **Cosy, short, skippable.** Default lengths: sting 3–6 s, vignette 8–15 s, ceremony 20–35 s.
   Every scene is skippable from frame one (§8); skipping never loses rewards, lore-critical
   numbers, or a choice — it lands on the choice/result, not past it.
3. **Decisions outrank drama.** Spec D: a meaningful decision every 15–30 s, never >30 s pure
   watching, first Launch tap ≤5 s. Cutscenes are budgeted against that cadence (§2.4, §11).
4. **HUD is diegetic, open-world-style.** Like the reference language (third-person orbit, minimap and
   HUD retained, line delivery, thumbs-up beat), most Voidclaim scenes keep the HUD alive and
   the world running — the joke lands *inside* the tycoon, not in a film that interrupts it.
   Only intro/prestige go full-ceremony with HUD faded (§6, §7.7 mapping).
5. **Readable at phone size.** Puppet silhouettes, colour signatures and props carry identity
   (art book §4); dialogue lives in DOM, never as 3D text; nothing important happens in the
   bottom 45% that a sheet will cover.

## 2. Cutscene director architecture

### 2.1 Module placement

```
src/core/cutscene/            ← portable, no platform imports (VOIDENGINE §14.1)
├─ director.ts    state machine, timeline clock, track evaluation, cue dispatch
├─ timeline.ts    scene data types + validator (build-time + dev runtime check)
├─ camera-rig.ts  shot interpolation on top of VoidEngine camera (§4)
├─ puppets.ts     chibi puppet builder + gesture library (§5)
├─ dialogue.ts    arch-sheet presenter, typewriter, choices (§6) — DOM, platform-thin
└─ scenes/        one data file per template (§7): intro.ts, event-*.ts, deb.ts, …
```
The director talks to the engine only through the §1.7 API plus three additions (amendment,
§12): `eng.camera.cutscene(shot, t)`, `eng.setStageMode('game'|'vignette'|'ceremony')`
(canvas height + HUD fade + field culling, §6/§9), `eng.actors` (puppet group registry).
Game code triggers scenes; it never animates them. Scenes never mutate economy — they emit
`onChoice` / `onComplete` and game code applies outcomes (spec D: compute → persist → animate).

### 2.2 Timeline / shot system

A scene is a list of **shots**; each shot is a time span with parallel **tracks**. The director
runs one clock (`sceneTime`, seconds, pausable, scalable for fast-forward §8) and evaluates
every active track each frame as a pure function of time — no accumulated state, so scrubbing,
skipping and resuming are just setting the clock.

| Track | Drives | Notes |
|---|---|---|
| `camera` | shot framing (§4) | one per shot; blends across shot cuts |
| `actor` | puppet gesture, position, facing, expression (§5) | one per actor per shot |
| `dialogue` | lines, choices (§6) | player-paced: clock *holds* at line/choice gates (§2.3) |
| `fx` | `eng.fx.burst`, laser, event light, particles | fire-once cues at timestamps |
| `audio` | cue names (§10) | fire-once; music duck spans |
| `hud` | fade levels per HUD element (§6) | keyframed 0–1 |
| `stage` | arch matte, letterbox, vignette strength | keyframed |
| `marker` | named points: `skipTo`, `commit`, `choice`, `exit` | §2.5 interruption rules |

Shots cut on authored boundaries (default 250 ms ease blend, or hard cut flagged `cut:'hard'`
for comedy beats). Within a shot, all motion is tweened with VoidEngine easings
(`easeInOutCubic` default, `easeOutBack(1.4)` for pop-ins). No physics, no IK solver beyond
§5.2's analytic arm aim; if it can't be expressed as `f(t)`, it doesn't go in a scene.

### 2.3 Authoring format (data, not code)

Scenes are plain JSON-like objects (TypeScript literals, type-checked, serialisable for a
future editor). Worked fragment — the noodle vignette, §7.7:

```ts
export const noodleVignette: Scene = {
  id: 'vignette.noodles', template: 'vignette', skippable: true,
  hud: 'retained', stage: 'vignette',          // §6 tiers
  cast: [{ actor:'miner', at:'rig1.ledge', face:'delighted' }],
  shots: [
    { dur: 3.2, camera:{ shot:'orbit', target:'miner', radius:9, az:[-38,-12], el:14, fov:44 },
      tracks: [
        { actor:'miner', gesture:'noodle-slurp', loop:true },
        { dialogue:{ speaker:'miner', line:'Best seat in the belt.', hold:'line' } },
        { audio:'cue.vignette.noodle-slurp', at:0.8 }, { hud:{ radar:1, credits:1, actions:0 } },
      ]},
    { dur: 2.4, camera:{ shot:'push-in', target:'miner', radius:[9,6.5], az:-12, el:10 },
      tracks: [
        { actor:'miner', gesture:'thumbs-up', at:0.4 },
        { dialogue:{ speaker:'miner', line:'Rig does the mining. I do the supervising.', hold:'line' } },
        { marker:'skipTo', at:0 },              // skip lands here if pressed in shot 1
      ]},
  ],
  exit: { camera:'gameplay', blendMs:700, then:'resume' },
}
```

Rules: durations in seconds; angles in degrees; positions are **named anchors**
(`ship.canopy`, `rig1.ledge`, `hero.centre`, `deb.ship`, `greg.chapel`) resolved against the
live scene, never raw coordinates — scenes survive sector/claim/rig-count changes. Dialogue
lines are string keys into the copy table (localisation-ready), with `{tokens}` for numbers
(`{shards}`, `{haul}`) filled by game code. A build-time validator rejects: unknown
actor/gesture/cue/anchor, shot >8 s without a dialogue gate, total >40 s, choice without a
safe option, missing `exit`. Authoring a new vignette = one data file, zero engine changes.

**Dialogue gates:** `hold:'line'` pauses the scene clock at line end until tap/advance (or
auto-advance after `max(1.6 s, chars/18)` if the player enabled auto-play); `hold:'choice'`
pauses until a choice is picked. Camera idle-sway and puppet breathing keep running during
holds (separate ambient clock) so a held frame never looks frozen.

### 2.4 State machine vs gameplay

Gameplay states (spec C): `idle`, `expedition{fly,mine,event,return}`, `sheet`, `prestige`.
The director is an **overlay** with its own states; it never replaces gameplay state:

```
director:  idle ──play(scene)──▶ entering ─▶ playing ⇄ held(line/choice)
              ▲                      │            │  │
              └──── exiting ◀── finishing ◀───────┘  └── skip ─▶ finishing
                         (any state) ──interrupt──▶ exiting (fast, §2.5)
```

| Scene tier | Expedition clock | Idle/rig income | Speed-tap | Input |
|---|---|---|---|---|
| **Sting** (≤6 s, e.g. first-rig) | runs | runs | disabled during, combo preserved | skip only |
| **Vignette** (event/Deb/Greg/noodles) | **paused** (spec C event rule) | runs (real-time) | disabled, combo decay paused | dialogue/choice/skip |
| **Ceremony** (intro/prestige) | n/a (not in expedition) | runs | n/a | dialogue/skip |

Pausing the expedition clock is what keeps the frozen 45–75 s duration honest: cutscene time
never eats mining time, and the 2–3 event decisions still land inside the run. Rig income
always runs — watching Greg must never cost the player money (cosy rule, art book §7).
Economy QA: holding a choice open cannot farm — rig rate is unchanged from idle-at-home,
speed-tap/combo decay are paused, and no haul accrues during the hold; duration effects
(Piloting −%, wake-ride −20%) apply to *remaining mining time* after the scene, never to
scene time. Drill audio loop pauses with the clock and resumes at the preserved combo
pitch (sound §6.1). Ambient vignettes never trigger over a sheet, prestige confirm, or
within 10 s of a gameplay tap, and yield instantly to any CTA.

### 2.5 Triggers, queueing, interruption

**Triggers** (game code calls `director.play(id, ctx)`; director may decline if busy):

| Trigger | Scene | Tier | Frequency guard |
|---|---|---|---|
| First launch (new save) | intro (§7.1) | ceremony-lite | once; Launch live at 1.5 s |
| Expedition event rolled | event vignette (§7.2) | vignette | every event; 3 s short form after 5th viewing |
| Event 3 (Deb) / event 2 (Greg) | §7.3 / §7.4 | vignette | full first time, short form after |
| Prestige confirmed | tea ceremony (§7.5) | ceremony | every prestige; short form after 1st |
| First rig bought | celebration (§7.6) | sting | once per run |
| Claim/sector unlock, level milestone | sting variants | sting | once each |
| Idle 45 s+ at home (opt-in setting) | ambient vignette (noodles etc.) | vignette | max 1 / 10 min, never twice same |
| Gallery (settings) | any seen scene | as authored | replay, no rewards (§8) |

**Queueing:** one scene at a time, no stacking. Priority: ceremony > event vignette > sting >
ambient. A sting arriving during a vignette is dropped (toast instead), never queued behind
drama. Ambient scenes yield instantly to any tap on a gameplay CTA.

**Interruption rules:**
- **Skip** (§8): jump clock to next `skipTo` marker or scene end; dialogue gates already
  passed don't re-fire; an unmade choice is *landed on*, never auto-picked.
- **Backgrounding / sheet open / context loss:** clock pauses; on return, resume in place
  (scene state is `f(t)`, §2.2). If the app was killed mid-event, `pendingExpedition`
  (BUILD-SPEC amendment) resumes the same seeded event — the scene restarts from its first
  shot, outcome not yet applied, no reroll (spec D).
- **Commit points:** any scene tied to a transaction (prestige, haul, rig buy) commits and
  persists *before* the scene plays (spec D §3). The scene is pure celebration; killing the
  app mid-tea-ceremony cannot lose or duplicate shards.
- **Hard interrupt** (reset save, fatal error): director exits in ≤300 ms, camera blends to
  gameplay framing, HUD restores, puppets despawn. No scene may leave stage/HUD mutated —
  `exiting` always restores the pre-scene snapshot, asserted in tests (§11).

## 3. Stage: arch framing, letterbox, canvas

Portrait phones make classic letterbox wasteful; Voidclaim's frame is the **arch matte**:
pointed-arch masks (art book P1) slide in from top and bottom — brass tracery edge, `void-900`
fill at 92% — narrowing the visible scene to a chapel-window band. It reads as "cinema" in the
game's own shape language and keeps the subject in the upper focal zone.

| Tier | Canvas | Arch matte | Use |
|---|---|---|---|
| Sting | stays top ~55% | none; brass arch outline pulses once | first rig, unlocks |
| Vignette | stays top ~55% | slim mattes (≈6% height each) | events, Deb, Greg, noodles |
| Ceremony | **expands to full column** (HUD faded, §6) | deep mattes (≈12% each) | intro, prestige tea |

Canvas expansion is a layout tween (CSS height, 600 ms) + engine resize (VOIDENGINE §1.4
debounce bypassed once, deliberately); the 520 px column and safe areas never change.
Reduced motion: mattes fade in place, no slide; ceremony canvas still expands (layout change
is not motion sickness) but without the tween. 2D fallback (VOIDENGINE §9.4): same mattes as
DOM overlays, camera shots become layer pan/zoom, puppets degrade to DOM portrait busts
(§5.3 atlas cells, expression swaps on gesture beats) + prop icons, Greg/Deb are 2D sprites,
radar/dialogue/captions/choices identical, audio cues identical (WebAudio is renderer-
independent; pan reads 2D anchor x). Same scene data, degraded staging — builder tests one
event vignette + prestige + noodles in `?void2d=1`, incl. reduced-motion and captions-on.

## 4. Camera direction

The gameplay camera is an authored stage camera (VOIDENGINE §7: FOV 44°, home (0,3.2,26),
never player-orbited). Cutscene camera extends it with named shots around **anchors** (§2.3);
all moves eased, all interruptible, no collision system (authored radii keep the camera
outside geometry — validator enforces radius ≥ anchor clearance).

| Shot | Definition | Grammar / use |
|---|---|---|
| `orbit` | azimuth sweep around anchor, fixed radius/elevation | open-world-reference establishing move; Deb arrival, Greg pass, noodles. Sweep ≤60°/shot, ≤12°/s |
| `dolly` | radius change along view axis, target fixed | slow reveal/pull-back; prestige rise |
| `push-in` | radius shrink + slight FOV tighten (44→40°) | line delivery, reaction beat |
| `two-shot` | frame two anchors, slow lateral drift | tea with Deb, Founder+Miner |
| `over-shoulder` | behind puppet A toward puppet B/ship | dialogue intimacy at chibi scale |
| `hero-low` | elevation −6…0°, looking up at rig/ship/Greg | chapel grandeur, first rig |
| `top-down-radar` | elevation 55–70°, slow rotate | claim reveal; matches rose-window radar (§6) |
| `static` | locked, ambient sway only | choice holds, comedy deadpan |

**Limits (hard):** elevation −8…70°; radius 5.5–34 units; FOV 40–52° (VOIDENGINE clamp);
angular speed ≤14°/s, dolly speed ≤6 units/s; no roll except shake (≤1.2°); subject stays in
upper 55% focal zone, visual centre ≈38% screen height (VOIDENGINE §7) so dialogue sheets
never cover faces. **Shake:** existing trauma model (VOIDENGINE §7), cutscene cap trauma 0.35
(≤0.35 units), only on authored beats (rig landing, Greg sneeze), never during dialogue/choice
reading, off in reduced motion, halved in Battery. **Transitions:** entering = blend from
current gameplay framing to first shot over 600–900 ms (never a jump cut from gameplay);
exiting = blend back to the *current* gameplay framing (which may have changed underneath);
shot-to-shot cuts per §2.2. Sector palette lerp (1.2 s) may run under a scene (prestige) —
camera and palette clocks are independent.

## 5. Character animation — rigging-lite puppets

VOIDENGINE §8/§11 currently scope 3D characters *out* (DOM portrait busts only). Cutscenes
need bodies in the scene, so this spec adds **puppets**: procedural chibi figures from the same
primitive kit as ships/rigs (art book §4 proportions: ~2 heads tall, head ≈45% of height, one
colour signature + one silhouette prop). This is a scope amendment, flagged in §12 — puppets
are transform hierarchies, **not** skinned meshes, facial rigs or cloth.

### 5.1 Puppet construction

```
puppet (root: position/facing/bob)
├─ hips ─ torso (frock-coat suit, chest arch-window in signature colour)
│         ├─ head (face texture atlas §5.3, hair/helmet/bun, look-at)
│         ├─ armL: shoulder→elbow→hand (prop socket: teacup/drill/scroll/noodle bowl)
│         ├─ armR: shoulder→elbow→hand
│         └─ coatTails / scarf (spring chain, 3 segments, §5.2)
└─ legL, legR (stubby; mostly hidden — puppets stand on ledges, float, or sit)
```
Each part is a scaled sphere/capsule/extruded arch from shared geometries; materials are the
existing library (ceramic, velvet, brass, candle glass). Parts merged by material where they
share a parent transform → **≤8 draw calls, ≤2,500 tris per puppet** (§9). Cast: Founder
(bone/brass, scroll), Miner (rust `#E07B2A`, spire-drill, candle-lamp helmet), Pilot (teal,
scarf, goggles), Engineer (sage, glasses, acolyte bot on shoulder), Deb (plum `#6A2A6E`,
hair bun, monocle, teacup). Negotiator stays reserved (art book §4 — Founder covers
Negotiation; no 5th crew system). Guild Clerk / BEEP-3 / Hermit get puppets only if their
event gets a vignette; Hermit is eyes+teacup in a door, by design never a full puppet.

### 5.2 Motion model

- **FK transform hierarchy + procedural layers**, evaluated per frame as `f(t)`: base gesture
  (keyframed joint angles, §5.4) + idle layer (breathing: torso scale 1±0.015 @0.22 Hz, head
  bob, blink §5.3, weight shift) + look-at (head yaw/pitch toward anchor, clamped ±35°/±20°,
  slerped) + springs (scarf/coat tails/bun: damped spring toward rest pose, 2–3 segments).
- **Arm aim:** analytic two-bone IK-lite for prop targets (teacup to mouth, hand to drill
  handle) — closed-form, no solver iterations. Everything else is FK keyframes.
- **Squash & stretch:** root scale y 0.94–1.06 on beats (landing, laugh, thumbs-up pop),
  volume-preserving-ish (x/z inverse √). This, not joint count, is what makes chibi read cute.
- **Blending:** gestures crossfade joint angles over 180–300 ms; idle layer never fully
  leaves (amplitude ducks to 30% during big gestures). Loops are authored seamless.
- **Reduced motion:** idle amplitude ×0.3, no squash overshoot, springs stiffened, gestures
  play at authored timing but with eased (non-bouncy) curves.

### 5.3 Faces and expression swaps

Face = canvas texture atlas per character (6 cells: neutral, delighted, determined, dizzy,
sleepy, smirk/impressed — art book §4's four + neutral + Deb's smirk), applied to the head's
front via UV offset swap. Zero extra draw calls; swap is instant, optionally masked by a blink
(eyelid scale-Y squash, 120 ms) so it never pops. Blinking: every 2.4–5 s, offset per puppet.
Cheek blush and eye candle-highlight are painted in the atlas. DOM dialogue portraits (§6)
use the same atlas cells, so scene face and portrait always match.

**Lip-sync: none, deliberately.** V1 has no voice acting (synth blips only, §10); a flapping
mouth against blips reads as mockery, not speech, and at 96 px on a phone it is noise.
Instead: speaker does a subtle head-bob + gesture emphasis on line start, portrait pulses
once, typewriter carries rhythm. If VO ever ships, revisit with 3 mouth shapes (closed/open/
round) swapped on amplitude — the atlas has room; that is an open question (§12), not v1 scope.

### 5.4 Gesture library (authored once, reused everywhere)

| Gesture | Dur | Loop | Used by / notes |
|---|---|---|---|
| `idle-breathe` | — | ✓ | everyone; base layer |
| `wave` | 1.2 s | ✓ | Deb arrival/departure, Greg farewell |
| `thumbs-up` | 0.9 s | hold | Miner signature; noodle beat (§7.7), haul success |
| `teacup-sip` | 1.8 s | ✓ | Deb, Founder (prestige), Hermit door |
| `teacup-toast` | 1.4 s | hold | prestige tea ceremony, Deb share-tea |
| `drill-pose` | 2.0 s | ✓ | Miner braced on spire-drill, determined face |
| `noodle-slurp` | 1.6 s | ✓ | Miner; bowl + chopstick props, steam particles |
| `scroll-present` | 1.5 s | hold | Founder charter moments, intro |
| `stamp` | 0.8 s | — | Guild Clerk; squash + ring FX on impact |
| `shrug` | 1.0 s | — | fail outcomes (slapstick, never shame) |
| `dizzy-wobble` | 2.2 s | ✓ | wake-ride fail, flare nap |
| `nap` | — | ✓ | Pilot; sleepy face, snore bubbles |
| `point` / `beckon` | 1.0 s | hold | directing attention to claim/vein |
| `celebrate-hop` | 1.2 s | ✓×2 | first rig, level milestone |
| `bow` | 1.6 s | hold | prestige, Guild ceremony |
| `sing` | 2.4 s | ✓ | Founder to Greg; note-tracery particles |
| `tinker` | 2.0 s | ✓ | Engineer + acolyte bot bobbing in counter-phase |
| `scarf-flutter` | — | ✓ | Pilot ambient (spring-driven, not keyframed) |

Props (teacup, bowl, scroll, stamp, drill) are shared mini-builders from the rig kit
(≤150 tris each), attached to hand sockets, visible only during their gesture. A new scene
should need **zero** new gestures; a new gesture is a library addition with its own review.

### 5.5 Greg

Greg already exists in-scene (VOIDENGINE §5.4: vertex-bend swim, constellation texture, chapel
harness). Cutscene additions are parameter animation, not new geometry: swim path becomes a
directed spline past the hero asteroid; eye texture swaps closed-happy ↔ open-curious (atlas
cells in his flank texture); fin wave (rotation), tail sway amplitude, chapel bell swing +
lantern sway (springs), snore bubbles (hologram rose discs, existing FX), blush pulse
(emissive), gentle roll toward camera for the "he noticed you" beat. Greg is never ridden as
a vehicle, never harmed, never explained (art book §4) — scenes obey this absolutely.

## 6. Dialogue presentation and HUD

### 6.1 Dialogue arch-sheet

- **Sheet:** bottom arch-top sheet (art book §3) over the scene, max 38dvh in vignettes so the
  stage stays visible; `void-800` fill, brass tracery border. Speaker portrait bust (96 px,
  §5.3 atlas) in an arch niche at left, name in signature colour, line in bone-100 ≥16 px.
- **Typewriter:** 45 chars/s default (setting: slow 25 / normal 45 / instant), punctuation
  pauses (+120 ms after `.`/`!`/`?`, +60 ms after `,`). Tap sheet = complete line; tap again =
  advance. Blip cue per 3 chars (§10), muted with game mute. Numbers/tokens render instantly
  (never typewriter a price digit-by-digit).
- **Choices:** 2–3 arch-pill buttons ≥56 px, each showing honest stakes before committing
  (spec B rule): skill, success %, outcome range (`Mining · 70% · +25% haul / +5%`). Safe
  option always present, labelled as safe. Stakes copy prints the exact spec-B outcome
  range (losses capped −10% haul, inside ARCHITECTURE's frozen ≤15% ceiling; spec C's
  "−15% max" example is stale and must not be copied — validator rejects any choice
  advertising a loss >10%). Choice buttons are real `<button>`s, focus-trapped,
  keyboard/screen-reader operable; the scene clock holds (§2.3) — no timer pressure, ever.
- **Captions/accessibility:** every non-speech cue that carries meaning gets a caption from
  the §10 registry (`[Greg snores, contentedly]`, `[chapel bell, once]`), rendered in the
  sheet during scenes; one caption setting, default off, auto-on when muted/reduced-audio/
  no-audio (sound §10, reconciled §10 below). `aria-live=polite` announces lines/choices; scene described by the
  visually-hidden status line (spec C §7). Text scales to 200% (sheet scrolls, stage shrinks).
  Colour never sole signal: speaker = name + portrait + colour.

### 6.2 HUD during cutscenes (the minimap rule)

Retained HUD is what makes a vignette feel in-world. Three tiers, keyframed per §2.2 `hud` track:

| Element | Sting | Vignette (open-world-style) | Ceremony |
|---|---|---|---|
| Credits ₡ + idle rate | stays | **stays, ticks live** | fades to 0, returns on exit |
| Shards / sector name | stays | stays (dim 70%) | sector name becomes title card |
| Rose-window radar (minimap) | hidden | **stays** (see below) | hidden |
| Haul chips / expedition arc | stays | stays (paused state shown) | n/a |
| Action bar (Launch/Rigs/…) | dim 40%, inert | fades out; Skip + dialogue replace it | fades out |
| Toasts | queue, show after | queue, show after | queue, show after |
| Skip button | bottom-right, ≥48 px | bottom-right, ≥48 px | bottom-right, ≥48 px |

**Rose-window radar:** Voidclaim has no gameplay minimap today; the art book's rose-window
radar motif (P4) becomes a small DOM/SVG inset (top-left, 72 px) shown during vignettes:
hero asteroid centre, ship/Deb/Greg as shaped markers on tracery petals (ship = brass
triangle, rig = candle arch, Deb = plum diamond, Greg = large indigo oval — shape + colour,
never colour alone, art §8),
rotating slowly with camera azimuth. It is presentational (positions read from scene state,
no new gameplay information, no tap target) — the action-game minimap translated into tracery. Whether
it graduates to permanent gameplay HUD is an open question (§12); v1 cutscene-only avoids
re-litigating spec C layout.

## 7. Templates and shot lists

Durations are *played* time excluding dialogue holds. Every template: skippable, short form
after first viewing (marked †), exit blends to gameplay framing.

### 7.1 Intro — "Keep a light on it" (ceremony-lite, ~14 s, once)

Constraint: spec D fun gate — Launch tappable ≤5 s, no tutorial wall. So the intro plays
*around* a live Launch button, and its second half rides the first flight.

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 3 s | `dolly` 32→26, home framing | Stained-glass sky, sleepy planet, Pebble bobbing; title arch fades: "Voidclaim Tycoon". Launch CTA fades in at 1.5 s, fully live — tapping it skips to shot 4 |
| 2 | 4 s | `orbit` az −30→0 around ship | Founder puppet on ship hull, `scroll-present`: "One charter. One rock. Keep a light on it." |
| 3 | 3 s | `push-in` to hero asteroid | Candle window in a lone rig-less rock glints; Miner `wave` from ledge: "That's ours? …It's perfect." |
| 4 | — | blend to expedition fly | Player launches (or auto-prompt pulses); intro hands over to gameplay, coachmark per spec C §5 |

†Replay (gallery) plays shots 1–3 + a 4th: full cast wave, Greg crosses far background.
First-expedition event is scripted Glinting Rock (spec B) — its vignette (§7.2) is the
intro's real second act; no separate tutorial scene.

### 7.2 Expedition event vignette (template for all 14 events, ~6–10 s + choice)

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 2 s | `push-in` 21.5→19 to event anchor | Subject reveals (door glows / lunchbox tumbles / choir crystals light); event light fades in (VOIDENGINE §3.1); title eyebrow: event name |
| 2 | 2–4 s | `orbit` slow or `two-shot` | Cast reaction: relevant puppet gesture + 1 flavour line (e.g. Engineer `tinker`: "That drill bit has opinions.") |
| 3 | hold | `static` | Dialogue sheet: 2–3 choices with %/stakes (§6.1). Radar + haul chips retained |
| 4 | 2 s | `push-in` or `hero-low` | Outcome beat: success = `thumbs-up`/`celebrate-hop` + ore glints; fail = `shrug`/`dizzy-wobble` + funny line, half XP noted. Result line, then auto-resume mining (spec C 900 ms rule, now after beat) |

†Short form (≥6th viewing of same event): shots 1+3+4 compressed to 3 s total. Events without
a cast member (lunchbox, eddy) stage the *ship/rig* as actor — banking, beacon pulse, drill
pose by proxy. No event gets bespoke geometry; anchors + gestures + light colour differentiate.

### 7.3 Deb encounter (event 3, ~12 s + choice)

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 3 s | `orbit` az −45→−15, radius 14 | Deb's plum ship arcs in, lantern swinging, twin trails; radar dot plum. Deb puppet on hull, arms crossed, smirk |
| 2 | 3 s | `two-shot` Founder/Deb | Deb `teacup-sip`: "Darling. You're mining *my* view." Founder `shrug` |
| 3 | hold | `static` | Choices: Trade maps / Race her / Share tea (spec B DCs/odds shown) |
| 4a | 4 s | `orbit` fast sweep ≤14°/s | Race: both ships streak around hero rock, trails, result beat — she waves either way |
| 4b | 5 s | `over-shoulder`, warm light | Tea: both puppets seated on ledge, `teacup-toast`, steam particles; lore line rotates per visit |
| 4c | 3 s | `push-in` | Maps: hologram tracery chart blooms between ships; impressed face if success |

†Short form: shot 1 (1.5 s) → choice → 2 s outcome. Deb is competitive, kind, never
villainous (art book §4); every branch ends warm.

### 7.4 Greg visit (event 2, ~12 s + choice)

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 4 s | `dolly` pull-back 26→30, `hero-low` | Greg drifts across at parallax depth, chapel lanterns lit, snore bubbles rising; caption `[Greg snores]`; radar indigo dot, huge |
| 2 | 3 s | `orbit` slow, radius 16 | Greg rolls an eye open toward camera; blush pulse; Pilot `nap` on hull, unbothered |
| 3 | hold | `static` | Choices: Sing to him / Steer wide / Ride the wake (spec B) |
| 4a | 5 s | `two-shot` Founder/Greg | `sing` gesture, note-tracery drifts to Greg; he nudges a rich rock into frame (+haul visual) or snores louder (fail, +XP) |
| 4b | 4 s | `orbit` sweep | Wake ride: ship surfs his bow-wave of stardust; dizzy fail = `dizzy-wobble`, Greg unconcerned |

Ice Belt weight ×2 (spec B) means Greg is that sector's mascot — short form † is 5 s so
frequency stays charming, not taxing. Greg never blocks the drill anchor visually at choice time.

### 7.5 Prestige tea ceremony (~28 s, ceremony tier)

Transaction commits first (§2.5): shards granted, run reset, sector advanced — then tea.
Existing prestige FX (VOIDENGINE §6: shard orbit, dissolve, 1.2 s palette lerp, ~3.5 s) become
shots 3–4 inside this longer frame; skippable throughout, †short form = those FX alone (4 s).

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 4 s | `dolly` 26→32 + rise | Full-column stage, HUD fades; old sector's rigs bob, lanterns lit. Guild Clerk puppet `stamp`: "Charter complete. Stamped. Approved." |
| 2 | 5 s | `two-shot` Founder/Deb on hero ledge | Deb arrives with her own cup (art book §7): "New sector, darling. I brought the good tea." `teacup-toast` |
| 3 | 6 s | `orbit` az sweep 50° | Shard discs orbit, tracery ring fills petal by petal; old rigs dissolve, lanterns stay; numbers sheet: `+N shards · +3N% forever · skills kept` (honest math, spec B) |
| 4 | 5 s | `push-in` to ship | Sector palette lerps under the shot (Ice/Crystal/Derelict); new sky panes bloom; caption names the sector in serif display |
| 5 | 4 s | `hero-low` | Cast `bow`/`wave`; Founder `scroll-present` new charter; Deb: "Mind the whale." Greg crosses far background if Ice Belt |
| 6 | 4 s | blend to home framing | HUD returns, first Launch CTA pulses; ceremony ends in gameplay, not a menu |

### 7.6 First-rig celebration (sting, ~5 s, once per run)

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 2 s | `hero-low`, radius 12 | Mk1 Pebble Pup drops in with squash landing, buttress legs splay, arch window lights candle-amber; shake trauma 0.2 |
| 2 | 2 s | `push-in` | Engineer `celebrate-hop`, acolyte bot counter-bob: "She's praying already. They do that." |
| 3 | 1 s | blend home | `+₡/s` floater, idle rate ticks up in retained HUD — payoff shown, per spec D minute-2 gate. Control returns ≤5 s after buy tap |

### 7.7 Worked example — spaghetti-scene template → "Space-Noodles at the Chapel Rig"

The reference video's language: third-person orbit around a character eating spaghetti,
minimap + HUD fully retained, deadpan line delivery, thumbs-up beat, world carrying on.
Translation table — every element maps to an existing Voidclaim system, nothing imported:

| Reference element | Voidclaim translation |
|---|---|
| Third-person orbit, character centre-frame | `orbit` shot (§4) around Miner puppet seated on a rig ledge, hero asteroid behind |
| Minimap retained, world readable | Rose-window radar inset (§6.2), credits/idle rate ticking, rigs mining underneath |
| Spaghetti eating animation | `noodle-slurp` gesture (§5.4): bowl prop, chopsticks, steam particles, loop |
| Deadpan line to camera | Dialogue arch-sheet line, Miner glances at camera via look-at (§5.2) |
| Thumbs-up beat | `thumbs-up` gesture + delighted face swap, held 0.9 s, tiny squash pop |
| Ambient city life continues | Acolyte rigs bob/pray, beacons pulse, Greg may cross far background, dust motes |

Shot list (ambient vignette, ~9 s, trigger §2.5 idle-at-home or gallery):

| # | Dur | Shot | Action / line |
|---|---|---|---|
| 1 | 3.2 s | `orbit` az −38→−12, radius 9, el 14° | Miner on Mk1 ledge, `noodle-slurp` loop, drill idling beside him. Line: "Best seat in the belt." HUD fully retained; credits tick |
| 2 | 2.4 s | `push-in` radius 9→6.5 | Miner looks at camera, `thumbs-up`: "Rig does the mining. I do the supervising." |
| 3 | 3 s | `orbit` az −12→+18, pull to radius 12 | Engineer crosses background `tinker`, acolyte bot waves a tiny arm. Miner resumes slurping. No choice — pure charm, tap anywhere/skip exits |
| 4 | 0.7 s | blend to home framing | HUD action bar returns; nothing was paused except input |

Why it works here: the joke is the tycoon itself — automation literally feeding the crew —
told with the game's own rig, radar and numbers. It is also the template proof: if this scene
is funny at phone size, the system is right; if it needs bespoke assets to land, it isn't (§11).

## 8. Skip, fast-forward, replay, reduced motion

- **Skip:** persistent Skip button (≥48 px, bottom-right, above safe area) + long-press stage
  (600 ms) as secondary. Skip = jump to next `skipTo`/choice/end (§2.5), 300 ms fade (audio `cancel(300)`, §10), never a
  hard cut to gameplay. First viewing skippable too — no exceptions, cosy means trusting the player.
- **Fast-forward:** hold Skip (or `»` toggle in dialogue sheet) = clock ×3, typewriter instant,
  blips muted and beat cues cancelled (no pitch-shifting, §10). Release returns to ×1.
- **Replay:** Settings → "Charter memories" gallery lists seen scenes (seen-flags §12) with
  sector/cast thumbnails (portrait atlas crops); replay uses current sector palette/ship/rigs,
  grants nothing, choices in replay show outcomes as text without applying them.
- **Auto-play** (accessibility setting): dialogue auto-advances (§2.3), choices still manual.
- **Reduced motion:** VOIDENGINE §4.4 rules plus: orbit/dolly become slow fades between static
  framings (or ≤4°/s drift), no shake, no squash overshoot, arch mattes fade, typewriter
  defaults instant, particles glints-only. Scene remains fully legible by dialogue + faces.
- **Battery tier:** scenes still play (they're the reward), at 30 fps with particle caps and
  bloom-off rules from VOIDENGINE §4.4; camera moves unchanged (they're free).

## 9. Performance budget and asset reuse

### 9.1 Budget inside VoidEngine budgets (VOIDENGINE §9: ≤90 draw calls, ≤120k tris, 60 fps)

Worst-case gameplay already accounts ≈85 draw calls (High) — cutscenes must *trade*, not
add, and the trade must hold at **every** tier cap (VOIDENGINE §9.1: High ≤90, Balanced
≤75, Battery ≤55 draw calls; tris ≤120k/90k/60k), not just High. QA check: 3 puppets
(≤8 each) + props on an unculled 85-call scene = >100 calls, so culling is load-bearing,
not garnish. `setStageMode` (§2.1) during vignette/ceremony: field instancing hidden
(−~6), star layers −1, laser/drill FX off during event holds (−~3), distant rigs hidden
beyond the hero cluster (each hidden rig −~6; ceremony dissolves/merges rigs anyway),
particles capped at 60% of tier. Puppet cap by tier: High 3, Balanced 2, Battery 2
(third character becomes DOM portrait + voice-line only). Ceremony full-column canvas
(§3) renders ~1.8× the pixels of the 55% stage: ceremony DPR is capped at the Balanced
cap (1.75) on High, and the §11.2 probe must include the ceremony frame, not only
gameplay. A scene playing lifts Balanced idle 30 fps throttling (it is an animating
state); Battery stays 30 fps. Combined with audio (sound §9: ≤32/24/16 voices, one
convolver, scheduler ≤1 ms per 25 ms tick, audio CPU ≤5% one core): JS frame budget
≤4 ms (VOIDENGINE §9.1) is shared — director track evaluation + scheduler tick together
must stay inside it, measured at the fun gate, and total battery must stay inside the
≤~8%/hour envelope with audio on (sound §13.4); if it overruns, Battery thins audio
layers/IR before graphics tiers move. Payload: cutscene ≤150 KB + audio code ≤25 KB +
0 audio bytes, inside VOIDENGINE §10's 2.5 MB.

| Item | Draw calls | Tris | Notes |
|---|---|---|---|
| Puppet (each, merged by material) | ≤8 | ≤2,500 | max 3 puppets on stage (Founder+Deb+Clerk) |
| Props (cup/bowl/scroll/stamp) | ≤2 each | ≤150 | only during their gesture |
| Greg (already budgeted §5.6) | existing | existing | parameter animation only |
| Arch mattes / radar / dialogue | 0 (DOM) | 0 | CSS/SVG, compositor-cheap |
| Culled during vignette | −6 to −10 | −8k | field + distant rigs + 1 star layer |
| **Net scene total** | **≤90 / ≤75 / ≤55 by tier** | **≤120k / ≤90k / ≤60k by tier** | verified by `eng.probe()` in scene tests at all tiers (§11) |

JS cost: track evaluation + ≤3 puppet hierarchies (~40 nodes) is trivial against the ≤4 ms
JS budget; no per-frame allocation (scratch objects, VOIDENGINE §1.3 rule). Dialogue DOM
updates are text-node writes, throttled to typewriter ticks.

### 9.2 Quality tiers

High/Balanced/Battery inherit VOIDENGINE §4.4 wholesale. Cutscene-specific: Battery disables
steam/note particles (captions carry it), spring chains update at 30 Hz, face atlas unchanged
(it's one texture). Auto-degrade may step tier mid-scene; camera/dialogue state unaffected.

### 9.3 Asset reuse rule (hard)

**No cutscene-only heavy assets.** Puppets, props and Greg are built from the gameplay kit
(primitives, materials, palettes, builders) and must be usable in gameplay staging (idle crew
on rigs, Deb flyby) even if v1 doesn't place them there. Banned: bespoke cinematic meshes,
baked cinematic textures, video, VO files, per-scene geometry. Allowed new: puppet builder,
face atlases (canvas-generated, ≤256²/character), prop mini-builders, radar SVG, scene data.
Total added payload target ≤150 KB compressed (code + atlases) inside VOIDENGINE §10's 2.5 MB.

## 10. Sound hooks (interface only — design in SOUND-DESIGN-SPEC.md)

Director emits cues; it does not synthesise, mix or schedule audio beyond dispatch.

### Unified cue registry (QA-reconciled 20 Dec 2026 — identical in both specs)

One registry, one interface. This table supersedes both draft cue tables (cutscene
`audio.cue/duckMusic/setSceneAmbience` and sound §11 draft names). Nothing has shipped, so
renaming now is free; after ship, ids are frozen. `cue.*` = scene-timed beats owned by the
director; `sfx.*` = immediate gameplay/UI sounds (sound §6) that scenes may also trigger.
Ambience is **not** a cue: it is derived from `audio.setState()` + `audio.setSector()`
(sound §5) — there are no `amb.*` ids. Music ducking is declared per cue, never improvised:
`duck:'dialogue'` = music bed −4 dB, reverb return −6 dB, attack 120 ms, release 600 ms
after the beat/hold ends; `duck:'stinger'` = lead+pulse −5 dB for the cue, bar-quantised
restore (sound §7.3). Captions: one caption system, one setting (see Accessibility note
below the table); caption text lives here, not in scene data.

```ts
audio.playCue(id: CueId, opts?: { at?: AudioTime, gain?: number, pan?: -1|0|1,
    duck?: 'dialogue'|'stinger'|'none' })
  -> { startedAt: AudioTime, durationMs: number, cancel(fadeMs): void, done: Promise<void> }
audio.playSfx(id: SfxId, opts?: { gain?: number, pan?: -1|0|1, rate?: number }): void
audio.now(): AudioTime
audio.setState(state: 'idle'|'expedition'|'event'|'prestige'|'offline'|'sheet'): void
audio.setSector(sector, opts?: { deep?: boolean }): void
audio.onCaption(cb: (text: string) => void): void
```

Clock rule (reconciles director `f(t)` with sound §11.2.1): the director's pausable scene
clock is master for visuals and dialogue holds; cues are scheduled against `audio.now()`
at dispatch. `durationMs` is authoritative for tail audibility (skip/FF fade planning) but
never gates a dialogue hold — holds are player-paced. Skip/FF calls `cancel(300)` on live
cues (300 ms fade both sides); fast-forward mutes blips and cancels beat cues, music duck
persists, no pitch-shifting. Unknown id = dev console warning + no-op, never a crash.
Muted/reduced-audio: cues still run their timers/captions at zero gain, so scene timing is
identical silent or sounding. Blips are rate-capped ≤8/s, priority P2, and silent at
instant text speed.

| Cue id | Fired when | Duck | Caption |
|---|---|---|---|
| `cue.scene.enter` / `cue.scene.exit` | arch matte in / out | dialogue / none | — |
| `cue.intro.first-candle` | intro shot 1, title arch | dialogue | `[a candle is lit]` |
| `cue.event.reveal` | event vignette shot 1 | dialogue | — (event title is on screen) |
| `cue.event.success` / `cue.event.safe` / `cue.event.fail-soft` | outcome beat | stinger | — (result line is on screen) |
| `cue.deb.arrive` / `cue.deb.depart` | Deb ship enters / leaves | dialogue / none | `[Deb arrives, unimpressed]` |
| `cue.deb.teacup-sip` / `cue.deb.teacup-clink` | sip / toast contact outside prestige | dialogue | `[teacup clinks]` |
| `cue.greg.snore` | snore bubble cycle | dialogue | `[Greg snores, contentedly]` |
| `cue.greg.song-start` / `cue.greg.song-end` | Greg song begins/ends (pan follows drift) | stinger | `[Greg sings]` |
| `cue.greg.sing-respond` | sing-to-him success | stinger | `[Greg hums along]` |
| `cue.guild.stamp` | Clerk stamp (prestige shot 1, offline report) | dialogue | `[stamp: approved]` |
| `cue.rig.land` / `cue.rig.bell` | first-rig drop / chapel bell | stinger / dialogue | `[chapel bell, once]` |
| `cue.vignette.thumbs-up` | thumbs-up beat | none | — |
| `cue.vignette.noodle-slurp` | slurp loop peak | dialogue | `[contented slurping]` |
| `cue.prestige.organ-swell` | ceremony shot 1 (Clerk stamp) | dialogue | — |
| `cue.prestige.deb-toast` | ceremony shot 2, cup contact | dialogue | `[teacup clinks]` |
| `cue.prestige.shard-chimes` | ceremony shot 3, petal by petal | stinger | `[shards chime]` |
| `cue.prestige.peal` | ceremony shot 3→4, Charter peal in **new** sector mode; IR crossfades under it | stinger | `[the Charter bell]` |
| `cue.prestige.sector-reveal` | ceremony shot 4, palette/sky bloom | dialogue | — (sector name is title card) |
| `sfx.dialogue.blip.<speaker>` | typewriter, ≤8/s (speaker variants: founder/miner/pilot/engineer/deb/clerk) | none | — |
| `sfx.ui.choice-pick` | choice selected (advance = `sfx.ui.tap`, sound §6.2) | none | — |

Prestige timing (reconciles 28 s tea vs 3.5 s cue sheet): the sound §11.3 t=0–3.5 s sheet
is the **short form** (organ-swell → shard-chimes → peal → deb-toast → idle, compressed).
Full ceremony fires the same ids at shot boundaries (stamp/organ shot 1, deb-toast shot 2,
shard-chimes+peal shot 3, sector-reveal shot 4) — note deb-toast therefore precedes the
peal in full form and follows it in short form; both are authored, neither is a bug.
Default pending Navjot's taste call (§12): full ceremony first prestige, short form after.

Caption/accessibility rule (reconciles both drafts): captions default **off**, auto-on
when muted, reduced-audio, or no-audio fallback; one setting, persisted locally. During a
scene they render in the dialogue arch-sheet; outside scenes as the arch pill (sound §10).
Dialogue lines are always shown and are not captions. Registry captions are exempt from
the ≤1/2 s ambient-caption throttle (they are authored beats, ≤1 per shot by construction);
ambient P0/P1 captions keep the throttle. One `aria-live=polite` region, priority:
choice > dialogue line > caption > credits/haul (throttled 1 s) — never competing regions.

## 11. Production cost, fun gate, acceptance

### 11.1 Cost estimate (builder-days, one builder agent + coordinator review)

| Piece | Cost | Notes |
|---|---|---|
| Director + timeline + validator + state machine | 2–3 d | the system; everything else is data |
| Camera rig (shots, blends, anchors) | 1 d | extends VOIDENGINE §7 |
| Puppet builder + 5 cast + face atlases | 2–3 d | primitive kit reuse; silhouette QA per art §8 |
| Gesture library (18 gestures) | 2 d | keyframe data, reviewed on phone viewport |
| Dialogue sheet + choices + captions + radar | 1–2 d | DOM, extends spec C sheets |
| Greg parameter animation | 0.5 d | existing mesh/FX |
| **System total** | **≈9–12 d** | before any scene content |
| Per sting (first-rig class) | 0.25 d | data + 2 lines |
| Per event vignette (×14) | 0.5 d each | shared template; Deb/Greg 1 d each |
| Intro / prestige ceremony | 1 d each | prestige reuses existing ceremony FX |
| Ambient vignette (noodles class) | 0.5 d each | the cheap charm unit; add post-launch |
| **Content total (v1 set §7)** | **≈9–10 d** | 7 templates + 14 events staged |

Sequencing guardrail (efficiency): build director + puppets + **noodle vignette only**, playtest
on Navjot's phone viewport, *then* fan out to events/ceremonies. The vignette is the fun gate
for the whole system — do not author 14 events before it lands.

### 11.2 Fun-gate criteria (spec D §1 extended; all must pass)

1. **Cadence:** no scene delays first Launch >5 s, first decision >30 s, or any decision
   cadence beyond 30 s of watching; expedition wall-clock stays 45–75 s of *play*.
2. **Skip honesty:** skipping any scene loses nothing (rewards, choices, numbers all intact);
   ≥90% of testers who skip still make the intended choice correctly.
3. **Charm test:** noodle vignette + Deb tea + Greg sing each rated ≥7/10 "cosy/funny" by
   cold viewers at phone size, sound off (captions on) — visuals must carry it.
4. **Repeat tolerance:** 6th viewing short forms ≤3 s (events) / ≤5 s (Greg/Deb); no tester
   calls a repeat "a tax" in a 20-min session.
5. **HUD legibility:** during vignettes, tester can read credits + state (idle/expedition/
   event) within 3 s (art book §8 gate 1) with radar present.
6. **Perf:** `eng.probe()` during worst scene (prestige ceremony full-column, tier-max
   puppets, particles, audio on) within tier draw-call/tri caps (90/75/55; 120k/90k/60k),
   ≥55 fps High / ≥28 fps Battery, no frame >50 ms (VOIDENGINE §12.1); audio voice/CPU
   budgets (sound §9.1) hold simultaneously.
7. **Restore integrity:** after every scene/interrupt/skip path, HUD/stage/camera/input match
   pre-scene snapshot; automated test over all templates × {complete, skip, background, kill}.
8. **Accessibility:** full scene completable screen-reader-only (lines, choices, captions);
   reduced-motion pass shows no shake/orbit/flashing >3/s.

## 12. Conflicts found and open questions

**Conflicts with existing specs (coordinator/Navjot to ratify amendments):**

1. **VOIDENGINE §8/§11 — "chibi 3D characters out of scope", "no skinned characters, facial
   rigs".** Cutscenes require in-scene bodies. Resolution proposed: puppets (§5) are
   transform-hierarchy primitives, not skinned/facial-rigged — amend §8/§11 to allow
   rigging-lite puppets while keeping the ban on skinned/cloth/AAA fidelity. DOM portraits
   remain for dialogue. *This is the one real scope change; costed in §11.1.* Exact
   amendment text for VOIDENGINE §8/§11 (apply on production go-ahead, not before):
   "Chibi puppets (CUTSCENE-SPEC §5) are in scope for cutscene staging: procedural
   transform-hierarchy primitives from the gameplay kit, ≤8 draw calls / ≤2,500 tris each,
   tier-capped count. Skinned meshes, facial rigs, cloth and AAA character fidelity remain
   out of scope; dialogue portraits remain DOM." Companion amendments: §7 authored orbit
   shots + ceremony canvas expansion (CUTSCENE §3–4), §6 prestige FX become shots inside
   the tea ceremony with 3.5 s short form preserved, §9.4 fallback must stage scenes
   (CUTSCENE §3).
2. **VOIDENGINE §7 — "player never orbits", canvas top ~55%.** Authored orbit shots keep the
   no-player-orbit rule; ceremony canvas expansion (§3) amends the fixed 55% layout for
   intro/prestige only. Vignettes/stings keep 55%.
3. **Spec D fun gate vs intro/prestige length.** A naive 30 s intro fails minute-2. Resolved
   by design (§7.1 Launch live at 1.5 s; §7.5 commit-first + skippable), but the gate in
   §11.2 must be run as written, not assumed.
4. **Save schema** (`ARCHITECTURE.md` + `pendingExpedition`): no fields for seen-scenes,
   captions, text speed, auto-play. Reconciled amendment (QA 20 Dec, needs coordinator
   ratification, migration-trivial): save gains `sceneViews: Record<sceneId, number>`
   — counts, not a seen-list, because short-form rules are count-based (events ≥6th
   viewing, Deb/Greg/prestige after 1st); persists across prestige, cleared on hard reset
   (intro replays on a fresh charter; gallery rebuilds). Presentation prefs are **local
   platform settings**, not save fields: captions, text speed, auto-play, ambient-vignette
   opt-in, plus sound §7.5 audio sliders/Cathedral/reduced-audio and quality/battery tier.
   Existing save `settings:{muted,reducedMotion}` stays; `muted` mirrors master mute.
5. **Event loss cap copy:** ARCHITECTURE says ≤15% haul, spec B caps at −10%, BUILD-SPEC
   adopts −10%. Dialogue stakes (§6.1) must print spec B's numbers; flagging so scene copy
   isn't authored against 15%.
6. **Prestige ceremony duration:** VOIDENGINE §6 specs ~3.5 s; §7.5 wraps it in ~28 s of tea.
   Short form preserves the 3.5 s version. Needs Navjot's appetite check — ceremony length
   is a taste call, not a tech one.
7. **Rose-window radar** is new UI (art motif, not in spec C HUD). Cutscene-only in v1 (§6.2)
   to avoid layout re-litigation; permanent-HUD graduation is a separate decision.
8. **2D fallback** (VOIDENGINE §9.4) must stage scenes without puppets/orbit: portrait
   arch-sheets + layer pan/zoom + same dialogue/choices. Scene data is renderer-agnostic by
   design (§2.3 anchors/gestures degrade to portrait expression swaps); builder must test
   one vignette + prestige in `?void2d=1`.
9. **Portraits:** VOIDENGINE §8 specs DOM busts from build-time art plates; §5.3 makes the
   face atlas the dialogue-portrait source so scene face and portrait match. Reconciled:
   atlas cells are the in-scene + dialogue portrait source; art plates remain mood/gallery
   reference. Atlas faces must pass art §8 (signature colour + prop silhouette at 48 px,
   no pure black/white, ≥90% palette pixels).
10. No conflicts with economy, XP, prestige maths, sector palettes, ore colours, or the
   no-ads/no-FOMO tone rules. Negotiator remains reserved; no crew system is added.

**Open questions for Navjot:**

1. Ceremony appetite: full 28 s tea every prestige (short form after first), or tea only on
   first prestige and 4 s FX thereafter?
2. Ambient vignettes (noodles): opt-in setting, on-by-default at idle, or gallery/manual only?
3. Radar: cutscene-only, or should the rose-window radar become permanent HUD?
4. Voice: confirm no VO in v1 (blips + typewriter), or budget VO + lip-sync-lite later?
5. Founder customisation (art book §4 "later"): coat colour/scarf would flow into the puppet
   automatically — pull forward for cutscene identity, or stay later?
6. Gallery name/placement: "Charter memories" in Settings, or a shelf in the Prestige panel?

*End of cutscene spec v1. Amendments: edit this file, note date + reason. Builder never
invents a gesture, cue, camera move or asset that isn't here or in the art book.*
