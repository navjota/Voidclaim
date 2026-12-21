// Voidclaim Tycoon — gothic-cute space mining tycoon.
// Simple surface, exciting depth: Launch -> drill -> event choices -> haul ->
// rigs mine while you're away. Skills grow by doing, rose-window tech tree,
// power-ups, prestige sectors, cathedral reverb, touch/keyboard/gamepad.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
CLAIMS, RIGS, SHIPS, UPGRADES, SKILLS, SKILL_IDS, PERKS, CAPSTONES, CALLINGS,
POWERUPS, CONSUMABLES, ORES, freshState, fmt, fmtCredits, fmtDuration, rigCost,
upgradeCost, xpToNext, skillTitle, sectorName, rng,
type GameState, type SkillId,
} from "./game/data";
import { EVENTS, TECH_NODES, BRANCHES, type GameEvent, type TechNode } from "./game/content";
import {
derive, expeditionDuration, baseHaul, resolveHaul, grantXp, pendingPerks,
successChance, techStatus, recommendedNode, powerUpUnlocked,
PRESTIGE_AT, projectedShards, doPrestige, sanitizeState, validateImportState, markCurrencyExplained, type Derived,
} from "./game/logic";
import { createEngine, type EngineApi, type SceneState } from "./game/engine";
import { createFallback2D } from "./game/fallback2d";
import { createAudio, type AudioApi } from "./game/audio";
import coverArt from "./assets/cover.jpg";
import gregDebArt from "./assets/greg-deb.jpg";

