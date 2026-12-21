// Derived stats + expedition maths. Buckets add within, multiply across:
// haul = base × (1+tap) × (1+events) × (1+min(pool,.25)) × skill·ship·claim·tech × (1+.03·shards)
import {
CLAIMS, SHIPS, UPGRADES, PERKS, CAPSTONES, CALLINGS, SKILL_IDS, POWERUPS, CONSUMABLES,
freshState, xpToNext, type Fx, type GameState, type SkillId
} from "./data";
import { EVENTS, TECH_NODES, COMBO_NEEDS, type TechNode } from "./content";
import { COMBO_MAX, COMBO_MAX_OVERDRIVE, overdriveCapBonus } from "./combo";
import { migrateState } from "./migrations";

export interface Derived {
  yieldMult: number;
  priceMult: number;
  rigMult: number;
  durMult: number;
  xpMult: number;
  eventGainMult: number;
  checkBonus: number;
  tapCap: number; // e.g. 0.25
  overdrive: boolean; // Resonance Amplifier owned: combo ceiling ×25, cap grows past ×5
  comboCeiling: number; // COMBO_MAX, or COMBO_MAX_OVERDRIVE with overdrive
  rareChance: number; // 0..1 rich-vein chance
  surveyBonus: number; // expedition yield from rig count
  offlineCapHours: number;
  idlePerSec: number;
  totalRigs: number;
  bestClaim: number;
  powerSlots: number;
}

function addFx(acc: Required<Fx>, fx: Fx) {
  for (const k of Object.keys(fx) as (keyof Fx)[]) {
    acc[k] += fx[k] ?? 0;
  }
}

export function derive(s: GameState): Derived {
  const fx: Required<Fx> = {
    yield: 0, price: 0, rig: 0, dur: 0, xp: 0, eventGain: 0,
    check: 0, tapCap: 0, rare: 0, offlineCapH: 0, surveyCap: 0,
    overdrive: 0,
  };
  // Tech nodes
  for (const id of s.tech.owned) {
    const n = TECH_NODES.find((t) => t.id === id);
    if (n) addFx(fx, n.fx);
  }
  // Repeatable upgrades
  for (const u of UPGRADES) {
    const owned = Math.min(10, s.upgrades[u.id] ?? 0);
    for (let i = 0; i < owned; i++) addFx(fx, u.fx);
  }
  // Perks + capstones
  for (const skill of SKILL_IDS) {
    const chosen = s.perks[skill] ?? {};
    for (const perk of PERKS[skill]) {
      const pick = chosen[String(perk.at)];
      if (pick === "A") addFx(fx, perk.a.fx);
      else if (pick === "B") addFx(fx, perk.b.fx);
    }
    if (s.skills[skill].lvl >= 30) addFx(fx, CAPSTONES[skill].fx);
  }
  // Calling
  const calling = CALLINGS.find((c) => c.id === s.calling);
  if (calling) addFx(fx, calling.fx);

  const totalRigs = s.rigs.mk1 + s.rigs.mk2 + s.rigs.mk3;
  const bestClaim = Math.max(1, ...s.claimsUnlocked);
  const claim = CLAIMS[bestClaim - 1] ?? CLAIMS[0]!;
  const ship = SHIPS[s.shipTier] ?? SHIPS[0]!;
  const shardMult = 1 + 0.03 * s.shards;

  const surveyCap = 50 + fx.surveyCap;
  const surveyBonus = Math.min(surveyCap, totalRigs * 2) / 100;

  const skillYield = 1 + 0.02 * (s.skills.mining.lvl - 1);
  const skillPrice = 1 + 0.02 * (s.skills.negotiation.lvl - 1);
  const skillRig = 1 + 0.02 * (s.skills.engineering.lvl - 1);
  const pilotDur = Math.max(-25, -(s.skills.piloting.lvl - 1)); // −1%/lvl cap −25

  // Tech loop caps: ≤+60% per loop from tech-ish buckets (soft clamp).
  const yieldPct = Math.min(160, fx.yield);
  const rigPct = Math.min(220, fx.rig);

  const yieldMult = skillYield * ship.expMult * (1 + yieldPct / 100) * (1 + surveyBonus) * shardMult;
  const priceMult = skillPrice * (1 + Math.min(120, fx.price) / 100) * shardMult;
  const rigMult = skillRig * ship.rigMult * claim.rigMult * (1 + rigPct / 100) * shardMult;
  const durMult = Math.max(0.4, 1 + (pilotDur + fx.dur) / 100);
  const xpMult = 1 + Math.min(75, fx.xp) / 100;

  const baseIdle = s.rigs.mk1 * 1 + s.rigs.mk2 * 6 + s.rigs.mk3 * 30; // ₡/s at mult 1
  const idlePerSec = baseIdle * rigMult;

  let powerSlots = 1;
  if (s.tech.owned.includes("void5")) powerSlots = 2;
  if (s.tech.owned.includes("chapel3a")) powerSlots = 3;

  return {
    yieldMult, priceMult, rigMult, durMult, xpMult,
    eventGainMult: 1 + fx.eventGain / 100,
    checkBonus: fx.check + Math.min(10, Math.floor((s.skills.piloting.lvl - 1) * 0.3)),
    tapCap: 0.25 + fx.tapCap / 100,
    overdrive: fx.overdrive > 0,
    comboCeiling: fx.overdrive > 0 ? COMBO_MAX_OVERDRIVE : COMBO_MAX,
    rareChance: Math.min(0.6, 0.08 + fx.rare / 100),
    surveyBonus,
    offlineCapHours: Math.min(12, 8 + fx.offlineCapH),
    idlePerSec,
    totalRigs,
    bestClaim,
    powerSlots,
  };
}

