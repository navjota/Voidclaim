# Voidclaim Tycoon — Skills, Tech Tree & Power-Ups Spec

**Status:** Planning/spec amendment, 20 Dec 2026. No production yet — awaiting Navjot's go-ahead.
**Navjot's direction:** "Add skills, power ups or tech tree to the game. make it really fun and cool", clarified: **"Skills deepened and tech tree"** are the headline depth; power-ups lighter/supporting, tied to skill/tech unlocks. Pure tycoon confirmed — no roguelike run structure.

Full detail in: `spec/skills-expansion.md` (314 lines), `spec/tech-tree.md` (338 lines), `spec/power-ups.md` (303 lines). This file is the synthesis + coordinator reconciliation rulings. Where this file and a slice disagree, this file wins.

---

## Design pillar — Simple & easy to pick up (Navjot, 20 Dec 2026)

Navjot's direction, binding across skills/tech/power-ups: **keep it simple and easy to pick up.**

- **Plain language:** every perk/node/ability explains itself in one short sentence a first-time player understands. Lore names stay, but the effect line is plain ("Rigs earn double for 60 seconds"), never jargon-first.
- **No overwhelming trees:** the rose-window tech tree reveals gradually — only lit/next panes prominent, far tiers dimmed/teased, one recommended next node highlighted ("Light this next?"). Never dump 30 nodes on a new player.
- **Staged unlocks:** session 1 = one skill choice + first tech node + Candleflare. Forks, Callings, capstones, loadout slots arrive one at a time, each introduced by a short in-world beat (Deb/Greg/Guild Clerk), never a wall of tutorials.
- **Cosy default:** recommended/default choices are always safe and good; respecs cheap/free at prestige; no trap builds; ignoring a system never softlocks (Spec A game underneath).
- **First-session clarity:** within 2 minutes the player knows: tap expedition → earn → light a pane / pick a perk → numbers go up. Depth is discoverable, not required.
- **Gradual depth:** complexity budget per prestige — run 1 simple, later sectors layer forks/Callings/meta. If a system can't be explained in one sentence, simplify it before production.
- **Simple ≠ boring (Navjot, 20 Dec 2026):** simple surface, exciting depth. Juicy unlocks (petal-bloom, pane-lighting, candle flare-ups), cool power moments (Greg tow, Deb auction, Choir Surge harmony), surprising synergies to discover (Slow Pilgrimage + Daredevil Scarf, Chapelwright idle crits), characterful names, frequent small celebrations (level-ups, node lights, Greg visits) — a celebration beat at least every few minutes of active play.
- **Fun gate tests both:** clarity (new player explains the loop back in 2 minutes, no confusion stalls) AND excitement (first power moment lands session 1, unlock cadence feels generous, at least one "ooh" synergy discoverable pre-prestige). Fail either = fix before expansion.

---

## 1. Skills deepened (headline)

- **Levels 1–50 power** (+2%/lvl), **51–99 Mastery Stars** (cosmetic gold petals + titles only — see ruling R4). Title ladders per skill: Pebble-Tapper → One With the Rock → The Mountain's Confessor; Negotiation ends at "The Clerk Stamps For *You*".
- **Choose-one perk pairs at 5/10/15/20/25**, capstone at 30, Grand Mastery pairs 35–50. Respec ₡250×lvl², free at prestige ceremony — directions, not traps.
- **⚡ Active abilities unlock at lvl 10**, upgrade at 20, transform at capstone 30: Mining **Crack the Rose** (guaranteed rich vein), Piloting **Greg's Wake** (−25% duration; Greg tows you at capstone), Engineering **Acolyte Chorus** (rigs ×2), Negotiation **Tea & Tariffs** (capstone auction: Deb bids against the Guild). Charges refill 1/20 expeditions or 2h — never bought, never shard-costed.
- **No sub-skills** (rejected as bloat). Instead 6 **Callings** (one per skill pair, both ≥12, one active): Void Shepherd, Chapelwright, Seam Broker, Star Courier, Tea Diplomat, Guild Steward — passive + a new event option each.
- **XP:** active base 40/30/20/25 + events, claim multiplier ×1–3.2; idle trickle capped (17 XP/min vs ~130 active = 6–8×, preserving 5–6× economy ratio). Anti-grind caps, Mentorship catch-up (+50% lowest skill), Inspiration rested pool, sector affinity (+25% themed skill XP). Prestige keeps everything skill-related.
- **Coolest perks:** Daredevil Scarf (Piloting 10B: checks ≤50% pay double, >80% pay −25%), Seam Splitter (every 5th expedition guaranteed rich vein), Auction Fever vs Charter Insurance (variance vs cosy). Capstones: One With the Rock, Void Courier, Chief Grease Wizard (acolyte bots gain lace collars), Guild Favourite.
- **UI:** 2×2 rose-window rings, 10 petals = milestones 5–50, choice cards after haul report, petal-bloom level-up juice, reduced-motion safe.

## 2. Tech tree (headline)

**The tree is a rose window you light pane by pane** — 5 petal branches, tier rings outward, T3 forks split the petal, prestige re-opens the window with new glass.

