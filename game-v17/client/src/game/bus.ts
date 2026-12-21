// Game event bus (UI-GAMEY-SPEC §B.5). Publishers (game logic,
// Interactables) import only `bus.publish`; AudioDirector and
// JuiceDirector subscribe independently — neither knows the other
// exists, and removing all juice is unsubscribing one director.
// Discipline: synchronous, typed, allocation-light; events are small
// literals published at human action rates, never per frame.
export type AnchorId = "ship" | "laserImpact" | "hud" | `rig:${number}`;

export type GameBusEvent =
  | { type: "credits.gained"; amount: number; at?: AnchorId; big: boolean }
  | { type: "rig.bought"; rigName: string }
  | { type: "ship.bought" }
  | { type: "claim.chartered" }
  | { type: "tech.lit" }
  | { type: "drill.tap"; combo: number }
  | { type: "drill.comboTier"; tier: number }
  | { type: "drill.comboLost" }
  | { type: "glint.caught" }
  | { type: "expedition.launched" }
  | { type: "expedition.haul"; credits: number; richVein: boolean }
  | { type: "event.presented"; actor: string | null }
  | { type: "event.resolved"; success: boolean; actor: string | null; stamp?: boolean; safe?: boolean }
  | { type: "skill.levelUp"; skill: string }
  | { type: "prestige.done" }
  | { type: "offline.collected" }
  | { type: "ui.press"; kind: "primary" | "buy" | "tab" | "drill" | "ghost" };

type Handler = (evt: GameBusEvent) => void;

class GameBus {
  private handlers = new Set<Handler>();
  subscribe(fn: Handler): () => void {
    this.handlers.add(fn);
    return () => { this.handlers.delete(fn); };
  }
  publish(evt: GameBusEvent): void {
    for (const fn of this.handlers) {
      try { fn(evt); } catch { /* a broken subscriber never breaks the game */ }
    }
  }
}

export const bus = new GameBus();
