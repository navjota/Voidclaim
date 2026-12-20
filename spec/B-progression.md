# Voidclaim Tycoon — Spec B: Progression / Content / Skills / Prestige

Frozen ARCHITECTURE.md constants unchanged. No conflicts found; notes flagged ⚑ are
interpretations for coordinator, not changes. Ore prices ₡2/8/30/120/600, XP
`50·lvl^1.6`, +2%/skill lvl, prestige at 1M run-lifetime, shards
`floor(sqrt(lifetime/10000))`, +3%/shard, event loss cap 15% haul — all as frozen.

## 1. Pacing targets (active + idle mix, first run)
Claim 2 ≈10 min · Claim 3 ≈35 min · Claim 4 ≈90 min · first prestige ≈2–3 h.
Later runs faster: skills kept + shard yield. Never gate progress behind waiting
alone — every gate below is reachable by playing expeditions, idle only helps.

**XP sources (per expedition, scaled ×claim tier 1/1.6/2.5/4/6):** Mining 55
base (drilling/haul), Piloting 25 (flight), Engineering 15 (ship/rig upkeep;
+40 per rig bought, +event), Negotiation 20 (auto-sale; +event). Event choices
add 15–40 XP to the checked skill, success or fail (fail = half). This puts
Mining 5 at ~11 expeditions and keeps all four skills levelling without grinding
a single activity. Rigs also trickle Engineering XP 1/min/rig online, capped
100/day, so idle players still progress that gate.

## 2. Claims
Unlock = one-off credit cost (×8/tier, within frozen ×8–12) + skill gate.
Ore mix = % of haul units; value comes from mix, haul *size* scales with ship
tier (Spec A). Avg ₡/unit shown for tuning. Base haul ≈140 units/expedition at
Scout tier before ship/skill multipliers, so Claim 1 ≈₡400/min active vs
₡60/min per Mk1 rig — near frozen ~8× active:idle at equal tier. ⚑ Spec A to
confirm haul units; if changed, keep avg-₡ ratios, not absolute numbers.
Unlocked claims stay unlocked within a run; player picks claim per expedition
(lower claims = safer events, faster XP/min for weak skills). Rigs auto-mine the
best unlocked claim's *common* ores only (no Voidcrystal idle, per frozen).

| # | Claim | Gate | Ore mix Fe/Ni/Ti/Pt/Void | Avg ₡/u | Flavour |
|---|-------|------|--------------------------|---------|---------|
| 1 | Dust Belt | start | 85/15/0/0/0 | 2.9 | "Mostly dust. The dust is load-bearing." Rust-red rocks, friendly tutorial events, no loss events. |
| 2 | Nickel Shoals | ₡600 + Mining 5 | 40/50/10/0/0 | 8.8 | Shallow teal shoals, ore glints like fish. First repair/rival events. |
| 3 | Titanium Reach | ₡6,000 + Engineering 10 | 15/35/45/5/0 | 22.6 | Long pale shards, solar wind, derelict beacons. Piloting checks appear. |
| 4 | Platinum Deep | ₡48,000 + Piloting 15 | 0/20/40/38/2 | 47.2 | Dark, dense, humming. Rare Voidcrystal flecks (2%) tease the Rift. |
| 5 | Voidcrystal Rift | ₡384,000 + Mining 20 + Prestige ≥1 | 0/0/20/50/30 | 246 | Violet crack in space that whispers in spreadsheet. Best events, biggest checks. |

Gate rationale: each gate skill is the one that claim's playstyle just trained,
so the unlock toast lands right after a level-up high. Show locked claims in UI
with exact gate ("₡6,000 + Engineering 10 — you're at 8") as a visible goal.

## 3. Skills & milestones (every 5 lvls)
Per-level +2% as frozen (Mining=yield, Piloting=expedition speed + event
success, Engineering=rig output, Negotiation=sale price). Milestone perks are
small/QoL so they never eclipse the +2% curve. Cap display at lvl 50;
milestones repeat flavour-only past 30 ("Mastery ★" +1% relevant, stackable).

**Mining** — 5: unlock Nickel Shoals; drill speed-tap +25% yield. 10: rich-vein
chance 5% (+50% haul units). 15: speed-tap diminishing halved. 20: unlock
Voidcrystal Rift (with prestige); Voidcrystal +10% units. 25: rich-vein 10%.
30: "One with the Rock" — expedition haul +10%.