export function expeditionDuration(s: GameState, d: Derived): number {
  const ship = SHIPS[s.shipTier] ?? SHIPS[0]!;
  return Math.max(18, Math.round(ship.duration * d.durMult));
}

/** Departure ("Pebble is on her way…") cap, in seconds. Flight used to
 *  run for a flat 20% of the expedition — 12 s of travel on a 60 s
 *  starter run before the drill even appeared, which read as a drag.
 *  The send-off now ends at the historic 20% share OR this cap,
 *  whichever comes first: short runs keep their proportions, long
 *  runs arrive in ~5 s. Total duration and the event fractions are
 *  untouched — only the flight/mine split inside the run moves. */
export const FLIGHT_MAX_SECONDS = 5;
export function flightEndFrac(duration: number): number {
  return Math.min(0.2, FLIGHT_MAX_SECONDS / Math.max(1, duration));
}

/** Base haul value (credits) before tap/event/pool/variance. */
export function baseHaul(_s: GameState, d: Derived, claimId: number): number {
  const claim = CLAIMS[claimId - 1] ?? CLAIMS[0]!;
  return claim.haul * d.yieldMult * d.priceMult;
}

export interface HaulResult {
  credits: number;
  ores: { ore: string; units: number; value: number }[];
  richVein: boolean;
}

/**
 * Effective tap cap at a live combo. Without overdrive this is always
 * Derived.tapCap — identical to pre-patch behaviour. With overdrive,
 * the cap grows past ×5 combo (game/combo.ts overdriveCapBonus); the
 * run's settlement uses the PEAK cap reached (Expedition.tapCapPeak),
 * so bonus banked at high combo is never stripped by later decay.
 */
export function effectiveTapCap(d: Derived, combo: number): number {
  return d.overdrive ? d.tapCap + overdriveCapBonus(combo) : d.tapCap;
}

