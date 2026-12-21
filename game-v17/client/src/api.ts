// Standalone save backend — localStorage edition.
//
// Replaces the Muse server actions (get_state / save_state / reset_game)
// with on-device equivalents exposing the same call signatures and response
// shapes the client was built against. The state validation (clampState and
// its SX-07 allowlists), the offline-earnings grant maths, the SX-06
// sequence/generation ordering gate, and the corrupt-save recovery path are
// ported verbatim from server/src/actions.ts in the source export; only the
// storage layer changed:
//
//   Muse server (SQLite)            Standalone (localStorage)
//   --------------------------      ---------------------------
//   game_save row (primary)    ->   "voidclaim.save"
//   newest save_backup row     ->   "voidclaim.saveBackup"  (one slot)
//   save_meta row              ->   "voidclaim.saveMeta"    ({generation,lastSeq})
//
// Simplification vs the server: the rolling 5-deep backup history becomes a
// single backup slot (the previous primary, snapshotted before each
// overwrite), and the append-only quarantine table is dropped — a corrupt
// payload is still detected and reported (corrupt: true), just not archived.

import { migrateState } from "./game/migrations";

export interface OfflineGrant {
  seconds: number;
  credits: number;
  cappedSeconds: number;
}

export interface GetStateResponse {
  state: Record<string, unknown> | null;
  offline: OfflineGrant | null;
  corrupt?: boolean;
  recoveredFromBackup?: boolean;
  saveGen?: number;
  saveSeq?: number;
}

export interface SaveStateResponse {
  ok: boolean;
  stale?: boolean;
  lastSeenEpochMs: number;
  generation?: number;
  seq?: number;
}

export interface ResetGameResponse {
  ok: boolean;
  generation: number;
}

