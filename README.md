# Voidclaim Tycoon

A gothic-cute space mining tycoon game: active expeditions, idle rigs, skills that grow by doing, and endless prestige under new charters. Simple surface, exciting depth.

**Status:** Live as a hosted Muse space (`voidclaim-tycoon-2`), v16. This repository is the project's design archive — specs, build briefs, reviews and balance tooling. The playable game's source lives in the hosted space, not in this repo.

## What's here

- `ARCHITECTURE.md` — frozen architecture and core loop (source of truth)
- `BUILD-SPEC.md` — build specification
- `ART-BOOK.md` — art direction (gothic-cute-futuristic) and cast
- `VOIDENGINE-SPEC.md` — engine spec (WebGL2 + Three.js, performance budgets)
- `SOUND-DESIGN-SPEC.md` — procedural WebAudio, cathedral-reverb sound pillar
- `SKILLS-TECH-SPEC.md` — skills, perks and the rose-window tech tree
- `CUTSCENE-SPEC.md`, `CONTROLLER-SUPPORT.md`, `UI-OVERHAUL-SPEC.md`
- `spec/` — economy and progression specs, plus `A-economy-sim.py`, a stdlib-only Python balance simulation whose constants mirror Spec A
- `build/` — production briefs and QA checklist
- `review/`, `frr-review/` — expert review reports
- `PM-REVIEW-V1.md`, `CODE-REVIEW-V1.md`, `FRR-REVIEW-V1.md`, `CODEBASE-REVIEW-2026-12-21.md` — review findings
- `assets/` — concept art (local repo only; the GitHub copy of this repo is text-only)

## Notes

- Offline earnings: capped at 8h at 50% rate (ARCHITECTURE.md is canonical).
- The GitHub mirror holds the text files; binary art assets are tracked in the local repo only.

## License

MIT — see `LICENSE`.
