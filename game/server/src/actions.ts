// Voidclaim Tycoon save actions.
//
// One versioned JSON save (schema v2) in a single row. The server is the
// clock authority: it stamps lastSeenEpochMs on every save and computes
// offline earnings grant-once on get_state (clamp 0..cap @50% rate).
// Validation clamps ranges and never wipes a save it half-understands —
// including the unparseable case (SX-01): a corrupt primary payload is
// quarantined verbatim, signalled distinctly (corrupt: true), and, when a
// parseable rolling backup exists (SX-04), that backup state is returned
// with recoveredFromBackup: true instead of a silent fresh start.
//
// SX-06 save ordering: clients stamp each save_state with a monotonic
// sequence number and the current reset generation (both live in the
// save_meta row, never inside the v2 game state). A save older than the
// last applied sequence, or stamped with a pre-reset generation, is
// answered { ok: false, stale: true } and NOT written — a late or
// out-of-order save can never roll the company back or resurrect a
// reset one. Sequence-less saves (older clients) are accepted as before.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const stateSchema = z.record(z.string(), z.unknown());

const offlineSchema = z.object({
  seconds: z.number(),
  credits: z.number(),
  cappedSeconds: z.number(),
});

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
  "combo1", "combo2", "combo3",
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
      if (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 14 && !seen.includes(v)) seen.push(v);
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

async function loadSave(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.gameSave).where(eq(schema.gameSave.id, 1)).limit(1);
  return rows[0] ?? null;
}

// SX-06: ordering metadata. Absent row = generation 0, sequence 0 (every
// save written before this patch). Never created by reads.
async function loadMeta(ctx: Ctx): Promise<{ generation: number; lastSeq: number }> {
  const db = ctx.db<typeof schema>();
  const rows = await db.select().from(schema.saveMeta).where(eq(schema.saveMeta.id, 1)).limit(1);
  const row = rows[0];
  return {
    generation: row ? Math.max(0, Math.floor(row.generation)) : 0,
    lastSeq: row ? Math.max(0, Math.floor(row.lastSeq)) : 0,
  };
}

async function storeMeta(ctx: Ctx, generation: number, lastSeq: number) {
  const db = ctx.db<typeof schema>();
  await db
    .insert(schema.saveMeta)
    .values({ id: 1, generation, lastSeq })
    .onConflictDoUpdate({
      target: schema.saveMeta.id,
      set: { generation, lastSeq },
    });
}

function parses(raw: string): boolean {
  try {
    JSON.parse(raw);
    return true;
  } catch {
    return false;
  }
}

// SX-01: preserve a raw corrupt payload verbatim. Append-only; an identical
// payload is stored once so repeated loads don't flood the quarantine.
async function quarantinePayload(ctx: Ctx, raw: string) {
  const db = ctx.db<typeof schema>();
  const latest = await db
    .select()
    .from(schema.saveQuarantine)
    .orderBy(desc(schema.saveQuarantine.id))
    .limit(1);
  if (latest[0]?.payload === raw) return;
  await db.insert(schema.saveQuarantine).values({ payload: raw, createdAt: new Date() });
}

// SX-04: append a prior primary payload to the rolling backup (newest 5).
// Corrupt payloads are never backed up over a good backup.
async function pushBackup(ctx: Ctx, rawJson: string) {
  if (!parses(rawJson)) return;
  const db = ctx.db<typeof schema>();
  await db.insert(schema.saveBackup).values({ stateJson: rawJson, createdAt: new Date() });
  const rows = await db
    .select({ id: schema.saveBackup.id })
    .from(schema.saveBackup)
    .orderBy(desc(schema.saveBackup.id));
  for (const stale of rows.slice(5)) {
    await db.delete(schema.saveBackup).where(eq(schema.saveBackup.id, stale.id));
  }
}

// Newest parseable backup state (clamped), or null when none is usable.
async function latestBackupState(ctx: Ctx): Promise<Record<string, unknown> | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.saveBackup)
    .orderBy(desc(schema.saveBackup.id))
    .limit(5);
  for (const row of rows) {
    try {
      return clampState(JSON.parse(row.stateJson) as Record<string, unknown>);
    } catch {
      // keep looking at older backups
    }
  }
  return null;
}

async function storeSave(ctx: Ctx, state: Record<string, unknown>, opts?: { backupPrior?: boolean }) {
  const db = ctx.db<typeof schema>();
  if (opts?.backupPrior) {
    // SX-04: snapshot the prior primary before overwriting it.
    const prior = await loadSave(ctx);
    if (prior) await pushBackup(ctx, prior.stateJson);
  }
  const now = new Date();
  state.lastSeenEpochMs = now.getTime();
  await db
    .insert(schema.gameSave)
    .values({ id: 1, stateJson: JSON.stringify(state), updatedAt: now })
    .onConflictDoUpdate({
      target: schema.gameSave.id,
      set: { stateJson: JSON.stringify(state), updatedAt: now },
    });
  return state;
}