function num(v: unknown, fallback = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

// SX-07: the server mirrors the client's nested import validation —
// allowlists for every progression id space in the game (kept in step
// with client/src/game/data.ts + content.ts), so a directly-saved state
// gets the same clamp-don't-wipe repair as an imported one.
const SX07_SKILL_IDS = ["mining", "piloting", "engineering", "negotiation"];
const SX07_TECH_NODE_IDS = new Set([
  "chapel1", "chapel2", "chapel3a", "chapel3b", "chapel4", "chapel5",
  "ships1", "ships2", "ships3a", "ships3b", "ships4", "ships5",
  "acol1", "acol2", "acol3a", "acol3b", "acol4", "acol5",
  "void1", "void2", "void3a", "void3b", "void4", "void5",
  "dip1", "dip2", "dip3a", "dip3b", "dip4", "dip5",
  "combo1", "combo2", "combo3", "combo4",
]);
const SX07_FORK_OPTIONS: Record<string, string[]> = {
  chapel3: ["chapel3a", "chapel3b"],
  ships3: ["ships3a", "ships3b"],
  acol3: ["acol3a", "acol3b"],
  void3: ["void3a", "void3b"],
  dip3: ["dip3a", "dip3b"],
};
// claim id -> [miningGate, prestigeGate] (client CLAIMS table)
const SX07_CLAIM_GATES: Record<number, [number, number]> = {
  1: [1, 0], 2: [2, 0], 3: [5, 0], 4: [7, 0], 5: [10, 1],
};
const SX07_PERK_TIERS = [5, 10, 15, 20, 25];
const SX07_POWERUP_IDS = new Set(["candleflare", "gregblessing", "debproof", "surge", "overtime", "psalm"]);
const SX07_CONSUMABLE_IDS = ["drillBit", "snoreBubble", "borrowedMap", "choirCandle"];
const SX07_UPGRADE_IDS = ["spare", "drill", "servo", "drones"];
const SX07_CALLING_IDS = new Set(["shepherd", "chapel", "broker", "courier", "diplomat", "steward"]);
const SX07_LUMEN_CAP = 100000; // mirrors the client's LUMEN_CAP

function isObj(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function fin(v: unknown, lo: number, hi: number, fb = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb;
}
/** SX-07 backstop: any NaN/Infinity hiding in a nested field becomes 0. */
function sweepFinite(v: unknown): unknown {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (Array.isArray(v)) return v.map(sweepFinite);
  if (isObj(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) out[k] = sweepFinite(val);
    return out;
  }
  return v;
}
function idList(v: unknown, allowed: Set<string>): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  for (const id of v) {
    if (typeof id === "string" && allowed.has(id) && !out.includes(id)) out.push(id);
  }
  return out;
}

function clampState(raw: Record<string, unknown>): Record<string, unknown> {
  const s = { ...raw };
  const clamp = (key: string, lo: number, hi: number) => {
    if (key in s) s[key] = Math.min(hi, Math.max(lo, num(s[key])));
  };
  clamp("credits", 0, 1e15);
  clamp("lifetimeCredits", 0, 1e16);
  clamp("runLifetime", 0, 1e15);
  clamp("shards", 0, 100000);
  clamp("lifetimeShards", 0, 100000);
  clamp("prestiges", 0, 10000);
  clamp("sector", 0, 10000);
  clamp("shipTier", 0, 3);
  clamp("inspiration", 0, 80);
  clamp("tutorialStep", 0, 10000);
  const rigs = (s.rigs ?? {}) as Record<string, unknown>;
  s.rigs = {
    mk1: Math.min(10000, Math.max(0, Math.floor(num(rigs.mk1)))),
    mk2: Math.min(10000, Math.max(0, Math.floor(num(rigs.mk2)))),
    mk3: Math.min(10000, Math.max(0, Math.floor(num(rigs.mk3)))),
  };
  const skills = (s.skills ?? {}) as Record<string, unknown>;
  const cleanSkills: Record<string, unknown> = {};
  for (const k of SX07_SKILL_IDS) {
    const sk = (skills[k] ?? {}) as Record<string, unknown>;
    cleanSkills[k] = {
      lvl: Math.min(99, Math.max(1, Math.floor(num(sk.lvl, 1)))),
      xp: Math.min(1e9, Math.max(0, num(sk.xp))),
    };
  }
  s.skills = cleanSkills;

  // SX-07 nested clamps — clamp-don't-wipe: a parseable save is repaired,
  // never discarded. Gates use the clamped values above and are monotonic
  // in legitimate play, so a reachable state passes field-for-field.
  const miningLvl = (cleanSkills.mining as { lvl: number }).lvl;
  const prestiges = num(s.prestiges);
  const lifetimeShards = num(s.lifetimeShards);

  // Tech: owned deduplicated + allowlisted (duplicates would double-pay
  // respec/prestige refunds), forks must name a real option for their
  // group, lumen clamped finite >= 0 — an incoming Infinity serialises to
  // null over JSON, and null must be neutralised to 0, never stored.
  const techRaw = isObj(s.tech) ? s.tech : {};
  const owned: string[] = [];
  if (Array.isArray(techRaw.owned)) {
    for (const id of techRaw.owned) {
      if (typeof id === "string" && SX07_TECH_NODE_IDS.has(id) && !owned.includes(id)) owned.push(id);
    }
  }
  const forks: Record<string, unknown> = {};
  if (isObj(techRaw.forks)) {
    for (const [group, v] of Object.entries(techRaw.forks)) {
      const options = SX07_FORK_OPTIONS[group];
      if (options && typeof v === "string" && options.includes(v)) forks[group] = v;
    }
  }
  s.tech = {
    lumen: fin(techRaw.lumen, 0, SX07_LUMEN_CAP),
    lumenEarnedRun: fin(techRaw.lumenEarnedRun, 0, 1e9),
    owned,
    forks,
    respecsUsed: Math.floor(fin(techRaw.respecsUsed, 0, 10000)),
  };

  // Claims: known ids, deduplicated, gated by the recorded Mining level /
  // prestige count (plus the prestige charter grant of [1,2]).
  const claims: number[] = [];
  if (Array.isArray(s.claimsUnlocked)) {
    for (const v of s.claimsUnlocked) {
      if (typeof v !== "number" || !Number.isInteger(v)) continue;
      const gate = SX07_CLAIM_GATES[v];
      if (!gate) continue;
      const plausible = v === 1
        || (v === 2 && lifetimeShards >= 100)
        || (miningLvl >= gate[0] && prestiges >= gate[1]);
      if (plausible && !claims.includes(v)) claims.push(v);
    }
  }
  claims.sort((a, b) => a - b);
  if (claims.length === 0) claims.push(1);
  s.claimsUnlocked = claims;
  const selRaw = Math.floor(fin(s.selectedClaim, 1, 5, claims[claims.length - 1] ?? 1));
  s.selectedClaim = claims.includes(selRaw) ? selRaw : (claims[claims.length - 1] ?? 1);

  // Perks: known skill + tier + "A"/"B", only where the clamped skill
  // level could have chosen it.
  const perksRaw = isObj(s.perks) ? s.perks : {};
  const perks: Record<string, unknown> = {};
  for (const skill of SX07_SKILL_IDS) {
    const chosen = isObj(perksRaw[skill]) ? (perksRaw[skill] as Record<string, unknown>) : {};
    const lvl = (cleanSkills[skill] as { lvl: number }).lvl;
    const kept: Record<string, unknown> = {};
    for (const at of SX07_PERK_TIERS) {
      const pick = chosen[String(at)];
      if ((pick === "A" || pick === "B") && lvl >= at) kept[String(at)] = pick;
    }
    if (Object.keys(kept).length > 0) perks[skill] = kept;
  }
  s.perks = perks;

  // Abilities: power-up ids only; cooldown stamps finite.
  const abilitiesRaw = isObj(s.abilities) ? s.abilities : {};
  const readyAt: Record<string, unknown> = {};
  if (isObj(abilitiesRaw.readyAt)) {
    for (const [k, v] of Object.entries(abilitiesRaw.readyAt)) {
      if (SX07_POWERUP_IDS.has(k) && typeof v === "number" && Number.isFinite(v)) readyAt[k] = Math.max(0, v);
    }
  }
  s.abilities = {
    unlocked: idList(abilitiesRaw.unlocked, SX07_POWERUP_IDS),
    equipped: idList(abilitiesRaw.equipped, SX07_POWERUP_IDS),
    readyAt,
  };

  // Consumables / upgrades / charges: known key sets, finite counts.
  const consumablesRaw = isObj(s.consumables) ? s.consumables : {};
  const consumables: Record<string, unknown> = {};
  for (const id of SX07_CONSUMABLE_IDS) {
    consumables[id] = Math.floor(fin(consumablesRaw[id], 0, 100000));
  }
  s.consumables = consumables;
  const upgradesRaw = isObj(s.upgrades) ? s.upgrades : {};
  const upgrades: Record<string, unknown> = {};
  for (const id of SX07_UPGRADE_IDS) {
    const v = Math.floor(fin(upgradesRaw[id], 0, 10));
    if (v > 0) upgrades[id] = v;
  }
  s.upgrades = upgrades;
  const chargesRaw = isObj(s.activeCharges) ? s.activeCharges : {};
  const charges: Record<string, unknown> = {};
  for (const k of SX07_SKILL_IDS) charges[k] = Math.floor(fin(chargesRaw[k], 0, 1000));
  s.activeCharges = charges;

  // Calling: a known calling id or nothing.
  s.calling = typeof s.calling === "string" && SX07_CALLING_IDS.has(s.calling) ? s.calling : null;

  // Seen events: known event ids (1..14), deduplicated.
  const seen: number[] = [];
  if (Array.isArray(s.seenEvents)) {
    for (const v of s.seenEvents) {
      if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 21 && !seen.includes(v)) seen.push(v);
    }
  }
  s.seenEvents = seen;

  // Backstop finiteness sweep over everything else nested (flags, stats,
  // settings, pendingExpedition, sceneViews, ...).
  return sweepFinite(s) as Record<string, unknown>;
}