export function resolveHaul(
  _s: GameState, d: Derived, claimId: number,
  opts: { tapBonus: number; eventMod: number; poolBonus: number; variance: number; richVein: boolean; priceBoost?: number; tapCap?: number },
): HaulResult {
  const claim = CLAIMS[claimId - 1] ?? CLAIMS[0]!;
  const tap = Math.min(opts.tapCap ?? d.tapCap, Math.max(0, opts.tapBonus));
  const pool = Math.min(0.25, Math.max(0, opts.poolBonus));
  const eventMod = Math.max(-0.3, opts.eventMod);
  const totalMult = (1 + tap) * (1 + eventMod) * (1 + pool) * opts.variance * (opts.richVein ? 1.5 : 1);
  const value = claim.haul * d.yieldMult * d.priceMult * (opts.priceBoost ?? 1) * totalMult;
  const ores = claim.ores.map((o) => {
    const units = Math.max(1, Math.round(o.units * d.yieldMult * totalMult));
    return { ore: o.ore, units, value: 0 };
  });
  // Distribute value proportionally to base ore value share for display.
  const shares = claim.ores.map((o) => o.units);
  const shareSum = shares.reduce((a, b) => a + b, 0) || 1;
  ores.forEach((o, i) => { o.value = Math.round((value * (shares[i] ?? 0)) / shareSum); });
  return { credits: Math.max(1, Math.round(value)), ores, richVein: opts.richVein };
}

/** Grant XP with inspiration double + lowest-skill catch-up. Returns level-ups. */
export function grantXp(s: GameState, skill: SkillId, amount: number, d: Derived): number[] {
  const levels = SKILL_IDS.map((id) => s.skills[id].lvl);
  const lowest = Math.min(...levels);
  let amt = amount * d.xpMult;
  if (s.skills[skill].lvl === lowest && Math.max(...levels) - lowest > 3) amt *= 1.5;
  if (s.inspiration > 0) {
    const used = Math.min(s.inspiration, amt);
    s.inspiration -= used;
    amt += used; // inspiration doubles XP until spent
  }
  const sk = s.skills[skill];
  sk.xp += amt;
  const ups: number[] = [];
  while (sk.lvl < 99 && sk.xp >= xpToNext(sk.lvl)) {
    sk.xp -= xpToNext(sk.lvl);
    sk.lvl += 1;
    ups.push(sk.lvl);
    // Level-10 active charges: +1 charge per 20 expeditions handled at haul;
    // unlock grants first charge.
    if (sk.lvl === 10) s.activeCharges[skill] = Math.max(1, s.activeCharges[skill]);
  }
  return ups;
}

export function pendingPerks(s: GameState): { skill: SkillId; at: number }[] {
  const out: { skill: SkillId; at: number }[] = [];
  for (const skill of SKILL_IDS) {
    for (const perk of PERKS[skill]) {
      if (s.skills[skill].lvl >= perk.at && !s.perks[skill]?.[String(perk.at)]) {
        out.push({ skill, at: perk.at });
      }
    }
  }
  return out;
}

export function successChance(s: GameState, d: Derived, skill: SkillId, dc: number, bonus = 0): number {
  return Math.round(Math.min(95, Math.max(35, 50 + 5 * (s.skills[skill].lvl - dc) + d.checkBonus + bonus)));
}

// ---- Tech tree availability ----
export function branchTierOwned(s: GameState, branch: string): number {
  let max = 0;
  for (const id of s.tech.owned) {
    const n = TECH_NODES.find((t) => t.id === id);
    if (n && n.branch === branch) max = Math.max(max, n.tier);
  }
  return max;
}
export function techStatus(s: GameState, node: TechNode): "owned" | "available" | "locked" | "fork-blocked" {
  if (s.tech.owned.includes(node.id)) return "owned";
  if (node.forkGroup) {
    const sibling = TECH_NODES.find((t) => t.forkGroup === node.forkGroup && t.id !== node.id);
    if (sibling && s.tech.owned.includes(sibling.id)) return "fork-blocked";
  }
  if (node.branch === "combo") {
    const needs = COMBO_NEEDS[node.id];
    if (!needs) return "locked";
    return needs.every((b) => branchTierOwned(s, b) >= 2) ? "available" : "locked";
  }
  const prev = branchTierOwned(s, node.branch);
  return prev >= node.tier - 1 ? "available" : "locked";
}
export function recommendedNode(s: GameState): TechNode | null {
  const avail = TECH_NODES.filter((n) => techStatus(s, n) === "available");
  avail.sort((a, b) => a.tier - b.tier || a.lumen - b.lumen);
  return avail.find((n) => s.tech.lumen >= n.lumen && s.credits >= n.credits) ?? avail[0] ?? null;
}

