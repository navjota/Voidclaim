# Voidclaim Tycoon — Frozen Architecture v1 (2026-12-20)
Coordinator-frozen before parallel spec. Spec agents must not change these constants; flag conflicts instead.

## Core loop
Active expeditions (decision every ~30s, rare ore + fast XP, 5-10x idle rate) + automated rigs (idle common ore, offline capped 8h, return report). Skills grow by doing. Endless prestige.
First 2 minutes: tap Launch Expedition -> animated flight/mining -> event choice -> haul sold -> buy first rig -> second expedition unlocks richer claim. Fun before systems.

## Currencies / resources
- Credits (₡) main. Ores: Iron, Nickel, Titanium, Platinum, Voidcrystal (rare, expedition/event/prestige-gated).
- Ore auto-sells on haul return at fixed prices (no inventory micromanagement v1): Iron 2, Nickel 8, Titanium 30, Platinum 120, Voidcrystal 600 credits/unit.
- Charter Shards: prestige currency.

## Constants (frozen)
- Start: 100 credits, 1 Scout Ship, 0 rigs, skills lvl1.
- Expedition duration active: 45-75s with 2-3 event decisions; can speed-tap drill for +yield (clicker element, diminishing).
- Idle rig base: 0.5 Iron/s per Mk1 rig; offline cap 8h at 50% rate; online idle 100%.
- Active yield target: ~8x idle credits/min at equal tier.
- Cost growth: rigs/upgrades x1.15 per owned; tier unlock costs x8-12 previous.
- Skill XP curve: xpToNext = 50 * level^1.6. Skills: Mining, Piloting, Engineering, Negotiation. Each level +2% relevant yield/speed/price; milestones every 5 lvls unlock claims/perks.
- Prestige: available at 1,000,000 lifetime credits this run; shards = floor(sqrt(lifetime/10000)); each shard +3% all yield permanent; keep skills, reset credits/rigs/claims; unlock new sector flavour (Ice Belt, Crystal Drift, Derelict Graveyard cycle).
- No fail state / bankruptcy. Events never take >15% of haul. Cosy default.

## Claims (tiers)
1 Dust Belt (Iron) -> 2 Nickel Shoals -> 3 Titanium Reach -> 4 Platinum Deep -> 5 Voidcrystal Rift (prestige 1+). Unlock by credits + skill gate.

## Save schema (server, versioned)
{version:1, credits, lifetimeCredits, runLifetime, shards, prestiges, sector, skills:{mining:{lvl,xp},piloting,engineering,negotiation}, rigs:{mk1,mk2,mk3}, shipTier, claimsUnlocked:[], upgrades:{}, stats:{expeditions,events,playSeconds}, lastSeenEpochMs, settings:{muted,reducedMotion}}
Autosave on every mutating action + 15s heartbeat. Offline computed server-side from lastSeen, capped.

## Graphics engine (honest scope)
Custom 2D canvas engine module `VoidEngine`: parallax starfield (3 layers), procedural asteroids (seeded polygon + crater shading), gradient planet/nebula backdrop, particle system (drill sparks, engine trail, ore glints), glow/bloom via shadowBlur+additive composite sparingly, smooth easing/tween, screen shake (small), day-cycle hue shift per sector. 60fps target, DPR-aware, reduced-motion + battery saver (30fps cap option). This is polished 2D, NOT Switch 2 AAA 3D — no 3D models, ray tracing, or native GPU pipeline in a Muse space.

## UI
Phone-first portrait, one-thumb: canvas scene top 55%, action bar bottom (Launch / Rigs / Skills / Prestige), big tap targets >=48px, safe areas. Panels overlay, close back to scene. No long scrolling dashboard in main view.

## Spaces
- Game: Voidclaim Tycoon, slug voidclaim-tycoon, fullstack (save actions get_state/save_state/reset).
- Docs: Game Dev Room, slug game-dev-room, fullstack, actions get_doc/add_log/update_status.
- Studio heartbeat at milestones if actions available.

## Amendment 2026-12-20 — art + engine + portability
Art direction: ART-BOOK.md (gothic-cute-futuristic + light lore) supersedes prior look. Graphics: VOIDENGINE-SPEC.md (WebGL2/Three.js, PBR, custom GLSL, §14 Release Portability) supersedes the 2D canvas scope above; 2D renderer retained as fallback only. Planning finalized; production awaits Navjot's go-ahead.