**Piloting** — 5: expedition −10% duration. 10: event success +5% (all checks).
15: unlock Platinum Deep; −10% duration again. 20: one free event re-roll per
expedition (keep better outcome). 25: speed-tap also charges engine (next
expedition −15%). 30: "Void Courier" — durations −15%, success +5%.

**Engineering** — 5: rigs +10% output. 10: unlock Titanium Reach; offline rate
50%→60% ⚑ (frozen says 50% cap — flag: treat as perk exception or drop to
"+2h offline cap"; coordinator picks, default +2h cap to stay frozen-safe).
15: rig cost growth softens (×1.15→×1.13) ⚑ same flag, default instead:
every 10th rig free. 20: rigs mine one ore tier higher in mix. 25: offline cap
8h→12h. 30: "Chief Grease Wizard" — rigs +15%.

**Negotiation** — 5: sale price +5% (on top of per-lvl). 10: event credit
rewards +25%. 15: "tip jar" — 10% chance buyer pays +20% on a haul. 20: unlock
Rift buyer network: Voidcrystal sells +10%. 25: tip chance 20%. 30: "Guild
Favourite" — all prices +10%.

## 4. Expedition events
2–3 events per expedition (frozen), drawn weighted by claim tier; no repeat
within one expedition; first expedition scripted to event #1 (guaranteed win).
**Check rule:** success % = clamp(50 + 5·(skillLvl − DC), 35, 95), shown on the
button before choosing — no hidden traps, cosy. DC ≈ claim tier ×4 (C1: 2–5,
C5: 18–24). **Outcomes:** H = haul value so far. Gains +10–40% H or flat XP;
losses capped at −10% H (inside frozen 15%), never credits/rigs/skills, never
below zero haul. Fail still grants half XP + a funny line. "Safe" choice always
exists: small guaranteed gain, no check.

| # | Event (min claim) | Choices → check → outcome |
|---|---|---|
| 1 | Glinting Rock (C1) | Drill it (Mining DC2: +25% H / +5% H) · Scan first (Eng DC2: +15% H +XP / +5%) · Leave it (+10 XP Mining) |
| 2 | Sleepy Space Whale (C1) | Sing to it (Neg DC3: whale nudges rich rock +30% H / it snores, +XP) · Steer wide (safe +5% H) · Ride the wake (Pilot DC5: −20% duration, +15% H / −5% H, dizzy) |
| 3 | Rival Prospector "Deb" (C2) | Trade maps (Neg DC6: +20% H both happy / she trades a doodle, +XP) · Race her (Pilot DC7: +35% H / −10% H, she waves) · Share tea (safe, +25 XP Neg, Deb lore) |
| 4 | Wobbly Drill Bit (C2) | Field-repair (Eng DC6: +20% H / −5% H, sparks) · Push through (Mining DC7: +30% H / −10% H) · Swap to spare (safe +5% H) |
| 5 | Abandoned Lunchbox (C2) | Open it (no check: 50% +₡flat snack credits / 50% a very old sandwich, +XP, joke) · Sell unopened (Neg DC5: +15% H / buyer opens it, sandwich) |
| 6 | Solar Flare Nap (C3) | Ride the flare (Pilot DC10: +40% H / −10% H, toasty) · Shield & mine (Eng DC10: +20% H / +5%) · Nap through it (safe, +30 XP Pilot, cosy) |
| 7 | Beacon of the Old Guild (C3) | Decode (Eng DC11: reveals vein +35% H / static +XP) · Answer politely (Neg DC9: guild tip +25% H / wrong number) · Log & leave (safe +XP) |
| 8 | Asteroid With a Door (C3) | Knock (Neg DC12: hermit trades +30% H / "no solicitors", +XP) · Pick the lock (Eng DC13: +40% H / alarm of wind chimes, −5% H) · Leave a note (safe; hermit mails +10% H next expedition) |
| 9 | Gravity Eddy (C3) | Slingshot (Pilot DC12: +35% H, −25% duration / −10% H) · Anchor & drill (Mining DC11: +25% H / +5%) · Drift out (safe +5% H) |
| 10 | Platinum Choir (C4) | Harmonise drill (Mining DC16: crystals resonate +40% H / off-key −5% H) · Record & sell (Neg DC14: +30% H / only your mum buys it, +10%) · Just listen (safe +40 XP Mining) |
| 11 | Derelict Freighter (C4) | Board it (Eng DC16: salvage +40% H / haunted by a Roomba, −5% H) · Tow it (Pilot DC17: +35% H / cable snaps −10% H) · Mark for guild (safe +15% H bounty) |
| 12 | The Rift Whispers (C5) | Listen (Mining DC20: +50% H, mostly Voidcrystal / −10% H, it whispered a grocery list) · Whisper back (Neg DC20: +40% H / it negotiates *you*, +XP) · Hum loudly (safe +10% H) |
| 13 | Crystal Bloom (C5) | Harvest gently (Mining DC22: +60% H / bloom closes −5% H) · Photograph it (Neg DC18: +30% H print sales / blurry, +10%) · Water it?? (Eng DC18: it grows, +45% H next expedition / nothing, but kind) |
| 14 | Friendly Customs Drone (any) | Declare everything (safe +5% H, drone pleased) · Charm it (Neg DC=claim×4: duty rebate +20% H / forms in triplicate, −5% H) · Show it the whale photo (Pilot DC=claim×4: +15% H / drone unmoved) |

