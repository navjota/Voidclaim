# Voidclaim Tycoon — Skills Expansion (headline system)

**Status:** spec only, no production. Navjot: *"Add skills, power ups or tech tree…
make it really fun and cool"*; clarified skills + tech tree are the headline,
power-ups light and tied to skill milestones. Pure tycoon, no roguelike runs.
**Honours:** frozen curve `xpToNext = 50·lvl^1.6`, +2%/level, skills kept on
prestige, claim gates Mining 2/5/7/10 (BUILD-SPEC), shards never spent,
Engineering frozen-safe defaults (+2h offline cap, every 10th rig free).
**Replaces:** spec B §3 flat milestone list with choose-one perk pairs.
Art/lore per ART-BOOK: chapel rigs, candle-glow, rose windows, Deb, Greg.

## 1. Design pillars

1. **Grow by doing, visibly.** Every expedition, event, rig purchase and sale
   feeds a named skill; the haul report shows `+XP` per skill, every time.
2. **A choice every 5 levels, never a dead level.** Between choices each level
   still pays +2% and lights a petal (§8), and the panel always shows the
   *next* choice with both options previewed — anticipation is the hook.
3. **Builds, not ladders.** Choose-one pairs + one active Calling (§5) make
   two players at Mining 20 genuinely different: vein-hunter vs tap-driller.
4. **Cosy trade-offs.** Downsides are opportunity costs and small, legible
   taxes (−5% duration, −10% rig output), never punishment or loss of progress.
   Respec is always available (§2.3) — a choice is a direction, not a trap.
5. **Skills are the spine.** Tech tree hangs off skill levels (§7.2),
   power-ups are unlocked by skill milestones (§7.1). If a system doesn't
   touch a skill, it doesn't ship.

## 2. Level range, curve, respec

### 2.1 Range and pacing

- **Power levels 1–50.** Per-level effect = `(lvl−1) × 2%` in the skill's
  domain (§3), so lvl 30 = +58%, lvl 50 = +98% before perks.
- **51–99 Mastery Stars:** XP keeps counting on the same curve; each level
  past 50 grants +0.5% domain effect, a gold petal pip, and title flair only.
  ⚑ Needs coordinator sign-off: frozen text says +2% *every* level; spec B
  already capped display at 50 with flavour past 30, so this follows B's
  intent. If strict-frozen wins, 51+ is cosmetic-only — no other change.
- Cumulative XP: lvl 5 = 951 · 10 = 6,686 · 15 = 20,099 · 20 = 43,439 ·
  30 = 127,481 · 50 = 489,710.
- Expected pace (XP rates §6, ~65 expeditions to first prestige per spec A
  sim): **end of run 1 ≈ Mining 9–10, Piloting 7–8, Engineering 6–7,
  Negotiation 7–8** — i.e. the lvl-5 choice lands in the first session, the
  lvl-10 choice + active ability (§7.1) lands around first prestige, lvl 15
  early run 2, capstone (30) is a multi-prestige goal, 50 is endgame.
  ⚑ This fixes a real gap: under spec A's flat XP, run 1 ends at Mining 8
  and most of spec B's milestones are never seen before prestige.

### 2.2 Titles (shown on ship nameplate + skill panel)

Per skill at 1/5/10/15/20/25/30/40/50. Mining: Pebble-Tapper → Rock Listener
→ Vein Reader → Deep Delver → Rift-Touched → Motherlode Friend → **One With
the Rock** → Saint of Seams → The Mountain's Confessor. Piloting: Drift Novice
→ Scarf Cadet → Wake Rider → Eddy Dancer → Flare Surfer → Greg-Approved →
**Void Courier** → Keeper of Shortcuts → The Belt's Postman. Engineering:
Grease Acolyte → Candle-Tender → Chapelwright's Hand → Servo Whisperer →
Acolyte Shepherd → Chief of Small Machines → **Chief Grease Wizard** →
Architect of Acolytes → The Intern's Boss. Negotiation: Ledger Pupil → Tea
Pourer → Map Trader → Guild Regular → Deb's Worthy Rival → Tip-Magnet →
**Guild Favourite** → Voice of the Charter → The Clerk Stamps For *You*.

