// DrillButton — the memoised DRILL leaf (FUN-REVIEW item 2).
// Subscribes to the GameSession expedition slice exactly like
// ExpeditionChrome, so combo display updates re-render ONLY this button,
// never the App shell (§D.1 tick discipline). Presentation only: the
// combo maths lives in App.drillTap / the tick decay, tuned by
// game/combo.ts (v17 tuning patch: ×5 ceiling, banded ramp).
import { memo, useSyncExternalStore } from "react";
import type { GameSession } from "../game/session";
import { COMBO_MAX, COMBO_MAX_OVERDRIVE, COMBO_TIERS, COMBO_TIERS_OVERDRIVE, comboFrac, comboTierColor } from "../game/combo";

// Ring tick fractions for the interior tier boundaries (×1.5/×2/×3/×4);
// ×5 is the full ring. Static module data — no per-render allocation.
// Overdrive (ceiling ×25) gets its own static set: the base tiers plus
// ×8/×12/×16/×20, mapped onto the ×1→×25 span.
const TIER_TICKS: readonly number[] = COMBO_TIERS.slice(0, -1).map((t) => (t - 1) / (COMBO_MAX - 1));
const TIER_TICKS_OVERDRIVE: readonly number[] = [...COMBO_TIERS, ...COMBO_TIERS_OVERDRIVE]
  .slice(0, -1)
  .map((t) => (t - 1) / (COMBO_MAX_OVERDRIVE - 1));

export const DrillButton = memo(function DrillButton(props: {
  session: GameSession;
  onDrill: () => void;
  ceiling?: number; // active combo ceiling (Derived.comboCeiling); ×5 unless overdrive
}) {
  const { session } = props;
  const ceiling = props.ceiling ?? COMBO_MAX;
  const slice = useSyncExternalStore(session.subscribeExp, session.getExpSlice, session.getExpSlice);
  const combo = slice?.combo ?? 1;
  const frac = comboFrac(combo, ceiling); // ×1 → ceiling fills the ring
  const ticks = ceiling > COMBO_MAX ? TIER_TICKS_OVERDRIVE : TIER_TICKS;
  const color = comboTierColor(combo);
  const C = 2 * Math.PI * 15.5;
  return (
    <button type="button" onClick={props.onDrill} aria-label="Drill! Tap for bonus yield"
      className="arch-btn candle-glow focus-ring relative flex-1 select-none px-4 py-3.5 text-xl font-black tracking-wide text-[var(--on-accent)] active:scale-[0.98]"
      style={{
        background: combo > 1.05
          ? `linear-gradient(180deg, ${color}, var(--accent))`
          : "var(--accent)",
        transition: "background 200ms linear",
      }}>
      <span className="flex items-center justify-center gap-2">
        {/* heat/combo ring: fills ×1→×5 with a tick at each tier
            boundary, drains as the combo decays */}
        <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden className="shrink-0 -rotate-90">
          <circle cx="19" cy="19" r="15.5" fill="rgba(58,36,8,0.25)" stroke="rgba(58,36,8,0.35)" strokeWidth="3.5" />
          <circle cx="19" cy="19" r="15.5" fill="none" stroke={color} strokeWidth="3.5" strokeLinecap="round"
            strokeDasharray={C} strokeDashoffset={C * (1 - frac)}
            style={{ transition: "stroke-dashoffset 120ms linear, stroke 200ms linear", filter: "brightness(1.6)" }} />
          {ticks.map((f) => (
            <g key={f} transform={`rotate(${f * 360} 19 19)`}>
              <line x1="19" y1="1.1" x2="19" y2="4.9" stroke="rgba(13,10,31,0.6)" strokeWidth="1.6" />
            </g>
          ))}
        </svg>
        <span data-testid="drill-label">
          DRILL! {combo > 1.05 ? `×${combo.toFixed(1)}` : ""}
        </span>
      </span>
    </button>
  );
});
