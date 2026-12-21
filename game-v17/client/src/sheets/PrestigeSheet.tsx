import { fmt, fmtCredits, sectorName, SECTORS, SECTOR_ART, type GameState } from "../game/data";
import { PRESTIGE_AT, projectedShards } from "../game/logic";
import { HoldButton } from "../ui/elements";

// FUN-REVIEW item 9: the next sector gets a face — art strip, ore-luck
// line (from the SECTORS blurb) and one evocative sentence.
export function NextSectorCard(props: { game: GameState }) {
  const nextIdx = (props.game.sector + 1) % SECTORS.length;
  const sector = SECTORS[nextIdx]!;
  const art = SECTOR_ART[nextIdx]!;
  const [sentence, ...rest] = sector.blurb.split(". ");
  const luckLine = rest.join(". ");
  return (
    <div className="arch-card brass-frame mt-3 overflow-hidden bg-[var(--surface2)]" data-testid="next-sector-card">
      <div className="h-9 w-full" aria-hidden
        style={{ background: `linear-gradient(90deg, ${art.from}, ${art.to} 55%, #FFB347 130%)` }} />
      <div className="px-4 py-3">
        <p className="font-display text-sm text-[var(--brass-hi)]">Next sector</p>
        <p className="font-display text-lg font-bold">{sectorName(props.game.sector + 1)}</p>
        {luckLine && <p className="tnum mt-0.5 text-sm font-semibold text-[var(--accent)]">{luckLine}</p>}
        <p className="mt-0.5 text-sm text-[var(--dim)]">{sentence}.</p>
      </div>
    </div>
  );
}

export function PrestigeSheet(props: { game: GameState; onPrestige: () => void }) {
  const { game } = props;
  const shards = projectedShards(game);
  const ready = game.runLifetime >= PRESTIGE_AT;
  const frac = Math.min(1, game.runLifetime / PRESTIGE_AT);
  const nextSector = sectorName(game.sector + 1);
  // P0-3 (§5/§7.3): locked teaser until 10% of the prestige threshold in
  // run earnings, or the player has ever prestiged / holds lifetime shards.
  const prestigeGated = game.runLifetime < 100000 && game.prestiges === 0 && game.lifetimeShards === 0;
  if (prestigeGated) {
    return (
      <div>
        <h3 className="font-display text-xl font-bold">Prestige — the long game</h3>
        <p className="mt-2 text-sm text-[var(--dim)]">Earn ₡1M in a run to unlock the full story.</p>
        <p className="mt-2 text-sm text-[var(--dim)]">Most players prestige first after about an hour of runs and rigs.</p>
        <div className="arch-card brass-frame mt-4 bg-[var(--surface2)] px-4 py-4 text-center">
          <p className="font-display text-sm text-[var(--brass-hi)]">This run</p>
          <p className="font-display tnum mt-1 text-3xl font-bold">{fmtCredits(game.runLifetime)}</p>
          <div className="mx-auto mt-2.5 h-3 max-w-[320px] overflow-hidden rounded-full bg-[rgba(13,10,31,0.7)]" role="progressbar"
            aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to prestige">
            <div className="h-full rounded-full bg-gradient-to-r from-[#6A3DF0] to-[#B18CFF]" style={{ width: `${frac * 100}%` }} />
          </div>
          <p className="tnum mt-2 text-sm">{fmtCredits(PRESTIGE_AT - game.runLifetime)} remaining to {fmtCredits(PRESTIGE_AT)}</p>
        </div>
        <NextSectorCard game={game} />
      </div>
    );
  }
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--dim)]">
        At {fmtCredits(PRESTIGE_AT)} earned this run, renew your charter: gain Charter Shards ◆
        (each +3% to everything, forever), sail to a new sector, and start fresh — wiser.
      </p>
      <div className="arch-card brass-frame bg-[var(--surface2)] px-4 py-4 text-center">
        <p className="font-display text-sm text-[var(--brass-hi)]">This run</p>
        <p className="font-display tnum mt-1 text-3xl font-bold">{fmtCredits(game.runLifetime)}</p>
        <div className="mx-auto mt-2.5 h-3 max-w-[320px] overflow-hidden rounded-full bg-[rgba(13,10,31,0.7)]" role="progressbar"
          aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress to prestige">
          <div className="h-full rounded-full bg-gradient-to-r from-[#6A3DF0] to-[#B18CFF]" style={{ width: `${frac * 100}%` }} />
        </div>
        <p className="tnum mt-2 text-sm">
          {ready
            ? <>Ready: <strong className="text-[#B18CFF]">+{shards} shards ◆</strong> (+{shards * 3}% forever) → {nextSector}</>
            : <>{fmtCredits(PRESTIGE_AT - game.runLifetime)} to go · projected <strong className="text-[#B18CFF]">{shards} shards</strong></>}
        </p>
        <p className="mt-1 text-xs text-[var(--dim)]">
          Held: ◆ {fmt(game.shards)} (+{game.shards * 3}%) · prestiges {game.prestiges} · now in {sectorName(game.sector)}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 text-[13px]">
        <div className="arch-card brass-frame bg-[var(--surface2)] px-3 py-2.5">
          <p className="font-semibold text-[var(--accent)]">You keep</p>
          <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
            <li>Skills, perks & Calling</li>
            <li>Shards (+3% each)</li>
            <li>Power-up unlocks & consumables</li>
            <li>30% of spent Lumen refunded</li>
          </ul>
        </div>
        <div className="arch-card brass-frame bg-[var(--surface2)] px-3 py-2.5">
          <p className="font-semibold text-[var(--rose)]">You reset</p>
          <ul className="mt-1 space-y-0.5 text-[var(--dim)]">
            <li>Credits & rigs</li>
            <li>Claims & ship</li>
            <li>Rose-window panes</li>
            <li>Workshop upgrades</li>
          </ul>
        </div>
      </div>
      <NextSectorCard game={game} />
      <p className="mt-3 text-[13px] text-[var(--dim)]">
        Sectors cycle Home Reach → Ice Belt → Crystal Drift → Derelict Graveyard → deeper, each with its own
        stained-glass sky and cathedral echo. Charter honours at 10/25/50/100 lifetime shards: richer starts, a free rig, luckier checks, a pre-chartered claim.
      </p>
      <HoldButton disabled={!ready} ms={800} onHold={props.onPrestige}
        ariaLabel={ready ? `Hold to prestige for ${shards} shards` : "Prestige not ready yet"}
        className={`arch-btn focus-ring mt-4 w-full px-4 py-4 text-lg font-bold ${ready ? "candle-glow bg-[#B18CFF] text-[#241640]" : "bg-[var(--surface2)] text-[var(--dim)]"}`}>
        {ready ? `Hold to prestige — +${shards} ◆` : `Prestige at ${fmtCredits(PRESTIGE_AT)} this run`}
      </HoldButton>
    </div>
  );
}
