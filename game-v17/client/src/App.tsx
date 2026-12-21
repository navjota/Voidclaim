// Voidclaim Tycoon — gothic-cute space mining tycoon.
// Simple surface, exciting depth: Launch -> drill -> event choices -> haul ->
// rigs mine while you're away. Skills grow by doing, rose-window tech tree,
// power-ups, prestige sectors, cathedral reverb, touch/keyboard/gamepad.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import {
CLAIMS, RIGS, SHIPS, UPGRADES, SKILLS, SKILL_IDS, PERKS, CALLINGS,
POWERUPS, CONSUMABLES, ORES, freshState, fmt, fmtCredits, fmtDuration, rigCost,
upgradeCost, skillTitle, sectorName, rng, RIG_NAMES, rigDisplayName,
sydneyDateString, sydneyYesterdayString,
type GameState, type SkillId,
} from "./game/data";
import { EVENTS, TECH_NODES, type GameEvent, type TechNode } from "./game/content";
import {
derive, effectiveTapCap, expeditionDuration, flightEndFrac, resolveHaul, grantXp, pendingPerks,
successChance, techStatus, powerUpUnlocked,
PRESTIGE_AT, doPrestige, sanitizeState, markCurrencyExplained, type Derived,
} from "./game/logic";
import { type EngineApi } from "./game/engine";
import { type AudioApi } from "./game/audio";
import { GameSession, type Expedition, type Phase } from "./game/session";
import { useSavePipeline, readStoredSeq } from "./hooks/useSavePipeline";
import { useEngineSync } from "./hooks/useEngineSync";
import { RigsSheet } from "./sheets/RigsSheet";
import { SkillsSheet } from "./sheets/SkillsSheet";
import { TechSheet } from "./sheets/TechSheet";
import { PrestigeSheet } from "./sheets/PrestigeSheet";
import { SettingsSheet } from "./sheets/SettingsSheet";
import { HelpSheet } from "./sheets/HelpSheet";
import { EventCard } from "./components/EventCard";
import { HomeLoadoutStrip } from "./components/HomeLoadoutStrip";
import { ToastsView, type Toast } from "./components/Toasts";
import { ExpeditionChrome } from "./components/ExpeditionChrome";
import { DrillButton } from "./components/DrillButton";
import { FloaterLayer, type FloaterHandle } from "./components/FloaterLayer";
import { bus } from "./game/bus";
import { COMBO_GRACE_MS, comboDecayed, comboFrac, comboTapGain, comboTiers } from "./game/combo";
import { BUILD_FLAGS, resolveGameyMode } from "./game/flags";
import { AudioDirector, JuiceDirector } from "./ui/directors";
import { UISystem } from "./ui/ui-system";
import { Sequence } from "./ui/sequence";
import { GameyButton, AnimatedCounter } from "./ui/elements";
import { HowToPlayCard } from "./components/cards";
import { VIGNETTES } from "./components/vignettes";
import coverArt from "./assets/cover.jpg";
import gregDebArt from "./assets/greg-deb.jpg";

type Sheet = "rigs" | "skills" | "tech" | "prestige" | "settings" | "help" | null;
type InputKind = "touch" | "keyboard" | "gamepad";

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

// FUN-REVIEW item 8: the offline return is narrated by the rigs —
// 2–3 flavour lines built from templates + the real numbers, using the
// rigs' christened names. Occasionally (the same 1-in-5 roll as the
// expedition consumable drop) a rig brings back a consumable; the caller
// applies it to state. Offline maths (50%, 8h cap) is untouched — this
// only writes the story.
function buildOfflineLog(state: GameState, seconds: number, credits: number): { log: string[]; dropId: string | null } {
  const totalRigs = state.rigs.mk1 + state.rigs.mk2 + state.rigs.mk3;
  if (totalRigs === 0 || credits <= 0) return { log: [], dropId: null };
  const firstType = state.rigs.mk1 > 0 ? "mk1" : state.rigs.mk2 > 0 ? "mk2" : "mk3";
  const leadName = rigDisplayName(state, firstType as "mk1" | "mk2" | "mk3", 0);
  const hours = Math.max(1, Math.round(seconds / 3600));
  const fleckHour = 1 + Math.floor(Math.random() * hours);
  const fleckValue = Math.max(1, Math.round(credits * 0.12));
  const log = [
    `${leadName} found a platinum fleck at hour ${fleckHour} · +${fmtCredits(fleckValue)} of the haul.`,
    Math.random() < 0.5
      ? "Greg drifted past at some point, said nothing, left the lane tidier."
      : "Deb inspected the rigs, tutted once, and adjusted a candle. Output improved. Rude. Helpful.",
  ];
  let dropId: string | null = null;
  if (Math.random() < 0.2) {
    const c = CONSUMABLES[Math.floor(Math.random() * CONSUMABLES.length)]!;
    if ((state.consumables[c.id] ?? 0) < 3) {
      dropId = c.id;
      log.push(c.id === "choirCandle"
        ? "Deb left a Choir Candle on the step. No note."
        : `A rig trundled home carrying a ${c.name}. It will not say where it found it.`);
    }
  }
  if (log.length < 3) {
    log.push(`The chapel log just says: "all candles accounted for." · +${fmtCredits(credits)} total.`);
  }
  return { log, dropId };
}

let uid = 1;

