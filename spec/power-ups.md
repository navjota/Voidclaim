# Voidclaim Tycoon — Spec: Power-Ups (Active Abilities + Consumables)

**Scope (Navjot, 2026-12-20):** skills deepened + tech tree are the headline
depth. Power-ups are a **light supporting layer** — six active abilities and
four consumables that make expeditions juicier, each unlocked *by* a skill
milestone/perk or a tech node owned by the other spec agents. There is **no
separate power-up progression, currency, energy meter, or shop economy**.
Pure tycoon: no roguelike runs, no fail state, nothing here is required to
progress — baseline yields, gates and pacing (specs A/B) are unchanged if a
player never taps an ability.

Frozen constants honoured: expeditions 45–75 s with 2–3 event decisions,
drill speed-tap capped +25% (+40% with Drill Overclock), ore prices
₡2/8/30/120/600 auto-sold, shards +3% each and **never spent** (spec B),
event losses capped, cosy default. Art: gothic-cute-futuristic, candle-glow
`#FFB347`, stained glass, rose windows. Sound pillar: lots of reverb —
every ability rings into the shared Cathedral Bus (SOUND-DESIGN-SPEC §2);
UI taps stay dry, ability *world* sounds are wet (45–65% send).

## 1. Design in one paragraph

You equip up to **2 abilities** (3rd slot is a late tech node, §5) and carry
**1 consumable** into an expedition. Abilities are one-thumb arch buttons:
tap = it happens, big and silly and candle-lit, no aiming, no confirm, no
menu. Cooldowns (90–240 s, longer than one expedition) are the only limiter
— no energy to farm, no resource to manage. Perfect play adds roughly
**+10–15% to a haul**; a hard cap (§6) stops stacking from ever breaking
the economy or the ~5–6× active:idle ratio. Unlocks arrive as celebration
beats attached to skill milestones and tech nodes the player was already
chasing, so power-ups *reward* the headline systems instead of competing
with them.

## 2. The six abilities

| # | Ability | One-line fantasy | Effect (concrete) | Cooldown | Unlock (interface) |
|---|---|---|---|---|---|
| 1 | **Candleflare** | Light every candle on the drill at once | Instantly reveals a rich vein: **+15% haul units** this expedition | 90 s, max 1/expedition | Tech T1 node "Candlelit Drillhead" ⚑ |
| 2 | **Greg's Blessing** | Greg drifts past and sneezes on your rock | **10% of haul units upgrade one ore tier** (Iron→Nickel→…→Platinum; Voidcrystal never upgrades) | 180 s, max 1/expedition | Piloting 5 milestone ⚑ |
| 3 | **Deb-Proof Contract** | A contract so airtight even Deb respects it | Next event check this expedition **auto-succeeds** at its best outcome; if Deb appears, she stamps it and leaves tea (+25 XP Negotiation) | 150 s, max 1/expedition | Negotiation 10 milestone ⚑ |
| 4 | **Choir Surge** | The drill harmonises with the Platinum Choir | For **12 s**, haul accrues at **+60% rate** and speed-tap pitch/combo builds twice as fast (≈+10–12% haul if fired mid-mine; tap cap unchanged) | 120 s, max 1/expedition | Mining 10 milestone ⚑ |
| 5 | **Acolyte Overtime** | Every chapel-rig rings its little bell and hustles | All rigs **+100% yield for 60 s**. Usable at home or mid-expedition. Online only — never accrues offline | 600 s (10 min) | Engineering 10 milestone ⚑ |
| 6 | **Void Psalm** | You hum back at the Rift. It hums louder | **Voidcrystal +50% units** this expedition and next event gain **doubled** (gain side only). Meaningful only on Platinum Deep / Voidcrystal Rift | 240 s, max 1/expedition | Prestige ≥1 + 10 lifetime shards threshold, or late tech "Rift Liturgy" ⚑ |

⚑ = interface owned by the skills/tech agents: this spec proposes the hook
and the ability; they own the milestone/node, its cost, and whether it
*adds to* or *replaces* the existing spec-B milestone perk (see §7).

### 2.1 Per-ability detail: VFX, sound, HUD/cutscene beat

