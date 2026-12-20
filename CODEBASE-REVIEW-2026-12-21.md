# Voidclaim Tycoon — Codebase & Repo Review

**Date:** 21 Dec 2026 (Australia/Sydney)
**Scope:** Local project folder `~/workspace/space-mining-tycoon` (git repo, 2 commits, 54 tracked files) and GitHub repo `navjota/Voidclaim` (private). The playable game is a hosted Muse space (`voidclaim-tycoon-2`); this repo holds its design/build documentation, one Python economy sim, JSON data, and art assets — not the game source.

## Summary

**Overall verdict:** A well-organised *design archive* in good shape for a two-day-old project, but not yet a real codebase: there is no game source, no README, no LICENSE and no .gitignore, and the GitHub copy is a text-only subset of the local repo. The one piece of executable code (the economy sim) runs cleanly and matches its spec. The brand cleanup is verified complete on both copies. The main risks are documentation drift — three overlapping spec systems, one hard contradiction on the offline cap, and stale handover/version references.

**Top 5 findings:**

1. **No game source in the repo.** The actual Voidclaim Tycoon code lives only in the hosted space. If the space were lost, this repo could not rebuild the game — it documents intent, not implementation.
2. **Offline-cap contradiction:** ARCHITECTURE.md (frozen) and BUILD-SPEC.md say offline earnings are capped at **8h @ 50%**; SKILLS-TECH-SPEC.md rule R7 says the offline cap is a **hard ceiling of 12h** at 50%. One of these is wrong and the frozen doc should win explicitly.
3. **GitHub ≠ local.** GitHub holds 44 files; local holds 54. The 11 binary images (8 art .webp + 3 UI-overhaul .png) exist only locally (connector push is text-only), and GitHub has an extra **empty README.md** that the local repo does not track — the two copies have already diverged in both directions.
4. **Missing basics:** no README (locally), no LICENSE, no .gitignore. `hidden_files/mustfix-baseline-save.json` — internal bookkeeping — is committed and pushed.
5. **Brand cleanup verified complete.** Zero SpaceX / GTA / Xbox / PlayStation / Nintendo / DualSense / Switch Pro mentions remain in local text files or on GitHub (code search: 0 results; old `SPACEX-REVIEW-V1.md` returns 404; the review now lives at `FRR-REVIEW-V1.md` + `frr-review/`). Technical names intentionally kept: Three.js and the `UnrealBloomPass` class name. Note that **Unity/Unreal engine names still appear 33 times** as comparison references (mostly VOIDENGINE-SPEC.md) — technical context, but they are third-party brand names if a stricter sweep is ever wanted.

## 1. Structure and organisation

- **Layout:** 17 Markdown files sit flat at the root (specs, reviews, handover, chronology), with subfolders `spec/` (design specs A–D + expansions + the sim), `build/` (6 implementation briefs), `review/` (4 v1 discipline reviews), `frr-review/` (4 Flight Readiness Review reports), `assets/` (4 finished art pieces + 4 media-generation sidecar JSONs), `ui-overhaul/` (3 before/after screenshots), and `hidden_files/` (1 baseline save).
- **Strengths:** consistent naming (ALL-CAPS for top-level specs, numbered review files), a CHRONOLOGY.md that ties the two days of work together, and a clear paper trail from spec → build briefs → reviews → patches.
- **Weaknesses:**
  - Three overlapping documentation layers (root `*-SPEC.md`, `spec/A–D`, `build/*-brief.md`) cover the same systems; a newcomer cannot tell which layer is current without reading BUILD-SPEC's resolution notes.
  - `assets/` mixes finished art (`art-01…04`) with raw generation sidecars whose filenames are truncated UUID strings (`media-generation-...-1797766790.json`) — opaque and hard to reference.
  - `hidden_files/` is an agent-bookkeeping folder, not project content; it doesn't belong in the repo.
  - Root clutter: process artefacts (HANDOVER-PRODUCTION.md, GAME-DEV-ROOM-PUBLISH.md) sit beside the specs they describe.