// Generous upper bound on plausible idle ₡/s from rig counts alone
// (base rates 1 / 6 / 30 ₡/s, claim mult up to 2.44, ship up to 1.73,
// skills/shards/tech headroom x6). The client's reported rate is used
// when it sits under this bound.
function idleRateBound(state: Record<string, unknown>): number {
  const rigs = (state.rigs ?? {}) as Record<string, unknown>;
  const base = num(rigs.mk1) * 1 + num(rigs.mk2) * 6 + num(rigs.mk3) * 30;
  return base * 2.44 * 1.73 * 6 + 1;
}

function offlineCapSeconds(state: Record<string, unknown>): number {
  // Base 8h; client reports cap hours from perks/tech, clamped 8..12.
  const settings = (state.settings ?? {}) as Record<string, unknown>;
  const capHours = Math.min(12, Math.max(8, num(settings.offlineCapHours, 8)));
  return capHours * 3600;
}

// ---- localStorage layer (stands in for the SQLite tables) ----

const SAVE_KEY = "voidclaim.save";
const BACKUP_KEY = "voidclaim.saveBackup";
const META_KEY = "voidclaim.saveMeta";

function lsGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function lsSet(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage full/unavailable: the in-memory session keeps playing; the
    // client's own save-failure path surfaces the problem on the next load.
  }
}
function lsRemove(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

interface SaveMeta {
  generation: number;
  lastSeq: number;
}

function loadMeta(): SaveMeta {
  try {
    const raw = lsGet(META_KEY);
    if (!raw) return { generation: 0, lastSeq: 0 };
    const parsed = JSON.parse(raw) as Partial<SaveMeta>;
    return {
      generation: Math.max(0, Math.floor(num(parsed.generation))),
      lastSeq: Math.max(0, Math.floor(num(parsed.lastSeq))),
    };
  } catch {
    return { generation: 0, lastSeq: 0 };
  }
}

function storeMeta(generation: number, lastSeq: number) {
  lsSet(META_KEY, JSON.stringify({ generation, lastSeq }));
}

function parses(raw: string): boolean {
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
}

// Snapshot the prior primary into the single backup slot before an
// overwrite. Corrupt payloads are never backed up over a good backup.
function pushBackup(rawJson: string) {
  if (!parses(rawJson)) return;
  lsSet(BACKUP_KEY, rawJson);
}

// Newest (only) backup state, clamped, or null when none is usable.
function latestBackupState(): Record<string, unknown> | null {
  const raw = lsGet(BACKUP_KEY);
  if (!raw) return null;
  try {
    return clampState(migrateState(JSON.parse(raw)) as Record<string, unknown>);
  } catch {
    return null;
  }
}

function storeSave(state: Record<string, unknown>, opts?: { backupPrior?: boolean }): Record<string, unknown> {
  if (opts?.backupPrior) {
    const prior = lsGet(SAVE_KEY);
    if (prior) pushBackup(prior);
  }
  state.lastSeenEpochMs = Date.now();
  lsSet(SAVE_KEY, JSON.stringify(state));
  return state;
}

// ---- the three actions (same names/shapes as the Muse server) ----

async function get_state(_args: Record<string, never>): Promise<GetStateResponse> {
  const meta = loadMeta();
  const raw = lsGet(SAVE_KEY);
  if (!raw) return { state: null, offline: null, saveGen: meta.generation, saveSeq: meta.lastSeq };
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    // Corrupt primary: offer the backup slot if it is usable; otherwise
    // signal corruption distinctly so the client holds its autosave and
    // shows the damaged-save state (never a silent fresh start).
    const backup = latestBackupState();
    if (backup) return { state: backup, offline: null, corrupt: true, recoveredFromBackup: true, saveGen: meta.generation, saveSeq: meta.lastSeq };
    return { state: null, offline: null, corrupt: true, saveGen: meta.generation, saveSeq: meta.lastSeq };
  }
  // Shared save-migration registry: upgrade stepwise BEFORE clamping,
  // exactly as the client load path does (one validation, two backends).
  const state = clampState(migrateState(parsed) as Record<string, unknown>);
  const now = Date.now();
  const lastSeen = num(state.lastSeenEpochMs, now);
  const elapsed = Math.max(0, (now - lastSeen) / 1000);
  const cap = offlineCapSeconds(state);
  const cappedSeconds = Math.min(elapsed, cap);
  const reportedRate = Math.max(0, num(state.idleRatePerSec));
  const rate = Math.min(reportedRate, idleRateBound(state));
  const credits = Math.floor(rate * 0.5 * cappedSeconds);
  let offline: OfflineGrant | null = null;
  if (elapsed >= 120 && credits > 0) {
    state.credits = num(state.credits) + credits;
    state.lifetimeCredits = num(state.lifetimeCredits) + credits;
    state.runLifetime = num(state.runLifetime) + credits;
    offline = { seconds: Math.floor(elapsed), credits, cappedSeconds: Math.floor(cappedSeconds) };
  }
  // Grant-once: restamp + persist before returning. The restamp is not a
  // client save: it never touches the sequence/generation ordering.
  const stamped = storeSave(state);
  return { state: stamped, offline, saveGen: meta.generation, saveSeq: meta.lastSeq };
}

