// GameSession — the encapsulated owner of live (non-persisted) game
// session state (CANNIBALISE-PLAN target architecture, UI-GAMEY-SPEC
// §D.1 tick split).
//
// Owns:
//  - the working GameState (mutations apply IN PLACE on it — no deep
//    clone per tick; a shallow snapshot for React is produced only at
//    flush time),
//  - the expedition phase machine as an explicit transition table
//    (illegal transitions are logged no-ops),
//  - the live Expedition object and its publish slice: expedition
//    progress is pushed to subscribers (a memoised chrome leaf) without
//    re-rendering the App shell,
//  - the flush cadence: interaction-driven mutations flush to React
//    immediately; tick-driven mutations flush at most ~1×/second.
//
// React state is a projection of this session, never the source of
// truth for game logic.
import type { GameState, SkillId } from "./data";
import type { GameEvent } from "./content";

export type Phase = "idle" | "flight" | "mine" | "event" | "report";

export interface Expedition {
  claimId: number;
  seed: number;
  duration: number;
  elapsed: number;
  events: GameEvent[];
  eventAt: number[]; // fractions of duration
  nextEvent: number;
  tapBonus: number;
  tapCapPeak: number; // overdrive: highest effective tap cap reached this run (settlement clamp)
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

// ---- Expedition phase machine: explicit transition table ----
// Named transitions; anything not listed for the current state is an
// illegal transition (logged no-op). The save-resume path re-enters via
// setPhase() directly — a first-class re-entry at the marked state, not
// a transition.
export type ExpeditionTransition =
  | "launch" | "arriveMine" | "presentEvent" | "resolveEvent"
  | "finish" | "closeReport" | "reset";

export const EXPEDITION_TRANSITIONS: Record<Phase, Partial<Record<ExpeditionTransition, Phase>>> = {
  idle: { launch: "flight", closeReport: "idle", reset: "idle" },
  flight: { arriveMine: "mine", presentEvent: "event", finish: "report", reset: "idle" },
  mine: { presentEvent: "event", finish: "report", reset: "idle" },
  event: { resolveEvent: "mine", finish: "report", reset: "idle" },
  report: { closeReport: "idle", launch: "flight", reset: "idle" },
};

/** The slice of expedition state the chrome leaf renders. */
export interface ExpSlice {
  elapsed: number;
  duration: number;
  tapBonus: number;
  tapCapPeak: number;
  haulMod: number;
  poolBonus: number;
  richVein: boolean;
  combo: number;
  taps: number;
  seed: number;
}

interface SessionBindings {
  onSnapshot: (snapshot: GameState) => void;
  onPhase: (phase: Phase) => void;
  onDirty: () => void;
}

const FLUSH_INTERVAL_MS = 1000;

export class GameSession {
  // Ref-shaped holders so existing ref-style call sites keep working
  // while the session is the single owner.
  readonly gameRef: { current: GameState | null } = { current: null };
  readonly expRef: { current: Expedition | null } = { current: null };
  readonly phaseRef: { current: Phase } = { current: "idle" };

  private bindings: SessionBindings | null = null;
  private lastFlushAt = 0;
  private flushTimer: number | null = null;
  private expSlice: ExpSlice | null = null;
  private expListeners = new Set<() => void>();

  bind(bindings: SessionBindings) {
    this.bindings = bindings;
  }

  get game(): GameState | null {
    return this.gameRef.current;
  }

  get phase(): Phase {
    return this.phaseRef.current;
  }

  /** Direct phase set (resume re-entry, resets, UI-driven closes). */
  setPhase(next: Phase) {
    this.phaseRef.current = next;
    this.bindings?.onPhase(next);
  }

  /** Named machine transition. Illegal transitions are logged no-ops. */
  transition(name: ExpeditionTransition): boolean {
    const next = EXPEDITION_TRANSITIONS[this.phaseRef.current][name];
    if (!next) {
      console.debug(`[GameSession] illegal transition "${name}" from "${this.phaseRef.current}" — ignored`);
      return false;
    }
    this.setPhase(next);
    return true;
  }

  /**
   * Apply a mutation to the working state in place (no deep clone).
   * "immediate" flushes a React snapshot now (player interaction);
   * "deferred" flushes at most once per FLUSH_INTERVAL_MS (tick).
   */
  mutate(fn: (s: GameState) => void, opts?: { flush?: "immediate" | "deferred" }) {
    const s = this.gameRef.current;
    if (!s) return;
    fn(s);
    this.bindings?.onDirty();
    if ((opts?.flush ?? "immediate") === "immediate") this.flushSnapshot();
    else this.requestDeferredFlush();
  }

  /** Produce the React snapshot of the working state, right now. */
  flushSnapshot() {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const s = this.gameRef.current;
    if (!s) return;
    this.lastFlushAt = Date.now();
    this.bindings?.onSnapshot({ ...s });
  }

  private requestDeferredFlush() {
    const wait = FLUSH_INTERVAL_MS - (Date.now() - this.lastFlushAt);
    if (wait <= 0) {
      this.flushSnapshot();
      return;
    }
    if (this.flushTimer === null) {
      this.flushTimer = window.setTimeout(() => {
        this.flushTimer = null;
        this.flushSnapshot();
      }, wait);
    }
  }

  // ---- Expedition lifecycle ----

  setExpedition(e: Expedition | null) {
    this.expRef.current = e;
    this.publishExp();
  }

  /** Push the current expedition slice to chrome subscribers only. */
  publishExp() {
    const e = this.expRef.current;
    this.expSlice = e
      ? {
          elapsed: e.elapsed, duration: e.duration, tapBonus: e.tapBonus, tapCapPeak: e.tapCapPeak,
          haulMod: e.haulMod, poolBonus: e.poolBonus, richVein: e.richVein,
          combo: e.combo, taps: e.taps, seed: e.seed,
        }
      : null;
    for (const fn of this.expListeners) fn();
  }

  subscribeExp = (fn: () => void): (() => void) => {
    this.expListeners.add(fn);
    return () => {
      this.expListeners.delete(fn);
    };
  };

  getExpSlice = (): ExpSlice | null => this.expSlice;

  dispose() {
    if (this.flushTimer !== null) {
      window.clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.expListeners.clear();
  }
}
