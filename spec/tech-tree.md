# Voidclaim Tycoon — Spec: Tech Tree (The Rose Window of Research)

Headline system (with deepened skills). Pure tycoon, no roguelike runs:
research is bought inside a run, forks are per-run choices, prestige
re-opens the window with new panes lit. Power-ups are light and hang off
this tree — nodes flagged **⚡ABILITY** unlock an active ability/power-up
slot for the power-ups agent to spec; this spec owns the unlock, gating
and stacking caps, not the ability's moment-to-moment tuning.

Frozen constants honoured: start ₡100, ore prices ₡2/8/30/120/600, Mk1
0.5 Iron/s, rig cost ×1.15^owned, XP `50·lvl^1.6`, +2%/skill level,
prestige at 1M run-lifetime, shards `floor(sqrt(lifetime/10000))` at
+3%/shard, offline 8h @ 50%, event loss cap −15% haul. Economy numbers
from Spec A (BUILD-SPEC resolutions: A claim/skill gates, shards never
spent). Art: ART-BOOK gothic-cute-futuristic, candle-glow, stained glass.

## 1. Design pillars

1. **A window you light, not a spreadsheet you fill.** The tree *is* a
   rose window (§7). Every node bought visibly lights a pane in the
   player's chapel/ship canopy. Progress you can see from the main scene.
2. **Choices, not a checklist.** Run-1 research currency (§2) buys roughly
   one deep branch + one mid branch + splashes — never everything. Tier-3
   forks are mutually exclusive per run and change *how* you play
   (fast vs slow expeditions, online vs offline rigs, Greg vs Guild).
3. **Unlocks over percentages.** At most one plain +% node per branch.
   The rest unlock mechanics: automation, rerolls, new event actors,
   ore-mix shifts, abilities, cosmetics with a job.
4. **No timers, no softlock.** Research is instant on purchase (1.2s
   consecration animation, skippable). No research queue, no waiting
   gate, no way to spend yourself into a dead end: expeditions are free
   and Lumen (§2) is never required to progress claims/ships/rigs.
5. **Active stays king.** Nothing here auto-plays expeditions at full
   rate. Automation is QoL + capped trickles, preserving Spec A's
   ~5.9× active:idle-online prestige ratio (§8).

## 2. Currency: Lumen (✦) + credits

Research costs **Lumen + credits**. Credits alone would let a late-run
player buy the whole tree in one shopping trip; Lumen alone would feel
like a second XP bar. Together: credits make research compete with
rigs/ships (opportunity cost), Lumen paces depth and forces branch choice.

**Earning Lumen (run-scoped, resets on prestige, §6):**

| Source | ✦ | Notes |
|---|---|---|
| Expedition completed (haul > 0) | +1 | Flat, any claim. No tap farming (max ~60/hr by duration) |
| First expedition ever (tutorial) | +3 bonus | Guarantees first node is visible early |
| Skill level-up (any of 4) | +3 | Ties tree to deepened skills; idle trickle XP counts |
| Claim unlocked | +8 | Claim 2 lands ~2.5m active → second node choice |
| First time seeing each event type | +2 | 14 events (Spec B) = up to +28/run; rewards variety |
| Rig-count milestones 5 / 10 / 20 / 30 | +5 each | Idle players' Lumen spine |
| Chapel trickle: ≥3 rigs owned | +1 / 15 min online | Offline at 50%, same 8h cap (max +16 per absence) |

Estimated run-1 totals: **active ≈165✦** (~58 expeditions, ~17 skill
levels, 2 claims, ~14 first-events, rig milestones), **idle-online
≈120✦** (fewer expeditions/events, more trickle), idle-offline ≈100✦
over a much longer wall-clock. Full tree costs 650✦ (§3) — completion
is a multi-prestige project, by design.

**Tier costs (uniform across branches, readable at a glance):**

| Tier | ✦ Lumen | ₡ Credits | Gate (plus previous tier in branch) |
|---|---|---|---|
| T1 | 5 | 250 | First rig bought (protects tutorial purchase) |
| T2 | 12 | 2,500 | Claim 2 unlocked |
| T3 fork | 22 | 12,000 | Branch skill ≥5 (or rig count, Acolytes) |
| T4 | 36 | 60,000 | Branch skill ≥6 **or** Claim 3 unlocked |
| T5 capstone | 55 | 200,000 | Branch skill ≥8 **or** prestige ≥1 |
| Combo (§5) | 10 | 8,000 | T2 owned in both named branches |

