// DRILL combo tuning (v17 tuning patch, 21 Dec 2026 — Nav playtest:
// "reward repeated taps and higher drilling speeds especially earlier
// on… the boost stopping at 2x is a little annoying").
//
// Balance note: the combo multiplies the RATE at which tapBonus
// accrues (App.drillTap). The total tap contribution to a haul stays
// hard-capped by Derived.tapCap (+25%, +40% with the Wide Drill skill
// pick) inside resolveHaul, so raising the combo ceiling cannot move
// the frozen economy totals in spec/A-economy — whose averages already
// assume a good tapper reaches the cap. What changes is feel: active
// tappers now reach the cap sooner and are visibly rewarded for speed,
// especially in the first seconds of a run. No progression gating was
// needed, and no new persisted state (combo is a session float).
//
// Overdrive exception (Resonance Amplifier, below): with the node
// owned the cap itself grows with combo past ×5 — deliberately, per
// Nav's request that ×25 be a real boost, not just a faster route to
// the same cap. The growth is bounded (see overdriveCapBonus) and the
// before/after sim numbers are recorded in BUILD-LOG-V17.md.

/** Combo ceiling: was ×2, now ×5. */
export const COMBO_MAX = 5;

/**
 * Overdrive ceiling (feature patch, 21 Dec 2026 — Nav playtest:
 * "midgame is a bit slower and could handle an increase to the tap
 * boost to maybe 25x. But it should be unlockable."). The Resonance
 * Amplifier tech node (combo4) raises the ceiling to ×25. Without the
 * node, every function in this module behaves exactly as before.
 */
export const COMBO_MAX_OVERDRIVE = 25;

/** The tech node id that unlocks overdrive (content.ts combo4). */
export const OVERDRIVE_NODE_ID = "combo4";

/** Active combo ceiling for a run. */
export function comboCeiling(overdrive: boolean): number {
  return overdrive ? COMBO_MAX_OVERDRIVE : COMBO_MAX;
}

/** Tier thresholds that fire drill.comboTier juice events. */
export const COMBO_TIERS: readonly number[] = [1.5, 2, 3, 4, 5];

/** Extra tier thresholds that only exist while overdrive is owned. */
export const COMBO_TIERS_OVERDRIVE: readonly number[] = [8, 12, 16, 20, 25];

const COMBO_TIERS_ALL: readonly number[] = [...COMBO_TIERS, ...COMBO_TIERS_OVERDRIVE];

/** Tier thresholds for the active ceiling (base list unless overdrive). */
export function comboTiers(overdrive: boolean): readonly number[] {
  return overdrive ? COMBO_TIERS_ALL : COMBO_TIERS;
}

/** No-decay grace after the last tap: 1200 ms → 1500 ms. */
export const COMBO_GRACE_MS = 1500;

/**
 * Decay rate once the grace lapses. Was a flat −0.8/s linear drain;
 * now exponential on the excess (combo − 1): the excess halves about
 * every 1.4 s. Brief pauses barely dent low tiers, while the top tier
 * bleeds fastest in absolute terms, so ×5 is not free to park on.
 */
export const COMBO_DECAY_RATE = 0.5;

// Per-tap combo gain by current-combo band [below, gain]. Front-loaded
// so early tapping pays off fast — ×1.5 in ~4 taps, ×2 in ~7 — while
// the top takes sustained effort (~52 taps total to reach ×5).
const TAP_BANDS: ReadonlyArray<readonly [number, number]> = [
  [1.5, 0.16],
  [2, 0.12],
  [3, 0.09],
  [4, 0.07],
  [COMBO_MAX, 0.055],
];

// Overdrive bands (only consulted when the node is owned): chunkier
// than the base ramp so an elite tapper can realistically climb, but
// the full ×1 → ×25 ascent still takes ~400 taps of sustained speed —
// roughly an entire mine phase at ~8 taps/s. A strong 6 taps/s player
// tops out around ×18–20 in a run; ×25 is earned, never parked on
// (the exponential decay below bleeds the excess fastest at the top).
const OVERDRIVE_BANDS: ReadonlyArray<readonly [number, number]> = [
  [8, 0.09],
  [12, 0.075],
  [16, 0.062],
  [20, 0.052],
  [COMBO_MAX_OVERDRIVE, 0.044],
];

export function comboTapGain(combo: number, overdrive = false): number {
  for (const [below, gain] of TAP_BANDS) if (combo < below) return gain;
  if (overdrive) {
    for (const [below, gain] of OVERDRIVE_BANDS) if (combo < below) return gain;
  }
  return 0;
}

/**
 * Overdrive tap-cap growth: past ×5, every point of combo adds +5
 * percentage points to the effective tap cap (at ×25 the bonus is
 * +100 points, so the cap is 1.25 / 1.40 with max tapCap fx, vs
 * 0.25 / 0.40 today). This is what makes ×25 REAL throughput rather
 * than a faster route to the same cap — but it is bounded three ways:
 * it only exists while the combo is held (decay bleeds it), it only
 * ever applies to the tap slice of a haul (events/pool/idle/offline
 * are untouched), and the absolute ceiling is the ×25 combo itself.
 */
export const OVERDRIVE_CAP_PER_POINT = 0.05;

export function overdriveCapBonus(combo: number): number {
  return Math.max(0, combo - COMBO_MAX) * OVERDRIVE_CAP_PER_POINT;
}

/** Effective tap cap at a given combo (flat tapCap unless overdrive). */
export function overdriveEffectiveCap(tapCap: number, combo: number, overdrive: boolean): number {
  return overdrive ? tapCap + overdriveCapBonus(combo) : tapCap;
}

/** One tick of combo decay (call only after the grace has lapsed). */
export function comboDecayed(combo: number, dtSeconds: number): number {
  if (combo <= 1) return 1;
  return Math.max(1, 1 + (combo - 1) * Math.exp(-COMBO_DECAY_RATE * dtSeconds));
}

/** Ring/bar fill fraction: 0 at ×1 … 1 at the active ceiling. */
export function comboFrac(combo: number, ceiling: number = COMBO_MAX): number {
  return Math.max(0, Math.min(1, (combo - 1) / (ceiling - 1)));
}

/** Ring/bar colour per tier band (was capped at the ×1.9 colour).
 *  Overdrive bands continue past the ×5 pale gold into the voidglass
 *  cyan family — superheat reads as plasma, not more gold. */
export function comboTierColor(combo: number): string {
  if (combo >= 25) return "#FFFFFF";
  if (combo >= 20) return "#6FE7E0";
  if (combo >= 16) return "#5FD4C4";
  if (combo >= 12) return "#7FE8C8";
  if (combo >= 8) return "#CFFAFE";
  if (combo >= 5) return "#FFF1A8";
  if (combo >= 4) return "#B967FF";
  if (combo >= 3) return "#FF4FD8";
  if (combo >= 2) return "#FF8A5C";
  if (combo >= 1.5) return "#FFB347";
  return "#B98A44";
}
