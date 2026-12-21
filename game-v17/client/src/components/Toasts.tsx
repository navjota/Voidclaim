// Toasts + floaters — the transient overlay text layer, extracted from
// App.tsx verbatim (same markup, classes and copy).
import { memo } from "react";

export interface Toast { id: number; text: string; color?: string }
export interface Floater { id: number; text: string; x: number; color: string }

export const ToastsView = memo(function ToastsView(props: { toasts: Toast[] }) {
  return (
    <div className="pointer-events-none absolute inset-x-3 top-2 z-30 flex flex-col items-center gap-1.5">
      {props.toasts.map((t) => (
        <p key={t.id} role="status" className="toast-in arch-btn brass-frame max-w-full bg-[rgba(23,18,51,0.92)] px-3.5 py-2 text-center text-sm"
          style={t.color ? { color: t.color } : undefined}>{t.text}</p>
      ))}
    </div>
  );
});

export const FloatersView = memo(function FloatersView(props: { floaters: Floater[] }) {
  return (
    <>
      {props.floaters.map((f) => (
        <span key={f.id} aria-hidden className="floater font-display pointer-events-none absolute top-[46%] z-30 text-xl font-bold"
          style={{ left: `${f.x}%`, color: f.color, textShadow: "0 2px 10px rgba(0,0,0,0.7)" }}>{f.text}</span>
      ))}
    </>
  );
});