## 2. Consistency across the spec documents

- **Three competing "sources of truth":** ARCHITECTURE.md is "Coordinator-frozen", BUILD-SPEC.md calls itself "source of truth", and UI-OVERHAUL-SPEC.md is "FROZEN". BUILD-SPEC does a good job recording its resolutions (economy numbers from spec A adopted verbatim; A's skill gates over B's), but the frozen labels are never formally superseded, so conflicts have to be resolved by reading the coordinator notes.
- **Hard contradiction — offline cap:** 8h @ 50% (ARCHITECTURE.md §, BUILD-SPEC.md exploit defences) vs 12h hard ceiling @ 50% (SKILLS-TECH-SPEC.md R7). This is a player-visible economy number; it should be reconciled in one place.
- **Version drift:** the game is at v16, but documents reference the state they were written against (v10–v16 all appear). UI-OVERHAUL-SPEC.md's header still describes the live game as "v14, after P0/P1 + FRR Must-Fix patches" — true when written, stale now, and nothing marks it superseded. FRR-REVIEW-V1.md similarly assesses "v1 + 3 performance patches" and notes PM P1 fixes were "in flight… not assessed" — those have since shipped.
- **Stale process docs:** HANDOVER-PRODUCTION.md is headed "PAUSED" and describes a production pause and slug uncertainty (`voidclaim-tycoon` vs the assigned `voidclaim-tycoon-2`) that were resolved long ago; CHRONOLOGY.md is titled "(20 Dec 2026)" but contains 21 Dec entries. Neither is wrong in content, but both read as current when they are snapshots.
- **What does agree:** the economy core is consistent — claim costs/gates (600 / 45,000 / 90,000 / 1.8M; Mining 2/5/7/10), ship table, and repeatable-upgrade numbers match across spec A, BUILD-SPEC, and the sim (spot-checked: Nickel Shoals ₡600 @ Mining 2, rig multiplier 1.25; Prospector ₡90,000, ×1.80, 50s, ×1.44). The brand cleanup edits introduced no dangling references: no document still points at `SPACEX-REVIEW-V1.md` or `spacex-review/`.

## 3. The Python sim — `spec/A-economy-sim.py`

- **Runs:** yes. `python3 spec/A-economy-sim.py` exits 0 with no dependencies beyond the standard library (`math`). It simulates four player profiles (active / mixed / idle / idle_offline) to the 1M-credit prestige mark and prints milestone timings, end states, and purchase logs.
- **Results are sane and spec-faithful:** active prestiges in ~66 min, mixed ~192 min, idle ~387 min, idle-with-offline ~1,575 min — the intended active:idle spread. All design constants (claims, ships, rigs, repeatables, upgrades, XP curve `50·l^1.6`) match spec/A-economy.md's tables.
- **Issues (all minor; no crashes or wrong results found):**
  - No tests, assertions, CLI arguments, or `if __name__ == "__main__"` guard — the four profiles and print statements run at import time, so the file can't be reused as a module.
  - The purchase heuristic's payback thresholds (40 min, or 480 min for idle profiles) are magic numbers embedded in the candidate filter, undocumented in spec A.
  - Milestone output is inconsistent across profiles: the idle profile never sets a `claim4` mark (it prestiges from Titanium Reach), so its marks dict silently has one fewer key — easy to misread as a bug in the game rather than the harness.
  - Output is raw dict/list dumps (81 purchases truncated to 40 with a hand-rolled "... total N") — fine for a draft-v1 tuning tool, not for sharing results.
  - Header comment says "Design parameters (draft v1)" — the numbers have since been adopted as final by BUILD-SPEC, so the sim undersells its own authority.

## 4. What's missing for a real codebase

