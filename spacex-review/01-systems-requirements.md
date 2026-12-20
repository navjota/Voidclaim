# FRR Review 01 — Systems / Requirements Engineering
**Subject:** Voidclaim Tycoon, shipped source `~/workspace/ts-spaces/voidclaim-tycoon-2/` (App.tsx 2,300 lines; game/{data,content,logic,engine,audio,fallback2d}.ts; api.ts; server/src/{actions,schema}.ts) — read in full.
**Spec baseline:** `ARCHITECTURE.md` (frozen v1), `BUILD-SPEC.md` (coordinator resolutions), `spec/A-economy.md`, `spec/B-progression.md`, `spec/D-qa-fun.md`, `spec/tech-tree.md`, `spec/skills-expansion.md`, `spec/power-ups.md`.
**Exclusions honoured:** CODE-REVIEW-V1 P0/P1 performance findings (5 Hz rebuild cascade, reverb IR churn) were verified **landed, not regressed** — App.tsx sync effect now depends on granular fields only (App.tsx ~228–248), audio.ts caches one IR per sector, engine.ts disposes geometries. Not re-reported. PM P0 fixes verified present. PM P1 items are in flight by another worker; overlaps are marked.

**Method note on spec conflicts:** Where A and B disagree, BUILD-SPEC resolutions govern (A's economy/gates adopted; B's events; frozen-safe Engineering defaults). Findings cite the governing source.

---

## Findings

### SYS-01 — Major — Cumulative event losses can reach −30% of haul; spec cap is −10% of haul total
- **Spec:** ARCHITECTURE.md frozen: "Events never take >15% of haul." BUILD-SPEC resolution: "Events: B's 14 events, loss cap −10%". B §4: "losses capped at −10% H" (H = haul value).
- **Code:** `App.tsx chooseEvent()` clamps **per event**: `haulDelta = Math.max(-0.10, haulDelta)`, then accumulates `e.haulMod += haulDelta` across 2–3 events. `logic.ts resolveHaul()` floors only the total: `eventMod = Math.max(-0.3, opts.eventMod)`.
- **Divergence:** Spec cap −10% (total) vs code −30% (worst case, 3 failed events). The per-event clamp looks compliant; the accumulation is not.
- **Impact (plain language):** A player who fails every event on a 3-event run loses nearly a third of the haul — triple what the game promises ("you can never lose more than 10%", Help card A). Breaks the cosy/no-punishment pillar on the exact number the UI advertises.
- **Judgement:** Defect (not documented anywhere as intentional).
- **Corrective action (≤3 changes):** (1) In `resolveHaul`, floor `eventMod` at −0.10 instead of −0.30. (2) Optionally clamp the running `e.haulMod` at −0.10 in `chooseEvent` so the HUD estimate stays honest mid-run.

### SYS-02 — Major — Charter honours (lifetime-shard thresholds) mostly unimplemented, but advertised in the UI
- **Spec:** B §5 / tech-tree §6: lifetime-shard thresholds — 10: start ₡500 · 25: start with 1 free Mk1 rig (+15✦ per tech-tree) · 50: event success +5pp · 100: Claim 2 pre-unlocked · 200: offline cap 12h · 400: "Charter Legend" title/trim. Shards never spent.
- **Code:** `logic.ts doPrestige()` implements only **10** (`credits = lifetimeShards >= 10 ? 500 : 100`) and **100** (`claimsUnlocked = [1,2]`). No free rig at 25, no check bonus at 50 (`derive().checkBonus` has no shard term), no offline-cap term at 200 (`offlineCapHours` derives only from perks/tech), no 400 honour. Yet `App.tsx PrestigeSheet` states: "Charter honours at 10/25/50/100 lifetime shards: richer starts, a free rig, luckier checks, a pre-chartered claim."
- **Divergence:** 4 of 6 thresholds missing; UI text claims the set exists.
- **Impact:** Long-term players crossing 25/50/200 shards get nothing the game told them they earned — a broken promise in the prestige loop, the game's core retention engine.
- **Judgement:** Defect (partial implementation; no doc records the cut).
- **Corrective action (≤3 changes):** (1) `doPrestige`: at ≥25 grant `rigs.mk1 += 1`. (2) `derive`: add +5 check when `lifetimeShards >= 50`, and `offlineCapHours` floor of 12 when `lifetimeShards >= 200`. (3) Either implement the 400 title or correct the PrestigeSheet copy to list only shipped honours.