One full branch = 130✦ + ₡274,750. A typical run-1 build — one branch to
T4 (75✦/₡74,750), a second to T3 (39✦/₡14,750), T1+T2 splashes in a
third (17✦/₡2,750), one combo (10✦/₡8,000) — totals **141✦ / ₡100,250**,
inside the active budget with a little left over; idle builds go one
tier shallower. Capstones are mostly a run-2 chase (skill 8 + ₡200k),
which is intended: prestige should reopen the window, not finish it.

**Respec:** first respec per run free, then 10✦. Refunds 100% Lumen,
0% credits. Forks can be re-chosen on respec. This makes experimentation
safe (cosy) while keeping the fork choice meaningful day-to-day.

## 3. The five branches

Branch skill = the skill that gates T3–T5 and that the branch feeds.
Effects are multiplicative with Spec A upgrades unless stated; total
tech yield bonus is hard-capped at **+60% per loop** (expedition / rig)
so tech + skills + power-ups can't stack into a runaway (§9).

### 3.1 Chapel Rigs — amber `#FFB347`, Engineering — *the idle heart*

| Node | Effect |
|---|---|
| T1 **Candlelit Servos** | Rig yield +15%. Rig chapel windows glow brighter; glow intensity = fleet size (readable idle progress from main scene) |
| T2 **Buttress Bracing** | Cross-loop: each rig grants +3% expedition yield ("survey"), survey cap 50% → 75% (Spec A base +2%/rig). Idle investment visibly feeds active play |
| T3A **Choir of Drills** ⚡ABILITY | Rigs pulse in sync: every 60s a visible light-wave rolls across the fleet, +20% rig yield for 20s (≈+7% avg). **Ability: Ring the Chapel Bell** — tap during the wave to extend it +10s, 5-min cooldown. Rewards checking in |
| T3B **Vigil Lamps** | Offline cap +2h (hard ceiling 12h total, §9) and return report gains a "morning offering": +10% of offline haul, shown as a separate line. The leave-it-alone path |
| T4 **Reliquary Core** | Ore-mix shift: Mk2/Mk3 rigs mine 10% of their yield as the *next* ore tier up (Nickel rigs trickle Titanium, etc.). Idle fleet starts touching rare ores — never Voidcrystal |
| T5 **Grand Rose Engine** ⚡ABILITY | Rig yield +35%. **Ability: Grand Consecration** — once per return-from-offline (or 4h online), instantly collect 2 hours of rig yield with a full rose-window light show. The chapel becomes the claim's landmark |

Fork read: *Choir* = active check-in idle; *Vigil* = true set-and-forget.

### 3.2 Pilgrim Ships — holo-cyan `#6FE7E0`, Piloting — *the active loop*

| Node | Effect |
|---|---|
| T1 **Pilgrim Thrusters** | Expedition duration −10%. Engine trail gains brass filigree curls |
| T2 **Stained Canopy** | Event success +5pp (shown %, per Spec B check rule). Pre-launch card now shows the *type* of the first event (whale/rival/hazard icon) — information as an upgrade |
| T3A **Comet Wake** ⚡ABILITY | Speed-tap drilling also charges a wake meter. **Ability: Wake Dash** — spend full meter to skip the flight phase of the next expedition (−~20s) or auto-succeed one Piloting check. Fast-hands playstyle |
| T3B **Slow Pilgrimage** | Deliberate trade: duration +15%, haul +30%, **+1 event per expedition** (3–4 decisions). For players who love the event cards more than the clock. Roughly rate-neutral, decision-rich |
| T4 **Debris Ballet** | Rich-vein chance +8pp; one free event re-roll per expedition (keep better outcome). Ship weaves visibly between asteroids |
| T5 **Voidrunner's Psalm** ⚡ABILITY | Expedition yield +30%; rare Voidcrystal flecks can appear on Claim 4 (tease only, Rift still prestige-gated). **Ability: Psalm of Arrival** — next expedition's haul cannot roll below 125% of average, 30-min cooldown. A saved "big one" button |