async function save_state(args: {
  state: Record<string, unknown>;
  seq?: number;
  gen?: number;
}): Promise<SaveStateResponse> {
  const meta = loadMeta();
  const seq = typeof args.seq === "number" && Number.isFinite(args.seq)
    ? Math.max(0, Math.floor(args.seq))
    : undefined;
  const gen = typeof args.gen === "number" && Number.isFinite(args.gen)
    ? Math.max(0, Math.floor(args.gen))
    : undefined;
  // Ordering gate (SX-06): a pre-reset generation can never write again; a
  // sequence at or below the last applied one has already been superseded.
  if (gen !== undefined && gen < meta.generation) {
    return { ok: false, stale: true, lastSeenEpochMs: 0, generation: meta.generation, seq: meta.lastSeq };
  }
  if (gen !== undefined && seq !== undefined && gen === meta.generation && seq <= meta.lastSeq) {
    return { ok: false, stale: true, lastSeenEpochMs: 0, generation: meta.generation, seq: meta.lastSeq };
  }
  const state = clampState(args.state);
  const stamped = storeSave(state, { backupPrior: true });
  const nextGen = gen !== undefined ? Math.max(meta.generation, gen) : meta.generation;
  const nextSeq = seq !== undefined ? Math.max(meta.lastSeq, seq) : meta.lastSeq;
  if (nextGen !== meta.generation || nextSeq !== meta.lastSeq) {
    storeMeta(nextGen, nextSeq);
  }
  return { ok: true, lastSeenEpochMs: num(stamped.lastSeenEpochMs), generation: nextGen, seq: nextSeq };
}

async function reset_game(_args: Record<string, never>): Promise<ResetGameResponse> {
  lsRemove(SAVE_KEY);
  // Bump the generation (sequence preserved) so any pre-reset in-flight
  // save is rejected as stale instead of resurrecting the company.
  const meta = loadMeta();
  const generation = meta.generation + 1;
  storeMeta(generation, meta.lastSeq);
  return { ok: true, generation };
}

export const api = { get_state, save_state, reset_game };

// Generic request/response helper types (parity with the old RPC client
// surface; the standalone client calls `api` directly).
export type ApiRequest<T extends keyof typeof api> = Parameters<(typeof api)[T]>[0];
export type ApiResponse<T extends keyof typeof api> = Awaited<ReturnType<(typeof api)[T]>>;