### SYS-03 — Major — Server save validation does not implement the adopted anti-edit / monotonicity defences
- **Spec:** BUILD-SPEC adopts D §2 defences: "server validates save ranges", prestige txn integrity, monotonic `prestiges/shards/lifetimeCredits`. D §2 save-editing row: inflated blob → rejected, prior state intact. (D §8 caveat: if storage is dumb, state so in the build report — the shipped server is not dumb; it actively clamps.)
- **Code:** `server/src/actions.ts clampState()` clamps ranges only — shards/lifetimeShards to **100,000**, credits to 1e15. `save_state` accepts any clamped blob: no monotonic check against the stored save, no shard-plausibility vs prestiges/lifetime, no claims⊆tiers or perk/tech-id validation. Client `sanitizeState()` (logic.ts) likewise does not validate claims/perks/tech ids. The Settings import path feeds the same unchecked route.
- **Divergence:** Spec requires reject/clamp-to-plausible; code permits a hand-edited/imported save with 100,000 shards = **+300,000% yield** (`derive`: `1 + 0.03 * shards`), collapsing the entire prestige economy.
- **Impact:** Single-player, so no third party is harmed — but the adopted exploit defence simply isn't there; any shared/compared progress is meaningless, and an accidental corrupt import can silently inflate a legitimate save.
- **Judgement:** Defect against an explicitly adopted requirement.
- **Corrective action (≤3 changes):** (1) In `save_state`, load the stored save and clamp `shards/lifetimeShards` to `floor(sqrt(lifetimeCredits/10000)) + prestiges`-plausible bounds (or stored value, whichever route is simpler). (2) Reject/clamp `runLifetime ≤ lifetimeCredits`. (3) Whitelist `claimsUnlocked ⊆ [1..5]` and `tech.owned ⊆ TECH_NODES ids` in `sanitizeState`.

### SYS-04 — Major — `pendingExpedition` anti-reroll/resume is stored but never resumed
- **Spec:** BUILD-SPEC schema amendment: `pendingExpedition:{claimId,seed,startedAt,stage}` "for resume/anti-reroll". D §2/§5: reload mid-expedition → same seeded events, never a new roll; seed from `stats.expeditions` incremented **at launch**.
- **Code:** `App.tsx launchExpedition()` writes the marker and increments `stats.expeditions` at launch (correct), and the seed derivation `seed = stats.expeditions + 1` at launch is consistent. But on load (App.tsx ~193) the marker produces only a toast — "Expedition resumed where you left it" — and **no expedition is reconstructed**. The marker's `haulMod/eventIdx/tapBonus` are also never updated after launch, so even the stored state is stale. The player simply launches a fresh expedition with a new seed.
- **Divergence:** Requirement is resume-with-same-seed; implementation is a marker plus a misleading toast.
- **Impact:** The anti-reroll defence fails its acceptance test (D §5.2: "Launch, note event 1, reload ×3 → same event"). A player can reroll a bad run by reloading. The toast actively misinforms.
- **Judgement:** Defect.
- **Corrective action (≤3 changes):** (1) On load, if `pendingExpedition` exists, rebuild the Expedition object from its seed/claim (same code path as launch, without incrementing stats). (2) Update the marker's `haulMod/tapBonus/eventIdx` at each event resolution. (3) Until (1) ships, change the toast text so it does not claim a resume happened.

### SYS-05 — Major — Deb's Borrowed Map consumable is consumed but its effect is never applied
- **Spec:** `data.ts` blurb (player-facing contract): "Richer ore, one extra event." power-ups.md §3: "rare-ore share doubled and one extra event decision (3–4 total)".
- **Code:** `App.tsx launchExpedition()`: the map is detected, recorded in `pendingExpedition.consumable`, and **deducted** in the launch mutation — but event `count` is computed without it (`claim >= 3 && rand() < 0.55 ? 3 : 2`) and nothing modifies rare chance / ore mix for it.
- **Divergence:** Paid-for (dropped/earned) item, zero effect.
- **Impact:** Players spend a scarce consumable and receive nothing — the worst kind of systems bug: silent, costly, trust-eroding.
- **Judgement:** Defect.
- **Corrective action (≤2 changes):** (1) When the map is armed, `count += 1`. (2) Apply the richer-ore half (e.g. force/boost `richVein` roll or +rareChance for that run) — or, if the ore half is cut, change the blurb to match reality.

