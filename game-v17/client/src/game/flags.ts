// Feature flags (UI-GAMEY-SPEC §B.6). Build flags are compile-time
// constants; the per-save control is settings.gameyJuice. Flags gate
// systems and directors, never individual call sites — publishers
// publish regardless.
export const BUILD_FLAGS = {
  GAMEY_BUTTONS: true,
  ANIMATED_COUNTERS: true,
  ECS_EFFECTS: true,
  UI_STATE_MACHINE: true,
  SOUND_REACTIVE: true,
} as const;

export type GameyMode = "full" | "calm" | "off";

/** URL override (?gamey=off|calm|full) > per-save setting > reduced-motion default. */
export function resolveGameyMode(settings?: { gameyJuice?: string; reducedMotion?: boolean } | null): GameyMode {
  try {
    const q = new URLSearchParams(window.location.search).get("gamey");
    if (q === "off" || q === "calm" || q === "full") return q;
  } catch { /* non-browser context */ }
  if (settings?.gameyJuice === "off" || settings?.gameyJuice === "calm" || settings?.gameyJuice === "full") {
    return settings.gameyJuice;
  }
  return settings?.reducedMotion ? "calm" : "full";
}
