// UISystem — the UI screen-flow state machine (UI-GAMEY-SPEC §B.4).
// Presentation only: it decides what is on screen and what may
// interrupt what, and MIRRORS game phase — it never drives game logic.
// App routes sheet open/close, event presentation/resolution and
// report presentation through dispatch(); React state remains the
// projection the machine's subscribers render from.
//
// Landed scope (Phase 3): the full state set, with the transition
// table's interrupt/precedence rules enforced for Sheet / EventCard /
// Report — the paths that can actually collide. Contract/Vignette keep
// their existing App-level rendering order (documented deferral in
// BUILD-LOG-V17 Phase 3): they are boot/queue overlays whose precedence
// is already total (contract gates boot; vignette renders above
// offline report), and folding them in would have meant re-plumbing
// the boot path for no behavioural gain.
export type UiState =
  | { kind: "Boot" }
  | { kind: "Home" }
  | { kind: "Sheet"; id: string }
  | { kind: "ExpeditionChrome" }
  | { kind: "EventCard" }
  | { kind: "Report"; reportKind: "haul" | "offline" };

export type UiAction =
  | { type: "saveLoaded"; fresh: boolean }
  | { type: "openSheet"; id: string }
  | { type: "closeSheet" }
  | { type: "launch" }
  | { type: "gameEvent" }
  | { type: "eventResolved" }
  | { type: "expeditionEnd" }
  | { type: "offlineReturn" }
  | { type: "reportClosed" }
  | { type: "pop" }; // Esc / scrim / gamepad-B: pop one level

type Transition = (s: UiState, a: UiAction & { duringExpedition?: boolean }) => UiState | null; // null = illegal (logged no-op)

// The transition table (§B.4 extract, as data). Interrupt rules:
// - EventCard beats Sheet: the sheet is CLOSED (not suspended) and does
//   not reopen after the event resolves.
// - Report beats Sheet and ExpeditionChrome alike.
// - Sheets replace, never stack.
const TABLE: Record<string, Partial<Record<UiAction["type"], Transition>>> = {
  Boot: {
    saveLoaded: (s) => (s.kind === "Boot" ? { kind: "Home" } : null),
  },
  Home: {
    openSheet: (_s, a) => ({ kind: "Sheet", id: (a as { id: string }).id }),
    launch: () => ({ kind: "ExpeditionChrome" }),
    offlineReturn: () => ({ kind: "Report", reportKind: "offline" }),
  },
  Sheet: {
    openSheet: (_s, a) => ({ kind: "Sheet", id: (a as { id: string }).id }),
    closeSheet: () => ({ kind: "Home" }),
    pop: () => ({ kind: "Home" }),
    gameEvent: () => ({ kind: "EventCard" }), // interrupt: sheet closed
    expeditionEnd: () => ({ kind: "Report", reportKind: "haul" }),
    offlineReturn: () => ({ kind: "Report", reportKind: "offline" }),
    launch: () => ({ kind: "ExpeditionChrome" }),
  },
  ExpeditionChrome: {
    openSheet: (_s, a) => ({ kind: "Sheet", id: (a as { id: string }).id }),
    gameEvent: () => ({ kind: "EventCard" }),
    expeditionEnd: () => ({ kind: "Report", reportKind: "haul" }),
  },
  EventCard: {
    eventResolved: () => ({ kind: "ExpeditionChrome" }),
    expeditionEnd: () => ({ kind: "Report", reportKind: "haul" }),
    // note: no openSheet / pop — an event card cannot be interrupted
    // by a sheet and cannot trap the player behind Esc either; the
    // only exits are resolving the choice or finishing the run.
  },
  Report: {
    reportClosed: (_s, a) => ((a as { duringExpedition?: boolean }).duringExpedition
      ? { kind: "ExpeditionChrome" } : { kind: "Home" }),
    pop: () => ({ kind: "Home" }),
    openSheet: (_s, a) => ({ kind: "Sheet", id: (a as { id: string }).id }),
    launch: () => ({ kind: "ExpeditionChrome" }),
  },
};

export class UISystem {
  state: UiState = { kind: "Boot" };
  private listeners = new Set<(s: UiState) => void>();

  subscribe(fn: (s: UiState) => void): () => void {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  /** Returns true when the transition was legal and applied. */
  dispatch(action: UiAction & { duringExpedition?: boolean }): boolean {
    const row = TABLE[this.state.kind];
    const t = row?.[action.type] as ((s: UiState, a: UiAction) => UiState | null) | undefined;
    const next = t ? t(this.state, action) : null;
    if (!next) {
      console.debug(`[UISystem] illegal transition "${action.type}" from "${this.state.kind}" — ignored`);
      return false;
    }
    this.state = next;
    for (const fn of this.listeners) fn(next);
    return true;
  }

  /** True when a sheet is the current top state with this id (or any). */
  sheetOpen(id?: string): boolean {
    return this.state.kind === "Sheet" && (id === undefined || this.state.id === id);
  }
}
