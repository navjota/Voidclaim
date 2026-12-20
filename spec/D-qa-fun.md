# Voidclaim Tycoon — Spec D: QA / Fun / Exploits / Dead Zones

Frozen source: `ARCHITECTURE.md` v1. Nothing here overrides it; conflicts §8.

## 1. Fun gate (ship / no-ship)

Cold playtest, phone portrait, no instructions read aloud. **All** pass, or fix before adding content.

### Minute 2 (0:00–2:00)
| Time | Must happen | Pass test |
|---|---|---|
| 0:00–0:05 | Scene alive, one obvious **Launch Expedition**, 100₡ visible | Taps Launch unprompted ≤5s; no tutorial wall |
| 0:05–0:20 | Flight/drilling; speed-tap adds sparks + yield counter | Feedback <100ms; taps again unprompted |
| ~0:20–0:45 | First event choice, plain-language stakes | Readable ≤3s; no always-correct option; result immediate |
| 0:45–1:15 | Haul auto-sells, credits count up, XP bar moves | Can say what they earned and why |
| 1:15–1:45 | **Buy first rig** highlighted/affordable; idle ticks | One tap, no confirm; ₡/s >0 within 2s |
| 1:45–2:00 | 2nd expedition + richer claim teased with unlock cost | Relaunches or names a goal unprompted |

Fail: first purchase >2:00; first decision >30s; >10s watching with nothing to tap; haul changes nothing; asks "what do I do?" twice.

### Decision cadence
- **Active:** meaningful decision every **15–30s** (2–3 events / 45–75s expedition) + drill-tap agency between. Never >30s pure watching.
- **Between expeditions:** ≤10s to next decision (relaunch / buy / pick claim); default button = sensible next step.
- **Idle check-in (30–60s):** report → one spend decision → launch or leave. Returning player who can't spend/progress = dead zone (§4).
- **Numbers move:** credits, XP, or progress-to-unlock ticks ≥ every 2s while scene visible. Static = broken.
- **Choice quality:** events trade risk/yield/XP (loss ≤15% haul, frozen); some upgrades change kind (speed, event odds, offline), not only +%. Choice dominant in >80% of sim states = rebalance.
- **Cosy:** no fail/bankruptcy, no absence punishment, prestige framed as gain with exact shard math pre-confirm.

## 2. Exploit table

Single-player own save: goal is stopping loops that collapse progression, not policing. Server save is trust boundary. Never punish (no wipes) — clamp/reject silently, keep playing.

| Exploit | Vector | Mitigation | Test |
|---|---|---|---|
| Clock tampering | Device clock +8h; forge `lastSeenEpochMs` | Server stamps lastSeen each save; offline = serverNow − stored, ignore client clock; clamp [0, 8h] @50%; update lastSeen in same write as grant | lastSeen −24h → 8h-cap grant once; reload → 0; future lastSeen → 0 |
| Offline farming | Login/out stacking; idle out-earns active | Grant once per absence, rig count as saved at lastSeen; 50%/8h frozen; report shows "8h max" honestly | 1 Mk1, 8h: 0.5×28,800×0.5=7,200 Iron=14,400₡; 16h = same; 2 reloads ≠ 2× |
| Tap spam | Autoclicker, multi-touch, key repeat | Bonus = cap×(1−e^(−taps/40)), cap ≤+25% base yield/expedition; count ≤~8 taps/s, one touch stream; drill meter shows cap filling | 10 taps ≈+6%, 40 ≈+16%, 200 ≤+25%; 20 taps/s×60s ≤1.25× no-tap haul |
| Save scumming | Reload after spend / before bad outcome; restore old blob | Monotonic server save: reject lower `prestiges/shards/lifetimeCredits/stats.expeditions` than stored (except reset/prestige txn); autosave on mutation incl. event resolution before showing result | Spend, reload → still spent; stale blob → rejected, state unchanged |
| Event reroll | Refresh to reroll event/haul RNG | Seed RNG at launch from `stats.expeditions`, incremented+saved **at launch**; reload resumes/resolves same seeded events, never new roll | Launch, note event 1, reload ×3 → same event/options; same choices = same haul |
| Prestige farming | Prestige at exactly 1M repeatedly; inflate runLifetime | Shards from `runLifetime` only, zeroed in same txn as grant; validate runLifetime ≤ lifetimeCredits, monotonic; sqrt is diminishing (1M→10, 4M→20, 9M→30) — sim checks degeneracy (§6) | 1,000,000 → +10 shards, credits/rigs/claims reset, skills kept, runLifetime=0; instant re-prestige impossible |
| Save editing | POST blob with 10⁹ credits/shards | `save_state` validation: finite non-negative, xp/level consistent, shards plausible vs prestiges+lifetime, claims ⊆ tiers, integer rig counts; reject → keep last good | Inflated blob → rejected, prior state intact, game loads |
| Duplicate race | Double-tap Buy/Prestige/Launch; two tabs | Disable during mutation; balance checked at apply, never negative; monotonic checks on concurrent writes | Double-tap buy at exact balance → 1 rig, balance ≥0; two tabs → no dupes |

## 3. State integrity
- Unknown/future `version`, corrupt/partial JSON → last good or fresh (100₡) + notice, never crash-loop/blank.
- Grants (offline/haul/prestige): compute → persist → animate/report. Interrupted animation never re-grants or loses grant.
- Reset clears progress, keeps `settings` (muted/reducedMotion). Settings persist across prestige.

## 4. Dead-zone risks

