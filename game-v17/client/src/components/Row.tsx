import type * as React from "react";

export function Row(props: { title: React.ReactNode; sub: string; right: React.ReactNode; dim?: boolean }) {
  return (
    <div className={`arch-wide brass-frame mb-2 flex items-center gap-3 bg-[var(--surface2)] px-3.5 py-3 ${props.dim ? "opacity-60" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="font-display text-[16px] font-semibold leading-tight">{props.title}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-[var(--dim)]">{props.sub}</p>
      </div>
      {props.right}
    </div>
  );
}
