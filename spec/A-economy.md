# Voidclaim Tycoon — Spec A: Economy / Balance / Simulation

Frozen constants honoured (start ₡100, ore prices, Mk1 0.5 Iron/s, ×1.15 cost
growth, XP curve, prestige 1M, offline 8h@50%). Conflicts flagged in §8.
All costs in credits (₡). "Avg haul" = median speed-tap + average events;
no-tap ≈82% of table, good tap+events ≈125%. Event loss cap −15% (frozen).

## 1. Rigs (idle, auto-sell; cost = base × 1.15^owned-of-tier)

| Rig | Base cost | Yield | ₡/s | ₡/min | Unlock | Payback* |
|---|---|---|---|---|---|---|
| Mk1 Dust Rig | 3,000 (first rig 300, §8) | 0.5 Iron/s | 1 | 60 | start | 50m (first: 5m) |
| Mk2 Shoal Rig | 24,000 (×8) | 0.75 Nickel/s | 6 | 360 | Claim 2 | 53m |
| Mk3 Reach Rig | 192,000 (×8) | 1.0 Titanium/s | 30 | 1,800 | Claim 3 | 68m |

\*At unlock claim multiplier (below), before upgrades/skills. Rigs are a
long-horizon idle investment, not the active player's best buy — by design.
Cross-loop ties: each rig +2% expedition yield ("survey", cap +50% at 25 rigs);
highest claim multiplies all rig yield ×1 / 1.25 / 1.56 / 1.95 / 2.44
(+25%/claim, richer fields). Online 100%, offline 50% capped 8h (frozen).

## 2. Ships (one owned, sequential tiers)

| Ship | Cost | Expedition yield | Avg duration | Rig yield | Extra |
|---|---|---|---|---|---|
| Scout | start | ×1.00 | 60s | ×1.00 | — |
| Hauler | 15,000 | ×1.35 | 55s | ×1.20 | event odds shown |
| Prospector | 90,000 (×6, §8) | ×1.80 | 50s | ×1.44 | rarer-ore events likelier |
| Voidrunner | 720,000 (×8) | ×2.50 | 45s | ×1.73 | Voidcrystal events pre-Rift (rare) |

Duration range per expedition 45–75s around these averages (frozen).

## 3. Claims (unlock = credits + Mining gate; expeditions run on best claim)

| # | Claim | Cost | Gate | Rig × | Avg haul/expedition (ore mix) |
|---|---|---|---|---|---|
| 1 | Dust Belt | — | — | 1.00 | ₡300 = 130 Iron + 5 Nickel |
| 2 | Nickel Shoals | 600 | Mining 2 | 1.25 | ₡1,100 = 100 Ni + 50 Iron + ~7 Ti |
| 3 | Titanium Reach | 45,000 | Mining 5 | 1.56 | ₡2,600 = 60 Ti + 50 Ni + ~3 Plat |
| 4 | Platinum Deep | 90,000 | Mining 7 | 1.95 | ₡4,800 = 30 Plat + 30 Ti + 38 Ni |
| 5 | Voidcrystal Rift | 1,800,000 | Mining 10 + prestige ≥1 | 2.44 | ₡19,000 = 22 Void + 35 Plat + 53 Ti |

Haul variance ±25% before events/tap. Claim 2 is deliberately cheap: frozen
first-2-minutes loop has the second expedition on a richer claim (sim: 2.5m).
Ore units are flavour/auto-sold at frozen prices; no inventory.

## 4. Upgrades

Repeatable lines (cost ×1.15^owned, additive %, cap lvl 10 each; unlock after
first rig so the tutorial purchase is never outbid):
Spare Parts ₡250 +2% all yield/lvl · Drill Bits ₡600 +4% expedition/lvl ·
Servo Array ₡600 +5% rig/lvl · Survey Drones ₡800 +2.5% both/lvl.

One-time (multiplicative; II requires I):
Hand Drill 750 exp+10% · Cargo Rack 1,500 exp+10% · Survey Beacon 2,700
exp+10% · Reinforced Drill I 9,000 exp+12% · Drill Overclock 13,500 tap
bonus cap +25%→+40% (≈exp+6% avg) · Ore Scanner 18,000 exp+10% (rare-ore
share up) · Cargo Bay I 37,500 exp+12% · Automation Suite I 45,000 rig+20% ·
Crew Training 60,000 XP+50% · Efficient Drives 90,000 duration−10% ·
Reinforced Drill II 180,000 exp+12% · Cargo Bay II 525,000 exp+12% ·
Automation Suite II 675,000 rig+20%. The last three are run-2/idle goals;
optimal active run 1 prestiges before they pay back (intended).

## 5. Skills & XP (curve frozen: xpToNext = 50·lvl^1.6)