// ---- Power-up unlocks ----
export function powerUpUnlocked(s: GameState, id: string): boolean {
  switch (id) {
    case "candleflare": return s.tech.owned.includes("chapel1") || s.stats.hauls >= 1;
    case "gregblessing": return s.tech.owned.includes("dip3a");
    case "debproof": return s.skills.negotiation.lvl >= 10;
    case "surge": return s.skills.mining.lvl >= 10;
    case "overtime": return s.skills.engineering.lvl >= 10;
    case "psalm": return s.tech.owned.includes("ships5") || s.lifetimeShards >= 10;
    default: return false;
  }
}

// ---- Prestige ----
export const PRESTIGE_AT = 1_000_000;
export function projectedShards(s: GameState): number {
  return Math.floor(Math.sqrt(Math.max(0, s.runLifetime) / 10000));
}
export function doPrestige(s: GameState): { shardsGained: number; lumenRefund: number } {
  const gained = projectedShards(s);
  const lumenSpent = TECH_NODES.filter((n) => s.tech.owned.includes(n.id)).reduce((a, n) => a + n.lumen, 0);
  const lumenRefund = Math.floor(lumenSpent * 0.3);
  s.shards += gained;
  s.lifetimeShards += gained;
  s.prestiges += 1;
  s.sector += 1;
  s.credits = s.lifetimeShards >= 10 ? 500 : 100; // Charter: 10 lifetime shards → ₡500 start
  s.runLifetime = 0;
  s.rigs = { mk1: 0, mk2: 0, mk3: 0 };
  s.shipTier = 0;
  s.claimsUnlocked = s.lifetimeShards >= 100 ? [1, 2] : [1];
  s.selectedClaim = 1;
  s.upgrades = {};
  s.tech = { lumen: lumenRefund, lumenEarnedRun: 0, owned: [], forks: {}, respecsUsed: 0 };
  s.pendingExpedition = null;
  s.abilities.readyAt = {};
  s.rigNames = { mk1: [], mk2: [], mk3: [] }; // new company, new christenings
  // Skills, perks, calling, unlocks, consumables kept (frozen spec).
  return { shardsGained: gained, lumenRefund };
}

/**
 * First-earn explainer gate (PM review P0-2): returns true exactly once —
 * the first time a currency is earned — and records that the one-time
 * toast has been shown so it never repeats, across saves and prestiges.
 */
export function markCurrencyExplained(s: GameState, kind: "lumen" | "shards"): boolean {
  if (!s.explainedCurrencies) s.explainedCurrencies = { lumen: false, shards: false };
  if (s.explainedCurrencies[kind]) return false;
  s.explainedCurrencies[kind] = true;
  return true;
}