Fork read: *Comet* = speed; *Pilgrimage* = story. Both viable, opposite feel.

### 3.3 Acolyte Automation — bone/brass, gated by rig count — *QoL with faces*

Gates: T3 = 10 rigs, T4 = 20 rigs, T5 = 30 rigs (instead of skill).
Acolyte bots (ART-BOOK cast) physically appear on rigs and bob ("pray")
while mining; every node adds visible acolytes.

| Node | Effect |
|---|---|
| T1 **Novice Acolytes** | Rig yield +10%. Auto-collect on return with a proper itemised report (who mined what, one acolyte always claims the best rock) |
| T2 **Ledger Imps** | **Auto-buy toggle**: acolytes buy the cheapest rig whenever credits exceed a player-set reserve floor. Bulk-buy ×10 button. Pure QoL, no discount (economy-safe) |
| T3A **Tireless Acolytes** | Rig yield +25% **while app is open** (acolyte prayer speed doubles on screen). Online-idle path; does not touch offline rate |
| T3B **Night Office** | While offline, acolytes may buy up to 3 rigs total (respecting reserve floor) and Lumen trickle runs at full rate instead of 50%. Offline-compounding, hard-capped |
| T4 **Acolyte Expedition** | Every 12 min a tiny acolyte ship returns a mini-haul = 25% of current claim's average haul, capped ₡650. At Claim 3 that's ~₡54/min vs a Mk3's ₡1,800/min — a delight, not a strategy. Never Voidcrystal |
| T5 **Abbot of the Void** ⚡ABILITY | Rig yield +30%; auto-buy extends to repeatable upgrades. **Ability interface: Abbot's Discretion** — auto-trigger one equipped power-up when its condition is met (power-ups agent owns conditions). The fleet runs itself; you run expeditions |

Fork read: *Tireless* = keep the app open on the desk; *Night Office* =
close it and trust the imps.

### 3.4 Voidglass — holo-violet `#B18CFF`, Mining — *rare ore, XP, power*

Stained-glass tech: lenses, lattices and panes that bend voidlight.

