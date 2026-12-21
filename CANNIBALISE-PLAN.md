# Cannibalisation Plan — Voidclaim Tycoon Improved Version

Prepared 21 Dec 2026. Preparation only — nothing here has been built.
Scope: the GitHub project only (`game/` in this repo). The live Muse space is not touched.
Companion docs: `FUN-REVIEW-2026-12-21.md` (what to add for fun), `UI-GAMEY-SPEC.md` (how the UI gets gamey).

## The one-sentence version

The improved version is not a rewrite: the game's brain (logic, data, engine, audio) is
already cleanly modular and gets kept verbatim — the cannibalisation is almost entirely
surgery on one file, the 2,901-line `App.tsx`, plus adopting the standalone save backend
that already exists and works.

## Inventory (what exists, `game/client/src` + `game/server/src`)

| File | Lines | Nature |
|---|---|---|
| `App.tsx` | 2,901 | Monolith: one ~1,840-line `App` component (state, game loop, save pipeline, engine/audio wiring) + ~920 lines of sheet/panel components below it |
| `game/logic.ts` | 577 | Pure functions: `derive`, `resolveHaul`, `grantXp`, `doPrestige`, `sanitizeState`, prestige/tech maths |
| `game/data.ts` | 361 | Types (`GameState`, defs) + content tables (claims, rigs, ships, upgrades) |
| `game/content.ts` | 219 | Narrative/content data |
| `game/engine.ts` | 907 | Three.js scene behind a clean `createEngine(canvas) → EngineApi` interface |
| `game/audio.ts` | 510 | Procedural WebAudio behind `createAudio() → AudioApi` |
| `game/fallback2d.ts` | 337 | 2D fallback renderer (WebGL-failure path) |
| `api.ts` | 20 | Typed RPC client — the single seam between client and save backend |
| `server/actions.ts` + `schema.ts` | 485 + 46 | Muse-hosted save backend (SQLite/drizzle) |
| `theme.css` | 136 | Theme tokens |

## Keep verbatim (do not rewrite, do not "improve")

- **`game/logic.ts`, `game/data.ts`, `game/content.ts`** — pure, deterministic, and the
  source of every balance number the PM/FRR reviews already validated. Any fun-review
  change lands as *data* edits or new pure functions beside these, never as edits
  tangled into the UI.
- **`game/engine.ts` and `game/audio.ts`** — both already sit behind narrow factory
  interfaces (`EngineApi`, `AudioApi`) that `App.tsx` consumes via refs. The gamey-UI
  work hooks into these interfaces (new engine calls for shake/particles, new audio
  cues) rather than reaching inside them.
- **`game/fallback2d.ts`** — the accessibility/perf safety net; keep as-is.
- **The save-state shape and `sanitizeState`** — existing player saves (Muse space and
  standalone) must load in the improved version. State shape changes are additive-only.
- **The "How to play" card text** — verbatim per PM-REVIEW-V1 §3.3. Do not paraphrase
  during the split; move it, don't edit it.
- **`server/` + `drizzle/`** — keep in the repo for the Muse-hosted variant; the
  improved version treats the server as one of two backends behind `api.ts`.

## Refactor (the actual cannibalisation)

### 1. Split `App.tsx` along its existing seams (mechanical, no behaviour change)

The file already separates into visible blocks; the split follows them:

- `App.tsx` → thin shell: state ownership, game loop, phase machine, sheet routing.
- `sheets/` → `RigsSheet`, `SkillsSheet`, `TechSheet`, `PrestigeSheet`, `SettingsSheet`,
  `HelpSheet` (already standalone components at lines ~2111–2901; they lift out as-is).
- `components/` → `EventCard`, `Row`, `BuyBtn`, `HomeLoadoutStrip`, toasts/floaters.
- `hooks/useSavePipeline.ts` → the save machinery (dirty flag, seq/generation guards,
  retry, damage/recovery states — currently ~15 refs inside `App`). This is the
  highest-risk extraction; it moves as one intact block, not piecemeal.
