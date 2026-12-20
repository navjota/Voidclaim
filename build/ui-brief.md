# Voidclaim Tycoon — UI/Input Brief (workstream 3/4)

Frozen spec, no redesign. `ART-BOOK.md` supersedes spec C on look (arch sheets, SVG icons not
emoji, §2 palette, round Pebble); also spec C, `CONTROLLER-SUPPORT.md`, `PRODUCTION-PLAN.md`,
`SKILLS-TECH-SPEC.md`. DOM UI over canvas (`aria-hidden`). Candle-warm = mine/safe/alive vs cold
violet void; arch is the UI shape; phone-readable first.

## 1. Portrait layout (one thumb)
`100dvh` + `env(safe-area-inset-*)`; landscape/tablet = centred 520px column, nebula sides, no
second layout. Main view never scrolls; sheets do.

```
HUD 52px: ₡ credits ◆shards ✦Lumen · sector · ⚙48px ; +₡/s + ore chips
CANVAS ~55%h: ship/asteroid/rigs, +₡ floaters; arc+timer in expedition
Context strip 64px: primary CTA 56px full-width (Launch/DRILL!/Collect)
Action bar 72px+safe-bottom: Launch·Rigs·Skills·Tech·Prestige, ≥64×56px
```
Targets ≥48px (choices ≥56, close 48), spacing ≥8px, primary action bottom-centre. Serif display
(system stack), sans body/numbers, tabular-nums; body ≥14px, CTA 17px, credits 22–28px, sentence
case. Tokens: panel `void-800 #171233`, card `void-700`, text `bone-100`, brass `#B98A44`, CTA
candle `#FFB347`+umber label. Sector swap = sky/rock/accent only (1.2s lerp); UI/ore/candle fixed.

## 2. HUD & states
Credits count-up 400ms, 1.2k/3.4M, `+N` floaters ×8, idle `+₡/s` beneath. Toasts below HUD,
queue ≤2, 2.5s, never block CTA. Actions answer ≤100ms.
- **Idle:** CTA `Launch Expedition — {claim} · ~60s`; claim chips (locked greyed + gate text,
  e.g. `₡50k + Mining 5`); power-up slots (1, later 2–3) 48px arch buttons, cooldown sweep.
- **Expedition 45–75s:** CTA `DRILL!` (tap speed-drill, diminishing, +25% cap), combo ×1.0–2.0
  decaying 1.2s; progress arc, phase Fly→Mine→Event→Return, haul chips (ore ×n, live ₡);
  small `Abort (keep 50%)` + inline confirm. No fail state.
- **Return/offline:** haul sheet (§3 Launch); offline sheet "While you were away (6h 12m @50%):
  +₡X" + one-tap Collect (8h cap).

## 3. Arch-sheet panels
Bottom sheets ≤82dvh, pointed-arch top (~18px point), brass rose-disc handle, scrim/swipe/✕
closes, scene visible above. Cards: arch-niche, brass border, rose medallion icon; locked = cold
grey-violet, outline only, gate visible. CTA = arch-top candle pill + brass tracery; secondary
`void-700`+brass; disabled `void-600`, no glow, states shortfall (`Need ₡X more`).
- **Launch:** claim cards (ore shape+label, yield/duration, gate), Launch CTA. Haul sheet here:
  ore rows, total count-up, skill XP, `[Collect ₡X]`, "Buy Rig Mk1 — ₡Y" row when affordable.
- **Rigs:** Mk1 Pebble Pup / Mk2 Rock Hound / Mk3 The Intern cards: SVG chapel-rig, owned,
  ₡/s each+total, next cost ×1.15, Buy ×1/×10. Buy = card pulse + rig drop-in + floater.
  Max 6 rigs drawn, rest `+N`.
- **Skills:** 2×2 rose rings (Mining rust, Piloting cyan, Engineering sage, Negotiation rose):
  level, 10-petal ring (lv5–50), XP bar `50·lvl^1.6`, "+2%/lvl → +N%", next milestone, lv10
  active+charges. Level-up = toast+bloom; choices after haul, never mid-run.
- **Tech:** rose-window tree (§5).
- **Prestige:** locked = progress to 1,000,000 lifetime + projected shards
  `floor(sqrt(lifetime/10000))`, shard ring filling petal by petal; unlocked = resets/keeps
  columns, +3%/shard, next sector, hold-to-confirm 800ms → re-palette + confetti-ore.
- **Settings:** mute, haptics, reduced motion, battery saver (30fps/particles 120/DPR 1.5),
  captions/text size (§8), remap, hold/toggle, stick sens./invert, rumble (off default), one-hand,
  export/import JSON, reset (hold-confirm). Persist `settings{}`; auto-degrade reflects silently.

