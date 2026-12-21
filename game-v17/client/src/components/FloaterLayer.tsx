// FloaterLayer (UI-GAMEY-SPEC C3/§B.2): a fixed pool of 8 DOM floater
// nodes, reused round-robin. Spawning writes text/colour/transform on
// a pooled node and runs the float-up motion through the Web
// Animations API — no React state, no per-spawn allocation, no layout
// thrash. Positions are screen percentages resolved by the caller via
// Engine.worldToScreen (anchors: ship / laserImpact / rig:i / hud).
import { forwardRef, useImperativeHandle, useRef } from "react";

export interface FloaterHandle {
  spawn: (text: string, color: string, xPct: number, yPct: number) => void;
}

const POOL = 8;

export const FloaterLayer = forwardRef<FloaterHandle, { reducedMotion?: boolean }>(
  function FloaterLayer(props, ref) {
    const nodes = useRef<(HTMLSpanElement | null)[]>([]);
    const head = useRef(0);
    const reduced = useRef(props.reducedMotion);
    reduced.current = props.reducedMotion;
    useImperativeHandle(ref, () => ({
      spawn(text: string, color: string, xPct: number, yPct: number) {
        const el = nodes.current[head.current % POOL];
        head.current += 1;
        if (!el) return;
        el.textContent = text;
        el.style.color = color;
        el.style.left = `${xPct}%`;
        el.style.top = `${yPct}%`;
        for (const a of el.getAnimations()) a.cancel();
        if (reduced.current) {
          el.animate(
            [{ opacity: 0 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }],
            { duration: 900, easing: "ease-out" },
          );
        } else {
          el.animate(
            [
              { opacity: 0, transform: "translate(-50%, 8px) scale(0.92)" },
              { opacity: 1, transform: "translate(-50%, 0) scale(1.04)", offset: 0.18 },
              { opacity: 0, transform: "translate(-50%, -46px) scale(1)" },
            ],
            { duration: 1500, easing: "ease-out" },
          );
        }
      },
    }), []);
    return (
      <div className="pointer-events-none absolute inset-0 z-30" aria-hidden>
        {Array.from({ length: POOL }, (_, i) => (
          <span key={i} ref={(el) => { nodes.current[i] = el; }}
            className="font-display absolute text-xl font-bold opacity-0"
            style={{ textShadow: "0 2px 10px rgba(0,0,0,0.7)", transform: "translate(-50%, 0)" }} />
        ))}
      </div>
    );
  },
);