- `hooks/useEngineSync.ts` → engine/audio lifecycle and scene-state sync.
- Vignette and How-to-Play content → `game/content.ts` (data with the data).

### 2. Adopt the standalone `api.ts` as the canonical client backend

A working localStorage backend with identical call signatures already exists in
`~/workspace/voidclaim-standalone/` (built 21 Dec 2026, verified: fresh save created,
persists across reload, corrupt-save recovery ported). Pull that implementation into
the repo as the client's default backend; keep the Muse RPC client as the alternate
implementation of the same `api.ts` seam. This kills the current duplication where
save validation lives in both `server/actions.ts` and the standalone port — one
validation implementation, two storage layers.

### 3. Build the gamey UI on the new seams

Only after steps 1–2: the UI-GAMEY-SPEC items attach to the extracted components
(buttons, counters, floaters) and the `EngineApi`/`AudioApi` interfaces instead of
being welded into a monolith — which is exactly how the historical 5 Hz rebuild
cascade happened. Re-render discipline from that incident is a hard constraint:
juice runs on rAF/CSS/engine-side animation, not on React state churn.

## Target architecture (Nav's direction: OOP where it fits, efficiency first)

The improved version organises around encapsulated systems behind the interfaces that
mostly already exist. This is formalising the codebase's natural seams, not a rewrite
in a new paradigm.

### Systems (encapsulated, one owner each)

| System | Owns | Interface | Status in v16 |
|---|---|---|---|
| `Engine` | Three.js scene, render loop, particles, shake | `createEngine(canvas) → EngineApi` | Exists — keep, extend via new API calls only |
| `Audio` | Procedural WebAudio graph, cues, reverb | `createAudio() → AudioApi` | Exists — keep |
| `Economy` | Balance maths, haul resolution, prestige | `logic.ts` pure functions (`derive`, `resolveHaul`, `doPrestige`) | Exists as functions — wrap, don't rewrite; purity is the feature (testable, deterministic) |
| `Save` | Persistence, ordering gate, validation, recovery | `api.ts` seam (two backends) | Exists — canonicalised in refactor step 2 |
| `GameSession` | Phase machine, expedition lifecycle, timers | New thin class extracted from `App` | Currently ~1,840 lines of hooks inside `App` — this is the one genuinely new encapsulation |
| UI components | Sheets, panels, HUD widgets | React components over the systems above | Extracted in refactor step 1 |

Rule: systems never reach into each other's internals. UI talks to `GameSession`;
`GameSession` calls `Economy` functions and `Save`; `Engine`/`Audio` receive commands
through their APIs. React state is a *projection* of session state for rendering, never
the source of truth for game logic.

### Inheritance where there's a real shared contract

- **Gamey UI elements** — `Interactable` base: shared lifecycle (mount → animate-in →
  interact → dispose) and shared juice hooks (press-scale, hit-flash, particle burst,
  sound cue). `TactileButton`, `AnimatedCounter`, `FloaterText`, `Panel` (sheets)
  inherit the lifecycle and override only their render + specific effect. This is a real
  contract: every gamey element genuinely needs all four lifecycle stages and the same
  effect slots. (Full treatment in `UI-GAMEY-SPEC.md`.)
- **Effects** — an `Effect` base (pooled particle burst, screen shake, flash) with an
  effect registry: new effects register a class + a data row, the engine pool runs them
  without core-loop changes.

### Composition where inheritance would be forced

- **Economy stays functional.** `logic.ts` pure functions composed into pipelines beat a
  class hierarchy: no shared mutable state to encapsulate, and determinism is what makes
  balance testable. Forcing `EconomySystem extends System` would be pattern bingo.
- **Content is data, not subclasses.** Claims, ships, rigs, upgrades, tech nodes are
  already plain data tables in `data.ts`/`content.ts`. New content = new rows (+ an
  effect/function reference where behaviour differs), never `class GoldClaim extends Claim`.
- **Save backends** — two storage implementations behind one interface is strategy
  composition, not inheritance; they share validation by importing the same module.

### Optimisation requirements (tied to VOIDENGINE-SPEC budgets: 60fps, ≤90 draw calls)