### 2.3 Perk choices and respec

- At lvls **5, 10, 15, 20, 25**: choose 1 of 2 perks (tables §3). At **30**:
  capstone (auto-granted, transforms your active ability). At **35/40/45/50**:
  Grand Mastery — choose 1 of 2 smaller nodes (§3, one line each).
- Unchosen option is never lost forever: **respec** any single choice in the
  skill panel for ₡`250 × lvl²` (lvl-25 choice = ₡156,250, ~one Rift haul),
  **free during the prestige ceremony** and free once per skill before lvl 15
  ("the Guild forgives beginners"). Respec never costs shards (never spent).
- Choices are per-skill independent; no global point pool to hoard or regret.

## 3. The four skills, deepened

Per-level domain (frozen +2%, spec A reading): **Mining** = expedition yield ·
**Piloting** = expedition duration −1%/lvl (cap −25%) + event success
+0.3pp/lvl (cap +10pp) ⚑ (see §9) · **Engineering** = rig output ·
**Negotiation** = sale price. Perk % are *additive points within their bucket*
(§7.3 stacking), so perks never compound out of control.

### 3.1 Mining ⛏ spire-drill, rust `#E07B2A` — "names every rock"

| Lvl | Choose A | Choose B |
|---|---|---|
| 5 | **Deep Bite** — rich-vein chance 5% (+50% haul units); speed-tap cap −5pp. *Fewer, fatter rocks.* | **Wide Bite** — speed-tap yield cap +25%→+40%, tap XP doubled; rich veins −2pp. *Many hands, loud drill.* |
| 10 | **Vein Reader** — rich veins also roll +1 ore tier on 25% of units. ⚡ unlocks active (below) | **Seam Splitter** — every 5th expedition guaranteed rich vein; other expeditions −3% yield. *Patience, then violence (to rock).* |
| 15 | **Candlelit Prospector** — first expedition after 1h+ away: +40% yield ("fresh eyes"). | **Night-Shift Delver** — expeditions 3+ in a row without returning to panel: +4% yield each, cap +16%. *Streak miner.* |
| 20 | **Voidcrystal Affinity** — Voidcrystal units +25%, other ores −5%. *Do not lick.* | **Honest Rock Doctrine** — Iron/Nickel/Titanium units +15%, Voidcrystal −10%. *Rent is paid in bulk.* |
| 25 | **Greg's Favourite Seam** — Greg events ×2 weight; singing success = guaranteed rich vein next expedition. | **Deb-Proof Claims** — Deb race losses refund half the haul loss as XP; race wins +15% haul. *She respects the grind.* |
| 30 | **CAPSTONE: One With the Rock** — rich-vein chance +10pp, haul +10%, drill beam gains rose-window tracery; active ability transforms (§7.1). | |
| 35–50 | Grand Mastery pairs: +6% yield / +3pp rich vein · tap cap +10pp / event Mining checks +8pp · claim XP +15% / haul variance floor +10% · +8% yield / Voidcrystal +15%. | |

### 3.2 Piloting 🧣 scarf + star, holo-cyan `#6FE7E0` — "naps through solar flares"

| Lvl | Choose A | Choose B |
|---|---|---|
| 5 | **Shortcuts Through the Chapel** — duration −10%; haul −3% (you arrive before the good rocks wake). | **Scenic Route** — duration +10%; event rewards +20%, event XP +25%. *The long way is the content.* |
| 10 | **Steady Hands** — all event checks +5pp. ⚡ unlocks active | **Daredevil Scarf** — checks at ≤50% success pay double reward; checks >80% pay −25%. *Bored by certainty.* |
| 15 | **Wake Rider** — after any Greg event, next 3 expeditions −15% duration. | **Eddy Surfer** — gravity/flare events auto-succeed at safe-option value + their XP, no choice needed. |
| 20 | **Free Re-roll** — 1 event re-roll per expedition, keep better outcome; re-rolled event grants no XP. | **Committed** — no re-rolls ever; event success +8pp, fail XP = full XP. *The void respects conviction.* |
| 25 | **Engine Choir** — speed-tapping also charges engines: next expedition −15% duration (stacks once). | **Silent Running** — first event each expedition is always a safe/gain event (no loss outcomes). |
| 30 | **CAPSTONE: Void Courier** — duration −15%, success +5pp, scarf leaves a candle-glow comet trail; active transforms. | |
| 35–50 | Grand Mastery pairs: duration −5% / success +4pp · event XP +20% / event rewards +10% · re-roll +1 / fail-loss halved · duration −8% / Greg & Deb events ×1.5 weight. | |