export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<EngineApi | null>(null);
  const audioRef = useRef<AudioApi | null>(null);
  const [engineMode, setEngineMode] = useState("starting");
  const [game, setGame] = useState<GameState | null>(null);
  // GameSession owns the working state, the live expedition and the
  // phase machine; React state here is a projection of it (§D.1).
  const [session] = useState(() => new GameSession());
  const gameRef = session.gameRef;
  const expRef = session.expRef;
  const phaseRef = session.phaseRef;
  const [phase, setPhaseState] = useState<Phase>("idle");
  const setPhase = useCallback((p: Phase) => { session.setPhase(p); }, [session]);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [currentEvent, setCurrentEvent] = useState<GameEvent | null>(null);
  const [eventResult, setEventResult] = useState<string | null>(null);
  const [eventDice, setEventDice] = useState<string | null>(null); // FUN item 3: roll readout
  const [christening, setChristening] = useState<string | null>(null); // FUN item 7: rig christening beat
  const christeningTimer = useRef<number | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [showBreakdown, setShowBreakdown] = useState(false); // haul report disclosure — starts collapsed on every new report
  const [offlineReport, setOfflineReport] = useState<{ seconds: number; credits: number; log: string[] } | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  // Phase 3: floaters live in the pooled FloaterLayer (no React state);
  // juice/audio are bus subscribers (directors); screen precedence is
  // mirrored by the UISystem machine.
  const floaterLayerRef = useRef<FloaterHandle>(null);
  const [uiSystem] = useState(() => new UISystem());
  const [eventReaction, setEventReaction] = useState<string | null>(null); // C8
  const [launchSpool, setLaunchSpool] = useState(false); // C6 spool
  const ceremonyRef = useRef<Sequence | null>(null); // C9
  const rootRef = useRef<HTMLDivElement>(null); // C7 --pulse target
  const [caption, setCaption] = useState("");
  const [vignette, setVignette] = useState<string | null>(null); // intro|noodles|tea|greg|deb
  const [showContract, setShowContract] = useState(false); // Beat 0 "How to play" — fresh saves only
  const [currencyInfo, setCurrencyInfo] = useState<CurrencyKind | null>(null); // HUD chip explainer popover
  const [vignetteLine, setVignetteLine] = useState(0);
  const [inputKind, setInputKind] = useState<InputKind>("touch");
  const [padName, setPadName] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [saveNote, setSaveNote] = useState("");
  const [saveDamaged, setSaveDamaged] = useState(false);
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
  // C3 anchored floaters: anchors resolve through Engine.worldToScreen
  // (fallback2d implements the same verb); the pool is FloaterLayer.
  const floaterAnchored = useCallback((text: string, color = "#FFB347", anchor?: string) => {
    const layer = floaterLayerRef.current;
    if (!layer) return;
    let x = 50, y = 46;
    if (anchor === "hud") { x = 50; y = 12; }
    else if (anchor) {
      const world: Record<string, [number, number, number]> = {
        ship: [5.3, 2.0, 5], laserImpact: [2.9, 1.2, 3.4],
      };
      const w = anchor.startsWith("rig:") ? ([-3, 3.5, 2] as [number, number, number]) : world[anchor];
      if (w) {
        const p = engineRef.current?.worldToScreen(w[0], w[1], w[2]);
        if (p) { x = p.x; y = p.y; }
      }
    }
    layer.spawn(text, color, x, y);
  }, []);
  const floater = useCallback((text: string, color = "#FFB347") => {
    floaterAnchored(text, color);
  }, [floaterAnchored]);
  const sfx = useCallback((id: Parameters<AudioApi["play"]>[0], opts?: { combo?: number; pan?: number }) => {
    audioRef.current?.play(id, opts);
  }, []);
  const haptic = useCallback((ms = 10) => {
    if (gameRef.current?.settings.haptics && navigator.vibrate) navigator.vibrate(ms);
  }, []);

  // Save pipeline (dirty flag, SX-06 seq/gen guards, retry, SX-01
  // damage hold) — extracted intact into hooks/useSavePipeline.ts.
  const {
    dirtyRef, lastSaveRef, saveSeqRef, saveGenRef, damagedRef,
    markDirty, saveNow, adoptResetGeneration,
  } = useSavePipeline({ gameRef, setSaveNote });

  // Bind the session's React projection: snapshots flush game state
  // (and the 1 Hz clock) into React; phase changes likewise. Tick
  // mutations flush at most ~1/s; interactions flush immediately.
  session.bind({
    onSnapshot: (snapshot) => { setGame(snapshot); setNowMs(Date.now()); },
    onPhase: (p) => { setPhaseState(p); },
    onDirty: () => { markDirty(); },
  });

  /**
   * Mutate the session's working state in place (no deep clone) and
   * mark dirty for autosave. Interaction mutations flush a React
   * snapshot immediately; the tick uses mutateTick (≤1 flush/second).
   */
  const mutate = useCallback((fn: (s: GameState) => void) => {
    session.mutate(fn, { flush: "immediate" });
  }, [session]);

  // §B.5 directors: AudioDirector + JuiceDirector subscribe to the bus
  // once; every migrated call site below only publishes. Unsubscribing
  // both (unmount) removes all migrated juice/cues at once.
  useEffect(() => {
    const deps = {
      getAudio: () => audioRef.current,
      getEngine: () => engineRef.current,
      floater: floaterAnchored,
      haptic,
      getSettings: () => gameRef.current?.settings ?? null,
    };
    const audio = new AudioDirector(deps);
    const juice = new JuiceDirector(deps);
    return () => { audio.dispose(); juice.dispose(); };
  }, [floaterAnchored, haptic]);

  // C7 sound-reactive breathing loop: one rAF loop, throttled to ~15 Hz
  // reads, writing a single --pulse CSS var on the root. Off when
  // muted / battery saver / reduced motion / juice off (§D.5).
  const juiceMode = game ? resolveGameyMode(game.settings) : "full";
  const pulseActive = !!game && BUILD_FLAGS.SOUND_REACTIVE && juiceMode !== "off"
    && !game.settings.reducedMotion && !game.settings.batterySaver && !game.settings.muted;
  useEffect(() => {
    if (!pulseActive) return;
    let raf = 0;
    let last = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (t - last < 66) return;
      last = t;
      const lvl = audioRef.current?.getLevel();
      if (lvl && rootRef.current) {
        rootRef.current.style.setProperty("--pulse", (0.92 + Math.min(0.25, lvl.music * 0.5)).toFixed(3));
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      rootRef.current?.style.setProperty("--pulse", "1");
    };
  }, [pulseActive]);

  // UISystem helper: sheet changes route through the machine (§B.4);
  // React state stays the render projection.
  const applySheet = (next: Sheet) => {
    if (next) uiSystem.dispatch({ type: "openSheet", id: next });
    else uiSystem.dispatch({ type: "closeSheet" });
    setSheet(next);
  };
  const mutateTick = useCallback((fn: (s: GameState) => void) => {
    session.mutate(fn, { flush: "deferred" });
  }, [session]);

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
    p.tapCapPeak = e.tapCapPeak;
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
    session.setExpedition(null);
    setCurrentEvent(null);
    setEventResult(null);
    setEventDice(null);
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
      const eligible = EVENTS.filter((ev) => claimId >= ev.claimMin && claimId <= ev.claimMax
        && (ev.requiresSeen === undefined || state.seenEvents.includes(ev.requiresSeen)));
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
      // Pre-patch markers lack tapCapPeak: the banked tapBonus itself is
      // the floor — it could only have accrued under a cap ≥ its value.
      tapCapPeak: typeof marker.tapCapPeak === "number" && Number.isFinite(marker.tapCapPeak)
        ? marker.tapCapPeak
        : (typeof marker.tapBonus === "number" ? marker.tapBonus : 0),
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
      const off = loadQuery.data.offline;
      const { log, dropId } = buildOfflineLog(loaded, off.seconds, off.credits);
      if (dropId) {
        loaded.consumables[dropId] = (loaded.consumables[dropId] ?? 0) + 1;
        gameRef.current = loaded;
        setGame({ ...loaded });
        markDirty();
      }
      setOfflineReport({ seconds: off.seconds, credits: off.credits, log });
    }
    // Beat 0 (PM review P0-1): a genuinely fresh save gets the "How to play"
    // contract screen first — never the lore vignette. Existing saves (intro
    // already seen, or past tutorial step 0) load straight into the game.
    uiSystem.dispatch({ type: "saveLoaded", fresh: loaded.stats.expeditions === 0 });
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
        session.setExpedition(resumed.e);
        if (resumed.current) {
          setCurrentEvent(resumed.current);
          engineRef.current?.setEventActor(
            resumed.current.speaker === "Greg" ? "greg" : resumed.current.speaker === "Deb" ? "deb" : null);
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

  // Patch 3: pause rendering while a full-screen sheet, vignette or report
  // covers the scene — no GPU spend behind panels the player is reading.
  // Engine + audio lifecycle and scene-state sync (hooks/useEngineSync.ts).
  const gameLoaded = !!game;
  const overlayOpen =
    sheet !== null || vignette !== null || offlineReport !== null || showContract ||
    (phase === "report" && report !== null);
  useEngineSync({
    canvasRef, engineRef, audioRef, gameRef, phaseRef, game, phase,
    overlayOpen, gameLoaded, setEngineMode, setCaption, toast,
  });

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
    const eligible = EVENTS.filter((e) => claim >= e.claimMin && claim <= e.claimMax
      && (e.requiresSeen === undefined || s.seenEvents.includes(e.requiresSeen)));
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
      nextEvent: 0, tapBonus: 0, tapCapPeak: 0, taps: 0, combo: 1, comboDecayAt: 0,
      haulMod: 0, poolBonus: 0, xpBank: {}, creditsBonusPct: 0,
      // FUN item 6 pity: 6 vein-less runs guarantee the next one.
      richVein: (s.flags.crackRose ?? 0) > 0 || (s.veinPityRuns ?? 0) >= 6 || rand() < d.rareChance,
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
    session.setExpedition(e);
    setSheet(null);
    setReport(null);
    uiSystem.dispatch({ type: "launch" });
    if (!session.transition("launch")) setPhase("flight");
    engineRef.current?.setEventActor(null);
    setLaunchSpool(true);
    window.setTimeout(() => setLaunchSpool(false), 140);
    bus.publish({ type: "expedition.launched" });
    mutate((st) => {
      st.stats.expeditions += 1;
      st.selectedClaim = claim;
      // FUN item 6: pity counter — reset on a vein, +1 per vein-less run.
      st.veinPityRuns = e.richVein ? 0 : (st.veinPityRuns ?? 0) + 1;
      // FUN item 10: Daily Candle — launching lights today's candle;
      // a 7-day streak pays a Choir Candle + 5 Lumen and the candle
      // becomes a vigil candle. Missing a day just resets the streak.
      const today = sydneyDateString();
      if (st.dailyCandle.lastLitDate !== today) {
        const streak = st.dailyCandle.lastLitDate === sydneyYesterdayString()
          ? st.dailyCandle.streak + 1 : 1;
        st.dailyCandle = { ...st.dailyCandle, lastLitDate: today, streak };
        if (streak === 7) {
          st.dailyCandle.vigil = true;
          st.consumables.choirCandle = (st.consumables.choirCandle ?? 0) + 1;
          st.tech.lumen += 5;
          st.tech.lumenEarnedRun += 5;
          window.setTimeout(() => toast("Seven days of candles — the Daily Candle is now a vigil candle. +1 Choir Candle, +5 Lumen ✦.", "#FFB347"), 700);
        }
      }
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
      // Overdrive settlement: clamp against the run's PEAK effective
      // cap (== d.tapCap on any non-overdrive run, so this is a no-op
      // without the node).
      tapCap: Math.max(d.tapCap, e.tapCapPeak),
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
          window.setTimeout(() => { toast(`${SKILLS[skill].name} level ${st.skills[skill].lvl} — ${skillTitle(skill, st.skills[skill].lvl)}`, SKILLS[skill].color); bus.publish({ type: "skill.levelUp", skill }); }, 600);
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
    session.setExpedition(null);
    setCurrentEvent(null);
    setEventResult(null);
    setEventDice(null);
    setEventReaction(null);
    engineRef.current?.setEventActor(null);
    // §B.5: the haul is one published event — the directors produce the
    // burst (pink-gold + bell-as-choir-swell for a rich vein, FUN item
    // 6), the haul cue, the haptic and the anchored +₡ floater.
    uiSystem.dispatch({ type: "expeditionEnd" });
    setSheet(null);
    bus.publish({ type: "expedition.haul", credits, richVein: haul.richVein });
    bus.publish({ type: "credits.gained", amount: credits, big: credits >= 250, at: "ship" });
    setReport({
      credits, ores: haul.ores, richVein: haul.richVein, xpLines,
      lumen: lumenGain, drop, claimName: claim.name,
      tapPct: Math.round(e.tapBonus * 100), eventPct: Math.round(e.haulMod * 100),
      log: e.log,
    });
    setShowBreakdown(false);
    if (!session.transition("finish")) setPhase("report");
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
    // FUN item 3: the dice readout for every check resolution, and the
    // seeded first gamble — on the very first event of a save, the first
    // non-safe choice succeeds (invisible, exactly once per save).
    let dice: string;
    if (!choice.safe && choice.skill && choice.dc !== undefined) {
      const chance = successChance(s, d, choice.skill, choice.dc, e.checkBonusTemp);
      const seeded = !s.seededGambleUsed && s.stats.events === 0;
      const wasProof = e.debProof;
      success = wasProof || seeded || e.rand() * 100 < chance;
      if (e.debProof) e.debProof = false;
      if (seeded) mutate((st) => { st.seededGambleUsed = true; });
      dice = `${SKILLS[choice.skill].name} Lv ${s.skills[choice.skill].lvl} · ${wasProof ? 100 : chance}% · rolled ${success ? "✓" : "✗"}`;
    } else {
      dice = "Safe choice · no roll needed";
    }
    setEventDice(dice);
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
    // C8 reaction: delighted on success, dizzy on a soft fail, sleepy
    // when Greg drifts back off.
    setEventReaction(success ? "delighted" : ev.speaker === "Greg" ? "sleepy" : "dizzy");
    bus.publish({
      type: "event.resolved", success, actor: ev.speaker,
      stamp: ev.id === 14 || ev.id === 18 || ev.id === 20, safe: !!choice.safe,
    });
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
      setEventDice(null);
      setEventReaction(null);
      setCurrentEvent(null);
      engineRef.current?.setEventActor(null);
      uiSystem.dispatch({ type: "eventResolved" });
      if (expRef.current && !session.transition("resolveEvent")) setPhase("mine");
    }, 1900);
  }, [currentEvent, eventResult, mutate, sfx, haptic, clearEventTimeout]);

  const drillTap = useCallback(() => {
    const e = expRef.current;
    const s = gameRef.current;
    if (!e || !s || phaseRef.current !== "mine") return;
    const d = derive(s);
    const now = performance.now();
    const prevCombo = e.combo;
    // v17 tuning patch: banded ramp to a ×5 ceiling (game/combo.ts) —
    // fast early tiers, sustained effort for the top; grace 1.5 s.
    // Overdrive (Resonance Amplifier): ceiling ×25, and past ×5 the
    // effective cap itself grows with combo — tapBonus accrues against
    // the live cap, and the run remembers the PEAK cap for settlement,
    // so bonus banked at high combo survives later decay. Without the
    // node, ceiling/cap are exactly the pre-patch values.
    e.combo = Math.min(d.comboCeiling, e.combo + comboTapGain(e.combo, d.overdrive));
    e.comboDecayAt = now + COMBO_GRACE_MS;
    const surge = Date.now() < e.surgeUntil ? 2 : 1;
    const capNow = effectiveTapCap(d, e.combo);
    const gain = 0.011 * e.combo * surge * Math.max(0.15, 1 - e.tapBonus / Math.max(0.01, capNow));
    e.tapBonus = Math.min(capNow, e.tapBonus + gain);
    if (capNow > e.tapCapPeak) e.tapCapPeak = capNow;
    e.taps += 1;
    // SX-05: every drill tap advances the persisted marker too.
    persistRun(e, "mine");
    // Drill glow/shake now scales across the whole ×1→×5 range
    // (was min(1, combo − 0.4), which saturated at ×1.4). With
    // overdrive the same 0.3–1.0 span stretches over ×1→×25.
    engineRef.current?.setDrill(0.3 + 0.7 * comboFrac(e.combo, d.comboCeiling));
    // §B.5 discipline: drill intensity stays on the direct setDrill
    // channel; the tap itself is published throttled (every 3rd tap,
    // as the old sfx cadence) and the directors cue/spark/haptic it.
    if (e.taps % 3 === 0) bus.publish({ type: "drill.tap", combo: e.combo });
    // FUN item 2: tier-up is a published event — the JuiceDirector
    // rings the ship and floats the tier at the laser. Tiers now run
    // ×1.5 / ×2 / ×3 / ×4 / ×5 (v17 tuning patch), plus ×8 / ×12 /
    // ×16 / ×20 / ×25 while overdrive is owned.
    for (const tier of comboTiers(d.overdrive)) {
      if (prevCombo < tier && e.combo >= tier) bus.publish({ type: "drill.comboTier", tier });
    }
    session.publishExp();
  }, [sfx, floater, haptic]);

  // FUN item 5: a caught glint banks +1% haul on the existing tapBonus
  // accumulator (settlement maths untouched, tap cap still applies).
  const glintTap = useCallback(() => {
    const e = expRef.current;
    const s = gameRef.current;
    if (!e || !s || phaseRef.current !== "flight") return;
    const d = derive(s);
    e.tapBonus = Math.min(d.tapCap, e.tapBonus + 0.01);
    persistRun(e, "flight");
    bus.publish({ type: "glint.caught" });
    session.publishExp();
  }, [sfx, floater, haptic]);

  // ---- main tick: idle accrual + expedition clock + autosave ----
  // §D.1 tick split: the 200 ms interval still drives the expedition
  // clock (event timing, combo decay), but it no longer deep-clones the
  // save or calls setGame/setNowMs. Idle accrual mutates the session's
  // working state in place via mutateTick, which flushes a React
  // snapshot at most ~1×/second (immediately on any interaction);
  // expedition progress publishes only to the ExpeditionChrome leaf.
  useEffect(() => {
    let last = performance.now();
    const iv = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(2, (now - last) / 1000);
      last = now;
      const s = gameRef.current;
      if (!s) return;
      const d = derive(s);
      const chorus = (s.flags.chorusUntil ?? 0) > Date.now() ? 2 : 1;
      const overtime = (s.flags.overtimeUntil ?? 0) > Date.now() ? 2 : 1;
      const idleGain = d.idlePerSec * chorus * overtime * dt;
      if (idleGain > 0 || dt > 0) {
        let firstLumen = false;
        mutateTick((st) => {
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
        // v17 tuning patch: exponential decay on the excess (was a
        // flat −0.8/s) — forgiving at low tiers, top tier bleeds most.
        if (performance.now() > e.comboDecayAt) e.combo = comboDecayed(e.combo, dt);
        const frac = e.elapsed / e.duration;
        if (phaseRef.current === "flight" && frac >= flightEndFrac(e.duration)) {
          if (!session.transition("arriveMine")) setPhase("mine");
          // FUN item 6: rich-vein telegraph at mine start.
          if (e.richVein) toast("Something's glinting…", "#FF4FD8");
          // SX-05: flight → mine transition is persisted.
          persistRun(e, "mine");
        }
        const nextAt = e.eventAt[e.nextEvent];
        if (nextAt !== undefined && frac >= nextAt && e.nextEvent < e.events.length) {
          const ev = e.events[e.nextEvent]!;
          e.nextEvent += 1;
          setCurrentEvent(ev);
          // §B.4 precedence: the event card beats any open sheet — the
          // UISystem closes the sheet (it does not reopen afterwards).
          if (uiSystem.state.kind === "Sheet") setSheet(null);
          uiSystem.dispatch({ type: "gameEvent" });
          setEventReaction(ev.speaker === "Greg" ? "sleepy" : "present");
          if (!session.transition("presentEvent")) setPhase("event");
          // SX-05: entering an event is persisted with its event id, so
          // a reload re-presents exactly this event.
          persistRun(e, "event", ev.id);
          bus.publish({ type: "event.presented", actor: ev.speaker });
          if (ev.speaker === "Greg") engineRef.current?.setEventActor("greg");
          else if (ev.speaker === "Deb") engineRef.current?.setEventActor("deb");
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
          session.publishExp();
        }
      }
      // autosave heartbeat
      if (dirtyRef.current && Date.now() - lastSaveRef.current > 15000) saveNow();
    }, 200);
    return () => window.clearInterval(iv);
  }, [mutate, mutateTick, finishExpedition, saveNow, sfx, toast, session]);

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
    let christenedName = "";
    mutate((st) => {
      for (let i = 0; i < count; i++) {
        const cost = rigCost(def, st.rigs[rigId]);
        const tenthFree = st.perks.engineering?.["15"] === "A" && (st.stats.rigsBought + 1) % 10 === 0;
        if (!tenthFree && st.credits < cost) break;
        if (!tenthFree) st.credits -= cost;
        st.rigs[rigId] += 1;
        st.stats.rigsBought += 1;
        bought++;
        // FUN item 7: every rig is christened from the chapel-cute list.
        if (!st.rigNames) st.rigNames = { mk1: [], mk2: [], mk3: [] };
        const names = st.rigNames[rigId] ?? (st.rigNames[rigId] = []);
        while (names.length < st.rigs[rigId]) {
          names.push(RIG_NAMES[(st.stats.rigsBought + names.length) % RIG_NAMES.length]!);
        }
        christenedName = rigDisplayName(st, rigId, st.rigs[rigId] - 1);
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
      bus.publish({ type: "rig.bought", rigName: `${def.name} +${bought}` });
      // FUN item 7: the christening beat — a candle is lit for the new
      // rig by name; the rig itself appears in the home scene via the
      // engine rig sync.
      if (christeningTimer.current) window.clearTimeout(christeningTimer.current);
      setChristening(christenedName);
      christeningTimer.current = window.setTimeout(() => setChristening(null), 2600);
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
    bus.publish({ type: "claim.chartered" });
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
    bus.publish({ type: "ship.bought" });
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
    bus.publish({ type: "tech.lit" });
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
    bus.publish({ type: "skill.levelUp", skill });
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
      session.publishExp();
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
    // C9: the prestige ceremony is a skippable Sequence of bus events
    // (the directors turn prestige.done into the preset burst, trauma
    // shake and the prestige cue) — tap anywhere to fast-forward it.
    ceremonyRef.current?.dispose();
    const ceremony = new Sequence("prestige", [
      { at: 0, run: () => bus.publish({ type: "prestige.done" }) },
      { at: 650, run: () => floaterAnchored(`+${gained} Charter Shards ◆`, "#B18CFF", "ship") },
    ]);
    ceremonyRef.current = ceremony;
    ceremony.play();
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
    uiSystem.dispatch({ type: "reportClosed" });
    bus.publish({ type: "offline.collected" });
    if (offlineReport.credits > 0) {
      bus.publish({ type: "credits.gained", amount: offlineReport.credits, big: true, at: "hud" });
    }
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
    else if (phaseRef.current === "report") { setReport(null); setPhase("idle"); uiSystem.dispatch({ type: "reportClosed" }); }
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
      <main className="flex min-h-full flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center">
        <p className="font-display text-2xl">The candles guttered…</p>
        <p className="text-sm text-[var(--dim)]">Your save couldn't be reached. Nothing is lost — try again.</p>
        <button type="button" className="arch-btn candle-glow bg-[var(--accent)] px-6 py-3 font-semibold text-[var(--on-accent)]"
          onClick={() => loadQuery.refetch()}>Relight and retry</button>
      </main>
    );
  }
  if (saveDamaged && !game) {
    return (
      <main className="flex min-h-full flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center">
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
      <main className="flex min-h-full flex-col items-center justify-center gap-3 bg-[var(--bg)]" aria-busy="true">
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
  const expFrac = expRef.current ? Math.min(1, expRef.current.elapsed / expRef.current.duration) : 0;
  const coach = coachText(game, phase, sheet);
  const nextGoal = nextGoalText(game, derived, perksPending);
  const textScale = game.settings.textScale / 100;
  // P0-3 home loadout: only systems the player has actually unlocked/owned.
  const unlockedPowerUps = POWERUPS.filter((p) => powerUpUnlocked(game, p.id));
  const nextPowerUpTeaser = POWERUPS.find((p) => !powerUpUnlocked(game, p.id)) ?? null;
  const hasConsumable = Object.values(game.consumables).some((n) => (n ?? 0) > 0) || game.stats.consumablesUsed > 0;
  const showLoadout = phase === "idle" && (unlockedPowerUps.length > 0 || hasConsumable);

  return (
    <div ref={rootRef}
      className={`relative mx-auto flex h-full w-full max-w-[520px] flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)] ${game.settings.reducedMotion ? "reduced-motion" : ""}`}
      style={{ fontSize: `${16 * textScale}px` }}
      onPointerDown={() => { setInputKind("touch"); unlockAudio(); ceremonyRef.current?.skip(); }}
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
            <AnimatedCounter value={game.credits} format={fmtCredits} popThreshold={250} />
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
        <ToastsView toasts={toasts} />
        {/* floaters: the pooled FloaterLayer (C3) */}
        <FloaterLayer ref={floaterLayerRef} reducedMotion={game.settings.reducedMotion} />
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
        {/* expedition progress — memoised leaf; per-tick progress
            re-renders only this component (§D.1) */}
        <ExpeditionChrome session={session} phase={phase} game={game} derived={derived} onGlintTap={glintTap} />
        {/* FUN item 7: christening beat overlay */}
        {christening && (
          <div className="pointer-events-none absolute left-1/2 top-16 z-40 -translate-x-1/2 text-center" role="status">
            <p className="candle-flicker text-3xl" aria-hidden>✧</p>
            <p className="arch-btn brass-frame mt-1 bg-[rgba(23,18,51,0.94)] px-4 py-2 text-sm">
              A candle is lit for <strong className="text-[var(--accent)]">{christening}</strong>
            </p>
          </div>
        )}
        {/* FUN item 10: the Daily Candle — one small quiet element.
            Lit when an expedition launched today (Sydney); the streak
            count rides along; a vigil candle glows rose after 7 days. */}
        {phase === "idle" && !showContract && (
          <p data-testid="daily-candle"
            className={`pointer-events-none absolute bottom-3 right-3 z-30 text-center ${game.dailyCandle.lastLitDate === sydneyDateString() ? "" : "opacity-45"}`}
            title={game.dailyCandle.lastLitDate === sydneyDateString()
              ? `Daily Candle lit — ${game.dailyCandle.streak}-day streak`
              : "Daily Candle — launch an expedition to light it"}>
            <span className={`block text-xl leading-none ${game.dailyCandle.lastLitDate === sydneyDateString() ? "candle-flicker" : ""}`}
              style={game.dailyCandle.vigil ? { color: "#FF8FB3" } : { color: "#FFB347" }} aria-hidden>✧</span>
            <span className="tnum block text-[10px] text-[var(--dim)]">
              {game.dailyCandle.vigil ? "vigil" : "candle"}{game.dailyCandle.streak > 1 ? ` · ${game.dailyCandle.streak}d` : ""}
            </span>
          </p>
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
              <GameyButton kind="primary" onClick={dismissContract}
                className="arch-btn candle-glow focus-ring pulse-cta mt-4 w-full shrink-0 bg-[var(--accent)] px-4 py-4 text-lg font-bold text-[var(--on-accent)]">
                Start earning
              </GameyButton>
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
              <p className="font-display tnum mt-3 text-4xl font-bold text-[var(--accent)]">
                <AnimatedCounter value={offlineReport.credits} format={(n) => `+${fmtCredits(n)}`} fromZero popThreshold={1e9} />
              </p>
              {offlineReport.log.length > 0 && (
                <ul className="mx-auto mt-3 max-w-[420px] space-y-1 text-left text-sm text-[var(--dim)]" data-testid="offline-log">
                  {offlineReport.log.map((l, i) => <li key={i}>· {l}</li>)}
                </ul>
              )}
              <GameyButton kind="primary" onClick={collectOffline}
                className="arch-btn candle-glow focus-ring mt-4 w-full bg-[var(--accent)] px-4 py-4 text-lg font-bold text-[var(--on-accent)]">
                Collect {fmtCredits(offlineReport.credits)}
              </GameyButton>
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
            dice={eventDice}
            panelClassName="panel-card"
            reaction={eventReaction}
            checkBonusTemp={expRef.current?.checkBonusTemp ?? 0}
            debProof={expRef.current?.debProof ?? false}
            onChoose={chooseEvent}
          />
        )}

        {/* haul report */}
        {phase === "report" && report && (
          <div className="absolute inset-0 z-40 flex items-end bg-black/40" role="dialog" aria-modal="true" aria-label="Haul report">
            <div className="arch-sheet sheet-in brass-frame relative max-h-[86%] w-full overflow-y-auto bg-[var(--surface)] px-5 pb-6 pt-7">
              <span className="report-stamp absolute right-5 top-6 text-[11px]" aria-hidden>APPROVED</span>
              <p className="text-center font-display text-sm text-[var(--brass-hi)]">{report.claimName} · haul auto-sold</p>
              <h2 className="text-center font-display text-2xl font-bold">
                {report.richVein ? "Rich vein! " : ""}Haul complete
              </h2>
              <p className="font-display tnum mt-2 text-center text-4xl font-bold text-[var(--accent)]">
                <AnimatedCounter value={report.credits} format={(n) => `+${fmtCredits(n)}`} fromZero popThreshold={1e9} />
              </p>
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
                <GameyButton kind="primary" onClick={() => { setReport(null); setPhase("idle"); uiSystem.dispatch({ type: "reportClosed" }); }}
                  className="arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-4 text-lg font-bold text-[var(--on-accent)]">
                  Collect
                </GameyButton>
                {game.rigs.mk1 === 0 && (
                  <GameyButton kind="buy" data-testid="report-buy-rig"
                    onClick={() => {
                      // FUN item 7: affordable → buy directly from the
                      // report; not affordable → the sheet, as before.
                      if (game.credits >= 300) buyRig("mk1");
                      else { setReport(null); setPhase("idle"); uiSystem.dispatch({ type: "reportClosed" }); applySheet("rigs"); }
                    }}
                    className="arch-btn brass-frame focus-ring flex-1 bg-[var(--surface2)] px-4 py-4 text-base font-semibold">
                    Buy first rig — ₡300
                  </GameyButton>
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
                <GameyButton key={c.id} kind="tab"
                  aria-pressed={selected}
                  aria-label={unlocked ? `Claim ${c.name}` : `Charter ${c.name} for ${fmtCredits(c.cost)} and Mining ${c.miningGate}${c.prestigeGate ? ", after first prestige" : ""}`}
                  onClick={() => { if (unlocked) { mutate((st) => { st.selectedClaim = c.id; }); } else { buyClaim(c.id); } }}
                  className={`arch-btn focus-ring shrink-0 px-3 py-2 text-sm ${selected ? "candle-glow bg-[var(--accent)] font-bold text-[var(--on-accent)]" : unlocked ? "brass-frame bg-[var(--surface)]" : "bg-[var(--surface)] text-[var(--dim)] opacity-60"}`}>
                  {unlocked ? c.name : `${c.name}`}
                  {!unlocked && <span className="block text-[11px]">Charter {fmtCredits(c.cost)} · Mining {c.miningGate}{c.prestigeGate ? " · prestige" : ""}</span>}
                </GameyButton>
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
              <GameyButton key={id} kind="ghost" disabled={cooling}
                aria-label={`${def.name}: ${def.blurb}${cooling ? ` Ready in ${fmtDuration((readyAt - nowMs) / 1000)}` : ""}`}
                onClick={() => firePowerUp(id)}
                className={`arch-btn brass-frame focus-ring flex w-14 shrink-0 flex-col items-center justify-center py-1.5 ${cooling ? "bg-[var(--surface)] opacity-50" : "bg-[var(--surface2)]"}`}>
                <span className="text-lg leading-none" aria-hidden>{def.icon}</span>
                <span className="tnum mt-0.5 text-[10px] leading-none text-[var(--dim)]">
                  {cooling ? fmtDuration((readyAt - nowMs) / 1000) : def.name.split(" ")[0]}
                </span>
              </GameyButton>
            );
          })}
          {phase === "idle" && (
            <GameyButton kind="primary" onClick={() => launchExpedition()}
              className={`arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-3.5 text-[17px] font-bold text-[var(--on-accent)] ${game.tutorialStep === 0 ? "pulse-cta" : ""} ${launchSpool ? "spooling" : ""}`}>
              Launch Expedition — {claim.name} · ~{expeditionDuration(game, derived)}s
            </GameyButton>
          )}
          {phase === "flight" && (
            <div className="arch-btn brass-frame flex flex-1 items-center justify-center bg-[var(--surface)] px-4 py-3.5 text-base text-[var(--dim)]" role="status">
              Pebble is on her way…
            </div>
          )}
          {phase === "mine" && (
            <>
              <DrillButton session={session} onDrill={drillTap} ceiling={derived.comboCeiling} />
              <GameyButton kind="ghost" aria-label="Abort expedition, keep half the haul"
                onClick={() => finishExpedition(true)}
                className="arch-btn brass-frame focus-ring shrink-0 bg-[var(--surface)] px-3 py-3.5 text-sm text-[var(--dim)]">
                Abort<br /><span className="text-[11px]">keep 50%</span>
              </GameyButton>
            </>
          )}
          {phase === "event" && (
            <div className="arch-btn brass-frame flex flex-1 items-center justify-center bg-[var(--surface)] px-4 py-3.5 text-base text-[var(--accent)]" role="status">
              Choose kindly — the clock is paused
            </div>
          )}
          {phase === "report" && (
            <GameyButton kind="primary" onClick={() => { setReport(null); setPhase("idle"); uiSystem.dispatch({ type: "reportClosed" }); }}
              className="arch-btn candle-glow focus-ring flex-1 bg-[var(--accent)] px-4 py-3.5 text-[17px] font-bold text-[var(--on-accent)]">
              Back to the chapel
            </GameyButton>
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
          <GameyButton key={id} kind="tab" flash={false} aria-pressed={sheet === id}
            // SX-08 (c): the Prestige entry is disabled mid-expedition —
            // defence in depth behind the doPrestigeNow teardown.
            disabled={id === "prestige" && phase !== "idle"}
            aria-label={id === "prestige" && phase !== "idle" ? "Prestige (available between expeditions)" : undefined}
            onClick={() => { if (id === "prestige" && phaseRef.current !== "idle") return; applySheet(sheet === id ? null : id); sfx("sheet"); }}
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
          </GameyButton>
        ))}
      </nav>

      {/* Sheets */}
      {sheet && (
        <div className="fixed inset-0 z-50 mx-auto flex w-full max-w-[520px] items-end bg-black/50" role="dialog" aria-modal="true"
          aria-label={`${sheet} panel`} onClick={() => applySheet(null)}>
          <div className="arch-sheet sheet-in brass-frame max-h-[84dvh] w-full overflow-y-auto bg-[var(--surface)] px-4 pb-8 pt-6"
            onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold capitalize">
                {sheet === "rigs" ? "Chapel Rigs & Ships" : sheet === "skills" ? "Skills" : sheet === "tech" ? "Rose-Window Tech" : sheet === "prestige" ? "Charter Prestige" : sheet === "help" ? "How to play" : "Settings"}
              </h2>
              <GameyButton kind="ghost" aria-label="Close panel" onClick={() => applySheet(null)}
                className="arch-btn brass-frame focus-ring flex h-11 w-11 items-center justify-center bg-[var(--surface2)] text-lg">✕</GameyButton>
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
              <HelpSheet onSettings={() => { applySheet("settings"); sfx("sheet"); }}
                onVignette={(v) => { applySheet(null); setVignette(v); setVignetteLine(0); }} />
            )}
            {sheet === "settings" && (
              <SettingsSheet game={game} engineMode={engineMode} padName={padName}
                mutate={mutate} saveNow={saveNow} toast={toast} sfx={sfx}
                onHelp={() => applySheet("help")}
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
  if (game.tutorialStep === 1 && phase === "flight") return "Tap the glints — Pebble's scoop is open.";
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
  // (a0) FUN item 4: until the player owns ≥1 rig, the first rig outranks
  // the next claim — the coach says "buy your first rig" here too, so the
  // two voices never disagree at the graduation moment.
  if (derived.totalRigs === 0) {
    const firstCost = rigCost(RIGS[0]!, 0);
    return game.credits >= firstCost
      ? "Next: buy your first rig — you can afford it."
      : `Next: your first rig (${fmtCredits(firstCost)}) — ${fmtCredits(firstCost - game.credits)} to go.`;
  }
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