- **Object pooling** for particles and floaters: fixed-size pools owned by `Engine` /
  the effect system, zero allocation in the frame loop.
- **No per-frame React state.** Animation and juice run engine-side (rAF inside
  `Engine`), CSS transforms, or direct DOM refs. React re-renders happen on game-state
  changes only. The historical 5 Hz rebuild cascade is the cautionary tale: any design
  that routes a timer through `setState` at frame or near-frame rates is rejected at
  spec review.
- **Derived state is memoised once** (`derive()` already runs in a `useMemo` on state
  change — keep that discipline; never call `derive` inside render children).
- **Bundle discipline:** the game ships as a static bundle (Pages variant is 1.4 MB
  total today). New dependencies need a stated size cost; Three.js stays the only heavy
  dependency; no UI framework additions.

### Future-proofing

New content plugs in without touching core loops, three ways, in order of preference:
(1) **data rows** in `data.ts`/`content.ts` (claims, ships, events, tech nodes);
(2) **registered classes** in the effect/interactable registries (new juice, new panel
types); (3) **new pure functions** in `logic.ts` referenced from data. A change that
requires editing `GameSession`'s loop or `Engine`'s render loop is treated as an
architecture smell and called out in review before it lands.

## Techniques (Nav-approved, folded in)

### ECS for runtime entities — complements the classes, replaces one

Entity-Component-System applies **inside `Engine`**, where the workload suits it:
rigs on the claim, the ship, asteroids, particles and effects are many, homogeneous,
and updated every frame. Entities are bare IDs; components are pure data
(`Transform`, `Sprite`, `Particle`, `Lifetime`); systems (`RenderSystem`,
`ParticleSystem`, `ShakeSystem`) do the work over flat component arrays.

- **ECS replaces** the `Effect` class hierarchy floated in the target architecture:
  hundreds of short-lived particles should never be objects with lifecycles — pooled
  component arrays are faster and simpler. (The UI spec scopes the concrete design.)
- **ECS complements** the `Interactable` hierarchy: UI elements are few, heterogeneous
  and lifecycle-rich (mount/animate/interact/dispose), so classes win there; ECS would
  be ceremony. Likewise **Economy stays functions over data tables** — a handful of
  unique rules, not thousands of entities.
- **Hard rule:** ECS is a runtime view only. `GameState` stays plain serialisable
  data; the engine builds its entity world *from* state and never the reverse. Saves
  never contain entity IDs.

### State machines — formalise what already exists informally

- **Expeditions:** `App.tsx` already has `type Phase = "idle" | "flight" | "mine" |
  "event" | "report"` with hand-coded transitions (and a save-resume path that
  reconstructs phase from a marker). In `GameSession` this becomes an explicit
  transition table: named states, allowed transitions, entry/exit actions; illegal
  transitions are logged no-ops. The resume path becomes "re-enter at the marked
  state" — a first-class transition, not a special case.
- **Encounters (Greg, Deb):** a nested machine inside the `event` state —
  `approach → offer → accept/refuse → outcome → depart` — so new encounter types are
  new transition tables + content rows, not new branching code.
- **UI screen flow:** specified in `UI-GAMEY-SPEC.md` (which sheet opens from where,
  what interrupts what).

### Save schema versioning with migrations — non-negotiable

Saves already carry `version: 2` (`data.ts`), but today `sanitizeState` simply stamps
v2 after clamping — there is no upgrade path, only a reset-to-shape. Formalise:

- A **migration registry**: `migrations[n]` upgrades a v(n) save to v(n+1); on load,
  migrations run stepwise (v1→v2→v3…) *before* sanitising. Sanitise/clamp remains the
  corruption fallback for unreadable saves, never the upgrade path for valid old ones.
- Every future `GameState` shape change **must** ship with: a version bump, a migration,
  and a fixture test loading a real save from the previous version. No exceptions —
  this is what makes every other item in this plan safe to ship.
- The migration module is shared by both save backends (part of refactor step 2), so a
  save upgraded on one backend loads identically on the other.

### Woven in where they fit