### 3.3 Engineering ⚙ gear-rose, sage `#8FBF7A` — "talks to rigs like parishioners"

| Lvl | Choose A | Choose B |
|---|---|---|
| 5 | **Well-Oiled Acolytes** — rig output +10%; expedition yield −2% (you're always fixing something). | **Field Mechanic** — expedition yield +8% (ship tuned by hand); rig output −5%. |
| 10 | **Rest-Day Rites** — offline cap 8h→10h (frozen-safe default). ⚡ unlocks active | **Double Shifts** — online rig output +15%; offline rate 50%→40%. *Present-tense engineer.* |
| 15 | **Every Tenth Acolyte** — every 10th rig of each tier free (frozen-safe default). | **Bespoke Chapels** — rig cost growth ×1.15→×1.14 ⚑ (spec B flagged; needs amendment) *or* fallback: rigs +8%, ship upgrades −10% cost. |
| 20 | **Deeper Seams** — rigs mine one ore tier higher in their mix (still never Voidcrystal). | **Survey Network** — rig survey bonus cap +50%→+80% expedition yield (spec A cross-loop tie). |
| 25 | **The Long Sabbath** — offline cap →12h, offline XP trickle at 75% rate. | **Chapel Bells** — returning from 4h+ offline grants a free active-ability charge + 30 min rig output +25%. |
| 30 | **CAPSTONE: Chief Grease Wizard** — rigs +15%, acolyte bots gain tiny lace collars, rig windows pulse in sequence like a choir; active transforms. | |
| 35–50 | Grand Mastery pairs: rigs +8% / offline cap +2h · rig cost −8% / ship cost −8% · trickle XP +25% / survey cap +15pp · rigs +10% / expedition +6%. | |

### 3.4 Negotiation 🍵 teacup + ledger, rose `#FF8FB3` — "every sale is a tea party"

| Lvl | Choose A | Choose B |
|---|---|---|
| 5 | **Guild Manners** — sale price +5%; event credit rewards −10% (too polite to haggle trouble). | **Belt Haggling** — event credit rewards +25%; sale price −2%. |
| 10 | **Tip Jar** — 15% chance buyer pays +20% on a haul (shown as a little heart over the ledger). ⚡ unlocks active | **Standing Orders** — hauls under ₡1,000 sell at +15% (small charters' discount, reversed). *Early-game rocket, late-game flavour.* |
| 15 | **Deb's Tea Circle** — Deb events ×2 weight; tea (safe) option also grants +10% price next haul. | **Clerk's Favourite** — claim unlock costs −15%; prestige ceremony grants +1 free respec token. |
| 20 | **Rift Buyer Network** — Voidcrystal sells +20%, Platinum +5%. | **Bulk Contracts** — Iron/Nickel/Titanium sell +12%; Voidcrystal −5%. *Pairs with Honest Rock Doctrine.* |
| 25 | **Auction Fever** — tip chance 15%→25%, tip +20%→+30%; non-tip hauls −3%. *Variance build.* | **Charter Insurance** — event haul losses halved (cap −10%→−5%); tip chance −5pp. *Cosy build.* |
| 30 | **CAPSTONE: Guild Favourite** — all prices +10%, the Clerk stamps your hauls with a gold rose; active transforms. | |
| 35–50 | Grand Mastery pairs: price +6% / event rewards +15% · tip +5pp / loss cap −2pp · claim costs −10% / rig costs −5% · price +8% / Deb & Clerk events ×1.5 weight. | |

## 4. Sub-skills: rejected, Callings instead

**No new XP bars.** Eight sub-skills would split XP four ways thinner, create
dead bars (nobody grinds "Tea Pouring"), and multiply UI. Instead:

**Callings** — cross-skill specialisations, the build identity layer.
Unlock when *both* named skills ≥12; **one active at a time**; switch free at
prestige, else ₡50,000 (a re-chartering fee, stamped by the Clerk). Six
Callings = six skill pairs, each one passive + one event option unlock:

| Calling | Pair | Passive | New event option |
|---|---|---|---|
| **Void Shepherd** | Mining+Piloting | Rich veins −10% duration penalty-free: rich-vein expeditions also −15% duration | Greg: "Ask where the good rocks are" (auto rich vein, no check) |
| **Chapelwright** | Mining+Engineering | Rigs gain Mining's rich-vein chance at half rate (idle crits, candle flare) | Wobbly Drill: "Consecrate it" (+30% H, Eng check −4 DC) |
| **Seam Broker** | Mining+Negotiation | Rich-vein hauls sell +15% | Glinting Rock: "Sell the coordinates" (flat ₡, no drill) |
| **Star Courier** | Piloting+Engineering | Duration reductions also +0.5% yield per 1% saved, cap +10% | Solar Flare: "Bottle the flare" (power-up charge, §7.1) |
| **Tea Diplomat** | Piloting+Negotiation | Safe event options pay +50% and grant full XP | Deb: "Propose a joint claim" (both +25% H, Deb lore) |
| **Guild Steward** | Engineering+Negotiation | Offline earnings +15%, offline report includes a Clerk compliment | Customs Drone: "Pre-stamped forms" (auto rebate) |

Justification: Callings reuse existing levels (zero new grind), reward
balanced levelling (anti one-skill tunnel), and give the tech tree/power-ups
a clean "build" hook. Cut list, deliberately: crew members, skill trees per
skill, attribute points, skill decay — all bloat for a phone tycoon.

## 5. Synergies between skills

Small, capped, legible — shown in panel as "Working together" lines:

- **Survey (Piloting → Mining):** rich-vein chance +1pp per 10 Piloting lvls, cap +3pp.
- **Maintenance (Engineering → Mining):** rig XP trickle to Mining +10% per 10 Eng lvls, cap +30%.
- **Reputation (Negotiation → all):** event XP +1% per Negotiation lvl, cap +25%.
- **Steady Ship (Engineering → Piloting):** event fail haul-loss −0.2pp per Eng lvl, cap −4pp (floor −3%).
- **Assisted checks:** an event check may use a paired skill at −5 effective
  levels if it's higher (e.g. Mining check, Engineering 20 → roll as Mining
  max(own, 15)); button shows which skill is rolling. Stops one weak skill
  walling off events, rewards breadth. Success formula unchanged (spec B).
- **Sector affinity (prestige flavour with teeth):** Ice Belt +25% Piloting
  XP, Crystal Drift +25% Mining, Derelict Graveyard +25% Engineering, Home
  Belt +25% Negotiation. Rotating sectors naturally rebalances builds.

## 6. XP sources, rates, anti-grind, prestige

### 6.1 Active XP (per expedition, before claim multiplier)

| Source | Mining | Piloting | Engineering | Negotiation |
|---|---|---|---|---|
| Expedition base (drill/flight/upkeep/auto-sale) | 40 | 30 | 20 | 25 |
| Events (2–3, checked skill; success `12+4×tier`, fail half, safe flat 8) | ~15 avg spread across checked skills ||||
| Speed-tap (1 XP / 10 taps, cap 10/expedition) | 0–10 | — | — | — |
| Rig purchase | — | — | `10 + 2×rigs owned` | — |
| Claim unlock (one-off) | `100×tier` | `50×tier` | `50×tier` | `50×tier` |

**Claim XP multiplier:** ×1 / 1.4 / 1.9 / 2.5 / 3.2 for claims 1–5 (softer
than spec B's ×6, which would trivialise lvl 30 in the Rift). Highest claim
is always the best XP/min — no reason to farm the Dust Belt, ever.

### 6.2 Idle XP (rig trickle, per rig online)

Mining 0.4/min · Engineering 0.5/min · Piloting 0.15/min (autopilot survey
logs) · Negotiation 0.2/min (standing orders). **Caps/min:** 6 / 6 / 2 / 3.
Offline: 50% rate, same 8h cap as earnings (Engineering perks extend cap,
never rate — frozen-safe). At cap, idle ≈ 17 XP/min total vs active ≈ 130
XP/min total: **active ≈ 6–8× idle XP**, preserving spec A's simulated
5–6× overall economy ratio — skills never make idling the optimal play, and
idle-only players still reach every claim gate (Mining 2 after expedition 1;
trickle alone reaches Mining 5 in ~4h at cap).

### 6.3 Anti-grind & catch-up

- **Mentorship:** your lowest skill gains +50% XP until within 3 levels of
  your highest ("the crew teaches each other"). Kills dead-skill syndrome.
- **Inspiration (rested):** offline 1h+ banks Inspiration at 10 XP/h, cap 80;
  consumed as double XP on any skill. A welcome-back gift, not FOMO — it
  never expires and accrues only while away, so it can't be farmed online.
- **No repeat-farming:** tap XP capped/expedition; re-rolled events grant no
  XP; event XP scales with claim tier, so low-claim event farming is strictly
  worse. No daily quests, no streaks, no decay — absence is never punished.
- **XP multiplier ceiling:** all sources combined (Crew Training upgrade
  +50% in spec A, tech tree, power-ups) cap at **+75% total** (§7.3).

### 6.4 Prestige: keeps / resets

**Keeps:** all skill levels + XP progress, perk choices, unlocked Callings,
Mastery Stars, titles. **Free at ceremony:** respec any/all choices, switch
Calling. **Resets:** nothing skill-related — credits/rigs/claims/ships reset
as frozen, and sector affinity (§5) rotates which skill levels fastest.
Prestige is when you *re-aim* your build, not when you lose it.

## 7. Interfaces for coordinator (power-ups + tech tree agents)

### 7.1 ⚡ Active abilities — unlocked by skill milestones (power-ups agent owns tuning)

One active per skill, unlocked at **lvl 10** (the ⚡ rows in §3), upgraded at
**20**, transformed by the **30 capstone**. Light system: charges, not mana.

| Skill | Active (lvl 10) | Lvl 20 upgrade | Capstone transform (30) |
|---|---|---|---|
| Mining | **Crack the Rose** — next expedition guaranteed rich vein | +1 charge stored | Rich vein also +1 ore tier on all units |
| Piloting | **Greg's Wake** — next 3 expeditions −25% duration | Also +10pp event success | Greg visibly tows you; 5 expeditions |
| Engineering | **Acolyte Chorus** — rigs ×2 output 10 min | 20 min, works offline at 50% | Rigs also trickle Voidcrystal-free "choir ore" = +25% value |
| Negotiation | **Tea & Tariffs** — next haul sells +30% | Next 3 hauls +20% | Auction: next haul +50%, Deb bids against the Guild, Clerk stamps |

- **Charges:** 1 charge per active, refills 1 per 20 expeditions *or* 2h
  (whichever first) — active play refills faster, idle never locked out.
  Chapel Bells (Eng 25B) and Star Courier grant bonus charges; cap 2 stored
  (3 with tech). ⚑ Power-ups agent: confirm charge economy vs any consumable
  power-ups so actives stay the headline and consumables stay light.
- Actives are **skill identity, not currency**: never bought, never sold,
  never shard-costed. UI: four arch buttons under the canvas, greyed with
  "Mining 10" until unlocked — visible goals from minute one.

### 7.2 Tech tree interface (tech agent owns nodes)

- Tech nodes **gate on skill levels** (suggested tiers: any skill 5 / two
  skills 10 / one skill 15+Calling / one skill 25 / capstone 30), so the
  tree reads as "what your skills let you build", not a second XP grind.
- Tech may grant: new rig/ship features, +1 active charge, Calling switch
  discount, event pool unlocks. Tech must **not** grant skill levels or
  duplicate a perk verbatim; tech XP bonuses share the +75% ceiling (§6.3).
- ⚑ Coordinator: decide tech currency (credits vs shards). Skills spec
  assumes shards stay unspent (spec B); if tech spends shards, the +3%/shard
  maths and respec pricing here need a joint pass.

### 7.3 Stacking rules (all three systems)

Buckets: Yield / Price / Duration / Rig / Event / XP / Offline. Within a
bucket, % adds as points; across buckets, multiplies. Duration floor −60%
total, event success clamp 35–95% (spec B), XP +75% cap, offline rate never
above 50% (cap hours only). Every tooltip shows the bucket total, honestly.

## 8. Phone-first UI & juice

- **Skill panel** (bottom sheet, arch top per ART-BOOK): 2×2 grid of
  **rose-window rings**, one per skill in its colour (rust/cyan/sage/rose),
  icon centre, level numeral below. Ring = XP to next level; **10 petals**
  around each ring = milestones 5–50, lit candle-amber when reached, the
  *next* petal pulsing gently with "Lv 10: choose" beneath.
- Tap a ring → skill detail sheet: title, per-level effect, XP bar with
  source breakdown ("last expedition: +62 Mining"), perk choices made
  (A/B shown, unchosen greyed with respec price), next choice previewed in
  full, Calling/synergy lines, active ability card with charge pips.
- **Choice moment:** on reaching 5/10/15/20/25, panel badge + a candle-glow
  card after the haul report (never mid-event): two arch cards, one-line
  effect, one-line flavour, honest numbers, "decide later" always allowed —
  unchosen perks don't block levelling, the badge just waits.
- **Level-up juice:** petal blooms open, ring flares candle-gold, chapel bell
  (soft, mutable), ore-confetti in skill colour, toast "Mining 10 — Vein
  Reader unlocked ⚡ Crack the Rose". Queued, never interrupting an event
  choice; reduced-motion = fade + text only; haptic tap on choice confirm.
- **Main scene:** four mini-rings (24px) beside the Skills tab so progress is
  ambient; XP `+N` floaters on haul return, colour-coded + icon (never
  colour alone). Targets ≥48px, sheet scrolls, one-thumb throughout.

## 9. Conflicts & decisions for coordinator

1. **XP rates A vs B:** A flat (50/25/15, no Negotiation base) vs B scaled
   (55/25/15/20 ×claim). This spec adopts B's shape, softened claim
   multiplier (§6.1) — needs sign-off; pacing in §2.1 depends on it.
2. **B milestones vs A gates:** B's "Mining 5 unlocks Nickel Shoals" etc.
   superseded by BUILD-SPEC gates; §3 perks therefore contain no claim
   unlocks. B's perk *ideas* (rich vein, tip jar, re-roll…) are absorbed.
3. **Piloting per-level:** frozen "+2% speed" vs spec A "−1%/lvl cap −20%".
   Adopted A + small success bonus; +2%/lvl duration would hit −60% floor
   by lvl 30 and break expedition pacing.
4. **Engineering 15B cost-growth softening** (×1.15→×1.14) breaks a frozen
   constant — fallback provided in-table; coordinator picks.
5. **Lvl 51–99 +0.5%** vs frozen +2% (§2.1) — cosmetic-only fallback ready.
6. **Crew Training +50% XP** (spec A upgrade) nearly fills the +75% XP
   ceiling alone — tech/power-up XP bonuses must be small or Crew Training
   repriced. Flagged for economy + tech agents.
7. **Save schema:** extend `skills:{<skill>:{lvl,xp,perks:{5:'a'|'b',…},
   mastery}}`, add `calling:{active,unlocked[]}`, `inspiration`,
   `actives:{<skill>:{charges,refillAt}}`, `respecFreeUsed:{}`. Version bump,
   migrate with defaults, server whitelist-validates perk/calling ids.

## 10. Build notes (data-driven, lean)

- One `PERKS` table: `{id, skill, lvl, side, name, flavour, effects:{bucket:pts,
  flags:[]}}`; one `CALLINGS` table; actives as `{skill, unlockLvl:10, …}`.
  No per-perk code paths beyond bucket/flag application + ~8 special flags
  (richVein, reroll, tip, freeRig, offlineCapH, gregWeight, debWeight,
  assistedCheck). Estimated content: 44 perk nodes + 6 Callings + 4 actives.
- Acceptance: lvl-5 choice reachable session 1; no level without a visible
  gain; respec + Calling switch work pre/post prestige; idle-only reaches
  Mining 5; active:idle XP ratio 6–8× at trickle cap; choice card never
  interrupts an event; panel readable at 390×844 with reduced motion on.
