// Save-migration registry (CANNIBALISE-PLAN: "Save schema versioning
// with migrations — non-negotiable"). Shared by BOTH save backends: the
// client load/import path (via sanitizeState in logic.ts) and the
// standalone localStorage backend (api.ts get_state).
//
// MIGRATIONS[n] upgrades a version-n save to version n+1. On load,
// migrateState runs the migrations stepwise (v1→v2→v3…) BEFORE any
// sanitise/clamp. Sanitise/clamp remains the corruption fallback for
// unreadable saves, never the upgrade path for valid old ones.
//
// Every future GameState shape change must ship with: a version bump in
// data.ts (CURRENT_SAVE_VERSION), a migration here, and a fixture test
// loading a real save from the previous version.
import { CURRENT_SAVE_VERSION, freshState, type GameState } from "./data";

type RawState = Record<string, unknown>;
type Migration = (state: RawState) => RawState;

function isPlainObject(v: unknown): v is RawState {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/**
 * Additive repair: deep-fill any missing TOP-LEVEL fields from the
 * freshState() defaults. Existing fields are never overwritten — a
 * reachable state passes through field-for-field.
 */
function fillMissingTopLevel(state: RawState): RawState {
  const defaults = freshState() as unknown as RawState;
  const out: RawState = { ...state };
  for (const key of Object.keys(defaults)) {
    if (out[key] === undefined) out[key] = deepClone(defaults[key]);
  }
  // Exception: lastSeenEpochMs is a timestamp, not content. The fresh
  // default (0) would manufacture a bogus "away since 1970" gap and a
  // huge offline grant; the pre-migration behaviour for a missing stamp
  // was "no elapsed time" (the backend falls back to now). Fill with
  // the migration moment to preserve exactly that.
  if (state.lastSeenEpochMs === undefined) out.lastSeenEpochMs = Date.now();
  return out;
}

export const MIGRATIONS: Record<number, Migration> = {
  // v1 → v2: pre-versioning saves carried no reliable shape guarantees;
  // the only honest upgrade is the additive top-level fill. (Saves in
  // the wild start at v2; this entry exists so a missing/unreadable
  // version — treated as the oldest supported — still runs the full
  // stepwise chain.)
  1: (state) => {
    const out = fillMissingTopLevel(state);
    out.version = 2;
    return out;
  },
  // v2 → v3: no shape change in v17 Phase 1 — the migration is the
  // additive repair itself: fill any missing top-level fields from
  // freshState() defaults and stamp the new version.
  2: (state) => {
    const out = fillMissingTopLevel(state);
    out.version = 3;
    return out;
  },
  // v3 → v4 (v17 Phase 2): additive fill of the Phase-2 fields —
  // rigNames, veinPityRuns, seededGambleUsed, dailyCandle — from the
  // freshState() defaults. Existing fields are never overwritten.
  3: (state) => {
    const out = fillMissingTopLevel(state);
    out.version = 4;
    return out;
  },
  // v4 → v5 (v17 Phase 3): additive — settings.gameyJuice defaults to
  // "full" (filled from freshState settings where the whole settings
  // block is missing; sanitizeState also defaults it inside settings).
  4: (state) => {
    const out = fillMissingTopLevel(state);
    out.version = 5;
    return out;
  },
};

/** The oldest save version this build can upgrade from. */
export const OLDEST_SUPPORTED_VERSION = Math.min(
  ...Object.keys(MIGRATIONS).map((k) => Number(k)),
);

/**
 * Run the migration chain stepwise from the save's version up to
 * CURRENT_SAVE_VERSION. No-op for current saves. A missing/unreadable
 * version is treated as the oldest supported version (all migrations
 * run). Never throws: on any unexpected failure the input is returned
 * unchanged so the existing clamp/recovery behaviour still applies.
 */
export function migrateState(raw: unknown): unknown {
  try {
    if (!isPlainObject(raw)) return raw;
    const rawVersion = raw.version;
    let version =
      typeof rawVersion === "number" && Number.isFinite(rawVersion)
        ? Math.floor(rawVersion)
        : OLDEST_SUPPORTED_VERSION;
    if (version > CURRENT_SAVE_VERSION) return raw; // newer save: leave it alone
    if (version < OLDEST_SUPPORTED_VERSION) version = OLDEST_SUPPORTED_VERSION;
    let state: RawState = raw;
    while (version < CURRENT_SAVE_VERSION) {
      const step = MIGRATIONS[version];
      if (!step) break; // gap in the chain: stop rather than guess
      state = step(state);
      const stamped = state.version;
      version =
        typeof stamped === "number" && Number.isFinite(stamped) && Math.floor(stamped) > version
          ? Math.floor(stamped)
          : version + 1;
    }
    return state;
  } catch {
    return raw;
  }
}

export type { GameState };