## 4. Onboarding: first 2 minutes (resumable)
0:00 scene alive, pulsing CTA + sole coachmark style (pill+arrow) "Tap to launch". 0:05 flight.
0:12 mining, "Tap DRILL for bonus!" (combo self-teaches). ~0:30 scripted event, both choices good.
~0:55 haul → Collect (300 subsidy ⇒ rig affordable). 1:05 Rigs badge + "Buy your first rig — it
mines while you're away". 1:30 rig mining, idle ₡/s ticking: payoff shown, not explained. 2:00
coachmarks end forever; Skills/Tech/Prestige one-time dot when relevant. Long-press skips, never
re-show. Session 1 adds only one skill choice + first tech node + Candleflare, in-world, no wall.

## 5. Rose-window tech UI
5 petal branches, tiers T1–T5 outward, T3 fork splits petal (exclusive; plain-language compare
before commit), 30 nodes + 3 combos, Charter Ring (shard thresholds) on rim. Lit = candle pane;
available = brass outline + pulse; locked = cold dim, cost/gate on inspect; far tiers teased.
Recommended node pre-focused: "Light this next?" Pane → detail sheet: lore name + one plain
sentence, ✦+₡ cost, prereqs, `[Light it]` → pane bloom. Pinch/pan + flat-list fallback (also
screen-reader route). Prestige resets nodes, 30% Lumen refund; first respec free.

## 6. Dialogue / event cards
2–3/run; timer pauses, scene dims, camera 1.18. Card slides up (easeOutBack, warm edge): bust
96–128px in arch niche, colour = speaker (Deb plum, Greg indigo, BEEP-3 bone/amber, Clerk
dove/brass), name, 1-line flavour, 2–3 choices ≥56px, honest hints ("Risky: 60% +40% / −15%
max"; loss ≤15%, safe option always, no timer) → result + burst + resume 900ms. Cutscenes: same
card, tap/Confirm advances, hold Back/B skips, idle ticks. Offline = Clerk card.

## 7. Input: one abstraction, three devices
Logic reads `InputAction` only (Confirm/Back/Navigate/Tabs/PowerUp1–4/Camera/Pause/Help).
Last-used device wins; prompts switch live (tap/key caps/pad glyphs by id, generic fallback).

| Action | Touch | Keyboard/mouse | Gamepad (standard) |
|---|---|---|---|
| Navigate | tap/swipe | Arrows/WASD, hover | L-stick/D-pad |
| Confirm/collect | tap CTA | Enter (Space=DRILL in run) | A/Cross |
| Back/close/skip-hold | scrim/swipe/✕ | Esc | B/Circle |
| Tabs/cycle claims | tab bar/chips | 1–5, Q/E | LB/RB |
| Power-ups | slot buttons | Z X C V | LT radial+RT fire |
| Inspect/talk | tap card | F | X/Square |
| Status sheet | sector chip | Tab | Y/Triangle |
| Camera | drag scene (clamped) | drag/arrows held | R-stick, click=reset |
| Pause · Help | gear · ? | P/Esc · H | Start · View |

Gamepad API polled/frame; dead zone 0.15, repeat 350→90ms, trigger 0.4, non-standard =
fallback+remap. First connect: one card, 5 core buttons. Disconnect mid-run pauses ("tap to
continue"), rigs tick, nothing lost. **Focus:** each sheet a graph — single focus, brass arch
outline + candle glow (never colour alone), spatial moves, per-sheet memory, close returns focus
to opener, no traps (Back exits one level, Start = pause). Tech: stick pane-to-pane. DOM focus
mirrors visual; `role=dialog aria-modal`. No device gates content.

## 8. Accessibility
- **Captions:** toggle, default on for dialogue; speaker+line+sound captions (`[bell chime]`,
  `[Greg snores]`) in bar above context strip, never over CTA.
- **Reduced motion:** setting/`prefers-reduced-motion`: no shake/parallax, 120ms fades, bob
  ±1px, ≤40 particles, calmed camera, blooms→fades; reads by silhouette+palette.
- **Text size:** 100/115/130% setting; survives 200% zoom (sheets scroll, labels wrap).
Contrast ≥4.5:1 body; ore/skill/state by shape+label+glow, never colour alone; no flashing
>3/s. `aria-live=polite` credits/haul/level-up (1s throttle), hidden scene status, real
`<button>`s. No mashing (hold/choice QTEs). Haptic 10ms; audio muted until first interaction.

## 9. Simple-surface rules (binding)
One CTA per state; one decision per card. Plain language (lore name + one effect sentence);
honest numbers before committing (shortfalls/caps stated). Staged unlocks, one at a time, in-world
beat; locked = gate shown. Recommended-next over menus of equals. Depth opt-in: ignoring
Tech/Skills still plays core loop; no >3min dead zone/softlock/fail/ads/FOMO. Celebration every
few minutes. QA: 390×844+360×740 (CTA/credits/state in 3s), keyboard+simulated-pad traversal of
every sheet, prompt switching, disconnect pause, pad-only first run + tech node, a11y pass.