// ---- SX-07 import hardening ----
// sanitizeState is the deep validator for every state that enters the game
// (server load AND save import): nested progression fields are type- and
// allowlist-checked, every number is swept finite and clamped to the same
// ranges the server enforces, and perks/claims the recorded progression
// could not have unlocked are dropped rather than granted. A state
// reachable through legitimate play passes unchanged — every gate below is
// monotonic in real play (skill levels, prestiges and lifetime shards never
// decrease, and prestige itself re-charters claims [1] or [1,2]).
const TECH_NODE_IDS = new Set(TECH_NODES.map((n) => n.id));
const FORK_OPTIONS = new Map<string, Set<string>>();
for (const n of TECH_NODES) {
  if (!n.forkGroup) continue;
  const set = FORK_OPTIONS.get(n.forkGroup) ?? new Set<string>();
  set.add(n.id);
  FORK_OPTIONS.set(n.forkGroup, set);
}
const POWERUP_IDS = new Set(POWERUPS.map((p) => p.id));
const CONSUMABLE_IDS = new Set(CONSUMABLES.map((c) => c.id));
const CALLING_IDS = new Set(CALLINGS.map((c) => c.id));
const EVENT_IDS = new Set(EVENTS.map((e) => e.id));
// Lumen hard cap: total node cost across the whole rose window is 680, so
// no legitimate balance comes near this; it mirrors the server's 100k
// Charter Shard clamp.
export const LUMEN_CAP = 100000;
// Transient timed/armed boost flags: never importable (SX-07) — an imported
// save arrives with every boost disarmed and expired.
const TIMED_FLAG_KEYS = [
  "useBit", "useBubble", "useMap",
  "crackRose", "gregWake", "chorusUntil", "teaBoost", "overtimeUntil",
];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}
function finClamp(v: unknown, lo: number, hi: number, fb: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fb;
}
/** Deep finiteness sweep: any NaN/Infinity hiding in a nested field → 0. */
function sweepFinite(v: unknown): unknown {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (Array.isArray(v)) return v.map(sweepFinite);
  if (isPlainObject(v)) {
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

/** Migrate/clamp an unknown imported/loaded object into a valid GameState. */
export function sanitizeState(rawIn: unknown, fallback: GameState, opts?: { forImport?: boolean }): GameState {
  // Save migrations run stepwise BEFORE sanitising (shared registry,
  // game/migrations.ts) — sanitise is the corruption fallback, never
  // the upgrade path for a valid old save.
  const raw = migrateState(rawIn);
  if (!isPlainObject(raw)) return fallback;
  const r = raw;
  const s: GameState = { ...fallback, ...(r as Partial<GameState>) };
  s.version = 5;

  // v4 Phase-2 fields: shape-checked, never granted beyond what's stored.
  const rawRigNames = isPlainObject(r.rigNames) ? r.rigNames : {};
  const nameList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 10000) : [];
  s.rigNames = {
    mk1: nameList(rawRigNames.mk1), mk2: nameList(rawRigNames.mk2), mk3: nameList(rawRigNames.mk3),
  };
  s.veinPityRuns = Math.floor(finClamp(r.veinPityRuns, 0, 10000, fallback.veinPityRuns));
  s.seededGambleUsed = r.seededGambleUsed === true;
  const rawCandle = isPlainObject(r.dailyCandle) ? r.dailyCandle : {};
  s.dailyCandle = {
    lastLitDate: typeof rawCandle.lastLitDate === "string" ? rawCandle.lastLitDate.slice(0, 16) : "",
    streak: Math.floor(finClamp(rawCandle.streak, 0, 100000, 0)),
    vigil: rawCandle.vigil === true,
  };

  // Scalars — same ranges the server's clampState enforces.
  s.credits = finClamp(r.credits, 0, 1e15, fallback.credits);
  s.lifetimeCredits = finClamp(r.lifetimeCredits, 0, 1e16, fallback.lifetimeCredits);
  s.runLifetime = finClamp(r.runLifetime, 0, 1e15, fallback.runLifetime);
  s.shards = finClamp(r.shards, 0, 100000, fallback.shards);
  s.lifetimeShards = finClamp(r.lifetimeShards, 0, 100000, fallback.lifetimeShards);
  s.prestiges = Math.floor(finClamp(r.prestiges, 0, 10000, fallback.prestiges));
  s.sector = Math.floor(finClamp(r.sector, 0, 10000, fallback.sector));
  s.inspiration = finClamp(r.inspiration, 0, 80, fallback.inspiration);
  s.shipTier = Math.floor(finClamp(r.shipTier, 0, 3, fallback.shipTier));
  s.tutorialStep = Math.floor(finClamp(r.tutorialStep, 0, 10000, fallback.tutorialStep));
  s.lastSeenEpochMs = finClamp(r.lastSeenEpochMs, 0, Number.MAX_SAFE_INTEGER, fallback.lastSeenEpochMs);
  s.idleRatePerSec = finClamp(r.idleRatePerSec, 0, 1e15, fallback.idleRatePerSec);

  // Skills first: perk/claim plausibility gates read the sanitised levels.
  const rawSkills = isPlainObject(r.skills) ? r.skills : {};
  const skills = {} as GameState["skills"];
  for (const id of SKILL_IDS) {
    const sk = isPlainObject(rawSkills[id]) ? (rawSkills[id] as { lvl?: unknown; xp?: unknown }) : {};
    skills[id] = {
      lvl: Math.floor(finClamp(sk.lvl, 1, 99, fallback.skills[id].lvl)),
      xp: finClamp(sk.xp, 0, 1e9, fallback.skills[id].xp),
    };
  }
  s.skills = skills;

  // Perks: known skill + known tier + "A"/"B" only, and only where the
  // recorded skill level could actually have chosen it.
  const rawPerks = isPlainObject(r.perks) ? r.perks : {};
  const perks: GameState["perks"] = {};
  for (const skill of SKILL_IDS) {
    const chosen = isPlainObject(rawPerks[skill]) ? (rawPerks[skill] as Record<string, unknown>) : {};
    const kept: Record<string, "A" | "B"> = {};
    for (const def of PERKS[skill]) {
      const pick = chosen[String(def.at)];
      if ((pick === "A" || pick === "B") && s.skills[skill].lvl >= def.at) kept[String(def.at)] = pick;
    }
    if (Object.keys(kept).length > 0) perks[skill] = kept;
  }
  s.perks = perks;

  // Claims: known ids, deduplicated, and gated by the same monotonic
  // requirements buyClaim enforces (Mining level + prestige count), plus
  // the prestige charter grant ([1,2] at 100+ lifetime shards).
  const rawClaims = Array.isArray(r.claimsUnlocked) ? r.claimsUnlocked : [];
  const claims: number[] = [];
  for (const v of rawClaims) {
    if (typeof v !== "number" || !Number.isInteger(v)) continue;
    const claim = CLAIMS[v - 1];
    if (!claim || claim.id !== v) continue;
    const plausible = v === 1
      || (v === 2 && s.lifetimeShards >= 100)
      || (s.skills.mining.lvl >= claim.miningGate && s.prestiges >= claim.prestigeGate);
    if (plausible && !claims.includes(v)) claims.push(v);
  }
  claims.sort((a, b) => a - b);
  s.claimsUnlocked = claims.length > 0 ? claims : [1];
  const sel = Math.floor(finClamp(r.selectedClaim, 1, CLAIMS.length, s.claimsUnlocked[s.claimsUnlocked.length - 1] ?? 1));
  s.selectedClaim = s.claimsUnlocked.includes(sel) ? sel : (s.claimsUnlocked[s.claimsUnlocked.length - 1] ?? 1);

  // Rigs — same floor/range as the server.
  const rawRigs = isPlainObject(r.rigs) ? r.rigs : {};
  s.rigs = {
    mk1: Math.floor(finClamp(rawRigs.mk1, 0, 10000, fallback.rigs.mk1)),
    mk2: Math.floor(finClamp(rawRigs.mk2, 0, 10000, fallback.rigs.mk2)),
    mk3: Math.floor(finClamp(rawRigs.mk3, 0, 10000, fallback.rigs.mk3)),
  };

  // Tech: owned deduplicated + allowlisted (a duplicated node would
  // double-pay respec/prestige refunds), forks must name a real fork
  // option for their group, lumen clamped finite.
  const rawTech = isPlainObject(r.tech) ? r.tech : {};
  const owned: string[] = [];
  if (Array.isArray(rawTech.owned)) {
    for (const id of rawTech.owned) {
      if (typeof id === "string" && TECH_NODE_IDS.has(id) && !owned.includes(id)) owned.push(id);
    }
  }
  const forks: Record<string, string> = {};
  if (isPlainObject(rawTech.forks)) {
    for (const [group, v] of Object.entries(rawTech.forks)) {
      const options = FORK_OPTIONS.get(group);
      if (options && typeof v === "string" && options.has(v)) forks[group] = v;
    }
  }
  s.tech = {
    lumen: finClamp(rawTech.lumen, 0, LUMEN_CAP, fallback.tech.lumen),
    lumenEarnedRun: finClamp(rawTech.lumenEarnedRun, 0, 1e9, fallback.tech.lumenEarnedRun),
    owned,
    forks,
    respecsUsed: Math.floor(finClamp(rawTech.respecsUsed, 0, 10000, fallback.tech.respecsUsed)),
  };

  // Abilities: power-up ids only; cooldown stamps finite.
  const rawAbilities = isPlainObject(r.abilities) ? r.abilities : {};
  const readyAt: Record<string, number> = {};
  if (isPlainObject(rawAbilities.readyAt)) {
    for (const [k, v] of Object.entries(rawAbilities.readyAt)) {
      if (POWERUP_IDS.has(k) && typeof v === "number" && Number.isFinite(v)) readyAt[k] = Math.max(0, v);
    }
  }
  s.abilities = {
    unlocked: idList(rawAbilities.unlocked, POWERUP_IDS),
    equipped: idList(rawAbilities.equipped, POWERUP_IDS),
    readyAt,
  };

  // Consumables / upgrades / charges: known key sets only, finite counts.
  const rawConsumables = isPlainObject(r.consumables) ? r.consumables : {};
  const consumables: Record<string, number> = {};
  for (const c of CONSUMABLES) {
    consumables[c.id] = Math.floor(finClamp(rawConsumables[c.id], 0, 100000, fallback.consumables[c.id] ?? 0));
  }
  s.consumables = consumables;
  const rawUpgrades = isPlainObject(r.upgrades) ? r.upgrades : {};
  const upgrades: Record<string, number> = {};
  for (const u of UPGRADES) {
    const v = Math.floor(finClamp(rawUpgrades[u.id], 0, 10, 0));
    if (v > 0) upgrades[u.id] = v;
  }
  s.upgrades = upgrades;
  const rawCharges = isPlainObject(r.activeCharges) ? r.activeCharges : {};
  const charges = {} as GameState["activeCharges"];
  for (const id of SKILL_IDS) {
    charges[id] = Math.floor(finClamp(rawCharges[id], 0, 1000, fallback.activeCharges[id]));
  }
  s.activeCharges = charges;

  // Calling: a known calling id or nothing.
  s.calling = typeof r.calling === "string" && CALLING_IDS.has(r.calling) ? r.calling : null;

  // Seen events / scene views: known event ids; view markers stay strings.
  const seen: number[] = [];
  if (Array.isArray(r.seenEvents)) {
    for (const v of r.seenEvents) {
      if (typeof v === "number" && Number.isInteger(v) && EVENT_IDS.has(v) && !seen.includes(v)) seen.push(v);
    }
  }
  s.seenEvents = seen;
  s.sceneViews = Array.isArray(r.sceneViews)
    ? r.sceneViews.filter((v): v is string => typeof v === "string").slice(0, 512)
    : [...fallback.sceneViews];

  // Stats: known counters, finite and non-negative.
  const rawStats = isPlainObject(r.stats) ? r.stats : {};
  const statKeys = ["expeditions", "events", "playSeconds", "abilitiesFired", "consumablesUsed", "rigsBought", "hauls"] as const;
  const stats = { ...fallback.stats };
  for (const k of statKeys) stats[k] = finClamp(rawStats[k], 0, 1e15, fallback.stats[k]);
  s.stats = stats;

  // Settings: merged as before, numerics swept + ranged, text size gated.
  const rawSettings = isPlainObject(r.settings) ? r.settings : {};
  s.settings = { ...fallback.settings, ...(rawSettings as Partial<GameState["settings"]>) };
  s.settings.cathedral = finClamp(rawSettings.cathedral, 0, 100, fallback.settings.cathedral);
  s.settings.music = finClamp(rawSettings.music, 0, 100, fallback.settings.music);
  s.settings.sfx = finClamp(rawSettings.sfx, 0, 100, fallback.settings.sfx);
  s.settings.ambience = finClamp(rawSettings.ambience, 0, 100, fallback.settings.ambience);
  s.settings.offlineCapHours = finClamp(rawSettings.offlineCapHours, 0, 24, fallback.settings.offlineCapHours);
  if (![100, 115, 130].includes(s.settings.textScale)) s.settings.textScale = fallback.settings.textScale;
  if (!["full", "calm", "off"].includes(s.settings.gameyJuice)) s.settings.gameyJuice = fallback.settings.gameyJuice;

  // Pending expedition marker: kept only as a plain object (buildResume
  // re-validates it field by field); anything else is no expedition.
  s.pendingExpedition = isPlainObject(r.pendingExpedition)
    ? (r.pendingExpedition as unknown as GameState["pendingExpedition"])
    : null;

  // Flags: finite numbers only. On IMPORT every timed/armed boost flag is
  // zeroed — boosts are earned in the moment, never carried in a file.
  const rawFlags = isPlainObject(r.flags) ? r.flags : {};
  const flags: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawFlags)) {
    if (typeof v === "number" && Number.isFinite(v)) flags[k] = v;
  }
  if (opts?.forImport) for (const k of TIMED_FLAG_KEYS) if (k in flags) flags[k] = 0;
  s.flags = flags;

  // Backstop: no NaN/Infinity survives anywhere in the state, nested or not.
  const swept = sweepFinite(s) as GameState;
  Object.assign(s, swept);

  // First-earn explainer flags (added by the P0-2 patch; schema was v2 then).
  // A save that predates the flags but already holds/earned a currency is
  // treated as already explained — no toast spam for existing players.
  const explainedRaw = isPlainObject(r.explainedCurrencies) ? r.explainedCurrencies : {};
  s.explainedCurrencies = {
    lumen: explainedRaw.lumen === true || s.tech.lumen > 0 || s.tech.lumenEarnedRun > 0,
    shards: explainedRaw.shards === true || s.shards > 0 || s.lifetimeShards > 0 || s.prestiges > 0,
  };
  return s;
}