- **Currency: Lumen (✦) + credits.** Lumen from expeditions (+1), skill level-ups (+3), claim unlocks (+8), first-time events (+2), rig milestones, chapel trickle. ~165✦/run active vs 650✦ full tree → run 1 forces a real build choice (one deep branch + one mid + splashes). Instant purchase, no timers, first respec free.
- **Branches** (T1–T5, T3 mutually exclusive fork, 30 nodes + 3 cross-branch combos):
  - **Chapel Rigs** (Engineering, idle) — Choir of Drills vs Vigil Lamps
  - **Pilgrim Ships** (Piloting, active) — Comet Wake (speed) vs **Slow Pilgrimage** (+15% duration, +30% haul, +1 event — decision-rich anti-speed build)
  - **Acolyte Automation** — Tireless Acolytes vs Night Office (offline auto-buy, capped); bots visibly pray on rigs
  - **Voidglass** (Mining) — Prism Drill vs Cathedral Resonance; capstone = power-up slot 2
  - **Greg & Guild Diplomacy** (Negotiation) — Greg's Lullaby vs Velvet Ledger
- **Coolest nodes:** Greg's Blessing ⚡ (choose +haul/XP/Lumen from a sleepy whale), Deb Co-op Expedition ⚡ (two-ship haul ×2, she keeps 25%), Grand Rose Engine ⚡, The Ninth Window, Acolyte Expedition.
- **Prestige:** nodes/forks reset, 30% Lumen refunded; shards never spent — shard thresholds become the auto-lighting **Charter Ring** on the window's rim.
- **Phone-first:** radial rose-window, pinch/pan, node states readable at a glance, flat list fallback.

## 3. Power-ups (light supporting layer)

6 abilities, 4 consumables, **no energy meter, no power-up currency, no separate progression** — cooldowns only, every unlock hooked to a skill milestone or tech node.

1. **Candleflare** +15% haul units (90s CD) — tech T1 Candlelit Drillhead, session one
2. **Greg's Blessing** 10% of haul upgrades one ore tier (180s) — Piloting 5
3. **Deb-Proof Contract** next event auto-succeeds, Deb stamps it and leaves tea (150s) — Negotiation 10
4. **Choir Surge** +60% haul accrual 12s (120s) — Mining 10
5. **Acolyte Overtime** rigs +100% 60s online-only (600s) — Engineering 10
6. **Void Psalm** Voidcrystal +50%, next event gain doubled (240s) — prestige/shard threshold or late tech

Consumables: Wax-Sealed Drill Bit, jarred Greg Snore Bubble, Deb's Borrowed Map, Choir Candle. Bought/dropped, priced as % of best-claim haul, 1 per expedition, cap 3.
All yield feeds **one additive pool hard-capped +25%/expedition** (typical +10–15%). VFX candle-glow/stained glass, wet Cathedral-Bus reverb cues, ≤1.5s stings, never pauses expedition clock.

## 4. Balance check (QA reconciliation)

- Tech tree sim calibrated to Spec A (66m active / 387m idle-online prestige): gross active ~59m, idle ~334m, **ratio 5.7×** (was 5.9×) — preserved in 5–6× band. Retiring Spec A one-time upgrades into tree nodes nets prestige ≈62–66m.
- Power-ups: active:idle 5.0×→~5.6–5.9× early, inside band; Acolyte Overtime bounded +10% avg rig yield online-only.
- First tech node ~2.5m, first skill choice session 1, **no dead zone >3m, no softlock** (ignoring research = playing Spec A's game).
- Frozen ~8× active:idle aspiration still unmet late (5.7–5.9×) — deliberately not widened; no auto-expeditions.

## 5. Coordinator rulings (conflicts resolved)

- **R1 Skill XP pacing:** adopt skills agent's claim-scaled XP (Spec B shape) over Spec A flat rates — otherwise run 1 ends Mining ~8 and most milestones never seen pre-prestige. Lvl-5 choice session 1, lvl-10 + active around first prestige.
- **R2 Piloting per-level:** −1%/lvl duration (cap −25%) + small success bonus (Spec A), NOT frozen +2% speed which breaks pacing by lvl 30.
- **R3 Engineering cost-growth:** keep frozen constant; use in-table fallback perk, do not soften ×1.15→×1.14.
- **R4 Mastery 51–99:** cosmetic only (titles/gold petals), no +0.5% power — respects cap-at-50 intent, zero economy risk.
- **R5 Shards unspent:** tech uses Lumen+credits; shards stay passive +3% and Charter Ring thresholds. Respec pricing unchanged.
- **R6 Spec A one-time upgrades retire into tech nodes** (single owner: tech tree). Crew Training +50% XP repriced/capped within +75% total XP ceiling; tech/power-up XP bonuses stay small.
- **R7 Duplicate milestones single-owner:** offline cap (hard ceiling 8h, rate frozen 50%, per ARCHITECTURE.md), tip jar, re-roll owned by tech tree; Spec B duplicates removed. Piloting 20 re-roll and Deb-Proof Contract never both apply to one check.
- **R8 Ability unlock ownership:** skill lvl-10 actives (Crack the Rose etc.) are the headline actives; power-up six are supporting buttons. Where names overlap (Greg's Blessing skill vs tech), tech node owns unlock, power-up spec owns effect/cooldown. Loadout: slot 1 base, slot 2 Voidglass capstone/The Ninth Window, slot 3 "Second Choir Loft" tech. Stacking cap +25% pool (30% absolute max late tech).
- **R9 No crafting/inventory:** consumables bought/dropped only (ore auto-sells, frozen). If future materials system arrives, attach there.
- **R10 Save schema:** extend with perks map, calling, inspiration, active charges, tech nodes/forks, Lumen, loadout — versioned migration per Release Portability.

## 6. Next decision for Navjot

Production go-ahead remains the gate. Taste calls: (a) Slow Pilgrimage-style anti-speed builds — love or skip? (b) Lumen as research currency name/feel? (c) Callings — 6 is right or trim? Nothing built until go-ahead.