All beats are **stings** in cutscene-spec terms (≤1.5 s, expedition clock
keeps running, speed-tap combo preserved, skippable by simply playing on).
No ability pauses the clock or opens a sheet — that is what keeps them
light. A slim arch banner slides in under the haul chips with the ability
name + exact effect ("Candleflare — rich vein! +15% haul"), holds 0.8 s,
slides out. Numbers are always honest and shown before/after, per spec B.

1. **Candleflare** — *VFX:* every candle on the ship/drill flares at once;
   a ring of candle-glow (`#FFB347`→`#FFD98A`) bursts off the hero asteroid
   and ore glints ignite across its face in ore colours, then confetti-ore
   ticks into the haul counter. *Sound:* soft candle-pop cluster + a warm
   hand-bell arpeggio 1–3–5 in the sector scale, 50% Cathedral send, tail
   ringing under the drill's sung tone. *Beat:* Miner puppet `celebrate-hop`
   on the hull if in frame; banner + haul counter count-up with a "+15%"
   chip that stays pinned to the haul for the rest of the expedition.
2. **Greg's Blessing** — *VFX:* Greg's indigo silhouette crosses at parallax
   depth (chapel harness, stained-glass flank panes glowing teal/rose), a
   snore bubble shaped like a tiny rose window drifts down, pops on the
   rock, and 10% of the haul chips visibly re-colour one tier richer.
   *Sound:* Greg's motif — slow 1–5–1 sub-sine song with pitch glide,
   40–60% wet, panning with his screen position; bubble pop is a single
   wet celesta ping. *Beat:* 1.2 s sting, HUD fully retained; if the Greg
   event (spec B #2) is also rolled this expedition, the two stack
   narratively ("Greg again. He likes you.") but the yield pool cap (§6)
   still applies.
3. **Deb-Proof Contract** — *VFX:* a wax-sealed charter scroll unfurls
   across the top of the scene, the guild stamp comes down (*thunk*), and
   a plum ribbon ties itself in a bow; the next event card arrives with a
   gold "CONTRACTED ✓" seal and its success % shown as 100%. *Sound:* dry
   wooden guild-stamp thunk + one Charter bell, then Deb's two-note smug
   motif (5–♯4, teacup clink) at 45% wet — she is impressed despite
   herself. *Beat:* fires instantly on tap; the payoff beat lands on the
   next event vignette, where Deb (if present) does `teacup-toast` instead
   of racing you. If no event remains this expedition, the contract carries
   to the next expedition's first event (never wasted — cosy rule).
4. **Choir Surge** — *VFX:* stained-glass light shafts sweep the scene,
   the drill beam gains tracery rings at impact, ore glints pulse in time
   with the music-box lead, and a rose-window ring around the drill fills
   petal by petal over the 12 s. *Sound:* choir pad swells +6 dB (formant
   "ah", 50–70% wet), drill's sung tone harmonises a third above itself,
   speed-tap blips climb the sector scale twice as fast. *Beat:* no banner
   after the first 0.8 s — the rose ring *is* the HUD; screen-space candle
   vignette warms at the edges (reduced-motion: static warm frame, no
   sweep).
5. **Acolyte Overtime** — *VFX:* every rig on screen rings its chapel bell
   in a ripple left-to-right, candle beacons flare, acolyte bots pop out
   and wave tiny arms; rig yield chips show "×2" for 60 s. *Sound:* a
   peal of small hand-bells in the sector scale, each 45% wet, staggered
   80 ms apart — a village church doing its best. *Beat:* home-screen
   sting; if fired mid-expedition it plays on the rig strip only and never
   steals focus from an event choice.
6. **Void Psalm** — *VFX:* the Rift's violet crack opens like a rose
   window, leaded-glass panes of violet/teal light wash the scene, and
   Voidcrystal glints bloom into small stained-glass flowers before
   ticking into the haul. *Sound:* the deepest bell in the game (Charter
   bell an octave down) + choir pad in the sector mode with the longest
   Cathedral tail the sector allows; a sub-sine root under it, Greg-adjacent
   but stranger. *Beat:* the only ability allowed a 1.5 s hero-low push-in
   (first use per prestige only; short form after) — it is the prestige
   toy and should feel like one.

## 3. Consumables (four, deliberately simple)

One consumable slot, chosen pre-launch, fired with one tap mid-expedition
(or auto-applied where stated). No crafting currency, no materials, no
inventory tetris: buy them in the existing upgrades sheet ("Vestry Shelf"
section), or receive them as event drops (~1 per 5 expeditions, weighted
to the safe choice so cosy play is rewarded). Inventory cap **3 of each** —
enough to feel prepared, too few to stockpile across a prestige.

| Consumable | Effect | Price | Notes |
|---|---|---|---|
| **Wax-Sealed Drill Bit** | +10% haul units this expedition | 8% of best-claim avg haul | The reliable one. Auto-applies on launch if slotted |
| **Greg Snore Bubble** (jarred) | +20 percentage points success on next event check (cap 95% shown, or 100% with Contract) | 6% of best-claim avg haul | Fired on the event card; bubble pops over the % |
| **Deb's Borrowed Map** | Next expedition: rare-ore share doubled and one extra event decision (3–4 total) | 12% of best-claim avg haul | Deb's handwriting: "do not lick the shiny ones" |
| **Choir Candle** | Instantly refreshes one equipped ability's cooldown | 10% of best-claim avg haul | The combo enabler — still bound by 1-use-per-expedition caps |

**Pricing rule (the whole economy of consumables):** price is indexed to
the player's best unlocked claim's average haul (spec A: ₡300 / 1,100 /
2,600 / 4,800 / 19,000), so a Drill Bit costs ~₡24 on Dust Belt and
~₡1,520 at the Rift. This keeps consumables a real but small sink at every
tier with zero new tuning tables, and means they can never become
trivially free late-game or unaffordable early. Expected value is mildly
positive when used well (pay ~8% of a haul, gain ~10%) and mildly negative
when spammed blind — the sink is the *decision*, not a tax. A player who
uses one every expedition spends ~8–12% of gross haul and gains back
~10–15%; net credits/min moves by low single digits (§6).

**Stacking rules (complete list):** max 1 consumable per expedition;
same-type never stacks; a consumable + abilities share the §6 yield pool
cap; Choir Candle cannot refresh an ability already used this expedition
past its 1-per-expedition limit (it refreshes the *cooldown for the next*
expedition, or a different equipped ability not yet fired). On prestige,
consumable stock is kept up to the cap of 3 each — a bounded, cosy head
start worth at most ~9 consumables, never a farmed arsenal.

## 4. Loadout & one-thumb activation

- **Slots:** 2 ability slots from the start (you simply have fewer than 2
  abilities early), **3rd slot via a late tech node** ⚑ (proposed:
  "Second Choir Loft"). 1 consumable slot. No presets in v1 — swapping is
  two taps, presets are scope the light layer doesn't need.
- **Swapping:** only at home / pre-launch, in the Skills sheet (abilities
  live next to the milestones that unlocked them — reinforcing that skills
  are the headline). Loadout locks at launch; no mid-expedition menu, so
  no pause-and-optimise exploit and no decision paralysis mid-flight.
- **Activation:** ability buttons are 56–64 px arch-shaped buttons stacked
  in a right-thumb arc above the bottom action bar (canvas scene stays top
  ~55%, per ARCHITECTURE). Tap = fire immediately. Long-press pre-launch
  shows the tooltip; mid-expedition long-press does nothing (no accidental
  sheets). Consumable button sits below the ability arc, smaller (48 px),
  with its count as a candle-dot badge.
- **Cooldown readability:** cooldown is a rose-window ring refilling petal
  by petal around the button, plus a seconds numeral under 10 s. Ready =
  candle-glow halo pulse + one soft dry hand-bell tick (UI layer, 0% wet,
  so it reads as "your button", not world noise). Colour is never the only
  signal: ready buttons also raise 2 px with a brass edge.
- **Juice:** 80 ms hitstop on fire (drill particles freeze, clock doesn't),
  tiny screen shake (≤0.35 units, cutscene-spec cap), haptic tap on
  supported devices, haul counter count-up over 0.6 s with floating
  "+₡" in candle-300, and the pinned effect chip (§2.1) so the player can
  always answer "why is my haul bigger?". Reduced-motion: no shake, no
  sweep, banner fades instead of sliding; battery saver caps particles.
- **Event-card interaction:** Deb-Proof Contract and Greg Snore Bubble can
  be fired *from* the event card itself (their buttons glow there), because
  that is the moment the player wants them. Firing from the card and from
  the arc are the same action with the same cooldown.

## 5. Unlock pacing

Milestones, not clock time, are the gates (spec A active prestige ≈66 min
vs spec B 2–3 h — power-ups must land correctly under either). Indicative
active-play timing in brackets.

| Stage | Unlock | Why here |
|---|---|---|
| First session, ~expedition 2–3 [~3–5 min] | **Candleflare** via first tech node ⚑, bought right after the first rig | The tutorial purchase (first rig, ₡300) is never outbid (spec A rule); Candleflare is the first "press button, get juice" beat while the loop is still new |
| Claim 2 era [~10–20 min] | **Greg's Blessing** (Piloting 5) | Greg is introduced by event #2 in this window; the ability canonises him as a friend, not just an event |
| Claim 2–3 [~20–40 min] | **Deb-Proof Contract** (Negotiation 10), **Choir Surge** (Mining 10) | Deb events start at Claim 2; by Mining 10 the player speed-taps confidently and Surge rewards that skill |
| Claim 3 era | **Acolyte Overtime** (Engineering 10) | Lands when the rig fleet is big enough for ×2/60 s to be visible money, and gives idle-leaning players their one button |
| Prestige 1 | **Void Psalm** (10-shard threshold / Rift Liturgy ⚑) + **3rd slot** tech ⚑ | The prestige toy and the loadout expansion arrive together as the run-2 headline, alongside the Voidcrystal Rift |
| Late game / Deep sectors | Nothing new — cooldown/pool-cap tech nodes only ⚑ (§7) | The light layer stays light; depth keeps coming from skills/tech |

Consumables unlock as a shelf, not one by one: the Vestry Shelf appears
after the first rig with Drill Bit + Snore Bubble; Borrowed Map joins at
Claim 2 (Deb exists now), Choir Candle when the player owns ≥2 abilities.
First consumable of each type is free (event drop or guild gift toast) so
the player learns by using, not by reading.

## 6. Power budget — why this cannot break the economy

**The pool cap (the one rule that does all the work).** All ability and
consumable yield effects feed a single additive pool per expedition:

```
haul = base × (1 + speedTap) × (1 + eventGains) × (1 + min(pool, 0.25))
       × skills × shards × ship/claim multipliers        (spec A/B terms)
pool = Σ ability/consumable yield points this expedition (additive, never multiplicative with each other)
```

- **Hard cap +25%** from the entire power-up layer per expedition, however
  the player combines Candleflare (+15) + Drill Bit (+10) + Choir Surge
  (~+11) + Greg's tier-upgrade (value varies, counted at realised ₡) +
  Void Psalm. Best-case stacking wastes points past 25 — by design, so
  the interesting choice is *which* button and *when*, not *all of them*.
- **Typical play:** 1 ability per expedition (cooldowns 90–240 s vs a
  45–75 s expedition mean most abilities fire every other expedition) +
  occasional consumable ⇒ **+10–15% average haul**, before consumable
  cost. Net of consumable spend: **+6–12% credits/min** for an engaged
  active player, +0% for a player who ignores the layer.
- **Active:idle preserved.** Spec A: expedition ≈₡300/min vs one Mk1 rig
  ₡60/min = 5.0× at start; profile ratio 5.9× active vs idle-online.
  Power-ups lift active to ≈5.6–5.9× per-unit early — inside the 5–6×
  band — because they are expedition-only. The one idle-facing ability,
  Acolyte Overtime, is bounded: +100% rigs for 60 s per 600 s = **+10%
  average rig yield if fired on cooldown**, and only while online (no
  offline accrual, cooldown does not tick down offline faster than real
  time). Late-game fleet ≈₡26k/min (spec A end state) ⇒ Overtime adds
  ≈₡2.6k/min average vs ≈₡49k/min expedition income — a check-in treat,
  not a strategy.
- **No infinite loops.** No energy to farm; speed-tap cannot shorten
  cooldowns; Choir Candle cannot break 1-per-expedition caps; Borrowed
  Map's extra event cannot drop another Map mid-expedition (drops resolve
  on haul return); Greg's Blessing cannot upgrade Voidcrystal or chain
  (one tier, once, 10% of units); Void Psalm doubles event *gains* only,
  never losses, and the doubled gain still feeds the pool cap. Cooldowns
  are server-stamped timestamps (spec D anti-cheat pattern): clock changes
  clamp, never grant.
- **No dead purchases.** Every ability is free once unlocked (no upkeep,
  no ammo); consumable prices scale with claim tier (§3) so they stay a
  ~8–12%-of-haul decision forever. Nothing here gates a claim, skill, or
  prestige threshold — gates remain credit/skill-bound exactly as spec A/B
  simulated, just reached ~10% sooner by button-pressers. That is the
  intended reward for active play, already inside spec A's ±20% yield
  sensitivity (prestige 55–80 min active).

## 7. Interfaces for the skills & tech-tree agents ⚑

This spec needs exactly these hooks; everything else is self-contained.
Proposed names are flavour suggestions — the owning agent renames freely.

1. **Tech T1 node "Candlelit Drillhead"** — unlocks Candleflare. Must be
   purchasable after the first rig and before Claim 3; cheap (suggest
   ≤₡750, in line with spec A's Hand Drill) so the first button lands in
   session one. If tech instead wants all abilities skill-gated, fallback:
   Mining 5 milestone.
2. **Piloting 5** adds Greg's Blessing (spec B currently: −10% duration —
   suggest *both*, the ability is the celebration, the −10% is the math).
3. **Negotiation 10** adds Deb-Proof Contract (spec B: event credit
   rewards +25% — suggest both, or Contract replaces it; do not stack
   Contract's auto-success with a further success-% perk on the same check).
4. **Mining 10** adds Choir Surge (spec B: rich-vein chance 5% — suggest
   Surge *replaces* the passive rich-vein, turning a silent RNG perk into
   a button the player chooses to press; Candleflare already covers the
   "rich vein" fantasy actively).
5. **Engineering 10** adds Acolyte Overtime (spec B/coordinator default:
   +2 h offline cap — suggest both; Overtime is online-only and does not
   touch the frozen 8 h @ 50% offline rule).
6. **Prestige/shard hook:** Void Psalm at 10 lifetime shards (spec B
   threshold table — shards still never spent) *or* late tech node
   "Rift Liturgy", whichever the tech agent prefers; not both gates.
7. **Late tech nodes (optional, capped):** 3rd loadout slot ("Second
   Choir Loft"); cooldowns −15% (hard cap −30% from all sources);
   pool cap 25%→30% (one node, late, never higher). No tech node may add
   a 4th slot, a second consumable slot, or per-expedition multi-use.
8. **Known overlaps to resolve:** Piloting 20 free event re-roll (spec B)
   vs Deb-Proof Contract — they coexist fine (re-roll is reactive,
   Contract is pre-committed) but should not both apply to one check.
   Drill Overclock tap cap +40% (spec A) vs Choir Surge combo build —
   Surge speeds combo *build*, never raises the cap.

**Save-schema additions** (versioned, server-validated, clamp-never-wipe
per spec D): `abilities:{unlocked:[], equipped:[≤3], readyAt:{id:epochMs}}`,
`consumables:{drillBit,snoreBubble,borrowedMap,choirCandle}` (each 0–3),
`pendingContract:bool`, `stats:{abilitiesFired,consumablesUsed}`.
Prestige keeps `unlocked`/`equipped` (knowledge, like skills) and
consumable stock up to cap; cooldowns reset on prestige.

## 8. Conflicts & flags for coordinator

1. **Pacing source disagreement (pre-existing):** spec A active prestige
   ≈66 min vs spec B 2–3 h. Power-up unlocks are milestone-gated so they
   are correct under either; only the bracketed clock times in §5 move.
2. **Spec B milestone perks** at Piloting 5 / Negotiation 10 / Mining 10 /
   Engineering 10 already exist; §7 proposes add-vs-replace per perk.
   Coordinator/skills agent decides — this spec does not silently
   overwrite spec B.
3. **No crafting:** ore auto-sells with no inventory (frozen), so
   consumables are bought/dropped, never crafted from ore. If the tech
   agent introduces a materials system, consumable crafting is the natural
   sink to attach — flagged, not assumed.
4. **Acolyte Overtime vs frozen idle:** +100%/60 s online-only is inside
   the idle budget (§6) and does not alter offline rate/cap. Flagging
   because it is the only power-up that touches rigs at all.
