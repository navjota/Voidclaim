# Voidclaim Tycoon — QA / Fun Gate Checklist (prepared 2026-12-20, continuation coordinator)
Builder: voidclaim-tycoon-2 (running at preparation time). Run immediately on builder completion. Source: spec/D-qa-fun.md, build/systems-brief.md, PRODUCTION-PLAN.md.

## A. Minute-2 fun gate (ALL must pass, phone portrait, cold start)
- [ ] 0:00–0:05 Scene alive, one obvious Launch Expedition, 100₡ visible, no tutorial wall
- [ ] 0:05–0:20 Flight/drilling; tap-drill feedback <100ms, sparks + yield counter move
- [ ] ~0:20–0:45 First event choice, plain-language stakes, readable ≤3s, no always-correct option, immediate result
- [ ] 0:45–1:15 Haul auto-sells, credits count up, XP bar moves; earnings explainable
- [ ] 1:15–1:45 Buy first rig (₡300 subsidy price) highlighted/affordable, one tap no confirm, ₡/s >0 within 2s
- [ ] 1:45–2:00 2nd expedition launched or richer-claim goal named; tease shows unlock cost
FAIL if: first purchase >2:00; first decision >30s; >10s watching with nothing to tap; haul changes nothing.

## B. Probe-play opening sequence (scripted)
Launch → drill (tap) → event choice ×2–3 → return/report → haul sold → buy first rig → relaunch.
Record: expedition duration (target 45–75s), events count (2–3), tap bonus (≤+25% cap), credits before/after, XP gained.

## C. Economy verification targets (systems brief / Spec A sim)
- Start credits 100; tutorial/first haul ≥₡220 (no-tap ~82% / good ~125% of base); first rig affordable after expedition 1
- Ore prices verbatim: Fe 2, Ni 8, Ti 30, Pt 120, Void 600 ₡/u
- Mk1 rig: ₡3,000 list but first Mk1 ₡300 subsidy; subsequent 300·? — verify in-game: rig cost growth ×1.15/owned tier; Mk1 output 0.5 Fe/s = ₡1/s online, ₡0.5/s offline rate
- Prestige: threshold 1M run credits; shards = floor(sqrt(run/10k)) (1M → 10 shards, +30% at +3%/shard unspent); active prestige ~62–66 min active play (sim), active:idle ~5.7–5.9× (brief) / Spec D flag band 5–10×
- No softlock; event loss ≤15% haul (Spec D) / systems loss cap ≥−10% haul on fail choices — flag any breach
- Claim 2 (Shoals ₡600 gate, Min lvl 2) reachable ≤15 min active

## D. Performance / viewport budgets
- 60fps target, no sustained >50ms frames at max particles; ≤90 draw calls
- 390×844 portrait primary; also 360×640, 430×932; landscape unbroken
- Targets ≥48px, no h-scroll/overflow, safe areas respected, panels close back to scene
- Battery saver / reduced motion: 30fps mode, minimised shake/particles

## E. Save / offline / integrity
- Save persists across reload (buy, expedition progress, settings); 15s heartbeat save fires
- Mid-expedition reload → same seeded events (seed = stats.expeditions at launch), no reroll
- Offline: 50% rate, 8h cap (mods ≤12h); 1 Mk1 8h = 7,200 Fe = ₡14,400 max; grant once only, reload ≠ 2nd grant; <5 min absence → no modal
- Double-tap buy/prestige → single transaction, balance never negative
- Corrupt/inflated save → rejected or fresh 100₡ + notice, never crash-loop/blank screen
- Export/import JSON round-trip; reset → fresh, settings (mute/reduced motion) kept

## F. Cosy / a11y
- No fail state / bankruptcy reachable; mute persists; colour never sole signal for ore/risk

## G. Ship steps (only after A–F pass or blockers patched ≤3 changes & re-verified)
1. Game Dev Room: add_log (production shipped) + update_status
2. Dev Studio: production-builder → 100/done, production_percent → 100, phase "v1 shipped — fun gate", add_ticker ship note
3. Report: live slug voidclaim-tycoon-2, fun-gate result, known limits, ≤3 next patch ideas for approval (do NOT build)