### SYS-06 — Minor — Lumen economy diverges from tech-tree §2 in both directions
- **Spec:** tech-tree §2 sources: expedition +1 · first expedition +3 bonus · **skill level-up +3** · claim unlocked +8 · first-seen event +2 · rig milestones 5/10/20/30 +5 each · chapel trickle +1/15 min at ≥3 rigs.
- **Code:** `finishExpedition()` grants +1/expedition, +2/new event, **+3 on first clear of each claim** (via `sceneViews claim-N` — not a specced source; claim income is supposed to be the +8 on unlock, which `buyClaim()` also grants — so claims pay twice in different amounts). **No +3 on skill level-up anywhere** (`grantXp` returns level-ups; no Lumen hook). Trickle, rig milestones, and claim +8 all match.
- **Impact:** Run-1 Lumen totals drift from the simulated ~165✦ budget (tech-tree §8 pacing assumes level-up income); tree pacing will feel slower for skill-heavy play and faster on claim-hopping than designed.
- **Judgement:** Defect (undocumented).
- **Corrective action (≤2 changes):** (1) Award +3✦ per level-up in the `grantXp` call sites in `finishExpedition`. (2) Remove the un-specced +3 first-claim-clear, or document it as the tutorial bonus restricted to claim 1.

### SYS-07 — Minor — Charter/sector secondary effects missing; prestige keep-list has one leak
- **Spec:** B §5 sector cycle: mix bias +5pp per sector (Ice→Nickel, Crystal→Titanium, Derelict→Platinum) plus event weights ×2. skills-expansion §6.4: prestige keeps skills/perks/Callings; power-ups §7: cooldowns reset on prestige.
- **Code:** Sector event weighting **is** implemented (launch: Ice weights events 2/6, Crystal 10/13, Derelict 11/7/8 — matches B). Mix bias is **not** (no sector term in `resolveHaul`/`CLAIMS` selection). `doPrestige` correctly resets credits/rigs/ship/claims/upgrades/tech, refunds 30% Lumen, keeps skills/perks/calling/consumables/unlocks, and resets `abilities.readyAt` — but `seenEvents` is kept, so the +2✦ first-event Lumen (specced as per-run income, tech-tree §2 budget "up to +28/run") can never be earned again in later runs.
- **Impact:** Small pacing/flavour losses that compound across prestiges; run-2+ Lumen income is structurally below the tech-tree budget.
- **Judgement:** Defect (minor; sector mix bias may be a deliberate simplification, but it is documented nowhere).
- **Corrective action (≤2 changes):** (1) Reset `seenEvents` in `doPrestige` (keep `sceneViews` for vignettes). (2) Either add the +5pp sector ore bias in `resolveHaul` or record the cut in BUILD-SPEC.

### SYS-08 — Minor — Expedition duration can fall to ~18–24s, below the frozen 45–75s band
- **Spec:** ARCHITECTURE frozen: "Expedition duration active: 45–75s". D §5 acceptance: expeditions 45–75s.
- **Code:** Ship base durations are correct (60/55/50/45, A §2), but `logic.ts expeditionDuration()` floors at **18s** and `derive().durMult` floors at 0.4 (Piloting −25 + perks/tech duration cuts stack), and Greg's Wake multiplies a further ×0.75 at launch. A built character runs ~24s Scout expeditions.
- **Judgement:** **Intentional deviation, undocumented in the spec set** — skills-expansion capstones/perks deliberately stack duration cuts, which cannot coexist with a hard 45s floor. The frozen band was never re-frozen after the skills expansion. Flagging for the board to re-freeze, not as a code bug.
- **Corrective action (≤1 change):** Coordinator re-freezes the band (e.g. "45–75s at tier base; ≥18s fully built") in ARCHITECTURE.md, or raises the `expeditionDuration` floor.

### SYS-09 — Minor — Haul variance is ±12%, spec says ±25%
- **Spec:** A §3: "Haul variance ±25% before events/tap."
- **Code:** `launchExpedition`: `variance: 0.88 + rand() * 0.24` (±12%), with an in-code comment acknowledging "(spec ±25% outer)".
- **Judgement:** Intentional deviation, documented only in a code comment — not in BUILD-SPEC. Effect is benign (tighter, cosier hauls; D §6 flags haul swing >±40% as the red line, so ±12% is safely inside).
- **Corrective action (≤1 change):** Record the ±12% decision in BUILD-SPEC so the next reviewer doesn't re-raise it.

