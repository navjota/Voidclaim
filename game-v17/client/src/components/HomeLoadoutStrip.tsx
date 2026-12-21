import { POWERUPS, CONSUMABLES, type GameState } from "../game/data";

// UI overhaul Zone 3: ONE slim loadout strip under the CTA row. The
// equipped power-ups also live as fire buttons beside the Launch CTA —
// here they are display-only text segments, so the loadout reads exactly
// once. Segments in order: equipped power-ups · owned consumables (with
// their Use / Arm controls, behaviour unchanged) · next-unlock teaser.
export function HomeLoadoutStrip(props: {
  game: GameState;
  unlockedPowerUps: typeof POWERUPS;
  nextTeaser: (typeof POWERUPS)[number] | null;
  hasConsumable: boolean;
  toggleConsumable: (flag: string) => void;
  onUseChoirCandle: () => void;
}) {
  const { game } = props;
  const consumableFlags: [string, string][] = [["drillBit", "useBit"], ["snoreBubble", "useBubble"], ["borrowedMap", "useMap"]];
  const ownedArmables = consumableFlags.filter(([id]) => (game.consumables[id] ?? 0) > 0);
  const choirCount = game.consumables.choirCandle ?? 0;
  const choirDef = CONSUMABLES.find((c) => c.id === "choirCandle")!;
  return (
    <div className="mt-2 flex gap-1.5 overflow-x-auto pb-0.5" role="group" aria-label="Loadout">
      {props.unlockedPowerUps.map((p) => (
        <span key={p.id} className="arch-wide brass-frame flex shrink-0 items-center whitespace-nowrap bg-[var(--surface)] px-2.5 py-1.5 text-xs">
          <span aria-hidden>{p.icon}</span>&nbsp;<strong>{p.name}</strong>&nbsp;<span className="text-[var(--dim)]">· equipped</span>
        </span>
      ))}
      {props.hasConsumable && ownedArmables.map(([id, flag]) => {
        const def = CONSUMABLES.find((c) => c.id === id)!;
        const count = game.consumables[id] ?? 0;
        const armed = (game.flags[flag] ?? 0) > 0;
        return (
          <span key={id} className="arch-wide brass-frame flex shrink-0 items-center gap-2 bg-[var(--surface)] py-1.5 pl-2.5 pr-1.5 text-xs">
            <span className="whitespace-nowrap"><strong>{def.icon} {def.name} ×{count}</strong></span>
            <button type="button" aria-pressed={armed}
              aria-label={`${armed ? "Disarm" : "Arm"} ${def.name} for next expedition`}
              onClick={() => props.toggleConsumable(flag)}
              className={`arch-btn focus-ring shrink-0 px-2.5 py-1.5 text-xs font-bold ${armed ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface2)]"}`}>
              {armed ? "Armed" : "Arm"}
            </button>
          </span>
        );
      })}
      {props.hasConsumable && choirCount > 0 && (
        <span className="arch-wide brass-frame flex shrink-0 items-center gap-2 bg-[var(--surface)] py-1.5 pl-2.5 pr-1.5 text-xs">
          <span className="min-w-0 max-w-[190px]">
            <strong className="block whitespace-nowrap">{choirDef.icon} {choirDef.name} ×{choirCount}</strong>
            <span className="block truncate text-[var(--dim)]">{choirDef.blurb}</span>
          </span>
          <button type="button"
            aria-label={`Use ${choirDef.name} to refresh power-up cooldowns`}
            onClick={() => props.onUseChoirCandle()}
            className="arch-btn brass-frame focus-ring shrink-0 bg-[var(--surface2)] px-2.5 py-1.5 text-xs font-bold">
            Use
          </button>
        </span>
      )}
      {props.nextTeaser && (
        <span className="arch-wide flex shrink-0 items-center whitespace-nowrap bg-[var(--surface)] px-2.5 py-1.5 text-xs text-[var(--dim)] opacity-70">
          Next unlock: {props.nextTeaser.name} — {props.nextTeaser.unlock}
        </span>
      )}
    </div>
  );
}
