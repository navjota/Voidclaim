// Effect-preset registry (UI-GAMEY-SPEC §B.7). Pure data rows: a new
// effect is one row here + one bus mapping in ui/directors.ts — never a
// new class, never a call-site edit. The engine's ECS effect layer
// stamps these rows into its pooled particle slots; the 2D fallback
// reads the same rows through the same EngineApi verb.
export type PresetId =
  | "haulBurst" | "haulBurstRich" | "eventGood" | "eventBad"
  | "rigBought" | "techLit" | "prestige" | "claimBurst"
  | "drillSpark" | "comboRing" | "glint" | "levelUp";

export interface EffectPreset {
  color: string;
  count: number; // particles per spawn (pool-capped engine-side)
  speed: number;
  life: number; // seconds
  anchor: "ship" | "hero" | "laser";
  trauma?: number; // C4 trauma added on spawn (0..1)
  ring?: boolean; // also pulse the reused tracery ring mesh (ship anchor)
}

export const EFFECT_PRESETS: Record<PresetId, EffectPreset> = {
  // The six §B.7 rows (values from the spec / today's call sites):
  haulBurst:     { color: "#FFB347", count: 44, speed: 4.2, life: 1.5, anchor: "ship" },
  haulBurstRich: { color: "#FF4FD8", count: 70, speed: 4.6, life: 1.6, anchor: "ship", trauma: 0.35 },
  eventGood:     { color: "#FFD98A", count: 36, speed: 4.0, life: 1.4, anchor: "ship" },
  eventBad:      { color: "#8E86B8", count: 14, speed: 2.6, life: 1.2, anchor: "ship" },
  rigBought:     { color: "#FFB347", count: 40, speed: 4.2, life: 1.5, anchor: "ship" },
  techLit:       { color: "#6FE7E0", count: 56, speed: 4.4, life: 1.5, anchor: "ship" },
  prestige:      { color: "#B18CFF", count: 90, speed: 5.0, life: 1.8, anchor: "ship", trauma: 0.5 },
  // C3/C6 additions in the same shape:
  claimBurst:    { color: "#6FE7E0", count: 56, speed: 4.4, life: 1.5, anchor: "ship" },
  drillSpark:    { color: "#FFD98A", count: 6, speed: 2.6, life: 0.7, anchor: "laser" },
  comboRing:     { color: "#FFB347", count: 10, speed: 3.0, life: 0.9, anchor: "ship", ring: true },
  glint:         { color: "#FFD98A", count: 8, speed: 2.4, life: 0.8, anchor: "ship" },
  levelUp:       { color: "#FF8FB3", count: 30, speed: 3.8, life: 1.4, anchor: "ship" },
};