### SYS-10 — Minor — Tech-tree node gates (skill/claim/rig) not enforced; several node effects simplified vs tech-tree §3
- **Spec:** tech-tree §2/§3: T1 requires first rig bought; T2 requires Claim 2; T3 fork requires branch skill ≥5; T4 skill ≥6 or Claim 3; T5 skill ≥8 or prestige ≥1. Node effects per §3 tables.
- **Code:** `content.ts` sets every node's `gate: ""`; `logic.ts techStatus()` checks only previous-tier ownership, fork exclusivity, and combo T2-in-both. A player with enough Lumen/credits can light a T5 pane in run 1. Several effects are simplified relative to §3 (e.g. Chapel T3A "Choir Loft" is a flat +20% rigs + power slot instead of the Choir wave/ability; Diplomacy T3A grants Greg's Blessing unlock +5% yield instead of the scheduled Greg visit). **Costs are exact** (see Certified Good).
- **Impact:** The tree's pacing gates — the thing that makes the tree a progression system rather than a shop — are absent; power still arrives in tier order, so the failure is softened, not absent.
- **Judgement:** Defect (gates) / intentional simplification (effects, undocumented).
- **Corrective action (≤3 changes):** (1) Populate `gate` evaluation in `techStatus` for T1 (any rig), T2 (claim 2), T3 (branch skill ≥5). (2) Add T4/T5 gates. (3) Note simplified node effects in BUILD-SPEC.

### SYS-11 — Minor — Power-up unlocks/effects diverge from power-ups.md §2/§7 in three places
- **Spec:** Candleflare unlock = Tech T1 node only. Greg's Blessing unlock = Piloting 5 (per §7 proposal) / effect = 10% of haul units upgrade one ore tier. Void Psalm unlock = prestige ≥1 + 10 lifetime shards (or late tech node), effect = Voidcrystal +50% units + next event gain doubled.
- **Code:** `logic.ts powerUpUnlocked()`: candleflare = `chapel1` **OR `stats.hauls >= 1`** (free after first haul — contradicts its own unlock string "Tech: Drillhead Candles"); gregblessing = tech `dip3a` (matches the shipped tech tree, a legitimate coordinator merge), but its effect in `firePowerUp` is `richVein = true`, not an ore-tier upgrade; psalm = `ships5` OR `lifetimeShards >= 10` (no prestige requirement), effect = +25% pool (the pool-cap-compliant reading — defensible). Cooldowns (90/180/150/120/600/240s), pool cap +25%, Deb-Proof (Negotiation 10), Surge (Mining 10), Overtime (Engineering 10, +100%/60s online) all match spec.
- **Judgement:** Mixed — psalm/gregblessing-unlock are reasonable merges with the shipped tech tree; candleflare's free unlock and gregblessing's effect substitution are undocumented defects against the player-facing unlock text.
- **Corrective action (≤2 changes):** (1) Drop the `hauls >= 1` clause or change Candleflare's unlock text. (2) Change Greg's Blessing blurb to "guarantees a rich vein" (what the code does) or implement the tier upgrade in `resolveHaul`.

### SYS-12 — Minor — Offline report threshold and offline XP trickle under-deliver vs spec
- **Spec:** D §5.4: "<5 min absence → no modal". skills-expansion §6.2: offline XP trickle at 50% rate under the **same 8h cap** as earnings. Server-side earnings themselves are correct (see Certified Good).
- **Code:** `server actions.ts get_state` returns an offline report at `elapsed >= 120` (2 min, not 5). `App.tsx collectOffline()` grants XP as `rates × min(60, minutes) × 0.5` — capped at **60 minutes** of trickle regardless of an 8h absence. Inspiration banking (+10/h, cap 80) is correct.
- **Impact:** Minor: a too-eager modal for short absences, and returning-after-8h players get ~1/8 of their specced offline skill XP.
- **Judgement:** Defect (minor).
- **Corrective action (≤2 changes):** (1) Raise the server report threshold to 300s. (2) Replace the `min(60, …)` XP cap with the capped-seconds value the server already returns.

### SYS-13 — Minor — Reset does not preserve settings (D §3), and Calling switch is never free at prestige
- **Spec:** D §3: "Reset clears progress, keeps `settings`." skills-expansion §2.3/§6.4: perk respec and Calling switch are **free during the prestige ceremony**.
- **Code:** Settings `onReset` replaces state with a full `freshState()` — mute, reverb, accessibility settings are lost. `chooseCalling` always charges ₡50,000 for a switch; `doPrestigeNow` contains only the no-op `st.calling = st.calling; // kept; free switch window noted in UI` — no free window exists. (Perk respec is not implemented at all in the Skills sheet — choices are permanent; the PM review already flags irreversibility copy, so this half is **OVERLAPS P1 (in flight)** only insofar as copy is concerned; the missing mechanic itself is this finding.)
- **Judgement:** Defect (minor ×2, same fix area).
- **Corrective action (≤3 changes):** (1) On reset, carry `settings` (and only settings) into the fresh state. (2) Set a `freeCallingSwitch` flag in `doPrestige` and honour it in `chooseCalling`.

