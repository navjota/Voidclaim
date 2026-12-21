// ExpeditionChrome — the memoised expedition-progress leaf
// (UI-GAMEY-SPEC §D.1). It subscribes to the GameSession's expedition
// slice via useSyncExternalStore, so per-tick expedition progress
// re-renders ONLY this leaf, never the App shell. It receives only the
// expedition slice plus the stable haul base / tap cap it needs.
//
// FUN-REVIEW item 5 ("Catch the glint"): during the flight phase, 4 ore
// motes drift across the scene as DOM overlay buttons (so they work
// identically over the WebGL engine AND the 2D fallback — engine-side
// motes would need a second fallback implementation for the same tap
// targets). Each tap banks +1% haul through App's glint handler, riding
// the existing tapBonus accumulator; settlement maths is untouched.
import { memo, useMemo, useState, useSyncExternalStore } from "react";
import { fmtCredits, rng, type GameState } from "../game/data";
import { baseHaul, type Derived } from "../game/logic";
import { comboFrac, comboTierColor } from "../game/combo";
import type { GameSession, Phase } from "../game/session";

interface Mote { id: number; x: number; y: number; delay: number; dur: number; color: string }
const MOTE_COLORS = ["#E08A4C", "#5FD4C4", "#FFD98A", "#FF8FB3"];

export const ExpeditionChrome = memo(function ExpeditionChrome(props: {
  session: GameSession;
  phase: Phase;
  game: GameState;
  derived: Derived;
  onGlintTap?: () => void;
}) {
  const { session, phase, game, derived } = props;
  const slice = useSyncExternalStore(session.subscribeExp, session.getExpSlice, session.getExpSlice);
  const [tapped, setTapped] = useState<ReadonlySet<number>>(new Set());
  const [runKey, setRunKey] = useState(0);
  const seed = slice?.seed ?? 0;
  if (seed !== runKey) { setRunKey(seed); setTapped(new Set()); }
  const motes = useMemo<Mote[]>(() => {
    // Delay spread kept tight (≤0.8 s): flight is capped at ~5 s
    // (flightEndFrac), so all four motes must be up almost at once.
    const rand = rng(seed * 31 + 7);
    return Array.from({ length: 4 }, (_, i) => ({
      id: i,
      x: 8 + rand() * 78,
      y: 16 + rand() * 46,
      delay: rand() * 0.8,
      dur: 2.6 + rand() * 1.8,
      color: MOTE_COLORS[i % MOTE_COLORS.length]!,
    }));
  }, [seed]);
  if (!slice || phase === "report") return null;
  const expFrac = Math.min(1, slice.elapsed / slice.duration);
  const haulEstimate =
    baseHaul(game, derived, session.expRef.current?.claimId ?? game.selectedClaim) *
    (1 + slice.tapBonus) * (1 + slice.haulMod) * (1 + Math.min(0.25, slice.poolBonus)) *
    (slice.richVein ? 1.5 : 1);
  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div className="absolute inset-x-4 top-2" aria-hidden>
        <div className="flex items-center justify-between text-xs text-[var(--dim)]">
          <span>{phase === "flight" ? "Flying…" : phase === "event" ? "Event!" : "Mining…"}</span>
          <span className="tnum">haul ≈ {fmtCredits(haulEstimate)}{slice.richVein ? " · rich vein!" : ""}</span>
        </div>
        <div className="mt-1 h-2.5 overflow-hidden rounded-full border border-[var(--border)] bg-[rgba(13,10,31,0.7)]">
          <div className="h-full rounded-full bg-gradient-to-r from-[#B98A44] to-[#FFB347] transition-[width] duration-200"
            style={{ width: `${expFrac * 100}%` }} />
        </div>
        {slice.tapBonus > 0 && (
          <p className="tnum mt-1 text-right text-xs text-[#FFD98A]">drill bonus +{Math.round(slice.tapBonus * 100)}% (cap +{Math.round(Math.max(derived.tapCap, slice.tapCapPeak) * 100)}%)</p>
        )}
        {phase === "mine" && (
          <div className="mt-1.5 flex items-center gap-2" data-testid="combo-meter">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--dim)]">combo</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full border border-[var(--border)] bg-[rgba(13,10,31,0.7)]">
              <div className="h-full rounded-full"
                style={{
                  width: `${comboFrac(slice.combo, derived.comboCeiling) * 100}%`,
                  background: comboTierColor(slice.combo),
                  transition: "width 120ms linear, background 200ms linear",
                }} />
            </div>
            <span className="tnum text-[11px] font-bold text-[#FFD98A]">×{slice.combo.toFixed(1)}</span>
          </div>
        )}
      </div>
      {phase === "flight" && motes.map((m) => (
        tapped.has(m.id) ? null : (
          <button key={m.id} type="button" data-testid="glint-mote"
            aria-label="Catch the glint — +1% haul"
            onClick={() => {
              setTapped((prev) => new Set(prev).add(m.id));
              props.onGlintTap?.();
            }}
            className="glint-mote pointer-events-auto"
            style={{
              left: `${m.x}%`, top: `${m.y}%`, color: m.color,
              animationDelay: `${m.delay}s`, animationDuration: `${m.dur}s`,
            }}>
            ✦
          </button>
        )
      ))}
    </div>
  );
});
