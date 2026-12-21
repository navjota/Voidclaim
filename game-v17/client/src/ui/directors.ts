// AudioDirector + JuiceDirector (UI-GAMEY-SPEC §B.5): the two bus
// subscribers that turn published game events into sound and juice.
// The mapping tables are the registries (§B.7): a new cue/effect is a
// row here + (for effects) a row in game/presets.ts. Publishers never
// change. Flags gate the directors, not the call sites (§B.6): the
// JuiceDirector resolves the gamey mode per event and degrades
// calm/off silently; reduced-motion collapses shake/ring in the
// engine itself.
import { bus, type GameBusEvent } from "../game/bus";
import { resolveGameyMode, type GameyMode } from "../game/flags";
import type { PresetId } from "../game/presets";
import type { AudioApi, SfxId } from "../game/audio";
import type { EngineApi } from "../game/engine";
import { fmtCredits, type GameSettings } from "../game/data";

export interface DirectorDeps {
  getAudio: () => AudioApi | null;
  getEngine: () => EngineApi | null;
  /** Spawn a DOM floater; anchor is resolved to screen % by the host. */
  floater: (text: string, color: string, anchor?: string) => void;
  haptic: (ms: number) => void;
  getSettings: () => GameSettings | null;
}

// ---- Cue registry: bus event -> existing AudioApi cue(s) ----
type CueRow = { cue: SfxId; opts?: { combo?: number; pan?: number } }[];
function audioCuesFor(evt: GameBusEvent): CueRow {
  switch (evt.type) {
    case "ui.press": return evt.kind === "drill" ? [] : [{ cue: "uiTap" }];
    case "drill.tap": return [{ cue: "drill", opts: { combo: evt.combo } }];
    case "glint.caught": return [{ cue: "ore" }];
    case "expedition.launched": return [{ cue: "launch" }];
    case "expedition.haul": return evt.richVein ? [{ cue: "bell" }, { cue: "haul" }] : [{ cue: "haul" }];
    case "event.presented": {
      const rows: CueRow = [{ cue: "eventCard" }];
      if (evt.actor === "Greg") rows.push({ cue: "gregSnore", opts: { pan: 0.4 } });
      if (evt.actor === "Deb") rows.push({ cue: "teacup", opts: { pan: 0.4 } });
      return rows;
    }
    case "event.resolved": {
      if (evt.safe) return [{ cue: "safe" }];
      const rows: CueRow = [{ cue: evt.success ? "success" : "failSoft" }];
      if (evt.actor === "Greg") rows.push({ cue: evt.success ? "gregSong" : "gregSnore", opts: { pan: 0.4 } });
      if (evt.actor === "Deb") rows.push({ cue: "teacup", opts: { pan: 0.4 } });
      if (evt.stamp) rows.push({ cue: "stamp" });
      return rows;
    }
    case "rig.bought": return [{ cue: "buy" }, { cue: "bell" }, { cue: "candle" }];
    case "ship.bought": return [{ cue: "buy" }, { cue: "launch" }];
    case "claim.chartered": return [{ cue: "claim" }];
    case "tech.lit": return [{ cue: "candle" }, { cue: "bell" }];
    case "skill.levelUp": return [{ cue: "levelUp" }];
    case "prestige.done": return [{ cue: "prestige" }];
    case "offline.collected": return [{ cue: "welcomeBack" }];
    case "credits.gained": return [];
    default: return [];
  }
}

export class AudioDirector {
  private unsub: () => void;
  constructor(private deps: DirectorDeps) {
    this.unsub = bus.subscribe((evt) => {
      const audio = this.deps.getAudio();
      if (!audio) return;
      for (const row of audioCuesFor(evt)) audio.play(row.cue, row.opts);
    });
  }
  dispose(): void { this.unsub(); }
}

// ---- Juice registry: bus event -> preset + floater + haptic ----
interface JuiceRow {
  preset?: PresetId;
  floater?: { text: string; color: string; anchor: string };
  haptic?: number;
  shake?: number;
}
function juiceFor(evt: GameBusEvent): JuiceRow | null {
  switch (evt.type) {
    case "credits.gained":
      return evt.big ? { floater: { text: "", color: "#FFB347", anchor: evt.at ?? "ship" } } : null;
    case "rig.bought":
      return { preset: "rigBought", floater: { text: evt.rigName, color: "#FFD98A", anchor: "ship" }, haptic: 14 };
    case "claim.chartered":
      return { preset: "claimBurst", haptic: 12 };
    case "tech.lit":
      return { preset: "techLit", haptic: 10 };
    case "drill.tap":
      return { preset: "drillSpark", haptic: 6 };
    case "drill.comboTier":
      return { preset: "comboRing", floater: { text: `Combo ×${evt.tier.toFixed(1)}!`, color: "#FFD98A", anchor: "laserImpact" }, haptic: 10 };
    case "glint.caught":
      return { preset: "glint", floater: { text: "+1% glint", color: "#FFD98A", anchor: "ship" } };
    case "expedition.launched":
      return { preset: "glint", haptic: 18 };
    case "expedition.haul":
      return { preset: evt.richVein ? "haulBurstRich" : "haulBurst", haptic: 16 };
    case "event.resolved":
      // C4 vocabulary: soft fail = cold violet burst, never a shake.
      return evt.success ? { preset: "eventGood", haptic: 14 } : { preset: "eventBad", haptic: 8 };
    case "skill.levelUp":
      return { preset: "levelUp" };
    case "prestige.done":
      return { preset: "prestige" };
    default:
      return null;
  }
}

export class JuiceDirector {
  private unsub: () => void;
  constructor(private deps: DirectorDeps) {
    this.unsub = bus.subscribe((evt) => {
      const row = juiceFor(evt);
      if (!row) return;
      const settings = this.deps.getSettings();
      const mode: GameyMode = resolveGameyMode(settings);
      if (mode === "off") return;
      const engine = this.deps.getEngine();
      if (row.preset && engine) {
        engine.spawnPreset(row.preset, { countScale: mode === "calm" ? 0.5 : 1 });
      }
      if (row.shake && engine && mode === "full") engine.shake(row.shake);
      if (row.floater) {
        const text = evt.type === "credits.gained" ? `+${fmtCredits(evt.amount)}` : row.floater.text;
        if (text) this.deps.floater(text, row.floater.color, row.floater.anchor);
      }
      if (row.haptic && settings?.haptics) this.deps.haptic(row.haptic);
    });
  }
  dispose(): void { this.unsub(); }
}