export const Actions = {
  get_state: defineAction({
    description:
      "Loads the Voidclaim Tycoon save and grants offline rig earnings once (capped, 50% rate) from the server-stamped last-seen time.",
    request: z.object({}),
    response: z.object({
      state: stateSchema.nullable(),
      offline: offlineSchema.nullable(),
      corrupt: z.boolean().optional(),
      recoveredFromBackup: z.boolean().optional(),
      // SX-06: the client adopts these so its save sequence continues
      // monotonically across reloads and its saves carry the live
      // reset generation.
      saveGen: z.number().optional(),
      saveSeq: z.number().optional(),
    }),
    async handler(ctx) {
      const meta = await loadMeta(ctx);
      const row = await loadSave(ctx);
      if (!row) return { state: null, offline: null, saveGen: meta.generation, saveSeq: meta.lastSeq };
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(row.stateJson) as Record<string, unknown>;
      } catch {
        // SX-01: never answer an unparseable save with a plain "no save".
        // Quarantine the raw payload, then offer the newest good backup
        // (SX-04) if one exists; otherwise signal corruption distinctly so
        // the client can hold its autosave and show the damaged-save state.
        await quarantinePayload(ctx, row.stateJson);
        const backup = await latestBackupState(ctx);
        if (backup) return { state: backup, offline: null, corrupt: true, recoveredFromBackup: true, saveGen: meta.generation, saveSeq: meta.lastSeq };
        return { state: null, offline: null, corrupt: true, saveGen: meta.generation, saveSeq: meta.lastSeq };
      }
      const state = clampState(parsed);
      const now = Date.now();
      const lastSeen = num(state.lastSeenEpochMs, now);
      const elapsed = Math.max(0, (now - lastSeen) / 1000);
      const cap = offlineCapSeconds(state);
      const cappedSeconds = Math.min(elapsed, cap);
      const reportedRate = Math.max(0, num(state.idleRatePerSec));
      const rate = Math.min(reportedRate, idleRateBound(state));
      const credits = Math.floor(rate * 0.5 * cappedSeconds);
      let offline: z.infer<typeof offlineSchema> | null = null;
      if (elapsed >= 120 && credits > 0) {
        state.credits = num(state.credits) + credits;
        state.lifetimeCredits = num(state.lifetimeCredits) + credits;
        state.runLifetime = num(state.runLifetime) + credits;
        offline = { seconds: Math.floor(elapsed), credits, cappedSeconds: Math.floor(cappedSeconds) };
      }
      // Grant-once: restamp + persist before returning. The restamp is
      // not a client save: it never touches the SX-06 sequence/generation.
      const stamped = await storeSave(ctx, state);
      return { state: stamped, offline, saveGen: meta.generation, saveSeq: meta.lastSeq };
    },
  }),

  save_state: defineAction({
    description:
      "Saves the Voidclaim Tycoon game state (clamped, never wiped) and stamps the server last-seen time for offline earnings. Saves stamped with an older sequence or a pre-reset generation are ignored as stale (ok: false, stale: true) and never written.",
    request: z.object({
      state: stateSchema,
      // SX-06 envelope fields — optional so pre-patch clients keep saving.
      seq: z.number().optional(),
      gen: z.number().optional(),
    }),
    response: z.object({
      ok: z.boolean(),
      stale: z.boolean().optional(),
      lastSeenEpochMs: z.number(),
      generation: z.number().optional(),
      seq: z.number().optional(),
    }),
    async handler(ctx, args) {
      const meta = await loadMeta(ctx);
      const seq = typeof args.seq === "number" && Number.isFinite(args.seq)
        ? Math.max(0, Math.floor(args.seq))
        : undefined;
      const gen = typeof args.gen === "number" && Number.isFinite(args.gen)
        ? Math.max(0, Math.floor(args.gen))
        : undefined;
      // SX-06 ordering gate. A pre-reset generation can never write again;
      // a sequence at or below the last applied one has already been
      // superseded. Both are answered, not thrown, so the client can treat
      // them as resolved. Sequence-less saves skip the gate entirely
      // (backward compatibility) and adopt tracking from the next save.
      if (gen !== undefined && gen < meta.generation) {
        return { ok: false, stale: true, lastSeenEpochMs: 0, generation: meta.generation, seq: meta.lastSeq };
      }
      if (gen !== undefined && seq !== undefined && gen === meta.generation && seq <= meta.lastSeq) {
        return { ok: false, stale: true, lastSeenEpochMs: 0, generation: meta.generation, seq: meta.lastSeq };
      }
      const state = clampState(args.state);
      const stamped = await storeSave(ctx, state, { backupPrior: true });
      // Advance tracking only after the write lands. A client ahead on
      // generation (its reset response was lost) is adopted, never rejected.
      const nextGen = gen !== undefined ? Math.max(meta.generation, gen) : meta.generation;
      const nextSeq = seq !== undefined ? Math.max(meta.lastSeq, seq) : meta.lastSeq;
      if (nextGen !== meta.generation || nextSeq !== meta.lastSeq) {
        await storeMeta(ctx, nextGen, nextSeq);
      }
      return { ok: true, lastSeenEpochMs: num(stamped.lastSeenEpochMs), generation: nextGen, seq: nextSeq };
    },
  }),

  reset_game: defineAction({
    description:
      "Deletes the Voidclaim Tycoon save so the next load starts a fresh company, and bumps the save generation so any pre-reset in-flight save is rejected as stale instead of resurrecting the company.",
    request: z.object({}),
    response: z.object({ ok: z.boolean(), generation: z.number() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.gameSave).where(eq(schema.gameSave.id, 1));
      // SX-06: bump the generation (sequence is preserved — client
      // sequences stay monotonic across the reset).
      const meta = await loadMeta(ctx);
      const generation = meta.generation + 1;
      await storeMeta(ctx, generation, meta.lastSeq);
      ctx.invalidateQueries();
      return { ok: true, generation };
    },
  }),
} satisfies ActionsModule;
