// BuyButton (UI-GAMEY-SPEC §B.2/C1/C10): the Interactable buy variant —
// affordability state, cost line, "need ₡N more", press dip + hit-flash
// from the .gamey-btn base, and a one-shot pulse the moment the item
// BECOMES affordable (edge detection lives here, where afford is
// already computed).
import { useEffect, useRef } from "react";
import { fmtCredits } from "../game/data";
import { bus } from "../game/bus";

export function BuyBtn(props: { label: string; cost: number; credits: number; onClick: () => void; disabled?: boolean }) {
  const afford = props.credits >= props.cost && !props.disabled;
  const wasAfford = useRef(afford);
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (afford && !wasAfford.current && ref.current) {
      ref.current.classList.remove("afford-pulse");
      void ref.current.offsetWidth;
      ref.current.classList.add("afford-pulse");
    }
    wasAfford.current = afford;
  }, [afford]);
  return (
    <button ref={ref} type="button" disabled={props.disabled}
      onClick={() => { bus.publish({ type: "ui.press", kind: "buy" }); props.onClick(); }}
      aria-label={`${props.label} for ${fmtCredits(props.cost)}${afford ? "" : `, need ${fmtCredits(props.cost - props.credits)} more`}`}
      className={`gamey-btn gamey-flash arch-btn focus-ring shrink-0 px-3.5 py-2.5 text-sm font-bold ${afford ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
      {props.label}
      <span className="tnum block text-xs font-semibold">{fmtCredits(props.cost)}{afford ? "" : ` · need ${fmtCredits(props.cost - props.credits)}`}</span>
    </button>
  );
}