/**
 * SX-07 strict import gate. Returns the sanitised state to apply, or null
 * when the file must be rejected outright: not a plain object, or a nested
 * progression container with the wrong shape (e.g. tech.owned: 42 — the
 * crash-loop brick). The full derive/render pipeline runs on the sanitised
 * state IN MEMORY here; a state that cannot be derived from is never
 * returned, so it can never be applied or persisted.
 */
export function validateImportState(raw: unknown): GameState | null {
  if (!isPlainObject(raw)) return null;
  const r = raw;
  if (r.skills !== undefined) {
    if (!isPlainObject(r.skills)) return null;
    for (const id of SKILL_IDS) {
      if (r.skills[id] !== undefined && !isPlainObject(r.skills[id])) return null;
    }
  }
  if (r.perks !== undefined && !isPlainObject(r.perks)) return null;
  if (r.rigs !== undefined && !isPlainObject(r.rigs)) return null;
  if (r.claimsUnlocked !== undefined && !Array.isArray(r.claimsUnlocked)) return null;
  if (r.tech !== undefined) {
    if (!isPlainObject(r.tech)) return null;
    if (r.tech.owned !== undefined && !Array.isArray(r.tech.owned)) return null;
    if (r.tech.forks !== undefined && !isPlainObject(r.tech.forks)) return null;
  }
  if (r.abilities !== undefined) {
    if (!isPlainObject(r.abilities)) return null;
    if (r.abilities.unlocked !== undefined && !Array.isArray(r.abilities.unlocked)) return null;
    if (r.abilities.equipped !== undefined && !Array.isArray(r.abilities.equipped)) return null;
    if (r.abilities.readyAt !== undefined && !isPlainObject(r.abilities.readyAt)) return null;
  }
  if (r.consumables !== undefined && !isPlainObject(r.consumables)) return null;
  if (r.upgrades !== undefined && !isPlainObject(r.upgrades)) return null;
  if (r.activeCharges !== undefined && !isPlainObject(r.activeCharges)) return null;
  if (r.stats !== undefined && !isPlainObject(r.stats)) return null;
  if (r.settings !== undefined && !isPlainObject(r.settings)) return null;
  if (r.flags !== undefined && !isPlainObject(r.flags)) return null;
  if (r.seenEvents !== undefined && !Array.isArray(r.seenEvents)) return null;
  if (r.sceneViews !== undefined && !Array.isArray(r.sceneViews)) return null;
  if (r.pendingExpedition !== undefined && r.pendingExpedition !== null && !isPlainObject(r.pendingExpedition)) return null;
  try {
    const clean = sanitizeState(raw, freshState(), { forImport: true });
    // Render-validate in memory BEFORE anything is applied or persisted:
    // the same derivations the first render runs must complete cleanly.
    derive(clean);
    pendingPerks(clean);
    recommendedNode(clean);
    expeditionDuration(clean, derive(clean));
    JSON.stringify(clean);
    return clean;
  } catch {
    return null;
  }
}
