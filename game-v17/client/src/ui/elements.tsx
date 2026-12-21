// Gamey DOM elements (UI-GAMEY-SPEC §B.2): the Interactable contract —
// press dip, hit-flash, bus-published press cue, reduced-motion
// collapse — implemented ONCE here as components over the .gamey base
// styles in theme.css. Sound is data (the `kind` published to the bus),
// never a subclass axis; contents are composed children.
//
// React binding rule (§B.2/D.1): animation runs on CSS/rAF through
// refs; components re-render only on semantic change.
import { memo, useEffect, useRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { bus } from "../game/bus";
import { BUILD_FLAGS } from "../game/flags";

type PressKind = "primary" | "buy" | "tab" | "drill" | "ghost";

interface GameyProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: PressKind;
  flash?: boolean; // candle hit-flash on press (primary/buy actions)
}

/** Interactable base + GameyButton: every press dips and publishes. */
export function GameyButton(props: GameyProps) {
  const { kind = "primary", flash = true, onClick, className = "", children, ...rest } = props;
  const ref = useRef<HTMLButtonElement>(null);
  return (
    <button ref={ref} type="button" {...rest}
      className={`gamey-btn ${flash ? "gamey-flash" : ""} ${className}`}
      onClick={(e) => {
        if (BUILD_FLAGS.GAMEY_BUTTONS) bus.publish({ type: "ui.press", kind });
        const el = ref.current;
        if (el && flash) {
          el.classList.remove("flash-now");
          void el.offsetWidth; // restart the flash animation
          el.classList.add("flash-now");
        }
        onClick?.(e);
      }}>
      {children}
    </button>
  );
}

/** HoldButton (C1): press-and-hold progress — absorbs the PrestigeSheet
 *  hold-to-confirm logic; the fill is a CSS transform driven by a
 *  class, the timer is the contract. */
export function HoldButton(props: {
  ms?: number;
  disabled?: boolean;
  className?: string;
  ariaLabel?: string;
  onHold: () => void;
  children: ReactNode;
}) {
  const timer = useRef<number | null>(null);
  const ref = useRef<HTMLButtonElement>(null);
  const clear = () => {
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    ref.current?.classList.remove("holding");
  };
  useEffect(() => clear, []);
  return (
    <button ref={ref} type="button" disabled={props.disabled} aria-label={props.ariaLabel}
      className={`gamey-btn hold-btn ${props.className ?? ""}`}
      onPointerDown={() => {
        if (props.disabled) return;
        ref.current?.classList.add("holding");
        timer.current = window.setTimeout(() => { clear(); props.onHold(); }, props.ms ?? 800);
      }}
      onPointerUp={clear} onPointerLeave={clear} onPointerCancel={clear}>
      <span className="hold-fill" aria-hidden />
      <span className="relative">{props.children}</span>
    </button>
  );
}

/** AnimatedCounter (C2): rAF-tweened number written through a ref —
 *  React state is never touched per frame; React.memo means the parent
 *  re-rendering at flush cadence only restarts the tween when the
 *  target value actually changed. A large gain triggers one pop. */
export const AnimatedCounter = memo(function AnimatedCounter(props: {
  value: number;
  format: (n: number) => string;
  className?: string;
  popThreshold?: number;
  fromZero?: boolean; // reports: count up from 0 on mount
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(props.fromZero ? 0 : props.value);
  const raf = useRef(0);
  const { value, format } = props;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const from = shown.current;
    const to = value;
    if (from === to) { el.textContent = format(to); return; }
    if (to - from >= (props.popThreshold ?? 100)) {
      el.classList.remove("counter-pop");
      void el.offsetWidth;
      el.classList.add("counter-pop");
    }
    const start = performance.now();
    const dur = Math.min(900, 320 + Math.abs(to - from) / 8);
    cancelAnimationFrame(raf.current);
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      const v = from + (to - from) * eased;
      shown.current = v;
      if (ref.current) ref.current.textContent = format(v);
      if (k < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <span ref={ref} className={props.className}>{format(shown.current)}</span>;
});