## 5. Prestige & sectors
As frozen: ≥1M run-lifetime, shards = floor(sqrt(runLifetime/10000)) (1M→10
shards = +30% all yield), keep skills, reset credits/rigs/claims. UI shows
"Prestige now: +N shards (+3N% yield forever)" and a soft nudge at 1M, never a
forced reset. Delaying to farm the Rift for more shards is intended play.
**Shards are never spent** (spending would fight the frozen +3%/shard);
instead total-shard thresholds auto-unlock perks: 10: start runs with ₡500.
25: start with 1 free Mk1 rig. 50: event success +5%. 100: start with Claim 2
unlocked (gate waived). 200: offline cap 12h. 400: "Charter Legend" title +
golden ship trim. Thresholds use lifetime shards earned.
**Sector cycle** (prestige count → sector): 0 Home Belt (rust/teal) → 1 Ice
Belt (pale blue, +5pp Nickel in mixes, whale/flare events ×2 weight) → 2
Crystal Drift (violet, +5pp Titanium, choir/bloom events ×2) → 3 Derelict
Graveyard (amber/grey, +5pp Platinum, freighter/beacon/door events ×2) → 4+
cycle repeats with "Deep" prefix, mix bias +2pp more each loop, cap +11pp.
Bias shifts mix only — no extra yield multiplier beyond shards, frozen-safe.
Sector changes palette/nebula hue + claim flavour suffixes, not gates.

## 6. Achievements / milestones
Toast + list in Skills panel; no currency rewards (avoid economy leak), titles
shown on ship nameplate. Firsts: First Haul · First Rig · First Whale (event 2)
· Tea With Deb (event 3 safe ×3). Claims: Shoal Thing (C2) · Reach For It (C3)
· Deep Breath (C4) · Rift Walker (C5). Skills: lvl 10/25/50 in any skill
("Journeyman/Master/Legend"), all four ≥20 "Quadruple Threat". Money (run):
₡10k/100k/1M lifetime "Small Fortune / Big Fortune / Charter Material".
Expeditions: 10/100/500 "Regular / Void Commuter / Part of the Furniture".
Idle: return after 8h offline "Welcome Back, Boss"; 25 rigs "Small Fleet,
Big Dreams". Prestige: 1/3/10 "New Sector, Who Dis / Sector Hopper / Eternal
Prospector". Secret: open 10 lunchboxes "Sandwich Archaeologist"; fail a 95%
check "Statistically Impressive".

## 7. Naming & flavour tone
Cosy, dry-funny, zero ads/FOMO/premium currency — nothing in-game ever asks for
real money or punishes absence (offline report is a gift, not a guilt trip).
Company: player is a one-person charter with a guild stamp and big dreams.
Ships: Scout "Pebble", then "Pebble II (Bigger)", "Certified Rock Enjoyer".
Rigs: Mk1 "Pebble Pup", Mk2 "Rock Hound", Mk3 "The Intern (Does Everything)".
Ore flavour: Iron "honest rock", Nickel "shiny-ish", Titanium "fancy scaffolding",
Platinum "rent money", Voidcrystal "do not lick". Recurring cast: Deb the rival
(competitive, kind), the guild clerk who stamps everything, customs drone
"BEEP-3", the whale (name unknown, possibly Greg). Copy rules: short lines,
warmth over snark, failure = slapstick never shame, numbers always honest
(show % and ₡ before committing). No slop: every joke tied to a mechanic or
character, no random meme spam.