XP/expedition: Mining 50 (40 + ~10 events), Piloting 25, Negotiation 15.
Engineering +10/rig bought. Idle trickle while ≥1 rig: Mining + Engineering
0.5 XP/min/rig, cap 8/min each (offline at 50%, same 8h cap) — idle players
can always reach claim gates. Effects, (lvl−1)×2% each: Mining expedition
yield, Negotiation sale value, Engineering rig yield, Piloting duration
−1%/lvl (cap −20%) + event quality. Cumulative XP to lvl 2/5/7/10:
50 / 951 / 2,486 / 6,686. Gates are credit-bound for active players, never
the bottleneck; Mining 2 lands after expedition 1.

## 6. Prestige (frozen rules)

At 1M run-lifetime: shards = √(1M/10k) = 10 → +30% all yield permanent,
skills kept, credits/rigs/claims/ships/upgrades reset, sector flavour cycles.
Run 2 reaches Prospector/Mk3/Rift comfortably; Rift at ₡1.8M is a run-2
mid-goal (not simulated — playtest lever, §8).

## 7. Simulation (script: A-economy-sim.py, greedy-ROI buyer)

Method: 0.25-min steps, average yields (haul as continuous rate — real first
rig lands at ~60–75s, not 0.8m), buys best payback (<40m active/mixed,
<480m idle), saves for a claim when <2m from affording it. 100k/prestige =
lifetime earned. Profiles: Active = back-to-back expeditions; Mixed = 15m
active/hour, rigs at 50% offline rate otherwise, buys during active window;
Idle-online = 3 bootstrap expeditions, then no expeditions, check-in/15m,
rigs 100%; Idle-offline = same but app closed, 50% rate, check-in/8h.

| Milestone | Active | Mixed | Idle-online | Idle-offline |
|---|---|---|---|---|
| First rig | ~1m | ~1m | ~1m | ~1m |
| Claim 2 (Nickel Shoals) | 2.5m | 2.5m | 15m* | 2.5m |
| 100k lifetime | 34m | 100m | 284m | 880m (14.7h) |
| Claim 3 / Claim 4 | 48m / 56m | 135m / 180m | 360m / — | 960m / 1,440m |
| Prestige (1M) | **66m** | **192m (3.2h)** | **387m (6.5h)** | **1,575m (26h)** |

\*Check-in granularity; a present player buys at 2.5m. End state (active):
Hauler, 20 Mk1 + 9 Mk2, Mining 8, expedition ≈₡49k/min vs rig fleet
≈₡26k/min. Idle-online ends Titanium Reach + 1 Mk3 — Mk3/Prospector are
idle/run-2 content in run 1, Platinum is active/mixed content.

Verification:
- Active vs idle: prestige 5.9× faster than idle-online, 24× faster in
  wall-clock than idle-offline. Per-unit: expedition ₡300/min vs one Mk1
  ₡60/min = 5.0× at start; ≈5.4× (Hauler vs Mk2) mid-run; ≈3.6×
  (Prospector vs Mk3) late — see §8 on the frozen ~8× target.
- Dead zones: longest gap between purchases in first 30m (active/mixed)
  1.8m; plus an expedition decision every ~60s with 2–3 events. No >3m
  dead zone early. Claim-saving stretches are the longest gaps by design.
- No softlock: expeditions are free (no fuel/upkeep/debt), worst-case
  no-tap haul after −15% event ≈₡210 on Claim 1, tutorial first haul
  floored at ₡220 so ₡100+220 ≥ ₡300 first rig guaranteed; idle XP trickle
  reaches every Mining gate; offline cap only slows, never blocks.
- Sensitivity: ±20% expedition yield moves active prestige ≈55–80m;
  ordering of profiles unchanged. Variance/events not modelled.

## 8. Conflicts / decisions for coordinator

1. Tier-cost chain ×8–12 cannot fit inside a 1M lifetime AND a Claim-2
   unlock at ~2m: rigs obey it (×8, ×8), ships mostly (×6, ×8), claims
   deliberately don't (600 → 45k → 90k → 1.8M). Strict chain ⇒ Platinum/
   Voidrunner unreachable pre-prestige. Recommend accepting as specced.
2. First-rig subsidy: first Mk1 ₡300 vs base ₡3,000, then
   3,000×1.15^(owned−1). Without it, first rig in 2m forces rig payback
   <7m and prestige in ~35m. Cost growth read as per-tier owned count,
   not global; skill +2% read as (lvl−1)×2%.
3. Frozen "~8× idle at equal tier" is met early (5×) and as a profile
   ratio (5.9× online, 24× offline wall-clock), but late per-unit ratio
   is 3.6–5.4× vs the top rig, and ~1.9× vs the whole fleet at prestige.
   Closing to 8× late needs expedition bases ~×1.6 or Mk2/Mk3 yield cuts,
   either of which breaks idle pacing above. Flagging, not silently fixing.
4. Rift ₡1.8M + run-2 pacing unsimulated; tune after first playtest.