| Node | Effect |
|---|---|
| T1 **Rose Lens** | Rare-ore share of haul +5pp (mix shift toward the claim's best ore). Rich veins ping on the radar rose-window before you drill |
| T2 **Leadlight Lattice** | All skill XP +20% (absorbs Spec A's Crew Training, §9). XP bars become petal rings that fill pane by pane |
| T3A **Prism Drill** ⚡ABILITY | Speed-tap bonus cap +25% → +40% (absorbs Drill Overclock); tap sparks go prismatic. **Ability: Prism Overcharge** — 10s of double tap yield, 3-min cooldown, screen-edge stained-glass flare |
| T3B **Cathedral Resonance** | Event gains +25%, event losses halved (still inside frozen −15% cap). Drill hum harmonises with the Platinum Choir event for a guaranteed bonus line |
| T4 **Voidglass Panes** | Voidcrystal sells +15%; rich-vein trigger pays +100% haul instead of +50%. Your ship canopy gains a violet pane per claim unlocked |
| T5 **The Ninth Window** ⚡ABILITY | **Unlocks power-up slot 2** (slot 1 from skills/power-ups spec) and 10% of expeditions gain a bonus "stained-glass nebula" event with an extra choice. The capstone the power-up system hangs off |

Fork read: *Prism* = hands; *Resonance* = events. Both feed Mining.

### 3.5 Greg & Guild Diplomacy — rose `#FF8FB3`, Negotiation — *people (and whale)*

| Node | Effect |
|---|---|
| T1 **Tea with Deb** | Deb event rewards +25%; unlocks Deb contract cards (interface: light power-up/quest hooks owned by power-ups/skills agents). Deb's plum ship starts appearing parked near your claim |
| T2 **Guild Stamp, But Bigger** | Sale prices +8%. The guild clerk stamps your hauls with visible ceremony; stamp size grows with Negotiation level |
| T3A **Greg's Lullaby** ⚡ABILITY | Greg the space whale visits every ~8 expeditions (guaranteed, not just event luck). **Ability: Choose Greg's Blessing** — pick one: +25% haul / +40 XP to lowest skill / +3✦ Lumen. A real recurring decision with a sleepy face |
| T3B **Velvet Ledger** | Tip jar: 15% chance a buyer pays +20% on a haul; event credit rewards +25%. Guild-favourite economics, no whale required |
| T4 **Customs Fast-Lane** | BEEP-3 the customs drone becomes an ally: event loss cap −15% → −10% for you, safe-option gains doubled. BEEP-3 gets a tiny brass badge |
| T5 **Charter of the Sleepy Whale** ⚡ABILITY | Sale prices +15%. **Ability: Deb Co-op Expedition** — every 20 expeditions, Deb flies with you: haul ×2, she keeps 25% (net +50%), full two-ship spectacle. Greg wears the chapel harness (ART-BOOK plate 3) permanently |

Fork read: *Greg* = scheduled blessings + Lumen; *Ledger* = passive margin.

## 4. What a build looks like (run 1, active)

- **Expedition gremlin:** Pilgrim Ships T4 (Comet Wake) + Voidglass T3
  (Prism Drill) + Diplomacy T1. Fast, tap-heavy, Wake Dash + Overcharge
  chaining. Rig fleet is a survey bonus with candles.
- **Chapel keeper:** Chapel Rigs T4 (Choir) + Acolytes T3 (Tireless) +
  Voidglass T2. Fleet pulses, acolytes pray, expeditions are for Lumen
  and events. Still plays actively — Bell taps and check-ins.
- **Whale friend:** Diplomacy T4 (Greg) + Ships T3 (Slow Pilgrimage) +
  Chapel T2. Long story-rich expeditions, blessings every ~8 trips,
  Deb co-op on the horizon. Slowest credits/min, richest decisions/min.
- **True idle:** Chapel T3 (Vigil) + Acolytes T3 (Night Office) +
  Diplomacy T2. Built over days of check-ins; §8 shows it stays ~5–6×
  behind active to prestige, which is the frozen intent.

## 5. Combo panes (cross-branch synergies)

Small nodes on the seams between adjacent petals; reward splashing
instead of pure tunnelling. Cost 10✦ + ₡8,000, requires T2 in both.

| Combo | Branches | Effect |
|---|---|---|
| **Candlelight Refraction** | Chapel + Voidglass | Rig yield +10% and expeditions gain +5% per 10 rigs (cap +15%). The fleet literally lights the drill |
| **Pilgrim's Ledger** | Ships + Diplomacy | Event success +5pp; Deb/Greg events grant +1✦ extra. Charm as research funding |
| **Abbot's Choir** | Acolytes + Chapel | Choir of Drills wave (if owned) also grants +1✦, max 1/hr; if Vigil owned instead, morning offering +5pp. Works with either fork |

## 6. Prestige interaction

- **Resets:** all branch/combo nodes, fork choices, unspent Lumen.
  Refund: **30% of Lumen spent this run** returns as starting Lumen
  (rounded down) — run 2 opens with ~40✦ and an immediate T1+T2 choice
  instead of an empty window. Credits/rigs/claims/ships reset per frozen
  rules; skills kept, so T3 skill gates are already open in run 2 and
  the tree's centre of gravity shifts to T4/T5 capstones.
- **Forks re-choose free each run.** Trying Slow Pilgrimage after a
  Comet Wake run is the prestige loop's variety engine.
- **Shards are never spent** (Spec B, adopted). Instead the **Charter
  Ring** — the outermost ring of the rose window — auto-lights at
  lifetime-shard thresholds, displaying Spec B's perks in-tree:
  10✦-shards: start ₡500 · 25: start with 1 free Mk1 rig **and 15✦
  Lumen** (small addition, flagged §9) · 50: event success +5pp ·
  100: Claim 2 pre-unlocked · 200: offline cap 12h · 400: "Charter
  Legend" title + golden ship trim. Meta-progression you can *see*
  filling the window's rim across prestiges.
- Sector cycle (Ice Belt / Crystal Drift / Derelict Graveyard) recolours
  the window's glass; node effects unchanged (flavour only, frozen-safe).

## 7. Visual layout — the rose window (phone-first)

- **Geometry:** centre oculus = company crest (Greg's sleepy eye at
  prestige ≥1). Five petals at 72° intervals, one per branch, branch
  colour + icon at the petal base. Tiers are concentric rings T1→T5
  outward; T3 fork splits the petal into two panes (left/right) that
  rejoin at T4. Combo panes sit on petal seams at T2.5 radius. Charter
  Ring is the dashed outer rim. Whole window fits portrait width at
  default zoom — the tree reads as one glowing object, not a graph.
- **Interaction:** pinch zoom 1×–2.5×, drag pan (clamped), double-tap a
  petal to focus/zoom that branch, double-tap empty glass to fit.
  Tap node → bottom sheet (arch-shaped, ART-BOOK) with lore name, effect
  in plain numbers, cost ✦/₡, gate status ("Mining 5 — you're at 4"),
  and a big **Consecrate** button (≥48px) when affordable. No purchase
  from the tiny node directly — prevents fat-finger spends.
- **Node states (never colour-alone):** owned = lit stained glass +
  candle glow + filled icon; available = brass rim pulse + cost badge;
  affordable-now = small candle dot; locked = cold grey-violet
  silhouette + gate icon (skill/claim/rig); fork-blocked = hatched pane
  + "other path this run — respec to change"; capstone = larger pane
  with tracery crown. Lumen balance pinned top-right with +✦ toast
  animations flying to it on earn.
- **Readability:** node icons are silhouettes readable at 36px (bell,
  wake, acolyte hood, prism, whale). Text lives in the bottom sheet,
  never on the wheel. **List view toggle** (accessibility + small
  screens): same nodes as branch-grouped cards, identical states.
  Reduced-motion setting kills pulse/wave animations, keeps state icons.
- **In-scene echo:** owned T1 nodes change the main scene (rig glow,
  ship trail, acolytes, canopy pane, Deb parked nearby) so research is
  visible without opening the panel. Action bar gains a **Research**
  button (Launch / Rigs / Research / Skills / Prestige) with a candle
  dot when a node is newly affordable — dot only, no badge counts, no FOMO.

## 8. Economy check (re-simulation)

Method: reduced-form model calibrated to Spec A's sim — income rate
`r(L)=500·(1+L/3000)^0.8` ₡/min over run-lifetime L reproduces A's
active prestige (66.0m; 100k at 31m vs A's 34m, ~9% fast early, noted)
and idle-online prestige at A's 5.86× ratio (386.8m vs 387m). Tech
policy: purchases at lifetime ₡2k/10k/40k/150k/450k totalling ₡95k
credits (the §2 typical build), yield multiplier ramping 1.00→1.42
active / →1.48 idle (rig-weighted branches pay idle slightly more),
purchase opportunity cost charged at 60% of cost÷rate (diverted
reinvestment). Lumen assumed non-binding at those thresholds for active
(§2 budget 165✦ vs 141✦ build); idle Lumen (~120✦) delays the last
purchase, so idle result is a best case.

| Profile | 100k lifetime | Prestige (1M) | vs Spec A |
|---|---|---|---|
| Active, no tech (A baseline) | ~34m | 66m | — |
| Active + tech (gross, on top of A upgrades) | ~33m | **~59m** | −11% |
| Idle-online, no tech (A baseline) | 284m | 387m | — |
| Idle-online + tech (gross) | ~265m | **~334m** | −14% |
| Active:idle prestige ratio with tech | | **5.7×** (was 5.9×) | preserved |

- **Recommended integration (§9): retire Spec A's one-time upgrades into
  tree nodes** (Prism Drill = Drill Overclock, Leadlight = Crew
  Training, etc.). A's sim already bought those, so net shift is only
  **prestige ≈62–66m active** — the tree replaces a shopping list with
  choices at roughly equal power. Keeping both lists double-stacks and
  lands ~59m; acceptable but flattens late-run decisions.
- **Dead zones:** first node affordable at first rig + Claim 2
  (~2.5m active; 7✦ earned vs 5✦ cost, ₡250 vs Claim-2 income).
  Subsequent purchases land ~every 8–15m active, interleaved with
  rig/ship/claim buys — longest early gap stays A's 1.8m. No >3m dead
  zone introduced; research adds decisions, never waits.
- **No softlock:** Lumen gates nothing outside the tree; worst case a
  player ignores research entirely and plays Spec A's game unchanged.
  Respec refunds Lumen 100%. Acolyte auto-buy respects a reserve floor
  and can be toggled off; Night Office caps at 3 rigs/absence.
- **Sensitivity:** ±20% on tech yield bonus moves active prestige
  ~56–61m gross; doubling credit costs moves it to ~63m. Ordering and
  ratio are stable. If power-ups add >+10% average yield, raise T4/T5
  credit costs ×1.5 rather than nerfing node effects (keeps fun, taxes
  the stack).

## 9. Interfaces & conflicts flagged

**To skills agent:** branch gates use branch skill ≥5/6/8; Leadlight
Lattice +20% XP must stack-cap with any skill-milestone XP perks
(suggest total XP bonus cap +50%). Greg's Blessing can grant XP to the
lowest skill — needs a `grantXP(skill, amount)` hook. Skill milestones
that duplicate tree nodes (Engineering offline cap / free rig, Negotiation
tip jar / guild favourite, Piloting re-roll) should move to *one* owner:
recommend tree owns automation/offline/tip/re-roll; milestones keep
stat/QoL perks. Hard ceilings regardless of owner: offline cap 12h,
offline rate stays frozen 50% (Vigil/Night Office extend cap and Lumen
only, never rate), event loss floor −10%.

**To power-ups agent (light system, hangs off this tree):** ⚡ABILITY
nodes are the unlock points — Ring the Chapel Bell (Chapel T3A), Wake
Dash (Ships T3A), Psalm of Arrival (Ships T5), Prism Overcharge
(Voidglass T3A), Greg's Blessing (Diplomacy T3A), Deb Co-op (Diplomacy
T5), Grand Consecration (Chapel T5), Abbot's Discretion auto-trigger
(Acolytes T5), power-up slot 2 (Voidglass T5). Contract: tree emits
`unlocks: [ability_id]` flags; abilities have cooldowns (suggested in
§3), cannot grant Lumen except Greg's Blessing (+3✦, choice-gated), and
their yield contribution counts toward the +60%-per-loop tech cap.

**Conflicts / decisions for coordinator:**
1. Spec A one-time upgrades overlap tree nodes (Drill Overclock, Crew
   Training, Automation Suites, Cargo/Scanner lines). Recommend retiring
   the one-time list into the tree; repeatable lines (Spare Parts etc.)
   stay as the credit sink. Sim §8 assumes this for the net numbers.
2. Spec B Engineering/Negotiation/Piloting milestones duplicate four
   nodes (see above) — single-owner ruling needed before build.
3. Charter Ring adds +15✦ starting Lumen at 25 lifetime shards to Spec
   B's threshold list; shards still never spent. Flagging as an addition.
4. Frozen "~8× active:idle" remains unmet late-game per Spec A §8
   (5.7–5.9× profile ratio); this tree deliberately does not widen it —
   automation is capped trickle/QoL, no auto-expeditions. Closing to 8×
   still needs the expedition-base change A flagged, not tech.
5. Voidcrystal effects pre-Rift (Reliquary Core excludes it; Psalm/
   Voidglass flecks on Claim 4 only) keep Claim 5 prestige-gated as frozen.

**Save schema addition:** `tech:{lumen, lumenEarnedRun, owned:[nodeIds],
forks:{branch:'A'|'B'}, respecsUsed}` — Charter Ring derived from
lifetime shards, not stored. Server validates prerequisites + fork
exclusivity, clamps lumen ≥0 (clamp, never wipe, per BUILD-SPEC).

## 10. Build order (when production is green-lit)

1. Lumen earning + balance/toasts; T1/T2 nodes all branches (data-driven
   node table: id, branch, tier, cost, gate, effect flags).
2. Rose-window panel (fit/zoom/pan, bottom sheet, list view, states).
3. T3 forks + respec; combo panes.
4. T4/T5 + ⚡ABILITY hooks (abilities themselves per power-ups spec).
5. Charter Ring + prestige refund; in-scene echoes; fun-gate playtest
   against §8 timings (first node ≤3m, fork choice by ~20m active).