// SX-06: the save sequence is mirrored to localStorage so it survives a
// reload even before get_state answers; the server's last-applied
// sequence (returned by get_state) is adopted on load and the higher of
// the two wins. Storage may be unavailable in some webviews — the
// server adoption alone still keeps the sequence monotonic.
const SEQ_STORAGE_KEY = "voidclaim.saveSeq";
function readStoredSeq(): number {
  try {
    const n = Number(window.localStorage.getItem(SEQ_STORAGE_KEY));
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}
function writeStoredSeq(n: number) {
  try {
    window.localStorage.setItem(SEQ_STORAGE_KEY, String(n));
  } catch {
    // storage unavailable — server-side adoption covers the next load
  }
}

type Phase = "idle" | "flight" | "mine" | "event" | "report";
type Sheet = "rigs" | "skills" | "tech" | "prestige" | "settings" | "help" | null;
type InputKind = "touch" | "keyboard" | "gamepad";

interface Expedition {
  claimId: number;
  seed: number;
  duration: number;
  elapsed: number;
  events: GameEvent[];
  eventAt: number[]; // fractions of duration
  nextEvent: number;
  tapBonus: number;
  taps: number;
  combo: number;
  comboDecayAt: number;
  haulMod: number;
  poolBonus: number;
  xpBank: Partial<Record<SkillId, number>>;
  creditsBonusPct: number;
  richVein: boolean;
  variance: number;
  checkBonusTemp: number;
  debProof: boolean;
  surgeUntil: number;
  durScale: number;
  rand: () => number;
  log: string[];
  // SX-05/SX-08: completed event ids, counted-rand state for faithful
  // resume, and the run generation that guards async callbacks.
  eventsDone: number[];
  randState: { n: number };
  gen: number;
}

interface Report {
  credits: number;
  ores: { ore: string; units: number; value: number }[];
  richVein: boolean;
  xpLines: string[];
  lumen: number;
  drop: string | null;
  claimName: string;
  tapPct: number;
  eventPct: number;
  log: string[];
}

// PM review P1-2 (§4/§7 item 5): one plain-language why-line naming the
// biggest bonus of the run. First match wins; a found drop is appended.
function reportWhyLine(report: Report): string {
  let line: string;
  if (report.richVein) {
    line = "A rich vein multiplied this haul — your biggest boost this run.";
  } else if (report.eventPct < 0) {
    line = `Events cost you ${report.eventPct}% this run — there's always a safe option that protects the haul.`;
  } else if (report.tapPct > 0 && report.tapPct >= report.eventPct) {
    line = `Your drilling added +${report.tapPct}% — the biggest boost this run.`;
  } else if (report.eventPct > 0) {
    line = `Your event choices added +${report.eventPct}% — the biggest boost this run.`;
  } else {
    const top = report.ores.reduce<{ ore: string; units: number; value: number } | null>(
      (best, o) => (best === null || o.value > best.value ? o : best), null);
    const topName = top ? (ORES[top.ore as keyof typeof ORES]?.name ?? top.ore) : "Ore";
    line = `${topName} led this haul, sold automatically — tap DRILL while mining to earn up to +25%.`;
  }
  if (report.drop) line += ` · Found: ${report.drop}`;
  return line;
}

// PM review P0-2 (§3.2/§3.3 Card B): HUD chip explainers + first-earn toasts.
const CURRENCY_INFO = {
  credits: { name: "Credits (₡)", text: "the money, earned from hauls and rigs. Buys rigs, ships, claims and upgrades." },
  lumen: { name: "Lumen (✦)", text: "earned from expeditions, claims and milestones. Spend it in Tech to light rose-window panes for permanent bonuses that last until you prestige." },
  shards: { name: "Charter Shards (◆)", text: "earned only by prestiging. Each shard is +3% to everything, forever." },
} as const;
type CurrencyKind = keyof typeof CURRENCY_INFO;
const LUMEN_FIRST_TOAST = "Lumen ✦ — spend it in Tech to light rose-window panes for permanent bonuses.";
const SHARD_FIRST_TOAST = "Charter Shard ◆ — +3% to everything, forever. Earned by prestiging.";

interface Toast { id: number; text: string; color?: string }
interface Floater { id: number; text: string; x: number; color: string }

let uid = 1;

// SX-06: one save_state call's envelope. `version` is the dirty-version
// the snapshot was taken at; `isRetry` marks the single scheduled retry
// so its failure can be reported honestly instead of looping.
interface SaveVars {
  state: GameState;
  seq: number;
  gen: number;
  version: number;
  isRetry: boolean;
}

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<EngineApi | null>(null);
  const audioRef = useRef<AudioApi | null>(null);
  const [engineMode, setEngineMode] = useState("starting");
  const [game, setGame] = useState<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [exp, setExp] = useState<Expedition | null>(null);
  const expRef = useRef<Expedition | null>(null);
  const [currentEvent, setCurrentEvent] = useState<GameEvent | null>(null);
  const [eventResult, setEventResult] = useState<string | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false); // haul report disclosure — starts collapsed on every new report
  const [offlineReport, setOfflineReport] = useState<{ seconds: number; credits: number } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [caption, setCaption] = useState("");
  const [vignette, setVignette] = useState<string | null>(null); // intro|noodles|tea|greg|deb
  const [showContract, setShowContract] = useState(false); // Beat 0 "How to play" — fresh saves only
  const [currencyInfo, setCurrencyInfo] = useState<CurrencyKind | null>(null); // HUD chip explainer popover
  const [vignetteLine, setVignetteLine] = useState(0);
  const [inputKind, setInputKind] = useState<InputKind>("touch");
  const [padName, setPadName] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [saveNote, setSaveNote] = useState("");
  const dirtyRef = useRef(false);
  const lastSaveRef = useRef(0);
  // SX-06 save ordering: a monotonic sequence stamped on every save_state
  // (persisted via localStorage + adopted from the server on load), the
  // reset generation this session saves under, a version counter bumped
  // by every change (so a save's success only clears the dirty flag when
  // nothing newer is pending), and the one scheduled retry timer.
  const saveSeqRef = useRef(0);
  const saveGenRef = useRef(0);
  const dirtyVersionRef = useRef(0);
  const saveRetryRef = useRef<number | null>(null);
  // SX-01 damaged-save state: while set, autosave is fully blocked so
  // nothing can overwrite the corrupt primary row or its quarantine copy.
  const [saveDamaged, setSaveDamaged] = useState(false);
  const damagedRef = useRef(false);
  // SX-08: run generation — increments on launch, resume, prestige and
  // reset. Async callbacks (the event-result timeout) capture it and only
  // fire while their generation is still current.
  const runGenRef = useRef(0);
  const eventTimeoutRef = useRef<number | null>(null);
  const clearEventTimeout = useCallback(() => {
    if (eventTimeoutRef.current !== null) {
      window.clearTimeout(eventTimeoutRef.current);
      eventTimeoutRef.current = null;
    }
  }, []);
  const [armFreshStart, setArmFreshStart] = useState(false);
  const [recoveredNotice, setRecoveredNotice] = useState(false);

  const derived: Derived | null = useMemo(() => (game ? derive(game) : null), [game]);

  const toast = useCallback((text: string, color?: string) => {
    const id = uid++;
    setToasts((t) => [...t.slice(-1), { id, text, color }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3400);
  }, []);
  const floater = useCallback((text: string, color = "#FFB347") => {
    const id = uid++;
    setFloaters((f) => [...f.slice(-7), { id, text, x: 38 + Math.random() * 30, color }]);
    window.setTimeout(() => setFloaters((f) => f.filter((x) => x.id !== id)), 1550);
  }, []);
  const sfx = useCallback((id: Parameters<AudioApi["play"]>[0], opts?: { combo?: number; pan?: number }) => {
    audioRef.current?.play(id, opts);
  }, []);
  const haptic = useCallback((ms = 10) => {
    if (gameRef.current?.settings.haptics && navigator.vibrate) navigator.vibrate(ms);
  }, []);

  // SX-06: every change marks dirty AND bumps the change version, so a
  // save that lands later can tell whether the state it carried is still
  // the newest (only then may its success clear the dirty flag).
  const markDirty = useCallback(() => {
    dirtyRef.current = true;
    dirtyVersionRef.current += 1;
  }, []);

  /** Mutate game state (clone-on-write) and mark dirty for autosave. */
  const mutate = useCallback((fn: (s: GameState) => void) => {
    setGame((prev) => {
      if (!prev) return prev;
      const next: GameState = JSON.parse(JSON.stringify(prev)) as GameState;
      fn(next);
      gameRef.current = next;
      markDirty();
      return next;
    });
  }, [markDirty]);

  // SX-05 part 1: write live run progress into the persisted
  // pendingExpedition marker, in place on the current save object (the
  // same pattern saveNow already uses for idleRatePerSec). Cheap enough
  // to run on every drill tap, event choice and phase transition; the
  // dirty flag lets the heartbeat / hide-save persist it.
  const persistRun = (e: Expedition, stage: string, currentEventId: number | null = null) => {
    const s = gameRef.current;
    if (!s) return;
    if (!s.pendingExpedition) {
      s.pendingExpedition = {
        claimId: e.claimId, seed: e.seed, startedAt: Date.now(), stage,
        eventIdx: e.nextEvent, haulMod: e.haulMod, poolBonus: e.poolBonus,
        loadout: [], consumable: null, tapBonus: e.tapBonus,
        eventsDone: [...e.eventsDone], xpBank: { ...e.xpBank },
      };
    }
    const p = s.pendingExpedition;
    p.claimId = e.claimId;
    p.seed = e.seed;
    p.stage = stage;
    p.eventIdx = e.nextEvent;
    p.haulMod = e.haulMod;
    p.poolBonus = e.poolBonus;
    p.tapBonus = e.tapBonus;
    p.eventsDone = [...e.eventsDone];
    p.xpBank = { ...e.xpBank };
    p.elapsed = e.elapsed;
    p.duration = e.duration;
    p.eventIds = e.events.map((ev) => ev.id);
    p.currentEventId = currentEventId;
    p.taps = e.taps;
    p.creditsBonusPct = e.creditsBonusPct;
    p.richVein = e.richVein;
    p.variance = e.variance;
    p.checkBonusTemp = e.checkBonusTemp;
    p.debProof = e.debProof;
    p.log = [...e.log];
    p.randCalls = e.randState.n;
    markDirty();
  };

  // SX-08: full expedition teardown — no live run, no pending timeout,
  // and the generation bump invalidates any callback already scheduled.
  const teardownExpedition = () => {
    runGenRef.current += 1;
    clearEventTimeout();
    expRef.current = null;
    setExp(null);
    setCurrentEvent(null);
    setEventResult(null);
    engineRef.current?.setEventActor(null);
  };

  // SX-05 part 2: rebuild an Expedition from its persisted marker.
  // Returns null when the marker is malformed (bad claim/seed or an
  // event list that doesn't resolve) so the caller can refund + clear.
  // Never touches stats, consumables or the seed.
  const buildResume = (
    marker: NonNullable<GameState["pendingExpedition"]>,
    state: GameState,
  ): { e: Expedition; phase: Phase; current: GameEvent | null } | null => {
    const claimId = marker.claimId;
    const seed = marker.seed;
    if (!Number.isFinite(claimId) || !CLAIMS[claimId - 1] || !Number.isFinite(seed) || seed <= 0) return null;
    const d = derive(state);
    const randState = { n: 0 };
    const baseRand = rng(seed * 7919 + claimId * 131);
    const rand = () => { randState.n += 1; return baseRand(); };
    let events: GameEvent[] | null = null;
    if (Array.isArray(marker.eventIds) && marker.eventIds.length > 0) {
      const mapped = marker.eventIds.map((id) => EVENTS.find((ev) => ev.id === id));
      if (mapped.every((x) => !!x)) events = mapped as GameEvent[];
    }
    const haveRich = typeof marker.richVein === "boolean";
    const haveVar = typeof marker.variance === "number" && Number.isFinite(marker.variance);
    let richVein = haveRich ? marker.richVein! : false;
    let variance = haveVar ? marker.variance! : 1;
    let duration = typeof marker.duration === "number" && marker.duration > 0
      ? marker.duration
      : expeditionDuration(state, d);
    if (!events || !haveRich || !haveVar) {
      // Pre-patch (or partial) marker: replay the launch-time rand
      // sequence deterministically — same seed, same claim, same picks.
      const eligible = EVENTS.filter((ev) => claimId >= ev.claimMin && claimId <= ev.claimMax);
      const count = claimId >= 3 && rand() < 0.55 ? 3 : 2;
      const picked: GameEvent[] = [];
      if (seed === 1) {
        const glint = EVENTS.find((ev) => ev.id === 1);
        if (glint) picked.push(glint);
      }
      const pool = eligible.filter((ev) => !picked.includes(ev));
      while (picked.length < count && pool.length > 0) {
        const weighted = pool.flatMap((ev) => {
          let w = 1;
          const sec = state.sector % 4;
          if (sec === 1 && (ev.id === 2 || ev.id === 6)) w = 2;
          if (sec === 2 && (ev.id === 10 || ev.id === 13)) w = 2;
          if (sec === 3 && (ev.id === 11 || ev.id === 7 || ev.id === 8)) w = 2;
          if (state.tech.owned.includes("dip1") && ev.id === 3) w = 2;
          return Array(w).fill(ev) as GameEvent[];
        });
        const choice = weighted[Math.floor(rand() * weighted.length)]!;
        picked.push(choice);
        const idx = pool.indexOf(choice);
        if (idx >= 0) pool.splice(idx, 1);
      }
      if (!events) events = picked;
      if (!haveRich) richVein = rand() < d.rareChance;
      if (!haveVar) variance = 0.88 + rand() * 0.24;
    } else if (typeof marker.randCalls === "number" && marker.randCalls > 0) {
      // Fast-forward the rand stream to exactly where the run left it —
      // a reload can neither lose the run nor reroll it.
      const target = Math.floor(marker.randCalls);
      while (randState.n < target) { randState.n += 1; baseRand(); }
    }
    if (!events) return null;
    const nextEvent = Math.min(events.length, Math.max(0, Math.floor(marker.eventIdx || 0)));
    const eventsDone = Array.isArray(marker.eventsDone) ? marker.eventsDone.filter((n) => Number.isFinite(n)) : [];
    let phase: Phase = marker.stage === "event" ? "event" : marker.stage === "mine" ? "mine" : "flight";
    let current: GameEvent | null = null;
    if (phase === "event") {
      const cid = marker.currentEventId;
      current = (cid != null ? events.find((ev) => ev.id === cid) : undefined)
        ?? events[nextEvent - 1] ?? null;
      if (!current || eventsDone.includes(current.id)) { current = null; phase = "mine"; }
    }
    const xpBank: Partial<Record<SkillId, number>> = {};
    if (marker.xpBank && typeof marker.xpBank === "object") {
      for (const k of SKILL_IDS) {
        const v = marker.xpBank[k];
        if (typeof v === "number" && Number.isFinite(v)) xpBank[k] = v;
      }
    }
    const e: Expedition = {
      claimId, seed, duration,
      elapsed: Math.min(duration * 0.99, Math.max(0, typeof marker.elapsed === "number" && Number.isFinite(marker.elapsed) ? marker.elapsed : 0)),
      events, eventAt: events.length === 3 ? [0.34, 0.58, 0.8] : [0.4, 0.72],
      nextEvent,
      tapBonus: typeof marker.tapBonus === "number" ? marker.tapBonus : 0,
      taps: typeof marker.taps === "number" ? Math.floor(marker.taps) : 0,
      combo: 1, comboDecayAt: 0,
      haulMod: typeof marker.haulMod === "number" ? marker.haulMod : 0,
      poolBonus: typeof marker.poolBonus === "number" ? marker.poolBonus : 0,
      xpBank,
      creditsBonusPct: typeof marker.creditsBonusPct === "number" ? marker.creditsBonusPct : 0,
      richVein, variance,
      checkBonusTemp: typeof marker.checkBonusTemp === "number" ? marker.checkBonusTemp : 0,
      debProof: !!marker.debProof,
      surgeUntil: 0, durScale: 1, rand,
      log: Array.isArray(marker.log) ? marker.log.filter((x) => typeof x === "string") : [],
      eventsDone, randState, gen: 0,
    };
    return { e, phase, current };
  };

  // ---- load save ----
  const loadQuery = useQuery({
    queryKey: ["voidclaim-save"],
    queryFn: () => api.get_state({}),
    staleTime: Infinity,
    retry: 2,
  });
  useEffect(() => {
    if (!loadQuery.data || gameRef.current) return;
    const data = loadQuery.data;
    // SX-01: a corrupt save with no usable backup is NOT a new player.
    // Hold in the damaged state — no freshState(), no autosave — until the
    // player explicitly retries or chooses to start over.
    if (data.corrupt && !data.state) {
      damagedRef.current = true;
      setSaveDamaged(true);
      return;
    }
    damagedRef.current = false;
    setSaveDamaged(false);
    // SX-06: adopt the server's reset generation and last applied save
    // sequence (the localStorage mirror covers the gap if the server has
    // not seen this session's latest sequence) so this session's saves
    // continue the monotonic sequence instead of restarting it.
    if (typeof data.saveGen === "number") saveGenRef.current = data.saveGen;
    saveSeqRef.current = Math.max(
      saveSeqRef.current,
      typeof data.saveSeq === "number" ? data.saveSeq : 0,
      readStoredSeq(),
    );
    const fresh = freshState();
    const loaded = data.state
      ? sanitizeState(data.state, fresh)
      : fresh;
    gameRef.current = loaded;
    setGame(loaded);
    if (data.recoveredFromBackup) setRecoveredNotice(true);
    if (loadQuery.data.offline && loadQuery.data.offline.credits > 0) {
      setOfflineReport(loadQuery.data.offline);
    }
    // Beat 0 (PM review P0-1): a genuinely fresh save gets the "How to play"
    // contract screen first — never the lore vignette. Existing saves (intro
    // already seen, or past tutorial step 0) load straight into the game.
    if (!loaded.sceneViews.includes("intro") && loaded.stats.expeditions === 0) {
      setShowContract(true);
    }
    // SX-05 part 2: rebuild and re-enter a pending expedition from its
    // marker (anti-reroll): same seed, same progress, no re-count of
    // stats.expeditions and no second deduction of launch consumables.
    if (loaded.pendingExpedition) {
      const marker = loaded.pendingExpedition;
      const resumed = buildResume(marker, loaded);
      if (resumed) {
        runGenRef.current += 1;
        resumed.e.gen = runGenRef.current;
        expRef.current = resumed.e;
        setExp(resumed.e);
        if (resumed.current) {
          setCurrentEvent(resumed.current);
          engineRef.current?.setEventActor(
            resumed.current.id === 2 ? "greg" : resumed.current.id === 3 ? "deb" : null);
        }
        phaseRef.current = resumed.phase;
        setPhase(resumed.phase);
        toast("Expedition resumed where you left it — same claim, same luck.");
      } else {
        // Malformed/partial marker: refund any launch consumable it
        // recorded, clear it, and say so honestly — never crash, never
        // pretend a run was resumed.
        const refunds = new Set<string>();
        if (typeof marker.consumable === "string") refunds.add(marker.consumable);
        if (Array.isArray(marker.consumablesUsed)) {
          for (const c of marker.consumablesUsed) if (typeof c === "string") refunds.add(c);
        }
        const refunded = [...refunds].filter((c) => c in loaded.consumables);
        if (refunded.length > 0) {
          for (const c of refunded) loaded.consumables[c] = (loaded.consumables[c] ?? 0) + 1;
          gameRef.current = loaded;
          setGame(loaded);
        }
        loaded.pendingExpedition = null;
        gameRef.current = loaded;
        setGame({ ...loaded });
        markDirty();
        toast("That expedition couldn't be resumed — its launch supplies were refunded.");
      }
    }
  }, [loadQuery.data, toast]);

  // SX-06: the dirty flag clears ONLY when a save succeeds (or the server
  // answers "stale" — a newer save has already landed, so this snapshot
  // is resolved). On failure the state stays dirty and exactly ONE retry
  // is scheduled a few seconds out; if that retry also fails, the note
  // says plainly that the next change or the 15 s heartbeat will save
  // again — which is true, because both re-send while dirty. A save from
  // a superseded reset generation is ignored entirely: the fresh company
  // owns the save path now.
  const saveMutation = useMutation({
    mutationFn: (v: SaveVars) =>
      api.save_state({ state: v.state as unknown as Record<string, unknown>, seq: v.seq, gen: v.gen }),
    onSuccess: (res, v) => {
      if (typeof res.generation === "number" && res.generation > saveGenRef.current) {
        saveGenRef.current = res.generation;
      }
      if (v.gen !== saveGenRef.current) return; // superseded by a reset
      lastSaveRef.current = Date.now();
      if (v.seq === saveSeqRef.current) {
        // The newest save attempt landed: saving is healthy again, so a
        // pending retry is unnecessary and the failure note clears. (An
        // older save landing late must not clear a newer failure's note.)
        if (saveRetryRef.current !== null) {
          window.clearTimeout(saveRetryRef.current);
          saveRetryRef.current = null;
        }
        setSaveNote("");
      }
      // Dirty clears only when nothing changed after this snapshot —
      // the idle tick mutates constantly, so a heartbeat save usually
      // carries the flag forward instead.
      if (v.version === dirtyVersionRef.current) dirtyRef.current = false;
    },
    onError: (_err, v) => {
      dirtyRef.current = true; // a failed save never clears dirty
      if (v.gen !== saveGenRef.current) return; // superseded by a reset — stay silent
      if (saveRetryRef.current !== null) {
        // A retry is already scheduled; the hiccup copy stays truthful.
        setSaveNote("Save hiccup — retrying once in a few seconds. Your candles are safe.");
      } else if (!v.isRetry) {
        setSaveNote("Save hiccup — retrying once in a few seconds. Your candles are safe.");
        saveRetryRef.current = window.setTimeout(() => {
          saveRetryRef.current = null;
          saveNowRef.current(true, true);
        }, 4000);
      } else {
        setSaveNote("Save failed — your progress is kept on this device and will save again at the next change or heartbeat.");
      }
    },
  });
  const saveNow = useCallback((force = false, isRetry = false) => {
    // SX-01: while a damaged save is being held, no save may be written —
    // the corrupt primary and its quarantine copy stay untouched.
    if (damagedRef.current) return;
    const s = gameRef.current;
    if (!s) return;
    if (!force && !dirtyRef.current) return;
    const d = derive(s);
    s.idleRatePerSec = d.idlePerSec * ((s.flags.overtimeUntil ?? 0) > Date.now() ? 1 : 1);
    s.settings.offlineCapHours = d.offlineCapHours;
    // SX-06: dirty is NOT cleared here — only the mutation's success (or
    // stale) path may clear it, and only if nothing newer is pending.
    lastSaveRef.current = Date.now();
    saveSeqRef.current += 1;
    writeStoredSeq(saveSeqRef.current);
    saveMutation.mutate({
      state: JSON.parse(JSON.stringify(s)) as GameState,
      seq: saveSeqRef.current,
      gen: saveGenRef.current,
      version: dirtyVersionRef.current,
      isRetry,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The retry timer fires long after this render; it calls the latest
  // saveNow through a ref so the callback identity never matters.
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;

  // SX-06: a reset voids everything in flight — the pending retry timer
  // is cancelled and the session adopts the server's new generation, so
  // any pre-reset save still travelling is answered stale by the server
  // and ignored by the response handlers above (generation mismatch).
  const adoptResetGeneration = useCallback((generation?: number) => {
    if (saveRetryRef.current !== null) {
      window.clearTimeout(saveRetryRef.current);
      saveRetryRef.current = null;
    }
    if (typeof generation === "number") saveGenRef.current = generation;
    setSaveNote("");
  }, []);

  // SX-01: the only way out of the damaged state besides a successful
  // retry — an explicit, double-confirmed fresh start. The server keeps
  // the quarantined payload; reset only clears the primary row.
  const startFreshFromDamaged = useCallback(async () => {
    const res = await api.reset_game({});
    // SX-06: void any in-flight save and adopt the new generation before
    // the fresh company starts saving.
    adoptResetGeneration(res.generation);
    damagedRef.current = false;
    setSaveDamaged(false);
    setArmFreshStart(false);
    const fresh = freshState();
    gameRef.current = fresh;
    setGame(fresh);
    setSheet(null);
    setPhase("idle");
    phaseRef.current = "idle";
    setReport(null);
    teardownExpedition();
    setShowContract(true);
    toast("A fresh charter. The candles are lit again.");
  }, [toast, adoptResetGeneration]);

  // ---- engine + audio boot (after save loads, when the canvas exists) ----
  const gameLoaded = !!game;
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!gameLoaded || !canvas || engineRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const forced2d = params.get("void2d") === "1";
    // SX-02: engine lifecycle with a working context-loss path. `losses`
    // counts losses since the last successful restore and RESETS on
    // webglcontextrestored — a transient loss never permanently degrades
    // the session.
    let losses = 0;
    let active: EngineApi | null = null;
    let fallbackFromLoss = false;
    let tornDown = false;

    const syncEngine = (e: EngineApi) => {
      const s = gameRef.current;
      if (!s) return;
      e.setSector(s.sector);
      e.setRigs(s.rigs.mk1, s.rigs.mk2, s.rigs.mk3);
      e.setShipTier(s.shipTier);
      e.setReducedMotion(s.settings.reducedMotion);
      e.setBatterySaver(s.settings.batterySaver);
      const map: Record<Phase, SceneState> = { idle: "idle", flight: "flight", mine: "mine", event: "event", report: "return" };
      e.setSceneState(map[phaseRef.current]);
    };
    const startFallback = (reason: string) => {
      const e = createFallback2D(canvas);
      active = e;
      engineRef.current = e;
      setEngineMode(`2d-fallback (${reason})`);
      syncEngine(e);
    };
    const startWebGL = () => {
      try {
        const e = createEngine(canvas);
        active = e;
        engineRef.current = e;
        fallbackFromLoss = false;
        setEngineMode(e.probe().mode);
        syncEngine(e);
      } catch {
        startFallback("WebGL unavailable");
      }
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      losses++;
      toast("Relighting the candles…");
      if (forced2d || fallbackFromLoss || !active) return;
      // The engine's own listener has already stopped its render loop.
      // Free its GPU resources but keep the context restorable (no
      // forceContextLoss), then engage the 2D fallback — which mounts on
      // a fresh canvas, since this one can never host a 2D context.
      active.dispose({ keepContext: true });
      fallbackFromLoss = true;
      startFallback("context lost");
    };
    const onRestored = () => {
      const hadLoss = losses > 0;
      losses = 0;
      if (!hadLoss || !fallbackFromLoss || tornDown) return;
      // Rebuild the WebGL engine via the normal setup path and return to
      // WebGL rendering; disposing the fallback unhides this canvas.
      active?.dispose();
      startWebGL();
      toast("The candles are lit again.");
    };
    if (forced2d) startFallback("forced");
    else startWebGL();
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    const audio = createAudio();
    audio.onCaption = (text) => {
      setCaption(text);
      window.setTimeout(() => setCaption((c) => (c === text ? "" : c)), 3200);
    };
    audioRef.current = audio;
    return () => {
      tornDown = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      active?.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameLoaded]);

  // Sync engine/audio with game + phase
  useEffect(() => {
    if (!game) return;
    const e = engineRef.current;
    if (e) {
      e.setSector(game.sector);
      e.setRigs(game.rigs.mk1, game.rigs.mk2, game.rigs.mk3);
      e.setShipTier(game.shipTier);
      e.setReducedMotion(game.settings.reducedMotion);
      e.setBatterySaver(game.settings.batterySaver);
    }
    const a = audioRef.current;
    if (a) {
      a.setSector(game.sector);
      a.setMuted(game.settings.muted);
      a.setCathedral(game.settings.cathedral);
      a.setVolumes(game.settings.music, game.settings.sfx, game.settings.sfx);
      a.setReduced(game.settings.reducedMotion);
    }
  }, [game?.sector, game?.rigs.mk1, game?.rigs.mk2, game?.rigs.mk3, game?.shipTier,
      game?.settings.reducedMotion, game?.settings.batterySaver, game?.settings.muted,
      game?.settings.cathedral, game?.settings.music, game?.settings.sfx, game?.settings.ambience]);

  useEffect(() => {
    phaseRef.current = phase;
    const map: Record<Phase, SceneState> = { idle: "idle", flight: "flight", mine: "mine", event: "event", report: "return" };
    engineRef.current?.setSceneState(map[phase]);
    audioRef.current?.setState(
      phase === "flight" || phase === "mine" ? "expedition" : phase === "event" ? "event" : "idle",
    );
  }, [phase]);

  // Patch 3: pause rendering while a full-screen sheet, vignette or report
  // covers the scene — no GPU spend behind panels the player is reading.
  const overlayOpen =
    sheet !== null || vignette !== null || offlineReport !== null || showContract ||
    (phase === "report" && report !== null);
  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    if (overlayOpen) e.pause();
    else e.resume();
  }, [overlayOpen, gameLoaded]);

  const unlockAudio = useCallback(() => {
    audioRef.current?.unlock();
  }, []);

  // ---- expedition flow ----
  const launchExpedition = useCallback((claimId?: number) => {
    const s = gameRef.current;
    if (!s || phaseRef.current !== "idle") return;
    unlockAudio();
    const d = derive(s);
    const claim = claimId ?? s.selectedClaim;
    const seed = s.stats.expeditions + 1;
    // SX-05: counted rand — the call count is persisted in the marker so
    // a resume can fast-forward the stream to the exact same position.
    const randState = { n: 0 };
    const baseRand = rng(seed * 7919 + claim * 131);
    const rand = () => { randState.n += 1; return baseRand(); };
    runGenRef.current += 1;
    const gen = runGenRef.current;
    clearEventTimeout();
    const eligible = EVENTS.filter((e) => claim >= e.claimMin && claim <= e.claimMax);
    const count = claim >= 3 && rand() < 0.55 ? 3 : 2;
    const picked: GameEvent[] = [];
    if (seed === 1) {
      const glint = EVENTS.find((e) => e.id === 1);
      if (glint) picked.push(glint);
    }
    const pool = eligible.filter((e) => !picked.includes(e));
    while (picked.length < count && pool.length > 0) {
      // Sector flavour weights: Greg/Flare in Ice, Choir/Bloom Crystal, etc.
      const weighted = pool.flatMap((e) => {
        let w = 1;
        const sec = s.sector % 4;
        if (sec === 1 && (e.id === 2 || e.id === 6)) w = 2;
        if (sec === 2 && (e.id === 10 || e.id === 13)) w = 2;
        if (sec === 3 && (e.id === 11 || e.id === 7 || e.id === 8)) w = 2;
        if (s.tech.owned.includes("dip1") && e.id === 3) w = 2;
        return Array(w).fill(e) as GameEvent[];
      });
      const choice = weighted[Math.floor(rand() * weighted.length)]!;
      picked.push(choice);
      const idx = pool.indexOf(choice);
      if (idx >= 0) pool.splice(idx, 1);
    }
    let duration = expeditionDuration(s, d);
    if ((s.flags.gregWake ?? 0) > 0) duration = Math.round(duration * 0.75);
    const consumable = (s.consumables.borrowedMap ?? 0) > 0 && s.flags.useMap ? "borrowedMap" : null;
    const e: Expedition = {
      claimId: claim, seed, duration, elapsed: 0,
      events: picked,
      eventAt: count === 3 ? [0.34, 0.58, 0.8] : [0.4, 0.72],
      nextEvent: 0, tapBonus: 0, taps: 0, combo: 1, comboDecayAt: 0,
      haulMod: 0, poolBonus: 0, xpBank: {}, creditsBonusPct: 0,
      richVein: (s.flags.crackRose ?? 0) > 0 || rand() < d.rareChance,
      variance: 0.88 + rand() * 0.24, // ±~12% around base (spec ±25% outer)
      checkBonusTemp: (s.consumables.snoreBubble ?? 0) > 0 && s.flags.useBubble ? 20 : 0,
      debProof: false, surgeUntil: 0, durScale: 1, rand, log: [],
      eventsDone: [], randState, gen,
    };
    if ((s.consumables.drillBit ?? 0) > 0 && s.flags.useBit) e.poolBonus += 0.10;
    // Launch consumables actually deducted below (from the pre-launch
    // snapshot) — recorded in the marker so a malformed-marker fallback
    // can refund exactly these, and a resume never deducts them again.
    const launchConsumables: string[] = [];
    if (s.flags.useBit && (s.consumables.drillBit ?? 0) > 0) launchConsumables.push("drillBit");
    if (s.flags.useBubble && (s.consumables.snoreBubble ?? 0) > 0) launchConsumables.push("snoreBubble");
    if (s.flags.useMap && (s.consumables.borrowedMap ?? 0) > 0) launchConsumables.push("borrowedMap");
    expRef.current = e;
    setExp(e);
    setSheet(null);
    setReport(null);
    setPhase("flight");
    engineRef.current?.setEventActor(null);
    sfx("launch");
    haptic(18);
    mutate((st) => {
      st.stats.expeditions += 1;
      st.selectedClaim = claim;
      if ((st.flags.gregWake ?? 0) > 0) st.flags.gregWake = (st.flags.gregWake ?? 0) - 1;
      if ((st.flags.crackRose ?? 0) > 0) st.flags.crackRose = 0;
      if (st.flags.useBit && (st.consumables.drillBit ?? 0) > 0) { st.consumables.drillBit!--; st.stats.consumablesUsed++; }
      if (st.flags.useBubble && (st.consumables.snoreBubble ?? 0) > 0) { st.consumables.snoreBubble!--; st.stats.consumablesUsed++; }
      if (st.flags.useMap && (st.consumables.borrowedMap ?? 0) > 0) { st.consumables.borrowedMap!--; st.stats.consumablesUsed++; }
      st.flags.useBit = 0; st.flags.useBubble = 0; st.flags.useMap = 0;
      st.pendingExpedition = {
        claimId: claim, seed, startedAt: Date.now(), stage: "flight",
        eventIdx: 0, haulMod: 0, poolBonus: e.poolBonus, loadout: [], consumable,
        tapBonus: 0, eventsDone: [], xpBank: {},
        elapsed: 0, duration: e.duration, eventIds: e.events.map((ev) => ev.id),
        currentEventId: null, taps: 0, creditsBonusPct: 0, richVein: e.richVein,
        variance: e.variance, checkBonusTemp: e.checkBonusTemp, debProof: false,
        log: [], randCalls: e.randState.n, consumablesUsed: launchConsumables,
      };
      if (st.tutorialStep === 0) st.tutorialStep = 1;
    });
    saveNow(true);
  }, [mutate, saveNow, sfx, haptic, unlockAudio, clearEventTimeout]);

  const finishExpedition = useCallback((aborted = false) => {
    const s = gameRef.current;
    const e = expRef.current;
    if (!s || !e) return;
    clearEventTimeout();
    const d = derive(s);
    const claim = CLAIMS[e.claimId - 1] ?? CLAIMS[0]!;
    const priceBoost = (s.flags.teaBoost ?? 0) > 0 ? 1.3 : 1;
    const haul = resolveHaul(s, d, e.claimId, {
      tapBonus: e.tapBonus, eventMod: e.haulMod, poolBonus: e.poolBonus,
      variance: e.variance, richVein: e.richVein, priceBoost,
    });
    let credits = haul.credits + Math.round(haul.credits * e.creditsBonusPct);
    if (aborted) credits = Math.round(credits * 0.5);
    if (e.seed === 1 && !aborted) credits = Math.max(credits, 220); // tutorial floor
    const xpLines: string[] = [];
    let lumenGain = 1;
    let drop: string | null = null;
    let firstLumen = false;
    mutate((st) => {
      const dd = derive(st);
      st.credits += credits;
      st.lifetimeCredits += credits;
      st.runLifetime += credits;
      st.stats.hauls += 1;
      st.pendingExpedition = null;
      if ((st.flags.teaBoost ?? 0) > 0) st.flags.teaBoost = 0;
      // XP by doing (claim-scaled)
      const base: Record<SkillId, number> = { mining: 40, piloting: 30, engineering: 20, negotiation: 25 };
      for (const skill of SKILL_IDS) {
        let amt = base[skill] * claim.xpMult + (e.xpBank[skill] ?? 0);
        if (skill === "mining") amt += Math.min(10, Math.floor(e.taps / 10));
        const before = st.skills[skill].lvl;
        const ups = grantXp(st, skill, amt, dd);
        xpLines.push(`${SKILLS[skill].name} +${Math.round(amt)} XP${ups.length ? ` — level ${st.skills[skill].lvl}!` : ""}`);
        if (ups.length && before < st.skills[skill].lvl) {
          window.setTimeout(() => { toast(`${SKILLS[skill].name} level ${st.skills[skill].lvl} — ${skillTitle(skill, st.skills[skill].lvl)}`, SKILLS[skill].color); sfx("levelUp"); }, 600);
        }
      }
      // Lumen: 1/expedition, +3 first claim clear, +2 new event seen
      if (!st.sceneViews.includes(`claim-${e.claimId}`)) { lumenGain += 3; st.sceneViews.push(`claim-${e.claimId}`); }
      for (const ev of e.events) {
        if (!st.seenEvents.includes(ev.id)) { st.seenEvents.push(ev.id); lumenGain += 2; }
      }
      st.tech.lumen += lumenGain;
      st.tech.lumenEarnedRun += lumenGain;
      if (markCurrencyExplained(st, "lumen")) firstLumen = true;
      // Active charges: +1 per 20 expeditions for unlocked actives
      if (st.stats.hauls % 20 === 0) {
        for (const skill of SKILL_IDS) {
          if (st.skills[skill].lvl >= 10) st.activeCharges[skill] = Math.min(2, st.activeCharges[skill] + 1);
        }
      }
      // Consumable drop ~1 in 5
      if (Math.random() < 0.2) {
        const c = CONSUMABLES[Math.floor(Math.random() * CONSUMABLES.length)]!;
        if ((st.consumables[c.id] ?? 0) < 3) {
          st.consumables[c.id] = (st.consumables[c.id] ?? 0) + 1;
          drop = c.name;
        }
      }
      if (st.tutorialStep === 2) st.tutorialStep = 3;
    });
    expRef.current = null;
    setExp(null);
    setCurrentEvent(null);
    setEventResult(null);
    engineRef.current?.setEventActor(null);
    engineRef.current?.burst(haul.richVein ? "#FF4FD8" : "#FFB347", haul.richVein ? 70 : 44);
    sfx("haul");
    floater(`+${fmtCredits(credits)}`);
    setReport({
      credits, ores: haul.ores, richVein: haul.richVein, xpLines,
      lumen: lumenGain, drop, claimName: claim.name,
      tapPct: Math.round(e.tapBonus * 100), eventPct: Math.round(e.haulMod * 100),
      log: e.log,
    });
    setShowBreakdown(false);
    setPhase("report");
    if (firstLumen) toast(LUMEN_FIRST_TOAST, "#FF8FB3");
    saveNow(true);
  }, [mutate, saveNow, sfx, floater, toast, clearEventTimeout]);

  const chooseEvent = useCallback((choiceIdx: number) => {
    const s = gameRef.current;
    const e = expRef.current;
    const ev = currentEvent;
    if (!s || !e || !ev || eventResult) return;
    const d = derive(s);
    const choice = ev.choices[choiceIdx];
    if (!choice) return;
    let success = true;
    if (!choice.safe && choice.skill && choice.dc !== undefined) {
      const chance = successChance(s, d, choice.skill, choice.dc, e.checkBonusTemp);
      success = e.debProof || e.rand() * 100 < chance;
      if (e.debProof) e.debProof = false;
    }
    const outcome = success ? choice.success : choice.fail;
    let haulDelta = outcome.haulPct;
    if (haulDelta > 0) haulDelta *= d.eventGainMult;
    haulDelta = Math.max(-0.10, haulDelta); // loss cap −10% per event (frozen)
    e.haulMod += haulDelta;
    if (outcome.creditsPct) e.creditsBonusPct += outcome.creditsPct;
    if (outcome.xpSkill && outcome.xp) {
      e.xpBank[outcome.xpSkill] = (e.xpBank[outcome.xpSkill] ?? 0) + outcome.xp;
    }
    if (outcome.durPct) e.elapsed = Math.min(e.duration * 0.92, e.elapsed + e.duration * -outcome.durPct * 0.5);
    e.log.push(`${ev.name}: ${outcome.note}`);
    if (!e.eventsDone.includes(ev.id)) e.eventsDone.push(ev.id);
    // SX-05: the choice's haulMod/xpBank/eventsDone hit the persisted
    // marker immediately — a reload during the result pause resumes in
    // the mine, past this event, with its outcome already banked.
    persistRun(e, "mine");
    setEventResult(outcome.note);
    sfx(choice.safe ? "safe" : success ? "success" : "failSoft");
    if (ev.id === 2) sfx(success ? "gregSong" : "gregSnore", { pan: 0.4 });
    if (ev.id === 3) sfx("teacup", { pan: 0.4 });
    if (ev.id === 14) sfx("stamp");
    engineRef.current?.burst(success ? "#FFD98A" : "#8E86B8", success ? 36 : 14);
    haptic(success ? 14 : 8);
    mutate((st) => { st.stats.events += 1; if (st.tutorialStep === 1) st.tutorialStep = 2; });
    // SX-08: generation-guarded — if this run was torn down (prestige /
    // reset / new launch) while the result was showing, the timeout is
    // inert and can never revive the old run.
    const gen = runGenRef.current;
    clearEventTimeout();
    eventTimeoutRef.current = window.setTimeout(() => {
      eventTimeoutRef.current = null;
      if (runGenRef.current !== gen) return;
      setEventResult(null);
      setCurrentEvent(null);
      engineRef.current?.setEventActor(null);
      if (expRef.current) setPhase("mine");
    }, 1900);
  }, [currentEvent, eventResult, mutate, sfx, haptic, clearEventTimeout]);

  const drillTap = useCallback(() => {
    const e = expRef.current;
    const s = gameRef.current;
    if (!e || !s || phaseRef.current !== "mine") return;
    const d = derive(s);
    const now = performance.now();
    e.combo = Math.min(2, e.combo + 0.12);
    e.comboDecayAt = now + 1200;
    const surge = Date.now() < e.surgeUntil ? 2 : 1;
    const gain = 0.011 * e.combo * surge * Math.max(0.15, 1 - e.tapBonus / Math.max(0.01, d.tapCap));
    e.tapBonus = Math.min(d.tapCap, e.tapBonus + gain);
    e.taps += 1;
    // SX-05: every drill tap advances the persisted marker too.
    persistRun(e, "mine");
    engineRef.current?.setDrill(Math.min(1, e.combo - 0.4));
    if (e.taps % 3 === 0) sfx("drill", { combo: e.combo });
    if (e.taps % 9 === 0) floater(`+${Math.round(e.tapBonus * 100)}% drill`, "#FFD98A");
    haptic(6);
    setExp({ ...e });
  }, [sfx, floater, haptic]);

  // ---- main tick: idle accrual + expedition clock + autosave ----
  useEffect(() => {
    let last = performance.now();
    const iv = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(2, (now - last) / 1000);
      last = now;
      setNowMs(Date.now());
      const s = gameRef.current;
      if (!s) return;
      const d = derive(s);
      const chorus = (s.flags.chorusUntil ?? 0) > Date.now() ? 2 : 1;
      const overtime = (s.flags.overtimeUntil ?? 0) > Date.now() ? 2 : 1;
      const idleGain = d.idlePerSec * chorus * overtime * dt;
      if (idleGain > 0 || dt > 0) {
        let firstLumen = false;
        mutate((st) => {
          st.credits += idleGain;
          st.lifetimeCredits += idleGain;
          st.runLifetime += idleGain;
          st.stats.playSeconds += dt;
          // Lumen trickle with 3+ rigs: 1 per 15 min online
          if (d.totalRigs >= 3 && Math.random() < dt / 900) {
            st.tech.lumen += 1;
            st.tech.lumenEarnedRun += 1;
            if (markCurrencyExplained(st, "lumen")) firstLumen = true;
          }
          // Idle skill XP trickle (capped per minute by small rates)
          const rates: Record<SkillId, number> = { mining: 0.4, piloting: 0.15, engineering: 0.5, negotiation: 0.2 };
          const rigFactor = Math.min(1, d.totalRigs / 6);
          for (const skill of SKILL_IDS) {
            if (rigFactor > 0) grantXp(st, skill, rates[skill] * rigFactor * dt / 6, d);
          }
        });
        if (firstLumen) toast(LUMEN_FIRST_TOAST, "#FF8FB3");
      }
      // expedition clock
      const e = expRef.current;
      if (e && (phaseRef.current === "flight" || phaseRef.current === "mine")) {
        e.elapsed += dt * e.durScale;
        if (performance.now() > e.comboDecayAt) e.combo = Math.max(1, e.combo - dt * 0.8);
        const frac = e.elapsed / e.duration;
        if (phaseRef.current === "flight" && frac >= 0.2) {
          setPhase("mine");
          phaseRef.current = "mine";
          // SX-05: flight → mine transition is persisted.
          persistRun(e, "mine");
        }
        const nextAt = e.eventAt[e.nextEvent];
        if (nextAt !== undefined && frac >= nextAt && e.nextEvent < e.events.length) {
          const ev = e.events[e.nextEvent]!;
          e.nextEvent += 1;
          setCurrentEvent(ev);
          setPhase("event");
          phaseRef.current = "event";
          // SX-05: entering an event is persisted with its event id, so
          // a reload re-presents exactly this event.
          persistRun(e, "event", ev.id);
          sfx("eventCard");
          if (ev.id === 2) { engineRef.current?.setEventActor("greg"); sfx("gregSnore", { pan: 0.4 }); }
          else if (ev.id === 3) { engineRef.current?.setEventActor("deb"); sfx("teacup", { pan: 0.4 }); }
          else engineRef.current?.setEventActor(null);
          if (!s.sceneViews.includes(`event-${ev.id}`)) {
            mutate((st) => { st.sceneViews.push(`event-${ev.id}`); });
          }
        } else if (frac >= 1) {
          finishExpedition(false);
        } else {
          // SX-05: keep the marker's elapsed/timing current as the run
          // advances (in-place write, no extra render).
          persistRun(e, phaseRef.current);
          setExp({ ...e });
        }
      }
      // autosave heartbeat
      if (dirtyRef.current && Date.now() - lastSaveRef.current > 15000) saveNow();
    }, 200);
    return () => window.clearInterval(iv);
  }, [mutate, finishExpedition, saveNow, sfx, toast]);

  // Save on hide/unload
  useEffect(() => {
    const onHide = () => { if (document.hidden) saveNow(true); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", () => saveNow(true));
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [saveNow]);

  // ---- purchases & progression actions ----
  const buyRig = useCallback((rigId: "mk1" | "mk2" | "mk3", count = 1) => {
    const s = gameRef.current;
    if (!s) return;
    unlockAudio();
    const def = RIGS.find((r) => r.id === rigId)!;
    let bought = 0;
    let firstLumen = false;
    mutate((st) => {
      for (let i = 0; i < count; i++) {
        const cost = rigCost(def, st.rigs[rigId]);
        const tenthFree = st.perks.engineering?.["15"] === "A" && (st.stats.rigsBought + 1) % 10 === 0;
        if (!tenthFree && st.credits < cost) break;
        if (!tenthFree) st.credits -= cost;
        st.rigs[rigId] += 1;
        st.stats.rigsBought += 1;
        bought++;
        // Lumen milestones at 5/10/20/30 rigs
        const total = st.rigs.mk1 + st.rigs.mk2 + st.rigs.mk3;
        if ([5, 10, 20, 30].includes(total)) { st.tech.lumen += 5; st.tech.lumenEarnedRun += 5; if (markCurrencyExplained(st, "lumen")) firstLumen = true; }
        if (st.tutorialStep === 3 || st.tutorialStep === 4) st.tutorialStep = 5;
      }
      if (bought > 0) {
        const dd = derive(st);
        grantXp(st, "engineering", 10 + 2 * (st.rigs.mk1 + st.rigs.mk2 + st.rigs.mk3), dd);
      }
    });
    if (bought > 0) {
      sfx("buy"); sfx("bell");
      engineRef.current?.burst("#FFB347", 40);
      floater(`${def.name} +${bought}`, "#FFD98A");
      toast(`${def.name} lit and mining. It prays, it drills, it earns.`);
      if (firstLumen) toast(LUMEN_FIRST_TOAST, "#FF8FB3");
      saveNow(true);
    } else {
      sfx("cantAfford");
      toast(`Need ${fmtCredits(rigCost(def, s.rigs[rigId]))} for the next ${def.name}.`);
    }
  }, [mutate, saveNow, sfx, floater, toast, unlockAudio]);

  const buyClaim = useCallback((claimId: number) => {
    const s = gameRef.current;
    const claim = CLAIMS[claimId - 1];
    if (!s || !claim) return;
    if (s.credits < claim.cost) { sfx("cantAfford"); toast(`Need ${fmtCredits(claim.cost - s.credits)} more for ${claim.name}.`); return; }
    if (s.skills.mining.lvl < claim.miningGate) { toast(`${claim.name} needs Mining ${claim.miningGate}.`); return; }
    if (s.prestiges < claim.prestigeGate) { toast(`${claim.name} opens after your first prestige.`); return; }
    let firstLumen = false;
    mutate((st) => {
      st.credits -= claim.cost;
      st.claimsUnlocked = [...new Set([...st.claimsUnlocked, claimId])].sort();
      st.selectedClaim = claimId;
      st.tech.lumen += 8; st.tech.lumenEarnedRun += 8;
      if (markCurrencyExplained(st, "lumen")) firstLumen = true;
      const dd = derive(st);
      grantXp(st, "mining", 100 * claimId, dd);
      for (const skill of SKILL_IDS) if (skill !== "mining") grantXp(st, skill, 50 * claimId, dd);
    });
    sfx("claim");
    engineRef.current?.burst("#6FE7E0", 56);
    toast(`${claim.name} chartered! +8 Lumen ✦. Richer rocks await.`, "#6FE7E0");
    if (firstLumen) toast(LUMEN_FIRST_TOAST, "#FF8FB3");
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const buyShip = useCallback(() => {
    const s = gameRef.current;
    if (!s) return;
    const next = SHIPS[s.shipTier + 1];
    if (!next) return;
    if (s.credits < next.cost) { sfx("cantAfford"); toast(`Need ${fmtCredits(next.cost - s.credits)} more for ${next.name}.`); return; }
    mutate((st) => { st.credits -= next.cost; st.shipTier = next.tier; });
    sfx("buy"); sfx("launch");
    toast(`${next.name} launched from the chapel dock. Pebble approves.`);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const buyUpgrade = useCallback((id: string) => {
    const s = gameRef.current;
    const def = UPGRADES.find((u) => u.id === id);
    if (!s || !def) return;
    const owned = s.upgrades[id] ?? 0;
    if (owned >= 10) return;
    const cost = upgradeCost(def, owned);
    if (s.credits < cost) { sfx("cantAfford"); toast(`Need ${fmtCredits(cost - s.credits)} more.`); return; }
    mutate((st) => { st.credits -= cost; st.upgrades[id] = owned + 1; });
    sfx("buy");
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const lightTech = useCallback((node: TechNode) => {
    const s = gameRef.current;
    if (!s) return;
    if (techStatus(s, node) !== "available") return;
    if (s.tech.lumen < node.lumen) { sfx("cantAfford"); toast(`Need ${node.lumen - s.tech.lumen} more Lumen ✦. Expeditions and milestones grant it.`); return; }
    if (s.credits < node.credits) { sfx("cantAfford"); toast(`Need ${fmtCredits(node.credits - s.credits)} more.`); return; }
    mutate((st) => {
      st.tech.lumen -= node.lumen;
      st.credits -= node.credits;
      st.tech.owned.push(node.id);
      if (node.forkGroup) st.tech.forks[node.forkGroup] = node.id;
      if (node.unlocks && !st.abilities.unlocked.includes(node.unlocks)) st.abilities.unlocked.push(node.unlocks);
    });
    sfx("candle"); sfx("bell");
    engineRef.current?.burst("#FF8FB3", 48);
    toast(`Lit: ${node.name}. The rose window glows a little brighter.`, "#FF8FB3");
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const respecTech = useCallback(() => {
    const s = gameRef.current;
    if (!s || s.tech.owned.length === 0) return;
    const cost = s.tech.respecsUsed === 0 ? 0 : 10;
    if (s.tech.lumen < cost) { toast(`Respec needs ${cost} Lumen ✦.`); return; }
    const refund = TECH_NODES.filter((n) => s.tech.owned.includes(n.id)).reduce((a, n) => a + n.lumen, 0);
    mutate((st) => {
      st.tech.lumen += refund - cost;
      st.tech.owned = [];
      st.tech.forks = {};
      st.tech.respecsUsed += 1;
    });
    sfx("safe");
    toast(`Rose window reglazed: ${refund} Lumen ✦ refunded (credits stay spent).`);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const choosePerk = useCallback((skill: SkillId, at: number, pick: "A" | "B") => {
    mutate((st) => {
      st.perks[skill] = { ...(st.perks[skill] ?? {}), [String(at)]: pick };
    });
    const perk = PERKS[skill].find((p) => p.at === at);
    sfx("levelUp");
    toast(`${SKILLS[skill].name} perk: ${pick === "A" ? perk?.a.name : perk?.b.name}`, SKILLS[skill].color);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const chooseCalling = useCallback((id: string) => {
    const s = gameRef.current;
    if (!s) return;
    const calling = CALLINGS.find((c) => c.id === id);
    if (!calling) return;
    if (!calling.needs.every((sk) => s.skills[sk].lvl >= 12)) {
      toast(`${calling.name} needs ${calling.needs.map((sk) => `${SKILLS[sk].name} 12`).join(" + ")}.`);
      return;
    }
    const switching = s.calling && s.calling !== id;
    if (switching && s.credits < 50000) { toast("Switching Calling costs ₡50k (free at prestige)."); return; }
    mutate((st) => { if (switching) st.credits -= 50000; st.calling = id; });
    sfx("bell");
    toast(`Calling: ${calling.name}. ${calling.blurb}`);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const fireActive = useCallback((skill: SkillId) => {
    const s = gameRef.current;
    if (!s || s.skills[skill].lvl < 10 || s.activeCharges[skill] <= 0) return;
    mutate((st) => {
      st.activeCharges[skill] -= 1;
      if (skill === "mining") st.flags.crackRose = 1;
      if (skill === "piloting") st.flags.gregWake = 3;
      if (skill === "engineering") st.flags.chorusUntil = Date.now() + 10 * 60 * 1000;
      if (skill === "negotiation") st.flags.teaBoost = 1;
    });
    sfx("powerUp");
    if (skill === "piloting") sfx("gregSong", { pan: 0.3 });
    if (skill === "negotiation") sfx("teacup");
    toast(`${SKILLS[skill].activeName}! ${SKILLS[skill].activeBlurb}`, SKILLS[skill].color);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const firePowerUp = useCallback((id: string) => {
    const s = gameRef.current;
    const def = POWERUPS.find((p) => p.id === id);
    if (!s || !def || !powerUpUnlocked(s, id)) return;
    if ((s.abilities.readyAt[id] ?? 0) > Date.now()) return;
    const e = expRef.current;
    const inExpedition = phaseRef.current === "mine" || phaseRef.current === "flight";
    if (id !== "overtime" && !inExpedition) {
      toast(`${def.name} fires during an expedition. Launch first!`);
      return;
    }
    mutate((st) => {
      st.abilities.readyAt[id] = Date.now() + def.cooldownSec * 1000;
      st.stats.abilitiesFired += 1;
      if (!st.abilities.unlocked.includes(id)) st.abilities.unlocked.push(id);
      if (id === "overtime") st.flags.overtimeUntil = Date.now() + 60 * 1000;
    });
    if (e) {
      if (def.pool > 0) e.poolBonus = Math.min(0.25, e.poolBonus + def.pool);
      if (id === "debproof") e.debProof = true;
      if (id === "surge") e.surgeUntil = Date.now() + 12000;
      if (id === "gregblessing") e.richVein = true;
      // SX-05: power-up effects on the live run are persisted too.
      persistRun(e, phaseRef.current, currentEvent?.id ?? null);
      setExp({ ...e });
    }
    sfx("powerUp");
    if (id === "gregblessing") { engineRef.current?.setEventActor("greg"); sfx("gregSong", { pan: 0.4 }); }
    if (id === "candleflare") sfx("candle");
    engineRef.current?.burst("#FFD98A", 34);
    toast(`${def.name}! ${def.blurb}`);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  // Choir Candle (consumable): its stated effect is refreshing power-up
  // cooldowns. It was owned but had no usable UI before the home loadout;
  // using it here implements exactly that documented effect, nothing more.
  const useChoirCandle = useCallback(() => {
    const s = gameRef.current;
    if (!s || (s.consumables.choirCandle ?? 0) <= 0) return;
    mutate((st) => {
      st.consumables.choirCandle = (st.consumables.choirCandle ?? 0) - 1;
      st.stats.consumablesUsed += 1;
      st.abilities.readyAt = {};
    });
    sfx("candle");
    toast("Choir Candle lit — power-up cooldowns refreshed.");
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const doPrestigeNow = useCallback(() => {
    const s = gameRef.current;
    if (!s || s.runLifetime < PRESTIGE_AT) return;
    // SX-08 (a): tear the old run down completely BEFORE the reset —
    // live refs, current event, the pending result timeout (via the
    // generation bump) and, inside doPrestige, the persisted marker —
    // so a pre-prestige run can never settle into the new run.
    teardownExpedition();
    let gained = 0;
    let firstShards = false;
    mutate((st) => {
      const res = doPrestige(st);
      gained = res.shardsGained;
      if (gained > 0 && markCurrencyExplained(st, "shards")) firstShards = true;
      st.calling = st.calling; // kept; free switch window noted in UI
      st.flags = {};
      st.pendingExpedition = null;
    });
    setSheet(null);
    setPhase("idle");
    phaseRef.current = "idle";
    sfx("prestige");
    engineRef.current?.burst("#B18CFF", 90);
    engineRef.current?.shake(0.25);
    toast(`Prestige! +${gained} Charter Shards ◆ (+${gained * 3}% forever). Welcome to ${sectorName((gameRef.current?.sector ?? 0))}.`, "#B18CFF");
    if (firstShards) toast(SHARD_FIRST_TOAST, "#B18CFF");
    setVignette("tea");
    setVignetteLine(0);
    saveNow(true);
  }, [mutate, saveNow, sfx, toast]);

  const collectOffline = useCallback(() => {
    if (!offlineReport) return;
    const hours = offlineReport.seconds / 3600;
    mutate((st) => {
      const dd = derive(st);
      if (hours >= 1) st.inspiration = Math.min(80, st.inspiration + Math.floor(hours * 10));
      const rates: Record<SkillId, number> = { mining: 0.4, piloting: 0.15, engineering: 0.5, negotiation: 0.2 };
      for (const skill of SKILL_IDS) {
        grantXp(st, skill, rates[skill] * Math.min(60, offlineReport.seconds / 60) * 0.5, dd);
      }
    });
    setOfflineReport(null);
    sfx("welcomeBack");
    saveNow(true);
  }, [offlineReport, mutate, saveNow, sfx]);

  // ---- keyboard + gamepad input (one abstraction, prompts switch) ----
  const tabs: Sheet[] = ["rigs", "skills", "tech", "prestige", "help"];
  const primaryAction = useCallback(() => {
    unlockAudio();
    if (showContract) { dismissContract(); return; }
    if (vignette) { advanceVignette(); return; }
    if (offlineReport) { collectOffline(); return; }
    if (phaseRef.current === "idle" && !sheet) launchExpedition();
    else if (phaseRef.current === "mine") drillTap();
    else if (phaseRef.current === "report") { setReport(null); setPhase("idle"); }
  }, [showContract, vignette, offlineReport, sheet, launchExpedition, drillTap, collectOffline, unlockAudio]);

  function dismissContract() {
    setShowContract(false);
    // Marking "intro" seen keeps the lore vignette from ever auto-playing;
    // it stays available on demand via Help → "Meet the crew".
    mutate((st) => { if (!st.sceneViews.includes("intro")) st.sceneViews.push("intro"); });
    sfx("candle");
    saveNow(true);
  }
  function advanceVignette() {
    const lines = VIGNETTES[vignette ?? ""]?.lines ?? [];
    if (vignetteLine + 1 >= lines.length) {
      const done = vignette;
      setVignette(null);
      setVignetteLine(0);
      if (done) mutate((st) => { if (!st.sceneViews.includes(done)) st.sceneViews.push(done); });
      if (done === "intro") sfx("candle");
      if (done === "noodles") sfx("noodle");
    } else {
      setVignetteLine(vignetteLine + 1);
      sfx("uiTap");
    }
  }
  function skipVignette() {
    const done = vignette;
    setVignette(null);
    setVignetteLine(0);
    if (done) mutate((st) => { if (!st.sceneViews.includes(done)) st.sceneViews.push(done); });
  }

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.target as HTMLElement)?.tagName === "TEXTAREA" || (ev.target as HTMLElement)?.tagName === "INPUT") return;
      setInputKind("keyboard");
      if (ev.code === "Space" || ev.code === "Enter") { ev.preventDefault(); primaryAction(); }
      else if (ev.code === "Escape") { if (vignette) skipVignette(); else setSheet(null); }
      else if (ev.key >= "1" && ev.key <= "5") {
        const target = tabs[Number(ev.key) - 1] ?? null;
        // SX-08 (c): no keyboard route to Prestige mid-expedition.
        if (target === "prestige" && phaseRef.current !== "idle") return;
        setSheet(target);
      }
      else if (ev.key === "q" || ev.key === "e") {
        const s = gameRef.current;
        if (s) {
          const unlocked = s.claimsUnlocked;
          const idx = unlocked.indexOf(s.selectedClaim);
          const next = unlocked[(idx + (ev.key === "e" ? 1 : unlocked.length - 1)) % unlocked.length] ?? 1;
          mutate((st) => { st.selectedClaim = next; });
        }
      } else if (["z", "x", "c"].includes(ev.key)) {
        const s = gameRef.current;
        if (s && derived) {
          const equipped = equippedPowerUps(s, derived.powerSlots);
          const id = equipped[["z", "x", "c"].indexOf(ev.key)];
          if (id) firePowerUp(id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryAction, vignette, derived, firePowerUp, mutate]);

  useEffect(() => {
    let raf = 0;
    let prev: boolean[] = [];
    const poll = () => {
      raf = requestAnimationFrame(poll);
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = [...pads].find((p) => p && p.connected);
      if (!pad) { if (padName) setPadName(null); return; }
      if (!padName) { setPadName(pad.id.slice(0, 42)); toast("Controller connected — A launches/drills, B backs out, LB/RB switch panels."); }
      const pressed = pad.buttons.map((b) => b.pressed);
      const hit = (i: number) => pressed[i] && !prev[i];
      if (pressed.some((p, i) => p && !prev[i])) setInputKind("gamepad");
      if (hit(0)) primaryAction(); // A / Cross
      if (hit(1)) { if (vignette) skipVignette(); else setSheet(null); } // B / Circle
      if (hit(4) || hit(5)) { // LB/RB cycle panels
        setSheet((cur) => {
          const idx = cur ? tabs.indexOf(cur) : -1;
          const next = tabs[(idx + (hit(5) ? 1 : tabs.length - 1) + tabs.length) % tabs.length] ?? null;
          // SX-08 (c): cycling never lands on Prestige mid-expedition.
          if (next === "prestige" && phaseRef.current !== "idle") return cur;
          return next;
        });
      }
      if (hit(2)) { // X / Square: first ready power-up
        const s = gameRef.current;
        if (s && derived) {
          const id = equippedPowerUps(s, derived.powerSlots).find((pid) => (s.abilities.readyAt[pid] ?? 0) <= Date.now());
          if (id) firePowerUp(id);
        }
      }
      if (hit(3) && phaseRef.current === "idle") setSheet("prestige"); // Y / Triangle (SX-08c: idle only)
      if (hit(9)) setSheet("settings"); // Start
      prev = pressed;
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryAction, vignette, derived, firePowerUp, padName, toast]);

  // ---- render ----
  if (loadQuery.isError && !game) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center">
        <p className="font-display text-2xl">The candles guttered…</p>
        <p className="text-sm text-[var(--dim)]">Your save couldn't be reached. Nothing is lost — try again.</p>
        <button type="button" className="arch-btn candle-glow bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]"
          onClick={() => loadQuery.refetch()}>Relight and retry</button>
      </main>
    );
  }
  if (saveDamaged && !game) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center">
        <div className="text-4xl" aria-hidden>✦</div>
        <p className="font-display text-2xl">Your saved company couldn&rsquo;t be read</p>
        <p className="max-w-[420px] text-sm text-[var(--dim)]">
          The save file looks damaged. It has been preserved exactly as it is — nothing has been
          overwritten, and the game will not save over it while you decide what to do.
        </p>
        <button type="button" className="arch-btn candle-glow bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]"
          onClick={() => { setArmFreshStart(false); loadQuery.refetch(); }}>
          Try loading again
        </button>
        {!armFreshStart ? (
          <button type="button" className="arch-btn border border-[var(--border)] px-6 py-3 text-sm text-[var(--dim)]"
            onClick={() => setArmFreshStart(true)}>
            Start a fresh company instead
          </button>
        ) : (
          <div className="flex max-w-[420px] flex-col items-center gap-3">
            <p className="text-sm text-[var(--dim)]">
              Starting fresh begins a new company from ₡100. Your damaged save stays preserved
              on the server — it is not deleted. Tap once more to confirm.
            </p>
            <button type="button" className="arch-btn bg-[var(--rose)] px-6 py-3 font-semibold text-[#3a0a1e]"
              onClick={() => { void startFreshFromDamaged(); }}>
              Yes — start a fresh company
            </button>
            <button type="button" className="arch-btn border border-[var(--border)] px-6 py-3 text-sm text-[var(--dim)]"
              onClick={() => setArmFreshStart(false)}>
              Keep my damaged save
            </button>
          </div>
        )}
      </main>
    );
  }
  if (!game || !derived) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-[var(--bg)]" aria-busy="true">
        <div className="candle-flicker text-4xl" aria-hidden>✦</div>
        <p className="font-display text-lg text-[var(--dim)]">Lighting the chapel rigs…</p>
      </main>
    );
  }

  const claim = CLAIMS[game.selectedClaim - 1] ?? CLAIMS[0]!;
  const chorusOn = (game.flags.chorusUntil ?? 0) > nowMs;
  const overtimeOn = (game.flags.overtimeUntil ?? 0) > nowMs;
  const idleNow = derived.idlePerSec * (chorusOn ? 2 : 1) * (overtimeOn ? 2 : 1);
  const equipped = equippedPowerUps(game, derived.powerSlots);
  const perksPending = pendingPerks(game);
  // Unearned currencies render dimmed-but-named (a goal, not a mystery);
  // once earned they sit at full strength even if the balance returns to 0.
  const shardsEarned = game.explainedCurrencies.shards || game.shards > 0 || game.lifetimeShards > 0;
  const lumenEarned = game.explainedCurrencies.lumen || game.tech.lumen > 0 || game.tech.lumenEarnedRun > 0;
  const expFrac = exp ? Math.min(1, exp.elapsed / exp.duration) : 0;
  const haulEstimate = exp
    ? baseHaul(game, derived, exp.claimId) * (1 + exp.tapBonus) * (1 + exp.haulMod) * (1 + Math.min(0.25, exp.poolBonus)) * (exp.richVein ? 1.5 : 1)
    : 0;
  const coach = coachText(game, phase, sheet);
  const nextGoal = nextGoalText(game, derived, perksPending);
  const textScale = game.settings.textScale / 100;
  // P0-3 home loadout: only systems the player has actually unlocked/owned.
  const unlockedPowerUps = POWERUPS.filter((p) => powerUpUnlocked(game, p.id));
  const nextPowerUpTeaser = POWERUPS.find((p) => !powerUpUnlocked(game, p.id)) ?? null;
  const hasConsumable = Object.values(game.consumables).some((n) => (n ?? 0) > 0) || game.stats.consumablesUsed > 0;
  const showLoadout = phase === "idle" && (unlockedPowerUps.length > 0 || hasConsumable);

  return (
    <div
      className={`relative mx-auto flex h-dvh w-full max-w-[520px] flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)] ${game.settings.reducedMotion ? "reduced-motion" : ""}`}
      style={{ fontSize: `${16 * textScale}px` }}
      onPointerDown={() => { setInputKind("touch"); unlockAudio(); }}
    >
      {recoveredNotice && (
        <div className="z-30 mx-3 mt-2 flex items-start gap-3 rounded-[var(--radius)] border border-[var(--brass)] bg-[var(--surface2)] px-3 py-2.5" role="status">
          <p className="flex-1 text-left text-sm">
            Your company was restored from a backup copy — the damaged save was preserved untouched.
          </p>
          <button type="button" aria-label="Dismiss backup notice"
            className="shrink-0 px-2 text-sm font-semibold text-[var(--brass-hi)]"
            onClick={() => setRecoveredNotice(false)}>
            Dismiss
          </button>
        </div>
      )}
      {/* HUD — UI overhaul Zone 1: ONE slim row (≤56px). Left = credits
          (never collapses: the number is nowrap and the idle-rate sub-line
          truncates with ellipsis on ONE line — it must never wrap
          vertically again). Right = ONLY the Shards and Lumen chips.
          Sector pill, "?" and Settings pills are gone from the bar:
          sector is conveyed by the scene + claim chips, Help lives in
          the bottom nav, and Settings opens from the Help sheet. */}
      <header className="pt-safe z-20 flex items-center gap-2 px-3 pb-1" aria-live="polite">
        <button type="button" onClick={() => { setCurrencyInfo("credits"); sfx("uiTap"); }}
          aria-label={`Credits: ${fmtCredits(game.credits)}. What are Credits?`}
          aria-expanded={currencyInfo === "credits"}
          className="focus-ring min-w-0 flex-1 rounded-xl text-left">
          <div className="font-display tnum w-fit whitespace-nowrap text-[23px] font-bold leading-none text-[var(--accent)] min-[420px]:text-[26px]">
            {fmtCredits(game.credits)}
          </div>
          <div className="tnum mt-0.5 truncate whitespace-nowrap text-xs text-[var(--dim)]">
            {idleNow > 0 ? `+${fmt(idleNow)}/s from rigs${chorusOn || overtimeOn ? " (singing!)" : ""}` : "No rigs yet — expeditions pay the bills"}
          </div>
        </button>
        <div className="flex shrink-0 items-center gap-1.5 text-sm">
          <button type="button" onClick={() => { setCurrencyInfo("shards"); sfx("uiTap"); }}
            aria-label={`Charter Shards: ${fmt(game.shards)}. What are Charter Shards?`}
            aria-expanded={currencyInfo === "shards"}
            className={`arch-btn brass-frame focus-ring bg-[var(--surface)] px-1.5 py-1 tnum ${shardsEarned ? "" : "opacity-55"}`}>
            ◆ {fmt(game.shards)} <span className="text-xs font-semibold">Shards</span>
          </button>
          <button type="button" onClick={() => { setCurrencyInfo("lumen"); sfx("uiTap"); }}
            aria-label={`Lumen: ${fmt(game.tech.lumen)}. What is Lumen?`}
            aria-expanded={currencyInfo === "lumen"}
            className={`arch-btn brass-frame focus-ring bg-[var(--surface)] px-1.5 py-1 tnum text-[var(--rose)] ${lumenEarned ? "" : "opacity-55"}`}>
            ✦ {fmt(game.tech.lumen)} <span className="text-xs font-semibold">Lumen</span>
          </button>
        </div>
      </header>
      {/* Currency explainer popover (tap a HUD chip; tap away or ✕ to dismiss) */}
      {currencyInfo && (
        <div className="absolute inset-0 z-40" onClick={() => setCurrencyInfo(null)}>
          <div role="dialog" aria-label={`${CURRENCY_INFO[currencyInfo].name} explainer`}
            className="arch-card brass-frame absolute right-3 top-14 w-[min(340px,calc(100%-24px))] bg-[rgba(23,18,51,0.97)] px-4 py-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start gap-2">
              <p className="flex-1 text-sm leading-snug">
                <strong>{CURRENCY_INFO[currencyInfo].name}</strong> — {CURRENCY_INFO[currencyInfo].text}
              </p>
              <button type="button" aria-label="Close currency explainer" onClick={() => setCurrencyInfo(null)}
                className="arch-btn brass-frame focus-ring flex h-9 w-9 shrink-0 items-center justify-center bg-[var(--surface2)] text-base">✕</button>
            </div>
          </div>
        </div>
      )}
      {saveNote && <p role="status" className="px-3 text-xs text-[var(--rose)]">{saveNote}</p>}

      {/* Scene */}
      <section className="relative min-h-0 flex-1" aria-label="Voidclaim scene">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" aria-hidden="true" />
        <span className="sr-only" role="status">
          {phase === "idle" ? `At home in ${sectorName(game.sector)} with ${derived.totalRigs} chapel rigs mining.`
            : phase === "event" ? "An event needs your choice."
            : `Expedition to ${claim.name}, ${Math.round(expFrac * 100)} percent done.`}
        </span>

        {/* toasts */}
        <div className="pointer-events-none absolute inset-x-3 top-2 z-30 flex flex-col items-center gap-1.5">
          {toasts.map((t) => (
            <p key={t.id} role="status" className="toast-in arch-btn brass-frame max-w-full bg-[rgba(23,18,51,0.92)] px-3.5 py-2 text-center text-sm"
              style={t.color ? { color: t.color } : undefined}>{t.text}</p>
          ))}
        </div>
        {/* floaters */}
        {floaters.map((f) => (
          <span key={f.id} aria-hidden className="floater font-display pointer-events-none absolute top-[46%] z-30 text-xl font-bold"
            style={{ left: `${f.x}%`, color: f.color, textShadow: "0 2px 10px rgba(0,0,0,0.7)" }}>{f.text}</span>
        ))}
        {/* coachmark */}
        {coach && !sheet && !vignette && (
          <p className="arch-btn brass-frame pointer-events-none absolute bottom-3 left-1/2 z-30 w-max max-w-[92%] -translate-x-1/2 bg-[rgba(23,18,51,0.94)] px-4 py-2 text-center text-sm text-[var(--accent)]">
            {coach}
          </p>
        )}
        {/* Next Goal hint (PM review P1-1) — UI overhaul Zone 2: no longer
            a layout row above the scene; it rides ON the scene as a
            bottom-left overlay chip in the coachmark visual language.
            Precedence unchanged: hidden while the coach mark shows and
            during non-idle phases, exactly as the old row behaved. */}
        {phase === "idle" && !coach && (
          <p className="arch-btn brass-frame pointer-events-none absolute bottom-3 left-3 z-30 max-w-[92%] truncate whitespace-nowrap bg-[rgba(23,18,51,0.94)] px-3 py-1.5 text-left text-xs text-[var(--dim)]">
            {nextGoal}
          </p>
        )}
        {/* expedition progress */}
        {exp && phase !== "report" && (
          <div className="absolute inset-x-4 top-2 z-20" aria-hidden>
            <div className="flex items-center justify-between text-xs text-[var(--dim)]">
              <span>{phase === "flight" ? "Flying…" : phase === "event" ? "Event!" : "Mining…"}</span>
              <span className="tnum">haul ≈ {fmtCredits(haulEstimate)}{exp.richVein ? " · rich vein!" : ""}</span>
            </div>
            <div className="mt-1 h-2.5 overflow-hidden rounded-full border border-[var(--border)] bg-[rgba(13,10,31,0.7)]">
              <div className="h-full rounded-full bg-gradient-to-r from-[#B98A44] to-[#FFB347] transition-[width] duration-200"
                style={{ width: `${expFrac * 100}%` }} />
            </div>
            {exp.tapBonus > 0 && (
              <p className="tnum mt-1 text-right text-xs text-[#FFD98A]">drill bonus +{Math.round(exp.tapBonus * 100)}% (cap +{Math.round(derived.tapCap * 100)}%)</p>
            )}
          </div>
        )}
        {/* captions */}
        {game.settings.captions && caption && (
          <p className="absolute bottom-14 left-1/2 z-30 w-max max-w-[92%] -translate-x-1/2 rounded-lg bg-black/70 px-3 py-1.5 text-center text-sm" role="status">
            {caption}
          </p>
        )}

        {/* Beat 0 contract — fresh saves only: the instructions come before
            any lore. "Start earning" lands on the home screen + coach flow. */}
        {showContract && (
          <div className="absolute inset-0 z-40 flex items-end bg-black/45" role="dialog" aria-modal="true" aria-label="How to play">
            <div className="arch-sheet sheet-in brass-frame flex max-h-[94%] w-full flex-col bg-[var(--surface)] px-5 pb-6 pt-7">
              <div className="min-h-0 overflow-y-auto">
                <HowToPlayCard />
              </div>
              <button type="button" onClick={dismissContract}
                className="arch-btn candle-glow focus-ring pulse-cta mt-4 w-full shrink-0 bg-[var(--accent)] px-4 py-4 text-lg font-bold text-[var(--on-accent)]">
                Start earning
              </button>
            </div>
          </div>
        )}

        {/* vignette overlay */}
        {vignette && VIGNETTES[vignette] && (
          <div className="absolute inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={VIGNETTES[vignette]!.title}>
            {(vignette === "intro" || vignette === "greg" || vignette === "deb" || vignette === "tea") && (
              <img src={vignette === "intro" ? coverArt : gregDebArt} alt=""
                className="absolute inset-0 h-full w-full object-cover opacity-55" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D0A1F] via-[rgba(13,10,31,0.35)] to-transparent" />
            <div className="relative px-5 pb-5">
              <p className="font-display text-sm tracking-wide text-[var(--brass-hi)]">{VIGNETTES[vignette]!.title}</p>
              <p className="font-display mt-1.5 min-h-[3.2em] text-xl leading-snug">
                {VIGNETTES[vignette]!.lines[vignetteLine]}
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button type="button" onClick={advanceVignette}
                  className="arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-3.5 text-base font-bold text-[var(--on-accent)]">
                  {vignetteLine + 1 >= VIGNETTES[vignette]!.lines.length
                    ? (vignette === "intro" ? "Begin — light the first candle" : "Back to the void")
                    : "Continue"}
                </button>
                <button type="button" onClick={skipVignette} aria-label="Skip scene"
                  className="arch-btn brass-frame focus-ring bg-[var(--surface)] px-4 py-3.5 text-sm">Skip</button>
              </div>
              <p className="mt-2 text-center text-xs text-[var(--dim)]">
                {inputKind === "gamepad" ? "A continue · B skip" : inputKind === "keyboard" ? "Space continue · Esc skip" : "Tap continue · Skip anytime, rewards never lost"}
              </p>
            </div>
          </div>
        )}

        {/* offline return report */}
        {offlineReport && !vignette && (
          <div className="absolute inset-0 z-40 flex items-end bg-black/45" role="dialog" aria-modal="true" aria-label="While you were away">
            <div className="arch-sheet sheet-in brass-frame w-full bg-[var(--surface)] px-5 pb-6 pt-7 text-center">
              <p className="font-display text-sm text-[var(--brass-hi)]">The Guild Clerk kept your candles lit</p>
              <h2 className="font-display mt-1 text-2xl font-bold">While you were away</h2>
              <p className="mt-2 text-sm text-[var(--dim)]">
                {fmtDuration(offlineReport.seconds)} at half rate (offline cap {derived.offlineCapHours}h)
                {offlineReport.seconds >= 3600 ? " · Inspiration banked for double XP" : ""}
              </p>
              <p className="font-display tnum mt-3 text-4xl font-bold text-[var(--accent)]">+{fmtCredits(offlineReport.credits)}</p>
              <button type="button" onClick={collectOffline}
                className="arch-btn candle-glow focus-ring mt-4 w-full bg-[var(--accent)] px-4 py-4 text-lg font-bold text-[var(--on-accent)]">
                Collect {fmtCredits(offlineReport.credits)}
              </button>
            </div>
          </div>
        )}

        {/* event card */}
        {phase === "event" && currentEvent && (
          <EventCard
            ev={currentEvent}
            game={game}
            derived={derived}
            result={eventResult}
            checkBonusTemp={exp?.checkBonusTemp ?? 0}
            debProof={exp?.debProof ?? false}
            onChoose={chooseEvent}
          />
        )}

        {/* haul report */}
        {phase === "report" && report && (
          <div className="absolute inset-0 z-40 flex items-end bg-black/40" role="dialog" aria-modal="true" aria-label="Haul report">
            <div className="arch-sheet sheet-in brass-frame max-h-[86%] w-full overflow-y-auto bg-[var(--surface)] px-5 pb-6 pt-7">
              <p className="text-center font-display text-sm text-[var(--brass-hi)]">{report.claimName} · haul auto-sold</p>
              <h2 className="text-center font-display text-2xl font-bold">
                {report.richVein ? "Rich vein! " : ""}Haul complete
              </h2>
              <p className="font-display tnum mt-2 text-center text-4xl font-bold text-[var(--accent)]">+{fmtCredits(report.credits)}</p>
              <p className="mt-2 text-center text-sm leading-relaxed">{reportWhyLine(report)}</p>
              <button type="button" aria-expanded={showBreakdown} aria-controls="haul-breakdown"
                onClick={() => { setShowBreakdown((v) => !v); sfx("uiTap"); }}
                className="focus-ring mx-auto mt-3 block px-3 py-1.5 text-sm font-semibold text-[var(--brass-hi)] underline decoration-dotted underline-offset-4">
                {showBreakdown ? "Hide breakdown" : "Show breakdown"}
              </button>
              {showBreakdown && (
                <div id="haul-breakdown">
                  <ul className="mt-3 space-y-1 text-sm">
                    {report.ores.map((o) => (
                      <li key={o.ore} className="flex items-center justify-between">
                        <span><span style={{ color: ORES[o.ore as keyof typeof ORES]?.color }}>{ORES[o.ore as keyof typeof ORES]?.shape}</span>{" "}
                          {ORES[o.ore as keyof typeof ORES]?.name} ×{fmt(o.units)}</span>
                        <span className="tnum text-[var(--dim)]">{fmtCredits(o.value)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="tnum mt-2 text-center text-xs text-[var(--dim)]">
                    drill +{report.tapPct}% · events {report.eventPct >= 0 ? "+" : ""}{report.eventPct}% · +{report.lumen} Lumen ✦
                    {report.drop ? ` · found: ${report.drop}` : ""}
                  </p>
                  {report.log.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-xs text-[var(--dim)]">
                      {report.log.map((l, i) => <li key={i}>· {l}</li>)}
                    </ul>
                  )}
                  <ul className="mt-2 space-y-0.5 text-[13px]">
                    {report.xpLines.map((l) => <li key={l} className="tnum py-0.5">{l}</li>)}
                  </ul>
                </div>
              )}
              {perksPending.length > 0 && (
                <p className="mt-3 rounded-xl border border-[var(--brass)] bg-[var(--surface2)] px-3 py-2 text-center text-sm text-[var(--accent)]">
                  A perk choice awaits in Skills — pick the one that sounds fun.
                </p>
              )}
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={() => { setReport(null); setPhase("idle"); sfx("uiTap"); }}
                  className="arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-4 text-lg font-bold text-[var(--on-accent)]">
                  Collect
                </button>
                {game.rigs.mk1 === 0 && game.credits >= 300 && (
                  <button type="button" onClick={() => { setReport(null); setPhase("idle"); setSheet("rigs"); }}
                    className="arch-btn brass-frame focus-ring flex-1 bg-[var(--surface2)] px-4 py-4 text-base font-semibold">
                    Buy first rig — ₡300
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Context strip: claim chips + power-ups + primary CTA */}
      <section className="z-20 px-3 pb-1.5 pt-2">
        {phase === "idle" && (
          <div className="mb-2 flex flex-wrap gap-1.5 pb-0.5" role="group" aria-label="Choose claim">
            {CLAIMS.filter((c) => game.claimsUnlocked.includes(c.id) || c.id === Math.min(...CLAIMS.filter((x) => !game.claimsUnlocked.includes(x.id)).map((x) => x.id), 99)).map((c) => {
              const unlocked = game.claimsUnlocked.includes(c.id);
              const selected = game.selectedClaim === c.id;
              return (
                <button key={c.id} type="button"
                  aria-pressed={selected}
                  aria-label={unlocked ? `Claim ${c.name}` : `Charter ${c.name} for ${fmtCredits(c.cost)} and Mining ${c.miningGate}${c.prestigeGate ? ", after first prestige" : ""}`}
                  onClick={() => { if (unlocked) { mutate((st) => { st.selectedClaim = c.id; }); sfx("uiTap"); } else { buyClaim(c.id); } }}
                  className={`arch-btn focus-ring shrink-0 px-3 py-2 text-sm ${selected ? "candle-glow bg-[var(--accent)] font-bold text-[var(--on-accent)]" : unlocked ? "brass-frame bg-[var(--surface)]" : "bg-[var(--surface)] text-[var(--dim)] opacity-60"}`}>
                  {unlocked ? c.name : `${c.name}`}
                  {!unlocked && <span className="block text-[11px]">Charter {fmtCredits(c.cost)} · Mining {c.miningGate}{c.prestigeGate ? " · prestige" : ""}</span>}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex items-stretch gap-2">
          {equipped.map((id) => {
            const def = POWERUPS.find((p) => p.id === id)!;
            const readyAt = game.abilities.readyAt[id] ?? 0;
            const cooling = readyAt > nowMs;
            return (
              <button key={id} type="button" disabled={cooling}
                aria-label={`${def.name}: ${def.blurb}${cooling ? ` Ready in ${fmtDuration((readyAt - nowMs) / 1000)}` : ""}`}
                onClick={() => firePowerUp(id)}
                className={`arch-btn brass-frame focus-ring flex w-14 shrink-0 flex-col items-center justify-center py-1.5 ${cooling ? "bg-[var(--surface)] opacity-50" : "bg-[var(--surface2)]"}`}>
                <span className="text-lg leading-none" aria-hidden>{def.icon}</span>
                <span className="tnum mt-0.5 text-[10px] leading-none text-[var(--dim)]">
                  {cooling ? fmtDuration((readyAt - nowMs) / 1000) : def.name.split(" ")[0]}
                </span>
              </button>
            );
          })}
          {phase === "idle" && (
            <button type="button" onClick={() => launchExpedition()}
              className={`arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-3.5 text-[17px] font-bold text-[var(--on-accent)] ${game.tutorialStep === 0 ? "pulse-cta" : ""}`}>
              Launch Expedition — {claim.name} · ~{expeditionDuration(game, derived)}s
            </button>
          )}
          {phase === "flight" && (
            <div className="arch-btn brass-frame flex flex-1 items-center justify-center bg-[var(--surface)] px-4 py-3.5 text-base text-[var(--dim)]" role="status">
              Pebble is on her way…
            </div>
          )}
          {phase === "mine" && (
            <>
              <button type="button" onClick={drillTap} aria-label="Drill! Tap for bonus yield"
                className="arch-btn candle-glow focus-ring flex-1 select-none bg-[var(--accent)] px-4 py-3.5 text-xl font-black tracking-wide text-[var(--on-accent)] active:scale-[0.98]">
                DRILL! {exp && exp.combo > 1.05 ? `×${exp.combo.toFixed(1)}` : ""}
              </button>
              <button type="button" aria-label="Abort expedition, keep half the haul"
                onClick={() => finishExpedition(true)}
                className="arch-btn brass-frame focus-ring shrink-0 bg-[var(--surface)] px-3 py-3.5 text-sm text-[var(--dim)]">
                Abort<br /><span className="text-[11px]">keep 50%</span>
              </button>
            </>
          )}
          {phase === "event" && (
            <div className="arch-btn brass-frame flex flex-1 items-center justify-center bg-[var(--surface)] px-4 py-3.5 text-base text-[var(--accent)]" role="status">
              Choose kindly — the clock is paused
            </div>
          )}
          {phase === "report" && (
            <button type="button" onClick={() => { setReport(null); setPhase("idle"); }}
              className="arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-3.5 text-[17px] font-bold text-[var(--on-accent)]">
              Back to the chapel
            </button>
          )}
        </div>
        {showLoadout && (
          <HomeLoadoutStrip game={game} unlockedPowerUps={unlockedPowerUps} nextTeaser={nextPowerUpTeaser} hasConsumable={hasConsumable}
            toggleConsumable={(flag) => mutate((st) => { st.flags[flag] = st.flags[flag] ? 0 : 1; })}
            onUseChoirCandle={useChoirCandle} />
        )}
        {inputKind !== "touch" && (
          <p className="mt-1 text-center text-[11px] text-[var(--dim)]">
            {inputKind === "gamepad" ? "A launch/drill · B back · LB/RB panels · X power-up · Y prestige · Start settings"
              : "Space launch/drill · 1–5 panels · Q/E claims · Z/X/C power-ups · Esc close"}
          </p>
        )}
      </section>

      {/* Action bar */}
      <nav className="pb-safe z-20 grid grid-cols-5 border-t border-[var(--border)] bg-[rgba(23,18,51,0.96)]" aria-label="Panels">
        {([
          ["rigs", "Rigs", "⌂"], ["skills", "Skills", "❀"],
          ["tech", "Tech", "✦"], ["prestige", "Prestige", "◆"], ["help", "Help", "?"],
        ] as [Sheet, string, string][]).map(([id, label, icon]) => (
          <button key={id} type="button" aria-pressed={sheet === id}
            // SX-08 (c): the Prestige entry is disabled mid-expedition —
            // defence in depth behind the doPrestigeNow teardown.
            disabled={id === "prestige" && phase !== "idle"}
            aria-label={id === "prestige" && phase !== "idle" ? "Prestige (available between expeditions)" : undefined}
            onClick={() => { if (id === "prestige" && phaseRef.current !== "idle") return; setSheet(sheet === id ? null : id); sfx("sheet"); }}
            className={`focus-ring relative flex min-h-[60px] flex-col items-center justify-center gap-1 py-1.5 ${sheet === id ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"} ${id === "prestige" && phase !== "idle" ? "opacity-45" : ""}`}>
            <span className="flex h-6 w-6 items-center justify-center text-lg leading-none" aria-hidden>{icon}</span>
            <span className="text-[13px] leading-none">{label}</span>
            {id === "skills" && perksPending.length > 0 && (
              <span className="absolute right-[22%] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--rose)]" aria-label="Perk choice waiting" />
            )}
            {id === "rigs" && game.rigs.mk1 === 0 && game.credits >= 300 && phase === "idle" && (
              <span className="absolute right-[22%] top-1.5 h-2.5 w-2.5 rounded-full bg-[var(--accent)]" aria-label="First rig affordable" />
            )}
            {id === "prestige" && game.runLifetime >= PRESTIGE_AT && (
              <span className="absolute right-[22%] top-1.5 h-2.5 w-2.5 rounded-full bg-[#B18CFF]" aria-label="Prestige ready" />
            )}
          </button>
        ))}
      </nav>

      {/* Sheets */}
      {sheet && (
        <div className="fixed inset-0 z-50 mx-auto flex w-full max-w-[520px] items-end bg-black/50" role="dialog" aria-modal="true"
          aria-label={`${sheet} panel`} onClick={() => setSheet(null)}>
          <div className="arch-sheet sheet-in brass-frame max-h-[84dvh] w-full overflow-y-auto bg-[var(--surface)] px-4 pb-8 pt-6"
            onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold capitalize">
                {sheet === "rigs" ? "Chapel Rigs & Ships" : sheet === "skills" ? "Skills" : sheet === "tech" ? "Rose-Window Tech" : sheet === "prestige" ? "Charter Prestige" : sheet === "help" ? "How to play" : "Settings"}
              </h2>
              <button type="button" aria-label="Close panel" onClick={() => setSheet(null)}
                className="arch-btn brass-frame focus-ring flex h-11 w-11 items-center justify-center bg-[var(--surface2)] text-lg">✕</button>
            </div>
            {sheet === "rigs" && (
              <RigsSheet game={game} derived={derived} idleNow={idleNow}
                onBuyRig={buyRig} onBuyShip={buyShip} onBuyUpgrade={buyUpgrade} />
            )}
            {sheet === "skills" && (
              <SkillsSheet game={game} onPerk={choosePerk} onCalling={chooseCalling} onActive={fireActive} />
            )}
            {sheet === "tech" && (
              <TechSheet game={game} onLight={lightTech} onRespec={respecTech} />
            )}
            {sheet === "prestige" && phase === "idle" && (
              <PrestigeSheet game={game} onPrestige={doPrestigeNow} />
            )}
            {sheet === "prestige" && phase !== "idle" && (
              <p className="text-sm text-[var(--dim)]">Prestige is available between expeditions — finish this run first.</p>
            )}
            {sheet === "help" && (
              <HelpSheet onSettings={() => { setSheet("settings"); sfx("sheet"); }}
                onVignette={(v) => { setSheet(null); setVignette(v); setVignetteLine(0); }} />
            )}
            {sheet === "settings" && (
              <SettingsSheet game={game} engineMode={engineMode} padName={padName}
                mutate={mutate} saveNow={saveNow} toast={toast} sfx={sfx}
                onHelp={() => setSheet("help")}
                onReset={async () => {
                  const res = await api.reset_game({});
                  // SX-06: void in-flight saves + adopt the new
                  // generation so a pre-reset save cannot resurrect
                  // this company; the fresh company saves under it.
                  adoptResetGeneration(res.generation);
                  const fresh = freshState();
                  gameRef.current = fresh;
                  setGame(fresh);
                  setSheet(null);
                  setPhase("idle");
                  phaseRef.current = "idle";
                  setReport(null);
                  // SX-08: a reset also tears down any live run + its
                  // pending timeout (generation bump).
                  teardownExpedition();
                  toast("A fresh charter. The candles are lit again.");
                }} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ---- helpers & content ----
function equippedPowerUps(game: GameState, slots: number): string[] {
  const unlocked = POWERUPS.filter((p) => powerUpUnlocked(game, p.id)).map((p) => p.id);
  const preferred = ["candleflare", "gregblessing", "psalm", "surge", "debproof", "overtime"];
  return preferred.filter((id) => unlocked.includes(id)).slice(0, slots);
}

function coachText(game: GameState, phase: Phase, sheet: Sheet): string | null {
  if (sheet) return null;
  if (game.tutorialStep === 0 && phase === "idle") return "Tap Launch — your first expedition is on the Guild.";
  if (game.tutorialStep === 1 && phase === "mine") return "Tap DRILL for bonus yield!";
  if (game.tutorialStep === 3 && phase === "idle" && game.rigs.mk1 === 0) return "Buy your first rig in Rigs — it mines while you're away.";
  if (game.rigs.mk1 > 0 && game.stats.hauls === 1 && phase === "idle") return "Your rig is mining on its own. Launch again for richer claims.";
  return null;
}

// PM review P1-1 (§6/§7 item 4): the permanent Next Goal line — the coach
// system extended past the tutorial. One derived line, priority order:
// next claim → perk pending → rig milestone → prestige progress. Purely
// derived from state; no save fields, no mechanics.
function nextGoalText(game: GameState, derived: Derived, perksPending: { skill: SkillId; at: number }[]): string {
  // (a) Next claim: lowest-id non-prestige-gated claim not yet unlocked.
  const nextClaim = CLAIMS
    .filter((c) => c.prestigeGate === 0 && !game.claimsUnlocked.includes(c.id))
    .sort((a, b) => a.id - b.id)[0];
  if (nextClaim) {
    if (game.credits >= nextClaim.cost) {
      if (game.skills.mining.lvl >= nextClaim.miningGate) {
        return `Next: charter ${nextClaim.name} — you can afford it.`;
      }
      return `Next: charter ${nextClaim.name} — needs Mining Lv ${nextClaim.miningGate} (yours: ${game.skills.mining.lvl}).`;
    }
    return `Next: charter ${nextClaim.name} (${fmtCredits(nextClaim.cost)}) — ${fmtCredits(nextClaim.cost - game.credits)} to go.`;
  }
  // (b) Perk pending.
  if (perksPending.length > 0) {
    return "Next: a perk choice is ready in Skills — pick the one that sounds fun.";
  }
  // (c) Rig milestone: cheapest next rig on an unlocked claim.
  const totalRigs = derived.totalRigs;
  const availableRigs = RIGS.filter((r) => game.claimsUnlocked.includes(r.claimGate));
  if (availableRigs.length > 0) {
    let best: { name: string; cost: number } | null = null;
    for (const def of availableRigs) {
      const cost = totalRigs === 0 && def.id === "mk1" ? 300 : rigCost(def, game.rigs[def.id]);
      if (!best || cost < best.cost) best = { name: def.name, cost };
    }
    if (best) {
      const isFirst = totalRigs === 0;
      if (game.credits >= best.cost) {
        return isFirst
          ? "Next: buy your first rig — you can afford it."
          : `Next: buy another ${best.name} rig — you can afford it.`;
      }
      return isFirst
        ? `Next: your first rig — ${fmtCredits(best.cost - game.credits)} to go.`
        : `Next: another ${best.name} rig — ${fmtCredits(best.cost - game.credits)} to go.`;
    }
  }
  // (d) Prestige fallback.
  const percent = Math.floor((100 * game.runLifetime) / PRESTIGE_AT);
  return `Next: Prestige — ${fmtCredits(game.runLifetime)} of ${fmtCredits(PRESTIGE_AT)} earned this run (${percent}%).`;
}

// ---- "How to play" cards — PM-REVIEW-V1.md §3.3, verbatim. Do not paraphrase. ----
function HowToPlayCard() {
  return (
    <div>
      <h3 className="font-display text-xl font-bold">How to play</h3>
      <p className="mt-2 text-sm leading-relaxed">
        You're building a space-mining company. There are only three things to learn:
      </p>
      <ol className="mt-3 list-none space-y-3 text-sm leading-relaxed">
        <li>
          <strong>1. Launch.</strong> Tap Launch Expedition. Your ship flies out (about a minute), mines, and sells everything automatically. Tap DRILL while it mines to earn up to +25% more. When something happens mid-flight, pick an option — there's always a safe choice, and you can never lose more than 10%.
        </li>
        <li>
          <strong>2. Buy a rig.</strong> After your first haul you can afford your first chapel rig (₡300 — the Guild subsidises it). Rigs mine on their own, even while the app is closed (half rate, up to 8 hours). This is how your company grows while you sleep.
        </li>
        <li>
          <strong>3. Spend to earn faster.</strong> Everything else in the game is just spending what you earn, on things that make you earn faster.
        </li>
      </ol>
      <p className="mt-3 text-sm leading-relaxed">
        No fail state. No bankruptcy. If you're ever unsure what to do: launch, drill, buy a rig.
      </p>
    </div>
  );
}

function CurrenciesCard() {
  return (
    <div className="arch-card brass-frame mt-3 bg-[var(--surface2)] px-4 py-3.5">
      <h3 className="font-display text-lg font-bold">The currencies</h3>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Credits (₡)</strong> — the money. Earned from hauls and rigs. Buys rigs, ships, claims and upgrades.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Lumen (✦)</strong> — earned from expeditions, claims and milestones. Spend it in Tech to light rose-window panes — permanent bonuses that last until you prestige.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Charter Shards (◆)</strong> — earned only by prestiging. Each shard is +3% to everything, forever. This is the score that never resets.
      </p>
    </div>
  );
}

function LongGameCard() {
  return (
    <div className="arch-card brass-frame mt-3 bg-[var(--surface2)] px-4 py-3.5">
      <h3 className="font-display text-lg font-bold">The long game</h3>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Claims</strong> are richer mining areas. Charter a new one when you can afford it — richer rocks are the fastest way to grow.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Skills</strong> (Mining, Piloting, Engineering, Negotiation) level up on their own as you play. Higher skills mean better event odds and small permanent bonuses. When a perk choice appears in Skills, pick whichever sounds fun — there are no wrong answers.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Tech</strong> is the rose window. Lighting panes costs Lumen and credits and gives permanent bonuses. Follow the glowing "Light this next?" suggestion until you have your own plan.
      </p>
      <p className="mt-2 text-sm leading-relaxed">
        <strong>Prestige.</strong> Earn ₡1,000,000 in a single run and you can renew your charter: credits, rigs, claims and panes reset, you sail to a new sector — and you keep your skills, your perks, and your new Charter Shards. Prestige is the game. Everything before it is the tutorial the game forgot to label.
      </p>
    </div>
  );
}

function HelpSheet(props: { onVignette: (v: string) => void; onSettings: () => void }) {
  return (
    <div>
      {/* UI overhaul Zone 1: one menu door — Settings lives at the top of
          Help now that its header pill is gone. Closes Help and opens the
          existing Settings sheet. */}
      <button type="button" onClick={props.onSettings}
        className="arch-btn brass-frame focus-ring mb-3 flex w-full items-center gap-3 bg-[var(--surface2)] px-4 py-3 text-left">
        <span aria-hidden className="text-lg leading-none">⚙</span>
        <span className="min-w-0 flex-1">
          <span className="font-display block text-[16px] font-semibold leading-tight">Settings</span>
          <span className="block text-[13px] leading-snug text-[var(--dim)]">Sound, text size, save tools</span>
        </span>
        <span aria-hidden className="text-[var(--dim)]">›</span>
      </button>
      <div className="arch-card brass-frame bg-[var(--surface2)] px-4 py-3.5">
        <HowToPlayCard />
      </div>
      <CurrenciesCard />
      <LongGameCard />
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Meet the crew</h3>
      <p className="mb-2 text-xs text-[var(--dim)]">Greg, Deb and the Pebble — replay the story scenes any time.</p>
      <div className="grid grid-cols-2 gap-2">
        {([["intro", "First Candle"], ["noodles", "Space-Noodles"], ["greg", "Greg, Asleep"], ["deb", "Deb, Unimpressed"], ["tea", "Prestige Tea"]] as [string, string][]).map(([id, label]) => (
          <button key={id} type="button" onClick={() => props.onVignette(id)}
            className="arch-btn brass-frame focus-ring bg-[var(--surface2)] px-3 py-3 text-sm font-semibold">
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

const VIGNETTES: Record<string, { title: string; lines: string[] }> = {
  intro: {
    title: "Voidclaim Tycoon · a cosy charter",
    lines: [
      "The void is sleepy, kind, and slightly silly. Your company: one ceramic egg-ship named Pebble, a hundred credits, and a candle.",
      "Launch expeditions, drill the glinting rocks, choose kindly when Greg the space whale drifts by — he snores in B-flat.",
      "Buy chapel rigs that pray and mine while you're away. Light the rose window. Have tea with Deb, your rival. She is unimpressed, but fair.",
      "No fail state, no bankruptcy. Just richer rocks and warmer light. Ready, Founder?",
    ],
  },
  noodles: {
    title: "Space-Noodles at the Chapel Rig",
    lines: [
      "The Miner has found the emergency noodles. This is, officially, a morale event.",
      "Steam curls around the stained glass. The rig's bell chimes once, approving.",
      "Somewhere, Deb is eating something fancier. She would trade it all for this view.",
      "Thumbs up from the Miner. Back to work, happily.",
    ],
  },
  tea: {
    title: "The Prestige Tea Ceremony",
    lines: [
      "The Guild Clerk stamps your new charter: APPROVED. The stamp has never said anything else.",
      "Deb pours the tea herself. \"New sector,\" she says. \"Try to keep up.\" She is smiling into her cup.",
      "Greg hums the charter hymn, a fifth below everyone else, exactly right.",
      "Your shards settle into the rose window. Everything you learned stays. The candles relight themselves.",
    ],
  },
  greg: {
    title: "Greg, Asleep",
    lines: [
      "Greg the space whale naps across the shipping lane, chapel arches rising from his back like a tiny skyline.",
      "His snore discs drift up in B-flat. Passing ships slow down, out of respect and acoustics.",
      "Nobody wakes Greg. Greg wakes when Greg wakes, usually near rich asteroids.",
    ],
  },
  deb: {
    title: "Deb, Unimpressed",
    lines: [
      "Deb's plum ship slides alongside, lantern swinging, tea already poured. She planned this intercept.",
      "\"Nice rigs,\" she says, in the tone of a woman with nicer rigs.",
      "Rival, cartographer, occasional co-op partner. The void would be duller without her.",
    ],
  },
};

function EventCard(props: {
  ev: GameEvent; game: GameState; derived: Derived; result: string | null;
  checkBonusTemp: number; debProof: boolean; onChoose: (i: number) => void;
}) {
  const { ev, game, derived, result } = props;
  const showArt = ev.id === 2 || ev.id === 3;
  return (
    <div className="absolute inset-x-0 bottom-0 z-40" role="dialog" aria-modal="true" aria-label={`Event: ${ev.name}`}>
      <div className="arch-sheet sheet-in brass-frame mx-2 mb-2 overflow-hidden bg-[rgba(23,18,51,0.97)]">
        {showArt && <img src={gregDebArt} alt="" className="h-28 w-full object-cover object-[50%_30%] opacity-80" />}
        <div className="px-4 pb-4 pt-3">
          <p className="text-xs font-semibold tracking-wide" style={{ color: ev.speakerColor }}>
            {ev.speaker} · {ev.name}
          </p>
          <p className="font-display mt-1 text-[17px] leading-snug">{ev.flavour}</p>
          {game.settings.captions && <p className="mt-1 text-xs text-[var(--dim)]">{ev.caption}</p>}
          {result ? (
            <p role="status" className="mt-3 rounded-xl border border-[var(--brass)] bg-[var(--surface2)] px-3.5 py-3 text-[15px] text-[var(--accent)]">
              {result}
            </p>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {ev.choices.map((choice, i) => {
                const chance = choice.safe || !choice.skill || choice.dc === undefined
                  ? null
                  : successChance(game, derived, choice.skill, choice.dc, props.checkBonusTemp);
                const gain = Math.round(choice.success.haulPct * 100);
                const loss = Math.round(Math.max(-10, choice.fail.haulPct * 100));
                return (
                  <button key={i} type="button" onClick={() => props.onChoose(i)}
                    aria-label={`${choice.label}${choice.safe ? ", safe option" : `, ${props.debProof ? 100 : chance}% success`}`}
                    className={`arch-btn focus-ring flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5 text-left ${choice.safe ? "brass-frame bg-[var(--surface2)]" : "candle-glow bg-[var(--accent)] font-semibold text-[var(--on-accent)]"}`}>
                    <span>
                      <span className="block text-[15px]">{choice.label}</span>
                      <span className={`block text-xs ${choice.safe ? "text-[var(--dim)]" : "text-[rgba(58,36,8,0.75)]"}`}>
                        {choice.safe
                          ? `Safe · ${gain > 0 ? `+${gain}% haul` : "no risk"}${choice.success.xp ? ` · +${choice.success.xp} XP` : ""}`
                          : `${choice.skill ? SKILLS[choice.skill].name : ""} check · ${props.debProof ? "Deb-proofed: auto-success" : `${chance}%`} · win +${gain}% / miss ${loss}% max`}
                      </span>
                    </span>
                    <span aria-hidden className="text-lg">{choice.safe ? "☕" : "✦"}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Row(props: { title: string; sub: string; right: React.ReactNode; dim?: boolean }) {
  return (
    <div className={`arch-wide brass-frame mb-2 flex items-center gap-3 bg-[var(--surface2)] px-3.5 py-3 ${props.dim ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[16px] font-semibold leading-tight">{props.title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-[var(--dim)]">{props.sub}</p>
      </div>
      {props.right}
    </div>
  );
}

function BuyBtn(props: { label: string; cost: number; credits: number; onClick: () => void; disabled?: boolean }) {
  const afford = props.credits >= props.cost && !props.disabled;
  return (
    <button type="button" onClick={props.onClick} disabled={props.disabled}
      aria-label={`${props.label} for ${fmtCredits(props.cost)}${afford ? "" : `, need ${fmtCredits(props.cost - props.credits)} more`}`}
      className={`arch-btn focus-ring shrink-0 px-3.5 py-2.5 text-sm font-bold ${afford ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
      {props.label}
      <span className="tnum block text-xs font-semibold">{fmtCredits(props.cost)}{afford ? "" : ` · need ${fmtCredits(props.cost - props.credits)}`}</span>
    </button>
  );
}

// UI overhaul Zone 3: ONE slim loadout strip under the CTA row. The
// equipped power-ups also live as fire buttons beside the Launch CTA —
// here they are display-only text segments, so the loadout reads exactly
// once. Segments in order: equipped power-ups · owned consumables (with
// their Use / Arm controls, behaviour unchanged) · next-unlock teaser.
function HomeLoadoutStrip(props: {
  game: GameState;
  unlockedPowerUps: typeof POWERUPS;
  nextTeaser: (typeof POWERUPS)[number] | null;
  hasConsumable: boolean;
  toggleConsumable: (flag: string) => void;
  onUseChoirCandle: () => void;
}) {
  const { game } = props;
  const consumableFlags: [string, string][] = [["drillBit", "useBit"], ["snoreBubble", "useBubble"], ["borrowedMap", "useMap"]];
  const ownedArmables = consumableFlags.filter(([id]) => (game.consumables[id] ?? 0) > 0);
  const choirCount = game.consumables.choirCandle ?? 0;
  const choirDef = CONSUMABLES.find((c) => c.id === "choirCandle")!;
  return (
    <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Loadout">
      {props.unlockedPowerUps.map((p) => (
        <span key={p.id} className="arch-wide brass-frame flex shrink-0 items-center whitespace-nowrap bg-[var(--surface)] px-2.5 py-1.5 text-xs">
          <span aria-hidden>{p.icon}</span>&nbsp;<strong>{p.name}</strong>&nbsp;<span className="text-[var(--dim)]">· equipped</span>
        </span>
      ))}
      {props.hasConsumable && ownedArmables.map(([id, flag]) => {
        const def = CONSUMABLES.find((c) => c.id === id)!;
        const count = game.consumables[id] ?? 0;
        const armed = (game.flags[flag] ?? 0) > 0;
        return (
          <span key={id} className="arch-wide brass-frame flex shrink-0 items-center gap-2 bg-[var(--surface)] py-1.5 pl-2.5 pr-1.5 text-xs">
            <span className="whitespace-nowrap"><strong>{def.icon} {def.name} ×{count}</strong></span>
            <button type="button" aria-pressed={armed}
              aria-label={`${armed ? "Disarm" : "Arm"} ${def.name} for next expedition`}
              onClick={() => props.toggleConsumable(flag)}
              className={`arch-btn focus-ring shrink-0 px-2.5 py-1.5 text-xs font-bold ${armed ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface2)]"}`}>
              {armed ? "Armed" : "Arm"}
            </button>
          </span>
        );
      })}
      {props.hasConsumable && choirCount > 0 && (
        <span className="arch-wide brass-frame flex shrink-0 items-center gap-2 bg-[var(--surface)] py-1.5 pl-2.5 pr-1.5 text-xs">
          <span className="min-w-0 max-w-[190px]">
            <strong className="block whitespace-nowrap">{choirDef.icon} {choirDef.name} ×{choirCount}</strong>
            <span className="block truncate text-[var(--dim)]">{choirDef.blurb}</span>
          </span>
          <button type="button"
            aria-label={`Use ${choirDef.name} to refresh power-up cooldowns`}
            onClick={() => props.onUseChoirCandle()}
            className="arch-btn brass-frame focus-ring shrink-0 bg-[var(--surface2)] px-2.5 py-1.5 text-xs font-bold">
            Use
          </button>
        </span>
      )}
      {props.nextTeaser && (
        <span className="arch-wide flex shrink-0 items-center whitespace-nowrap bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--dim)] opacity-70">
          Next unlock: {props.nextTeaser.name} — {props.nextTeaser.unlock}
        </span>
      )}
    </div>
  );
}

function RigsSheet(props: {
  game: GameState; derived: Derived; idleNow: number;
  onBuyRig: (id: "mk1" | "mk2" | "mk3", count?: number) => void;
  onBuyShip: () => void; onBuyUpgrade: (id: string) => void;
}) {
  const { game, derived } = props;
  const ship = SHIPS[game.shipTier] ?? SHIPS[0]!;
  const nextShip = SHIPS[game.shipTier + 1];
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Chapel rigs mine on their own — online at full rate, offline at 50% for up to {derived.offlineCapHours}h.
        Currently <span className="tnum text-[var(--accent)]">+{fmt(props.idleNow)}/s</span>
        {derived.surveyBonus > 0 ? ` · survey bonus +${Math.round(derived.surveyBonus * 100)}% expedition yield` : ""}.
      </p>
      {RIGS.map((def) => {
        const owned = game.rigs[def.id];
        const gateOk = game.claimsUnlocked.includes(def.claimGate);
        const cost = rigCost(def, owned);
        const perSec = (def.creditsPerMin / 60) * derived.rigMult;
        return (
          <Row key={def.id} dim={!gateOk}
            title={`${def.name} · ${def.title} ×${owned}`}
            sub={gateOk
              ? `${def.blurb} ${fmt(perSec)}/s each${owned ? ` · ${fmt(perSec * owned)}/s total` : ""}.`
              : `Needs the ${CLAIMS[def.claimGate - 1]?.name} claim chartered first.`}
            right={
              <span className="flex shrink-0 flex-col gap-1.5">
                <BuyBtn label={def.id === "mk1" && owned === 0 ? "Buy (subsidised)" : "Buy ×1"}
                  cost={cost} credits={game.credits} disabled={!gateOk}
                  onClick={() => props.onBuyRig(def.id, 1)} />
                {owned > 0 && gateOk && (
                  <button type="button" onClick={() => props.onBuyRig(def.id, 10)}
                    aria-label={`Buy up to 10 ${def.name}`}
                    className="arch-btn brass-frame focus-ring bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold">
                    Buy ×10
                  </button>
                )}
              </span>
            } />
        );
      })}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Ship — {ship.name}</h3>
      <Row title={ship.name}
        sub={`${ship.blurb} Expedition ×${ship.expMult} · ~${ship.duration}s base · rigs ×${ship.rigMult}.`}
        right={nextShip ? (
          <BuyBtn label={`Upgrade: ${nextShip.name}`} cost={nextShip.cost} credits={game.credits} onClick={props.onBuyShip} />
        ) : <span className="shrink-0 text-sm text-[var(--accent)]">Certified ✦</span>} />
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Workshop upgrades</h3>
      {UPGRADES.map((u) => {
        const owned = game.upgrades[u.id] ?? 0;
        return (
          <Row key={u.id} dim={game.rigs.mk1 + game.rigs.mk2 + game.rigs.mk3 === 0}
            title={`${u.name} · Lv ${owned}/10`}
            sub={u.blurb}
            right={owned >= 10
              ? <span className="shrink-0 text-sm text-[var(--accent)]">Max</span>
              : <BuyBtn label="Upgrade" cost={upgradeCost(u, owned)} credits={game.credits} onClick={() => props.onBuyUpgrade(u.id)} />} />
        );
      })}
    </div>
  );
}

function SkillsSheet(props: {
  game: GameState;
  onPerk: (skill: SkillId, at: number, pick: "A" | "B") => void;
  onCalling: (id: string) => void;
  onActive: (skill: SkillId) => void;
}) {
  const { game } = props;
  const anyCallingEligible = !!game.calling || CALLINGS.some((c) => c.needs.every((sk) => game.skills[sk].lvl >= 12));
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Skills grow by doing — expeditions, events, drilling, rigs. Perks at 5/10/15/20/25, capstone at 30, actives at 10.
        {game.inspiration > 0 ? ` Inspiration banked: ${Math.floor(game.inspiration)} (double XP until spent).` : ""}
      </p>
      {SKILL_IDS.map((id) => {
        const def = SKILLS[id];
        const sk = game.skills[id];
        const need = xpToNext(sk.lvl);
        const frac = Math.min(1, sk.xp / need);
        const pending = PERKS[id].filter((p) => sk.lvl >= p.at && !game.perks[id]?.[String(p.at)]);
        const chosen = PERKS[id].filter((p) => game.perks[id]?.[String(p.at)]);
        return (
          <div key={id} className="arch-card brass-frame mb-2 bg-[var(--surface2)] px-3.5 py-3">
            <div className="flex items-center gap-3">
              <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-xl"
                style={{ borderColor: def.color, color: def.color, boxShadow: `0 0 14px ${def.color}55` }}>
                {def.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[16px] font-semibold leading-tight">
                  {def.name} <span className="tnum" style={{ color: def.color }}>Lv {sk.lvl}</span>
                  <span className="text-sm font-normal text-[var(--dim)]"> · {skillTitle(id, sk.lvl)}</span>
                </p>
                <p className="text-[13px] text-[var(--dim)]">{def.effect}</p>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[rgba(13,10,31,0.7)]" role="progressbar"
                  aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100}
                  aria-label={`${def.name} XP to level ${sk.lvl + 1}`}>
                  <div className="h-full rounded-full" style={{ width: `${frac * 100}%`, background: def.color }} />
                </div>
                <p className="tnum mt-0.5 text-[11px] text-[var(--dim)]">{fmt(sk.xp)} / {fmt(need)} XP to Lv {sk.lvl + 1}</p>
              </div>
            </div>
            {chosen.length > 0 && (
              <p className="mt-2 text-xs text-[var(--dim)]">
                Perks: {chosen.map((p) => game.perks[id]?.[String(p.at)] === "A" ? p.a.name : p.b.name).join(" · ")}
                {sk.lvl >= 30 ? ` · ${CAPSTONES[id].name} (capstone)` : ""}
              </p>
            )}
            {pending.map((perk) => (
              <div key={perk.at} className="mt-2.5">
                <p className="text-sm font-semibold text-[var(--accent)]">Level {perk.at} perk — choose one:</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(["A", "B"] as const).map((pick) => {
                    const opt = pick === "A" ? perk.a : perk.b;
                    return (
                      <button key={pick} type="button" onClick={() => props.onPerk(id, perk.at, pick)}
                        aria-label={`Choose ${opt.name}: ${opt.blurb}`}
                        className="arch-btn brass-frame focus-ring bg-[var(--surface)] px-3 py-2.5 text-left">
                        <span className="block text-sm font-bold" style={{ color: def.color }}>{opt.name}</span>
                        <span className="block text-xs text-[var(--dim)]">{opt.blurb}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {sk.lvl >= 8 && (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <p className="text-[13px] text-[var(--dim)]">
                <span className="font-semibold text-[var(--text)]">{def.activeName}</span>
                {sk.lvl >= 10 ? ` · ${def.activeBlurb}` : ` · unlocks at Lv 10`}
              </p>
              <button type="button" disabled={sk.lvl < 10 || game.activeCharges[id] <= 0}
                onClick={() => props.onActive(id)}
                aria-label={`Fire ${def.activeName}, ${game.activeCharges[id]} charges`}
                className={`arch-btn focus-ring shrink-0 px-3.5 py-2.5 text-sm font-bold ${sk.lvl >= 10 && game.activeCharges[id] > 0 ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                Fire ({game.activeCharges[id]})
              </button>
            </div>
            )}
          </div>
        );
      })}
      {anyCallingEligible && (
      <>
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Calling</h3>
      <p className="mb-2 text-sm text-[var(--dim)]">
        Two skills at 12+ earn a Calling — one identity, real bonuses. {game.calling ? `Current: ${CALLINGS.find((c) => c.id === game.calling)?.name}. Switching costs ₡50k (free at prestige).` : "None yet."}
      </p>
      {CALLINGS.map((c) => {
        const eligible = c.needs.every((sk) => game.skills[sk].lvl >= 12);
        const current = game.calling === c.id;
        return (
          <Row key={c.id} dim={!eligible && !current}
            title={`${c.name}${current ? " · current" : ""}`}
            sub={`${c.blurb} Needs ${c.needs.map((sk) => `${SKILLS[sk].name} 12`).join(" + ")}.`}
            right={current
              ? <span className="shrink-0 text-sm text-[var(--accent)]">✦</span>
              : (
                <button type="button" onClick={() => props.onCalling(c.id)}
                  aria-label={`Choose Calling ${c.name}`}
                  className={`arch-btn focus-ring shrink-0 px-3.5 py-2.5 text-sm font-bold ${eligible ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)] text-[var(--dim)]"}`}>
                  Choose
                </button>
              )} />
        );
      })}
      </>
      )}
    </div>
  );
}

function TechSheet(props: { game: GameState; onLight: (n: TechNode) => void; onRespec: () => void }) {
  const { game } = props;
  const [inspect, setInspect] = useState<string | null>(null);
  const recommended = recommendedNode(game);
  const inspected = TECH_NODES.find((n) => n.id === inspect) ?? recommended;
  // Rose window geometry: 5 petals, tiers outward.
  const cx = 150, cy = 150;
  const panePos = (branchIdx: number, tier: number, forkSide: number) => {
    const angle = -Math.PI / 2 + (branchIdx / 5) * Math.PI * 2 + forkSide * 0.16;
    const r = 32 + tier * 19.5;
    return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  };
  return (
    <div>
      <p className="mb-2 text-sm text-[var(--dim)]">
        Light panes with Lumen ✦ (earned from expeditions, claims, milestones) plus credits.
        Tier 3 panes fork — choose one side. Prestige reglazes the window with a 30% Lumen refund.
        You hold <span className="tnum font-semibold text-[var(--rose)]">✦ {fmt(game.tech.lumen)}</span>.
      </p>
      <div className="flex justify-center">
        <svg viewBox="0 0 300 300" className="w-full max-w-[340px]" role="group" aria-label="Rose window tech tree">
          <circle cx={cx} cy={cy} r={142} fill="rgba(13,10,31,0.55)" stroke="#B98A44" strokeWidth={2} />
          <circle cx={cx} cy={cy} r={26} fill="#241640" stroke="#E8C47C" strokeWidth={2} />
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize={17} fill="#FFB347">✦</text>
          {BRANCHES.map((branch, bi) => (
            <g key={branch.id}>
              {TECH_NODES.filter((n) => n.branch === branch.id).map((node) => {
                const forkSide = node.id.endsWith("3a") ? -1 : node.id.endsWith("3b") ? 1 : 0;
                const pos = panePos(bi, node.tier, forkSide);
                const status = techStatus(game, node);
                const isRec = recommended?.id === node.id;
                return (
                  <g key={node.id}>
                    <circle cx={pos.x} cy={pos.y} r={node.tier === 5 ? 15 : 13}
                      fill={status === "owned" ? branch.color : status === "available" ? "rgba(255,179,71,0.25)" : "rgba(61,49,112,0.5)"}
                      stroke={isRec ? "#FFB347" : status === "owned" ? "#E8C47C" : "#3D3170"}
                      strokeWidth={isRec ? 3 : 1.6}
                      opacity={status === "fork-blocked" ? 0.3 : 1}
                      style={{ cursor: "pointer" }}
                      onClick={() => setInspect(node.id)}>
                      <title>{node.name}</title>
                    </circle>
                    <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize={10} pointerEvents="none"
                      fill={status === "owned" ? "#171233" : "#B3A9D6"}>
                      {node.tier}
                    </text>
                  </g>
                );
              })}
              <text
                x={cx + Math.cos(-Math.PI / 2 + (bi / 5) * Math.PI * 2) * 141}
                y={cy + Math.sin(-Math.PI / 2 + (bi / 5) * Math.PI * 2) * 141 + 3}
                textAnchor="middle" fontSize={9.5} fill={branch.color}>
                {branch.name.split(" ")[0]}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {recommended && (
        <p className="mt-1 text-center text-sm text-[var(--accent)]">Light this next? <strong>{recommended.name}</strong></p>
      )}
      {inspected && (
        <div className="arch-card brass-frame mt-2 bg-[var(--surface2)] px-3.5 py-3">
          <p className="font-display text-[16px] font-semibold">
            {inspected.name}
            <span className="text-sm font-normal text-[var(--dim)]">
              {" "}· {inspected.branch === "combo" ? "Combo pane" : `${BRANCHES.find((b) => b.id === inspected.branch)?.name} T${inspected.tier}`}
              {inspected.forkGroup ? " · fork: choose one" : ""}
            </span>
          </p>
          <p className="mt-0.5 text-[13px] text-[var(--dim)]">{inspected.blurb}</p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="tnum text-sm">
              ✦ {inspected.lumen} · {fmtCredits(inspected.credits)}
              {techStatus(game, inspected) === "locked" && <span className="block text-xs text-[var(--dim)]">Light the pane before it first.</span>}
              {techStatus(game, inspected) === "fork-blocked" && <span className="block text-xs text-[var(--dim)]">The other fork is lit. Respec to change.</span>}
            </span>
            {techStatus(game, inspected) === "owned"
              ? <span className="text-sm font-semibold text-[var(--accent)]">Lit ✦</span>
              : (
                <button type="button" disabled={techStatus(game, inspected) !== "available"}
                  onClick={() => props.onLight(inspected)}
                  aria-label={`Light ${inspected.name} for ${inspected.lumen} Lumen and ${fmtCredits(inspected.credits)}`}
                  className={`arch-btn focus-ring shrink-0 px-4 py-2.5 text-sm font-bold ${techStatus(game, inspected) === "available" && game.tech.lumen >= inspected.lumen && game.credits >= inspected.credits ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                  Light it
                </button>
              )}
          </div>
        </div>
      )}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">All panes (list view)</h3>
      {TECH_NODES.map((node) => {
        const status = techStatus(game, node);
        return (
          <Row key={node.id} dim={status === "locked" || status === "fork-blocked"}
            title={`${node.name}${status === "owned" ? " ✦" : ""}`}
            sub={`${node.blurb} (${node.branch === "combo" ? "Combo" : `T${node.tier}`})`}
            right={status === "owned"
              ? <span className="shrink-0 text-sm text-[var(--accent)]">Lit</span>
              : (
                <button type="button" disabled={status !== "available"} onClick={() => props.onLight(node)}
                  aria-label={`Light ${node.name} for ${node.lumen} Lumen and ${fmtCredits(node.credits)}`}
                  className={`arch-btn focus-ring shrink-0 px-3 py-2 text-[13px] font-bold ${status === "available" ? "brass-frame bg-[var(--surface)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                  ✦{node.lumen} · {fmtCredits(node.credits)}
                </button>
              )} />
        );
      })}
      <button type="button" onClick={props.onRespec} disabled={game.tech.owned.length === 0}
        className="arch-btn brass-frame focus-ring mt-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold disabled:opacity-50">
        Reglaze window (respec — {game.tech.respecsUsed === 0 ? "first one free" : "10 Lumen ✦"}, full Lumen refund)
      </button>
    </div>
  );
}

function PrestigeSheet(props: { game: GameState; onPrestige: () => void }) {
  const { game } = props;
  const [holding, setHolding] = useState(false);
  const holdTimer = useRef<number | null>(null);
  const shards = projectedShards(game);
  const ready = game.runLifetime >= PRESTIGE_AT;
  const frac = Math.min(1, game.runLifetime / PRESTIGE_AT);
  const nextSector = sectorName(game.sector + 1);
  // P0-3 (§5/§7.3): locked teaser until 10% of the prestige threshold in
  // run earnings, or the player has ever prestiged / holds lifetime shards.
  const prestigeGated = game.runLifetime < 100000 && game.prestiges === 0 && game.lifetimeShards === 0;
  if (prestigeGated) {
    return (
      <div>
        <h3 className="font-display text-xl font-bold">Prestige — the long game</h3>
        <p className="mt-2 text-sm text-[var(--dim)]">Earn ₡1M in a run to unlock the full story.</p>
        <p className="mt-2 text-sm text-[var(--dim)]">Most players prestige first after about an hour of runs and rigs.</p>
        <div className="arch-card brass-frame mt-4 bg-[var(--surface2)] px-4 py-4 text-center">
          <p className="font-display text-sm text-[var(--brass-hi)]">This run</p>
          <p className="font-display tnum mt-1 text-3xl font-bold">{fmtCredits(game.runLifetime)}</p>
          <div className="mx-auto mt-2.5 h-3 max-w-[320px] overflow-hidden rounded-full bg-[rgba(13,10,31,0.7)]" role="progressbar"
            aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to prestige">
            <div className="h-full rounded-full bg-gradient-to-r from-[#6A3DF0] to-[#B18CFF]" style={{ width: `${frac * 100}%` }} />
          </div>
          <p className="tnum mt-2 text-sm">{fmtCredits(PRESTIGE_AT - game.runLifetime)} remaining to {fmtCredits(PRESTIGE_AT)}</p>
        </div>
      </div>
    );
  }
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--dim)]">
        At {fmtCredits(PRESTIGE_AT)} earned this run, renew your charter: gain Charter Shards ◆
        (each +3% to everything, forever), sail to a new sector, and start fresh — wiser.
      </p>
      <div className="arch-card brass-frame bg-[var(--surface2)] px-4 py-4 text-center">
        <p className="font-display text-sm text-[var(--brass-hi)]">This run</p>
        <p className="font-display tnum mt-1 text-3xl font-bold">{fmtCredits(game.runLifetime)}</p>
        <div className="mx-auto mt-2.5 h-3 max-w-[320px] overflow-hidden rounded-full bg-[rgba(13,10,31,0.7)]" role="progressbar"
          aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to prestige">
          <div className="h-full rounded-full bg-gradient-to-r from-[#6A3DF0] to-[#B18CFF]" style={{ width: `${frac * 100}%` }} />
        </div>
        <p className="tnum mt-2 text-sm">
          {ready
            ? <>Ready: <strong className="text-[#B18CFF]">+{shards} shards ◆</strong> (+{shards * 3}% forever) → {nextSector}</>
            : <>{fmtCredits(PRESTIGE_AT - game.runLifetime)} to go · projected <strong className="text-[#B18CFF]">{shards} shards</strong></>}
        </p>
        <p className="mt-1 text-xs text-[var(--dim)]">
          Held: ◆ {fmt(game.shards)} (+{game.shards * 3}%) · prestiges {game.prestiges} · now in {sectorName(game.sector)}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
        <div className="arch-card brass-frame bg-[var(--surface2)] px-3 py-2.5">
          <p className="font-semibold text-[var(--accent)]">You keep</p>
          <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
            <li>Skills, perks & Calling</li>
            <li>Shards (+3% each)</li>
            <li>Power-up unlocks & consumables</li>
            <li>30% of spent Lumen refunded</li>
          </ul>
        </div>
        <div className="arch-card brass-frame bg-[var(--surface2)] px-3 py-2.5">
          <p className="font-semibold text-[var(--rose)]">You reset</p>
          <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
            <li>Credits & rigs</li>
            <li>Claims & ship</li>
            <li>Rose-window panes</li>
            <li>Workshop upgrades</li>
          </ul>
        </div>
      </div>
      <p className="mt-3 text-[13px] text-[var(--dim)]">
        Sectors cycle Home Reach → Ice Belt → Crystal Drift → Derelict Graveyard → deeper, each with its own
        stained-glass sky and cathedral echo. Charter honours at 10/25/50/100 lifetime shards: richer starts, a free rig, luckier checks, a pre-chartered claim.
      </p>
      <button type="button" disabled={!ready}
        aria-label={ready ? `Hold to prestige for ${shards} shards` : "Prestige not ready yet"}
        onPointerDown={() => {
          if (!ready) return;
          setHolding(true);
          holdTimer.current = window.setTimeout(() => { setHolding(false); props.onPrestige(); }, 800);
        }}
        onPointerUp={() => { setHolding(false); if (holdTimer.current) window.clearTimeout(holdTimer.current); }}
        onPointerLeave={() => { setHolding(false); if (holdTimer.current) window.clearTimeout(holdTimer.current); }}
        className={`arch-btn focus-ring mt-4 w-full px-4 py-4 text-lg font-bold ${ready ? "candle-glow bg-[#B18CFF] text-[#241640]" : "bg-[var(--surface2)] text-[var(--dim)]"}`}>
        {ready ? (holding ? "Renewing the charter…" : `Hold to prestige — +${shards} ◆`) : `Prestige at ${fmtCredits(PRESTIGE_AT)} this run`}
      </button>
    </div>
  );
}

function SettingsSheet(props: {
  game: GameState; engineMode: string; padName: string | null;
  mutate: (fn: (s: GameState) => void) => void;
  saveNow: (force?: boolean) => void;
  toast: (t: string, c?: string) => void;
  sfx: (id: "bell" | "uiTap" | "safe") => void;
  onHelp: () => void;
  onReset: () => Promise<void>;
}) {
  const { game } = props;
  const [exportText, setExportText] = useState("");
  const [importText, setImportText] = useState("");
  const [confirmImport, setConfirmImport] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  // Echo presets write exact cathedral values; the stored number is never
  // rewritten on load — the highlight is just the nearest preset to it.
  const nearestEcho = [35, 55, 70].reduce(
    (best, v) => (Math.abs(v - game.settings.cathedral) < Math.abs(best - game.settings.cathedral) ? v : best),
    70,
  );
  const set = (patch: Partial<GameState["settings"]>) => {
    props.mutate((st) => { st.settings = { ...st.settings, ...patch }; });
    props.saveNow(true);
  };
  const slider = (label: string, value: number, onChange: (v: number) => void, hint?: string) => (
    <label className="arch-wide brass-frame mb-2 block bg-[var(--surface2)] px-3.5 py-3">
      <span className="flex items-center justify-between text-sm font-semibold">
        {label} <span className="tnum text-[var(--accent)]">{value}%</span>
      </span>
      {hint && <span className="mt-0.5 block text-xs text-[var(--dim)]">{hint}</span>}
      <input type="range" min={0} max={100} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#FFB347]" />
    </label>
  );
  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void, hint?: string) => (
    <button type="button" aria-pressed={value} onClick={() => { onChange(!value); props.sfx("uiTap"); }}
      className="arch-wide brass-frame focus-ring mb-2 flex w-full items-center justify-between gap-3 bg-[var(--surface2)] px-3.5 py-3 text-left">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-[var(--dim)]">{hint}</span>}
      </span>
      <span aria-hidden className={`flex h-8 w-14 shrink-0 items-center rounded-full px-1 ${value ? "justify-end bg-[var(--accent)]" : "justify-start bg-[var(--border)]"}`}>
        <span className="h-6 w-6 rounded-full bg-[#F6ECD8]" />
      </span>
    </button>
  );
  return (
    <div>
      <button type="button" onClick={props.onHelp}
        className="arch-btn candle-glow focus-ring mb-3 flex w-full items-center justify-between bg-[var(--accent)] px-4 py-3.5 text-left text-base font-bold text-[var(--on-accent)]">
        <span>How to play</span>
        <span aria-hidden className="text-lg">?</span>
      </button>
      {toggle("Mute all sound", game.settings.muted, (v) => set({ muted: v }),
        "Captions keep telling the story either way.")}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Sound</h3>
      <div className="arch-card brass-frame mb-2 bg-[var(--surface2)] px-3.5 py-3">
        <span className="block text-sm font-semibold">Echo</span>
        <span className="mt-2 flex gap-1.5">
          {([["Cosy", 35], ["Chapel", 55], ["Cathedral", 70]] as [string, number][]).map(([label, value]) => (
            <button key={label} type="button" aria-pressed={nearestEcho === value}
              onClick={() => set({ cathedral: value })}
              className={`arch-btn focus-ring px-3 py-2 text-sm font-bold ${nearestEcho === value ? "bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)]"}`}>
              {label}
            </button>
          ))}
        </span>
        <span className="mt-2 block text-xs text-[var(--dim)]">
          How vast the void echoes. Cathedral is the tuned sound the game was mixed for.
        </span>
      </div>
      <button type="button" onClick={() => props.sfx("bell")}
        className="arch-btn brass-frame focus-ring mb-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold">
        Ring the chapel bell (test the echo)
      </button>
      {slider("Music", game.settings.music, (v) => set({ music: v }), "Generative music-box, choir and bells.")}
      {slider("Effects", game.settings.sfx, (v) => set({ sfx: v }))}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Comfort & access</h3>
      {toggle("Captions", game.settings.captions, (v) => set({ captions: v }), "[Greg snores, contentedly]")}
      {toggle("Reduced motion", game.settings.reducedMotion, (v) => set({ reducedMotion: v }),
        "Calmer camera, fewer particles, fades instead of blooms.")}
      {toggle("Battery saver", game.settings.batterySaver, (v) => set({ batterySaver: v }),
        "30fps, softer resolution, bloom rests.")}
      {toggle("Haptics", game.settings.haptics, (v) => set({ haptics: v }))}
      <div className="arch-wide brass-frame mb-2 flex items-center justify-between bg-[var(--surface2)] px-3.5 py-3">
        <span className="text-sm font-semibold">Text size</span>
        <span className="flex gap-1.5">
          {[100, 115, 130].map((v) => (
            <button key={v} type="button" aria-pressed={game.settings.textScale === v}
              onClick={() => set({ textScale: v })}
              className={`arch-btn focus-ring px-3 py-2 text-sm font-bold ${game.settings.textScale === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)]"}`}>
              {v}%
            </button>
          ))}
        </span>
      </div>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Renderer: {props.engineMode}. Controller: {props.padName ?? "none connected — touch and keyboard always work"}.
        Keyboard: Space launch/drill · 1–5 panels · Q/E claims · Z/X/C power-ups · Esc close.
      </p>
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Save data</h3>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Autosaves on every action and every 15s. Expeditions {game.stats.expeditions} · hauls {game.stats.hauls} ·
        events {game.stats.events} · play time {fmtDuration(game.stats.playSeconds)}.
      </p>
      <button type="button" aria-expanded={showAdvanced}
        onClick={() => setShowAdvanced(!showAdvanced)}
        className="arch-btn brass-frame focus-ring mb-2 flex w-full items-center justify-between bg-[var(--surface2)] px-4 py-3 text-sm font-semibold">
        <span>Advanced</span>
        <span aria-hidden>{showAdvanced ? "▴" : "▾"}</span>
      </button>
      {showAdvanced && (
        <>
      <button type="button"
        onClick={() => {
          const payload = JSON.stringify({ app: "voidclaim-tycoon", version: 2, exportedAt: new Date().toISOString(), state: game }, null, 1);
          setExportText(payload);
          const blob = new Blob([payload], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "voidclaim-tycoon-save.json";
          a.click();
          URL.revokeObjectURL(url);
          props.toast("Save exported as JSON.");
        }}
        className="arch-btn brass-frame focus-ring mb-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold">
        Export save (JSON download)
      </button>
      {exportText && (
        <textarea readOnly value={exportText} aria-label="Exported save JSON" rows={4}
          className="mb-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[11px]" />
      )}
      <textarea value={importText} onChange={(e) => { setImportText(e.target.value); setConfirmImport(false); }}
        aria-label="Paste save JSON to import" rows={3} placeholder="Paste an exported save here to import…"
        className="mb-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[11px]" />
      <button type="button" disabled={!importText.trim()}
        onClick={() => {
          if (!confirmImport) { setConfirmImport(true); return; }
          // SX-07: deep-validate + render-validate the imported state IN
          // MEMORY first (validateImportState runs the full sanitise +
          // derive pipeline). Only a state that survives validation is
          // applied and saved; a rejected import is never persisted in
          // any form and leaves the current game untouched.
          let parsed: unknown;
          try {
            parsed = JSON.parse(importText);
          } catch {
            props.toast("That save file couldn't be read — nothing was changed.");
            setConfirmImport(false);
            return;
          }
          const envelope = parsed as { app?: unknown; state?: unknown } | null;
          const raw = envelope && typeof envelope === "object" && envelope.app === "voidclaim-tycoon"
            ? envelope.state
            : parsed;
          const clean = validateImportState(raw);
          if (!clean) {
            props.toast("That save file couldn't be read — nothing was changed.");
            setConfirmImport(false);
            return;
          }
          props.mutate((st) => { Object.assign(st, clean); });
          props.saveNow(true);
          setImportText("");
          setConfirmImport(false);
          props.toast("Save imported. The candles relight around it.");
        }}
        className="arch-btn brass-frame focus-ring mb-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold disabled:opacity-50">
        {confirmImport ? "Tap again to replace current save" : "Import save"}
      </button>
        </>
      )}
      <button type="button"
        onClick={() => {
          if (!resetArmed) { setResetArmed(true); return; }
          void props.onReset();
        }}
        className={`arch-btn focus-ring mt-2 w-full px-4 py-3 text-sm font-bold ${resetArmed ? "bg-[#8A2A3A] text-white" : "brass-frame bg-[var(--surface2)] text-[var(--rose)]"}`}>
        {resetArmed ? "Tap again — erase company and start over?" : "Reset company"}
      </button>
    </div>
  );
}