- **The game source.** The single biggest gap (see finding 1). The specs describe a Three.js/WebGL2 engine in detail, but no engine or game code exists in either repo.
- **README.md** — absent locally. (GitHub shows a README.md, but it is a zero-byte file, presumably created with the repo — it documents nothing and isn't tracked locally.)
- **LICENSE** — none. The repo is private, but the art and docs have no stated terms.
- **.gitignore** — none. Nothing harmful is committed yet, but there is no protection against editor/OS files, and no stated policy for the binary assets.
- **The 11 binary images** — 8 art .webp files (cover key art, cast sheet, ship art, sector triptych, plus 4 generation variants) and 3 UI-overhaul .png screenshots are tracked only in the local git repo. GitHub has none of them, so the GitHub copy cannot serve as a backup of the art.
- **Tests/CI** — none, which is proportionate for a docs repo, but the sim would benefit from even a smoke assertion (it is the executable spec for the economy).
- **A doc-status index** — one short page marking each document current / superseded / snapshot would resolve most of §2's drift cheaply.

## 5. Brand-mention cleanup verification

- Local text files (`.md`, `.py`, `.json`): grep for SpaceX, GTA/Grand Theft, Xbox, PlayStation, Nintendo, DualSense, Switch Pro, and a wider franchise set (RuneScape, Stardew, Minecraft, Fortnite, Disney, Marvel, Pokémon, Roblox, Among Us, Star Wars) returns **zero matches**.
- GitHub: code search for SpaceX/GTA/Xbox returns 0 results; `SPACEX-REVIEW-V1.md` returns 404; `FRR-REVIEW-V1.md` on GitHub opens with the cleaned "(aerospace-style board review)" text. The rename is complete in both copies, including internal cross-references.
- **Intentionally kept:** Three.js and `UnrealBloomPass` (the actual library and class the engine spec is built on) appear in 14 files — correct to keep; renaming them would make the spec wrong.
- **Residual, for awareness:** "Unity" (10×) and "Unreal" (23×) remain as engine-comparison references, concentrated in VOIDENGINE-SPEC.md ("Honest limits vs Unity / Unreal / Blender", "Nanite-style", "Lumen-style"). These are technical comparisons, not style borrowing, but they are third-party product names if Nav wants a zero-brand repo. (The game's own currency is also called "Lumen ✦" — an original in-game name that happens to collide with Unreal's lighting system name; worth a conscious keep-or-rename decision.)

## 6. GitHub repo hygiene

- **Commit history:** local git has 2 commits (initial commit; brand cleanup). GitHub's history is those same changes expressed as snapshot operations: the initial 43-file push, the cleanup push, an empty-README commit, and **five separate "Remove old SpaceX-named file (renamed to FRR)" commits** — one per deleted file. History is intelligible but noisy; the five identical delete messages could have been one commit.
- **File list vs local:** GitHub = 44 files (17 root incl. the empty README, 4 assets JSONs, 6 build, 4 frr-review, 4 review, 8 spec, 1 hidden_files). Local = 54 tracked. Delta is exactly the 11 binaries (local-only) plus the empty README (GitHub-only). All 43 shared text files match the cleaned local state (spot-checked FRR-REVIEW-V1.md).
- **Other:** repo is private with description "Game"; default branch `main`; no branches, tags, releases, or issues in use. Author identity on all commits is Navjot Aujla. The local repo's working tree is clean.
- **Sync risk:** because pushes go through a text-only snapshot path, future art or screenshots added locally will silently not reach GitHub. The divergence in finding 3 will grow unless binaries are pushed another way or the repo is explicitly declared docs-only.

## Recommendations (in priority order)

1. Decide what this repo *is*: docs-only archive (say so in a README) or the game's home (then get the actual source exported into it).
2. Reconcile the 8h vs 12h offline cap and mark the losing document superseded.
3. Add README (what the project is, doc map with current/superseded status), LICENSE, and a minimal .gitignore; remove `hidden_files/` from tracking.
4. Resolve the binary gap deliberately — push the 11 images via a route that supports binaries, or record in the README that art lives only in the local repo.
5. Add a one-line smoke check for the sim (run it, assert all four profiles reach prestige) so the executable spec can't silently rot.