### SYS-14 — Minor — Per-ore value lines in the haul report are distributed by units, not by value
- **Spec:** A §3: haul value comes from the ore mix at frozen prices; the report should account honestly (B §7: "numbers always honest").
- **Code:** `logic.ts resolveHaul()`: total credits are correct (authoritative `claim.haul × multipliers`), but the per-ore display split uses `shares = claim.ores.map(o => o.units)` — unit counts, not unit×price value. On Dust Belt the Iron line shows ~96% of the value though Iron is ~87% of mix value; on the Rift the Voidcrystal line is badly understated.
- **Impact:** Cosmetic accounting only — totals, balances and payouts are unaffected. But the breakdown (now behind the PM P1 disclosure) teaches the player a wrong model of which ore pays.
- **Judgement:** Defect (minor, display-only).
- **Corrective action (≤1 change):** Weight shares by `units × ORES[ore].price` in `resolveHaul`.

---

## Certified good — requirements traced and matching spec (flight-proven)

| Requirement | Spec | Code evidence |
|---|---|---|
| Ore prices 2 / 8 / 30 / 120 / 600, auto-sell, no inventory | ARCH frozen; A §3 | `data.ts ORES` exact; haul totals reconcile with mixes (e.g. Claim 5 mix = ₡18,990 ≈ ₡19,000 nominal) |
| Start state: ₡100, Scout, 0 rigs, skills Lv 1 | ARCH frozen | `data.ts freshState()` exact |
| Rig table: Mk1 ₡3,000 / 0.5 Iron/s (₡60/min), Mk2 ₡24,000 / 0.75 Ni (₡360/min), Mk3 ₡192,000 / 1.0 Ti (₡1,800/min); ×1.15 growth per tier-owned; first Mk1 subsidised ₡300 then `3000×1.15^(owned−1)` | A §1, §8.2 | `data.ts RIGS` + `rigCost()` exact, including the subsidy formula |
| Ship table: costs 0/15k/90k/720k, yield ×1/1.35/1.8/2.5, durations 60/55/50/45, rig ×1/1.2/1.44/1.73 | A §2 | `data.ts SHIPS` exact |
| Claims: costs 0/600/45k/90k/1.8M (deliberate break of ×8–12 chain), Mining gates 2/5/7/10, Rift prestige ≥1, rig mult 1/1.25/1.56/1.95/2.44, haul 300/1,100/2,600/4,800/19,000, XP mult 1/1.4/1.9/2.5/3.2 | A §3 + BUILD-SPEC resolution (A over B) | `data.ts CLAIMS` exact on every field; `buyClaim` enforces credits + Mining + prestige gates |
| XP curve `50 × lvl^1.6`; per-level (lvl−1)×2% for Mining yield / Negotiation price / Engineering rigs; Piloting −1%/lvl | ARCH frozen; A §5 | `data.ts xpToNext()` exact; `logic.ts derive()` exact (Piloting cap −25% follows skills-expansion, superseding A's −20% note) |
| Prestige: threshold ₡1,000,000 run-lifetime; `shards = floor(sqrt(runLifetime/10000))` (1M → 10); +3%/shard applied to yield, price **and** rigs; shards never spent; skills/perks/Calling kept; credits/rigs/claims/ship/upgrades/tech reset; sector advances; 30% Lumen refund | ARCH frozen; B §5; tech-tree §6 | `logic.ts PRESTIGE_AT`, `projectedShards()`, `doPrestige()`, `derive().shardMult` — all exact |
| Offline earnings: server-stamped `lastSeen`, grant-once (restamp+persist before return), 50% rate, cap clamped 8–12h, rate bounded server-side against rig counts, future/negative elapsed clamped to 0 | ARCH frozen; D §2; BUILD-SPEC | `server/src/actions.ts get_state/storeSave/idleRateBound/offlineCapSeconds` — matches, including the grant-once ordering |
| Events: exactly 14 events; every event has a safe option; success % shown pre-choice; check formula `clamp(50 + 5×(lvl − DC), 35, 95)`; DC ladder 2→22 by claim; fail XP ≈ half of success XP in the data table; first expedition scripted to Event #1; no repeat within a run; sector event weighting ×2 | B §4; BUILD-SPEC | `content.ts EVENTS` (14, all with `safe` choice); `logic.ts successChance()` exact; `App.tsx launchExpedition()` seed-1 Glinting Rock, pool splice (no repeats), sector weights |
| Tap-drill: diminishing returns, hard cap +25% (raisable only via tapCap perks/tech) | ARCH; D §2; power-ups §6 | `App.tsx drillTap()` gain decays as `tapBonus → tapCap`; `resolveHaul` clamps tap to `d.tapCap` |
| Power-up pool: single additive pool, `min(pool, 0.25)` in the haul formula exactly as power-ups §6 prescribes; cooldowns 90–600s as specced | power-ups §6 | `logic.ts resolveHaul()` + `data.ts POWERUPS` |
| Tech costs: T1 5✦/₡250, T2 12/2.5k, T3 22/12k, T4 36/60k, T5 55/200k, combo 10/8k; 33 nodes (5 branches × 6 incl. fork pair + 3 combos); fork exclusivity; respec first free then 10✦, 100% Lumen / 0% credits refund | tech-tree §2/§3/§5 | `content.ts TECH_NODES` + `T()` table exact; `logic.ts techStatus()` fork logic; `App.tsx respecTech()` exact |
| Repeatable upgrades: 4 lines, base ₡250/600/600/800, +2 / +4 / +5 / +2.5% per level, cap 10, ×1.15 growth (A's one-time list retired into tech per tech-tree §9.1 coordinator recommendation) | A §4; tech-tree §9 | `data.ts UPGRADES` + `upgradeCost()` exact |
| XP sources: expedition base 40/30/20/25 (Mining/Piloting/Engineering/Negotiation) × claim XP mult; rig purchase Engineering `10 + 2×rigs`; claim unlock 100×tier Mining / 50×tier others; mentorship +50% to lowest skill; Inspiration bank 10/h cap 80, doubles XP until spent; XP bonus ceiling +75% | skills-expansion §6 | `App.tsx finishExpedition/buyRig/buyClaim/collectOffline`; `logic.ts grantXp()` + `derive().xpMult` cap — all match |
| Survey bonus: +2% expedition yield per rig, cap +50% (raisable by tech/perks) | A §1 | `logic.ts derive()`: `min(50 + fx.surveyCap, totalRigs × 2)` |
| Save schema: versioned (v2 = v1 frozen fields + the skills/tech/power-ups amendments, each of which demanded a bump); `pendingExpedition` field present per BUILD-SPEC amendment; autosave on mutation + 15s heartbeat; clamp-never-wipe on both client sanitize and server clamp; corrupt JSON → fresh state, no crash | ARCH; BUILD-SPEC; D §3/§5 | `data.ts GameState/freshState`, `logic.ts sanitizeState`, `server actions.ts clampState`, App.tsx heartbeat interval + save-on-hide |
| First-rig guarantee: ₡100 + floored first haul ₡220 ≥ ₡300 subsidised rig | D §7 | `App.tsx finishExpedition()`: `if (e.seed === 1) credits = max(credits, 220)` |
| No fail state / bankruptcy; balances never go negative on any purchase path checked (rig/ship/claim/upgrade/tech all gate on balance at apply time) | ARCH; D §2 | Purchase handlers in App.tsx |
| Engineering frozen-safe defaults: +2h offline-cap perk (not rate), every-10th-rig-free perk | BUILD-SPEC resolution | `data.ts PERKS.engineering` (Long Rest +2h; Tenth Rig Free) + `App.tsx buyRig` tenth-free logic keyed to perk 15A |

**Known deviation already flagged by the spec itself (not a code finding):** the frozen "~8× active:idle at equal tier" is ~5× per-unit in code, exactly as A §8.3 predicted and flagged for the coordinator. The code faithfully implements A's numbers; the target, not the implementation, is what misses.

---

## FRR Vote

**GO with actions.**

**Single biggest reason:** The frozen core — economy constants, prestige maths, offline model, event/check formulae, save schema — traces to spec almost line-for-line, so the game is fundamentally the game that was designed and simulated; every defect found is a bounded enforcement or completeness gap (worst: SYS-01's cumulative loss cap and SYS-02's missing Charter honours), each fixable in a ≤3-change patch without touching the certified-good core. Actions SYS-01 and SYS-05 should land before the game is promoted to new players; the rest can ride the normal patch cadence.

— Reviewer 1 of 4, Systems / Requirements
