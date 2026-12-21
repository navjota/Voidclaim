import { HowToPlayCard, CurrenciesCard, LongGameCard } from "../components/cards";

export function HelpSheet(props: { onVignette: (v: string) => void; onSettings: () => void }) {
  return (
    <div>
      {/* UI overhaul Zone 1: one menu door — Settings lives at the top of
          Help now that its header pill is gone. Closes Help and opens the
          existing Settings sheet. */}
      <button type="button" onClick={props.onSettings}
        className="arch-btn brass-frame focus-ring mb-3 flex w-full items-center gap-3 bg-[var(--surface2)] px-4 py-3 text-left">
        <span aria-hidden className="text-lg leading-none">⚙</span>
        <span className="min-w-0 flex-1">
          <span className="font-display block text-[16px] font-semibold leading-tight">Settings</span>
          <span className="block text-[13px] leading-snug text-[var(--dim)]">Sound, text size, save tools</span>
        </span>
        <span aria-hidden className="text-[var(--dim)]">›</span>
      </button>
      <div className="arch-card brass-frame bg-[var(--surface2)] px-4 py-3.5">
        <HowToPlayCard />
      </div>
      <CurrenciesCard />
      <LongGameCard />
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Meet the crew</h3>
      <p className="mb-2 text-xs text-[var(--dim)]">Greg, Deb and the Pebble — replay the story scenes any time.</p>
      <div className="grid grid-cols-2 gap-2">
        {([["intro", "First Candle"], ["noodles", "Space-Noodles"], ["greg", "Greg, Asleep"], ["deb", "Deb, Unimpressed"], ["tea", "Prestige Tea"]] as [string, string][]).map(([id, label]) => (
          <button key={id} type="button" onClick={() => props.onVignette(id)}
            className="arch-btn brass-frame focus-ring bg-[var(--surface2)] px-3 py-3 text-sm font-semibold">
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
