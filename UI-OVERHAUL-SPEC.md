# Voidclaim Tycoon — UI Overhaul Spec (FROZEN)

Written 21 Dec 2026 (Australia/Sydney), from Nav's iPhone screenshot of the live game
(v14, after P0/P1 + SpaceX Must-Fix patches). Scope: layout / HUD / panels ONLY.
No gameplay, economy, balance, content or save-format changes. Gothic-cute art
direction (ART-BOOK.md palettes, fonts, arch/brass/candle motifs, theme.css vars) stays.

## Diagnosis (verified in client/src/App.tsx + theme.css, not just the screenshot)

1. **Vertical text bug** — the header credits block (`flex-1 min-w-0` button) is
   squeezed to ~20px by the shrink-0 right cluster (Shards pill + Lumen pill +
   sector pill + 44px "?" + "Settings" pill). Its sub-line "+1/s from rigs" wraps
   one character per line down the left edge; the credits number is clipped away.
2. **Top HUD clutter/duplication** — 5 elements compete in the top bar; Help also
   exists in the bottom nav. Sector name duplicates the scene's job.
3. **Dead space / scene too small** — the 3D scene reads as ~25% of the screen;
   a dark empty band sits between the top bar and the scene content, and the
   below-scene column (claim chips + CTA row + loadout block) is tall and stacked.
4. **Loadout duplicated** — equipped power-up (Candleflare) renders as a w-14
   button beside the CTA AND again in HomeLoadout ("Candleflare · equipped"),
   plus a separate "Next unlock" line.
5. **Warped consumable card** — `.arch-card` uses percentage horizontal radii
   (`46% 46% … / 22px …`); on a wide, short row that bends the right edge into an
   ellipse and the "Use" button bursts out of the frame.
6. **Competing hints** — the Next Goal line (above scene) and HomeLoadout's
   "Next unlock" line compete; neither is clearly subordinate.
7. **Bottom nav** — functionally fine (Rigs/Skills/Tech/Prestige/Help); keep,
   restyle lightly for consistency.

## Frozen layout (portrait phone, 390×844 reference)

- **Zone 1 — Slim top bar (one row, ≤56px):** left = credits total (big, never
  clipped; min-width guaranteed, `flex-none` basis) with the idle-rate sub-line
  rendered horizontally on ONE line (truncate with ellipsis, never wrap).
  Right = two compact currency chips only: ◆ Shards, ✦ Lumen (tap = existing
  currency explainer, unchanged). Sector pill REMOVED from the bar (sector is
  conveyed by the scene + claim chips). "?" and "Settings" pills REMOVED from
  the bar; Help stays in bottom nav; Settings moves into the Help sheet as a
  "Settings" entry at its top (opens the existing Settings sheet) — one menu
  door for both. Gamepad Start → Settings shortcut stays.
- **Zone 2 — Scene (the game is the main surface):** scene section flex-grows to
  fill all remaining vertical space between top bar and action zone; target
  ≥45% of viewport height on the home screen. No dead band: the column is
  top-bar → scene → action zone → bottom nav with no spacer gaps. The single
  hint line (Next Goal) moves ONTO the scene as a bottom-left overlay chip
  (coachmark styling, pointer-events-none, max one line, truncated) — it no
  longer takes a layout row. Toasts/floaters/progress overlays stay as-is.
- **Zone 3 — Action zone (compact, ≤ ~150px in idle):** claim chips row
  (unchanged behaviour), then ONE row: [Launch Expedition CTA — keeps its size
  and prominence] with the equipped power-up(s) as small icon buttons on its
  left (existing behaviour). Below it, ONE slim loadout strip (single row,
  horizontal scroll if needed): equipped power-up name(s) · consumable(s) with
  Use button · next-unlock teaser as one dim segment. The separate "Loadout"
  heading block, the duplicated equipped pill, and the separate next-unlock
  line are removed. During flight/mine/event/report phases this zone keeps the
  existing phase controls (Pebble status / DRILL + Abort / event note / Back
  to the chapel) unchanged.
- **Zone 4 — Bottom nav (unchanged structure):** Rigs / Skills / Tech /
  Prestige / Help, same icons+labels, same badges and gating (Prestige
  mid-expedition disable, perk/rig/prestige dots). Restyle only: consistent
  icon size and label size, active state unchanged.

## Card fix (applies wherever the wide-row arch shape is used)

- Wide, short cards/rows must not use percentage horizontal border-radius.
  Add a wide-row variant (e.g. `.arch-wide`) with pixel radii in the same arch
  language (e.g. `22px 22px 14px 14px / 18px 18px 14px 14px`) and apply it to
  the HomeLoadout/consumable rows; the consumable row must lay out as
  [icon+name+desc … Use button] inside the frame at 390px with no overflow,
  no bend, button fully inside the border. Square-ish cards keep `.arch-card`.

## Patch plan (sequential, background, ≤3 changes each, live stays playable)

- **Patch A (→v15):** (1) slim top bar per Zone 1 (credits never collapses;
  idle-rate one line); (2) Settings entry added to Help sheet, "?" + Settings
  pills removed; (3) scene-first layout per Zone 2 (flex fill, no dead band,
  Next Goal becomes scene overlay chip).
- **Patch B (→v16):** (1) single loadout strip per Zone 3 (dedupe equipped,
  fold next-unlock in as dim segment, drop Loadout heading block);
  (2) `.arch-wide` card fix incl. consumable row layout; (3) bottom nav
  restyle per Zone 4.
- No Patch C unless verification fails; fixes go in the failing patch's slot.

## Invariants (grep-verify after every patch, do not regress)

- 5Hz rebuild fix, audio click fixes, all PM P0/P1 fixes, SpaceX Must-Fix
  v10–v14 (save survival, sequence numbers, import hardening, expedition
  resume, 2D fallback, engine.dispose) — all intact.
- Save schema stays version 2; no save-format change; Nav's live save
  (Dust Belt selected, 6 Lumen, Nickel Shoals next) must load unchanged and
  be confirmed after each swap.
- Currency chips still open their explainers; first-earn toasts unchanged;
  coach mark precedence over the hint line unchanged (hint hides while coach
  shows — the overlay chip inherits this rule).
- Performance: no new heavy effects, no new timers/rebuild loops; DOM node
  count on home screen must not grow (target: shrink).

## Verification (before calling any patch done)

- Probe at iPhone portrait viewport 390×844: load, play the first minute —
  launch an expedition, drill, open Rigs and Help sheets, use Settings via
  Help. Confirm: no vertical text anywhere; credits fully visible; scene
  ≥45% of viewport height with no dead band; loadout appears exactly once;
  consumable card rectangular-arch with Use inside the frame; Launch CTA
  prominence kept; bottom nav intact.
- Screenshot before/after at the same viewport, saved under
  ~/workspace/space-mining-tycoon/ui-overhaul/.
- Save check: after each swap, load the live game state and confirm Nav's
  progress (claims, Lumen, sector) is intact.
- Honest label: builder probes are desktop-class; Nav's iPhone check of the
  home screen is the final verdict.
