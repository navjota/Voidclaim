# Game Dev Room publish brief — Cutscenes + Sound (QA 20 Dec 2026)

For the builder agent with artifact tools (QA subagent had only restore/share/unshare).
Target space: slug `game-dev-room`. Preserve existing tabs and actions
(`get_doc` / `add_log` / `update_status`). Add two tabs: **Cutscenes** and **Sound**.
Phone-readable at 390px, no horizontal overflow (tables scroll inside their container
or stack; long spec text in collapsible sections).

## Source files (post-reconciliation, read verbatim for full content)
- `~/workspace/space-mining-tycoon/CUTSCENE-SPEC.md` (749 lines)
- `~/workspace/space-mining-tycoon/SOUND-DESIGN-SPEC.md` (729 lines)
The unified cue registry (§10 cutscene / §11 sound) is byte-identical in both — publish
it once per tab or cross-link; do not paraphrase cue ids.

## Cutscenes tab — summary card (top), then full spec in sections
- In-engine scenes in VoidEngine (WebGL2 + Three.js), no pre-rendered video ever —
  Navjot chose option 2.
- Director plays authored shots over the live gameplay scene; HUD retained open-world-style in
  vignettes (credits tick, rose-window radar), full-ceremony only for intro/prestige.
- Templates: intro "Keep a light on it" (~14s, Launch live at 1.5s), 14 event vignettes
  (6–10s + choice, 3s short form), Deb (~12s), Greg (~12s), prestige tea ceremony
  (~28s full / ~3.5s short), first-rig sting (~5s), space-noodles ambient vignette (~9s).
- Rigging-lite chibi puppets (transform hierarchies, not skinned), 18-gesture library,
  face atlas, no lip-sync/no VO in v1.
- Everything skippable from frame one; expedition clock pauses in vignettes, rig income
  always runs; commit-before-celebrate for prestige/haul.
- Perf: trades inside tier caps 90/75/55 draw calls, puppet cap 3/2/2 by tier.

## Sound tab — summary card (top), then full spec in sections
- Headline pillar (Navjot, Sun 20 Dec 2026): lots of reverb / spacey sounds —
  cathedral convolution reverb (generated IR per sector, T60 2.8–5.0s) is the room the
  game lives in; UI stays dry so feedback feels instant.
- 100% procedural WebAudio, zero audio files: generative music box / choir / strings /
  bells, sector modes on D, Charter motif 1–3–5–2, adaptive layers by game state.
- Bells are the UI language; failure is slapstick, never a buzzer; Greg snores in
  sub-sine, Deb is a teacup clink + two-note smirk.
- "Cathedral" reverb slider 0–100% (default 70%), per-bus volumes, captions,
  reduced-audio mode; no audio-only information.
- Budgets: ≤32/24/16 voices by tier, one convolver, ≤25KB code, 0 audio bytes.

## add_log entry (exact)
"20 Dec 2026 — Cutscene + sound planning added. Navjot chose in-engine cutscenes
(option 2: staged live in VoidEngine, no pre-rendered video) and lean-swarm sound
design, with explicit direction: lots of reverb / spacey sounds — cathedral reverb is
the headline sonic pillar. QA reconciled both specs: one unified cue registry
(identical in CUTSCENE-SPEC §10 / SOUND-DESIGN-SPEC §11), tier perf caps, caption rule,
sceneViews save amendment, event loss copy −10%. Planning finalized; production
awaiting Navjot's go-ahead."

## update_status (exact)
"Planning finalized + cutscene/sound specs added (QA-reconciled 20 Dec 2026).
Awaiting production go-ahead."

## Verification checklist for builder
- Space loads; existing tabs/actions still work (get_doc/add_log/update_status).
- New Cutscenes + Sound tabs probe-driven open; audit pass; no console errors.
- Mobile 390px: no horizontal overflow on either new tab; summary cards readable
  without zoom; full spec reachable via sections/collapsibles.
- Cue registry ids match spec files exactly (spot-check cue.prestige.peal,
  cue.vignette.noodle-slurp, sfx.dialogue.blip.miner).