| Risk | Where | Guard |
|---|---|---|
| First-rig wall | Min 1–2: haul < rig cost, repeat identical run | 100₡ + haul 1 ≥ first rig cost with change (§7) |
| Tier-gap desert | Claim costs ×8–12: nothing affordable, same claim | ≥1 meaningful affordable buy per ~3 expeditions; progress bar to next claim; skill milestone/upgrade lands mid-gap |
| Double gate | Claim needs credits **and** skill lvl; blocked on one | Show both requirements + progress from start; tune XP so gates arrive together (§6) |
| Rig payback decay | Cost ×1.15/owned, yield linear | Payback <30–60 min own-output at same tier, else tiers/upgrades refresh value |
| Skill plateau | xpToNext=50·lvl^1.6, +2%/lvl invisible | XP bar moves every expedition; level-up toast shows concrete effect |
| Prestige wall | 1M runLifetime, nothing new before it | Shard preview early ("prestige now: +N"); "skills kept" messaged; sector change on prestige |
| Offline trivial/dominant | 8h grant = pocket change or > active session | ≈15–45 min active earnings at same tier; report + one obvious spend |
| Event fatigue | Repeats → autopilot | Pool per tier; no repeat within 3 expeditions |
| Endgame flatline | Post-Voidcrystal Rift, only numbers grow | Sector cycle + shard compounding (v1); flag if prestige interval stops shrinking in sim |

## 5. Acceptance tests (builder passes + reports each)

Seeded RNG + injectable clock in test/sim harness only, unreachable in shipped UI.

1. **Load:** cold → animating scene, 100₡, Launch ≤3s mid-phone; reload → same state; corrupt save → fresh, no crash; no network → clear message + retry, no state loss.
2. **Expedition:** 45–75s, 2–3 events, tap bonus ≤+25%, auto-sell at frozen prices (2/8/30/120/600), credits/XP/stats update + autosave; event loss ≤15% haul over 100 seeded runs; mid-expedition reload → same seeded events.
3. **Buy rig:** insufficient → disabled + cost shown, never negative; buy → next cost ×1.15, idle 0.5 Iron/s/Mk1 (1₡/s), persists; double-tap → one purchase.
4. **Offline report:** lastSeen −1h/−8h/−24h (server clock) → 50% rate, 8h cap, exact §2 math; modal shows hours/ore/credits/cap note; credits applied once pre-dismiss; reload → no 2nd grant; <5 min absence → no modal.
5. **Prestige:** <1M → locked + progress; at 1M → preview +10 shards/+30%; confirm → 100₡, rigs/claims reset, skills/shards kept, sector advances, Rift unlockable prestige ≥1; cancel → no change; double-confirm → granted once.
6. **Persistence:** buy/expedition/settings → kill/reload → restored; 15s heartbeat fires; stale/inflated blob rejected; reset → fresh, settings kept.
7. **Phone viewport:** 360×640, 390×844, 430×932 portrait — canvas top ~55%, one-thumb action bar, targets ≥48px, safe areas, no h-scroll, panels close to scene, legible unzoomed; landscape unbroken; reduced-motion minimises shake/particles; battery saver 30fps; 60fps target, no sustained >50ms frames at max particles.
8. **Cosy/a11y:** mute persists; colour never sole signal for ore/risk; no fail state reachable.

## 6. Balance red flags (sim before sign-off)

Headless seeded sim, 3 strategies: active-only, idle check-ins, mixed (2×10-min active + offline). Time-to-milestone table attached to build report. Flag if:

- Active:idle ratio outside 5–10× (target ~8× frozen) at equal tier.
- First rig unaffordable after expedition 1; claim 2 >15 min active; any claim gap >3× previous gap (active minutes).
- First prestige >4–6h mixed (too far) or <45 min (too cheap); later intervals should shrink ~20–40%/loop then stabilise; always-prestige-at-exactly-1M optimal = degenerate, flag.
- Rig payback >60 min, or rigs <10% income by claim 3 (dead) / >70% (expeditions dead).
- Skill lvl 5 >30 min; time/level >2× between 5-level bands; any of 4 skills starved in normal loop; +2%/lvl irrelevant or dominant vs ×1.15 costs.
- Event option trap (negative EV always) or dominant (best always); haul swing >±40% same-tier run-to-run.
- No-tap active income <60% of max-tap (punishes casual).
- Offline grant outside §4 bounds; Voidcrystal >80% post-prestige income (earlier tiers decoration — only if intentional).
- Display breaks ≥10⁹ (need K/M/B); NaN/overflow in 100-prestige sim.

Tune only within frozen constants (haul sizes, rig base prices, XP/action, event payouts). Frozen-constant change = coordinator re-freeze.

## 7. Numeric sanity (derived; verify in sim)
- Mk1: 1₡/s online; 8h offline cap 14,400₡/rig.
- Active ~8× idle ⇒ ~8₡/s early ⇒ 60s haul ≈400–550₡ incl. events/taps. Price first rig so 100₡+haul 1 buys it with small change.
- Prestige at threshold: 10 shards = +30% permanent — meaningful, not run-skipping.

## 8. Flags for coordinator
1. No pending-expedition field in frozen schema: reroll defence derives seed from `stats.expeditions` at launch — builder confirms mid-expedition resume works, else schema amendment pre-build.
2. §2 validation assumes `save_state` can reject/clamp; if dumb storage, v1 is honour-system — state so in build report.
3. First-rig price/haul size not frozen — §7 are QA requirements; economy spec owns exact numbers.
