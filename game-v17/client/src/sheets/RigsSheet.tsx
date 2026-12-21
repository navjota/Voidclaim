import {
  CLAIMS, RIGS, SHIPS, UPGRADES, fmt, rigCost, rigDisplayName, upgradeCost, type GameState,
} from "../game/data";
import type { Derived } from "../game/logic";
import { Row } from "../components/Row";
import { BuyBtn } from "../components/BuyBtn";
import { AnimatedCounter } from "../ui/elements";

export function RigsSheet(props: {
  game: GameState; derived: Derived; idleNow: number;
  onBuyRig: (id: "mk1" | "mk2" | "mk3", count?: number) => void;
  onBuyShip: () => void; onBuyUpgrade: (id: string) => void;
}) {
  const { game, derived } = props;
  const ship = SHIPS[game.shipTier] ?? SHIPS[0]!;
  const nextShip = SHIPS[game.shipTier + 1];
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Chapel rigs mine on their own — online at full rate, offline at 50% for up to {derived.offlineCapHours}h.
        Currently <span className="tnum text-[var(--accent)]">+{fmt(props.idleNow)}/s</span>
        {derived.surveyBonus > 0 ? ` · survey bonus +${Math.round(derived.surveyBonus * 100)}% expedition yield` : ""}.
      </p>
      {RIGS.map((def) => {
        const owned = game.rigs[def.id];
        const gateOk = game.claimsUnlocked.includes(def.claimGate);
        const cost = rigCost(def, owned);
        const perSec = (def.creditsPerMin / 60) * derived.rigMult;
        const namesLine = owned > 0
          ? ` Crew: ${Array.from({ length: owned }, (_, i) => rigDisplayName(game, def.id, i)).join(" · ")}.`
          : "";
        return (
          <Row key={def.id} dim={!gateOk}
            title={<>{def.name} · {def.title} ×<AnimatedCounter value={owned} format={(n) => `${Math.round(n)}`} popThreshold={1} /></>}
            sub={gateOk
              ? `${def.blurb} ${fmt(perSec)}/s each${owned ? ` · ${fmt(perSec * owned)}/s total` : ""}.${namesLine}`
              : `Needs the ${CLAIMS[def.claimGate - 1]?.name} claim chartered first.`}
            right={
              <span className="flex shrink-0 flex-col gap-1.5">
                <BuyBtn label={def.id === "mk1" && owned === 0 ? "Buy (subsidised)" : "Buy ×1"}
                  cost={cost} credits={game.credits} disabled={!gateOk}
                  onClick={() => props.onBuyRig(def.id, 1)} />
                {owned > 0 && gateOk && (
                  <button type="button" onClick={() => props.onBuyRig(def.id, 10)}
                    aria-label={`Buy up to 10 ${def.name}`}
                    className="arch-btn brass-frame focus-ring bg-[var(--surface)] px-3 py-1.5 text-xs font-semibold">
                    Buy ×10
                  </button>
                )}
              </span>
            } />
        );
      })}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Ship — {ship.name}</h3>
      <Row title={ship.name}
        sub={`${ship.blurb} Expedition ×${ship.expMult} · ~${ship.duration}s base · rigs ×${ship.rigMult}.`}
        right={nextShip ? (
          <BuyBtn label={`Upgrade: ${nextShip.name}`} cost={nextShip.cost} credits={game.credits} onClick={props.onBuyShip} />
        ) : <span className="shrink-0 text-sm text-[var(--accent)]">Certified ✦</span>} />
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Workshop upgrades</h3>
      {UPGRADES.map((u) => {
        const owned = game.upgrades[u.id] ?? 0;
        return (
          <Row key={u.id} dim={game.rigs.mk1 + game.rigs.mk2 + game.rigs.mk3 === 0}
            title={`${u.name} · Lv ${owned}/10`}
            sub={u.blurb}
            right={owned >= 10
              ? <span className="shrink-0 text-sm text-[var(--accent)]">Max</span>
              : <BuyBtn label="Upgrade" cost={upgradeCost(u, owned)} credits={game.credits} onClick={() => props.onBuyUpgrade(u.id)} />} />
        );
      })}
    </div>
  );
}