- **Event bus / pub-sub for feedback:** `GameSession` and Economy publish typed events
  (`haulResolved`, `levelUp`, `prestige`, `purchase`, `techLit`); `Audio` and the juice
  layer subscribe. Neither knows the other exists — this replaces the `sfx()` calls
  currently scattered through `App.tsx`, and new juice becomes "subscribe and react".
- **Command pattern for player actions:** every player action is a command object
  (`LaunchExpedition`, `BuyUpgrade`, `LightTechNode`, `Prestige`) validated and applied
  in one place. Buys: one validation path, a replayable action log for QA bug reports,
  and a natural fit with the save pipeline's sequence gate.
- **Idle-tick optimisation:** structure-of-arrays for entity/component storage, and
  **dirty-flag incremental derived stats** — `derive()` inputs are bucketed
  (upgrades/tech/perks/ship/claim); a bucket is only recomputed when its inputs change,
  instead of a full derive on every state touch.
- **Fixed timestep** in the engine: simulation advances in fixed steps via an
  accumulator, rendering interpolates — deterministic behaviour across refresh rates,
  and the offline-earnings maths stays consistent with the online tick.
- **Draw-call headroom:** instancing (`THREE.InstancedMesh`) for rigs, asteroids and
  starfields, and a texture atlas for sprites/icons — this is what keeps the ≤90
  draw-call budget intact as content (more rigs, more claims) grows.
- **Feature flags:** per-build and per-save flags (in `GameSettings`) so new systems —
  ECS effects, new panels, rebalanced mechanics — ship dark and enable deliberately.
  Every item above lands behind a flag first.

## Drop

- **Muse-space packaging files in the build path** (`game/space.json`, `game/AGENTS.md`,
  `game/.xmds-icon`) — archive them under `game/hosted/` for reference; the improved
  version builds as a standalone web app (the Pages variant is the distribution proof).
- **The duplicated save-validation port** in the standalone tree, once step 2 lands
  (superseded by the single canonical implementation).
- **Nothing else.** No system in v16 is dead weight; even `fallback2d.ts` earns its keep.

## Order of operations

1. Mechanical `App.tsx` split (step 1) — behaviour-identical, verified by loading a
   v16 save and replaying the early game against the pre-split build. Includes the
   prerequisite the UI spec (§D.1) calls out: the 200 ms main tick in `App.tsx` still
   deep-clones the whole save and calls `setGame` 5×/second — the old rebuild cascade
   was made cheaper, never removed. Splitting that tick (game-logic mutation off the
   React render path) lands with the `GameSession` extraction, before any gamey UI.
2. `api.ts` backend adoption (step 2) + the shared save-migration registry — verify
   save round-trip, corrupt-save recovery, and a v1-fixture upgrade on both backends.
3. Fun-review items that are pure data/logic (they can land any time after step 1,
   in parallel with step 2).
4. Gamey-UI spec items (step 3), cheapest-and-juiciest first, each checked against the
   VOIDENGINE-SPEC budgets (60fps, ≤90 draw calls) on a 390×844 viewport.
5. Stage as the new version in the repo; the GitHub Pages variant is the test channel.
   The live Muse space is only updated if Nav separately asks — it is out of scope here.

## Risks

- **Save pipeline subtlety** — the seq/generation ordering gate (SX-06) and
  clamp-don't-wipe validation (SX-07) are load-bearing and easy to break in a refactor.
  Mitigation: extract intact, test with damaged/legacy saves before and after.
- **Re-render regression** — the 5 Hz cascade was this codebase's one perf disaster;
  any new animated UI must prove it doesn't reintroduce state-driven rebuilds.
- **Verbatim-text drift** — How-to-Play and vignette text moving files invites accidental
  edits; diff the strings before/after the split.
- **Two-backend drift** — if the Muse RPC backend and localStorage backend diverge in
  validation behaviour, saves stop being portable between them. One shared validation
  module is the fix, and it's step 2's whole point.
- **Scope creep** — this plan deliberately excludes building anything. Each build step
  above is a separate, separately-approved job.
