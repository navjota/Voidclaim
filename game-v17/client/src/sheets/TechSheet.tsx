import { useState } from "react";
import { fmt, fmtCredits, type GameState } from "../game/data";
import { TECH_NODES, BRANCHES, type TechNode } from "../game/content";
import { techStatus, recommendedNode } from "../game/logic";
import { Row } from "../components/Row";

export function TechSheet(props: { game: GameState; onLight: (n: TechNode) => void; onRespec: () => void }) {
  const { game } = props;
  const [inspect, setInspect] = useState<string | null>(null);
  const recommended = recommendedNode(game);
  const inspected = TECH_NODES.find((n) => n.id === inspect) ?? recommended;
  // Rose window geometry: 5 petals, tiers outward.
  const cx = 150, cy = 150;
  const panePos = (branchIdx: number, tier: number, forkSide: number) => {
    const angle = -Math.PI / 2 + (branchIdx / 5) * Math.PI * 2 + forkSide * 0.16;
    const r = 32 + tier * 19.5;
    return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  };
  return (
    <div>
      <p className="mb-2 text-sm text-[var(--dim)]">
        Light panes with Lumen ✦ (earned from expeditions, claims, milestones) plus credits.
        Tier 3 panes fork — choose one side. Prestige reglazes the window with a 30% Lumen refund.
        You hold <span className="tnum font-semibold text-[var(--rose)]">✦ {fmt(game.tech.lumen)}</span>.
      </p>
      <div className="flex justify-center">
        <svg viewBox="0 0 300 300" className="w-full max-w-[340px]" role="group" aria-label="Rose window tech tree">
          <circle cx={cx} cy={cy} r={142} fill="rgba(13,10,31,0.55)" stroke="#B98A44" strokeWidth={2} />
          <circle cx={cx} cy={cy} r={26} fill="#241640" stroke="#E8C47C" strokeWidth={2} />
          <text x={cx} y={cy + 5} textAnchor="middle" fontSize={17} fill="#FFB347">✦</text>
          {BRANCHES.map((branch, bi) => (
            <g key={branch.id}>
              {TECH_NODES.filter((n) => n.branch === branch.id).map((node) => {
                const forkSide = node.id.endsWith("3a") ? -1 : node.id.endsWith("3b") ? 1 : 0;
                const pos = panePos(bi, node.tier, forkSide);
                const status = techStatus(game, node);
                const isRec = recommended?.id === node.id;
                return (
                  <g key={node.id}>
                    <circle cx={pos.x} cy={pos.y} r={node.tier === 5 ? 15 : 13}
                      fill={status === "owned" ? branch.color : status === "available" ? "rgba(255,179,71,0.25)" : "rgba(61,49,112,0.5)"}
                      stroke={isRec ? "#FFB347" : status === "owned" ? "#E8C47C" : "#3D3170"}
                      strokeWidth={isRec ? 3 : 1.6}
                      opacity={status === "fork-blocked" ? 0.3 : 1}
                      style={{ cursor: "pointer" }}
                      onClick={() => setInspect(node.id)}>
                      <title>{node.name}</title>
                    </circle>
                    <text x={pos.x} y={pos.y + 4} textAnchor="middle" fontSize={10} pointerEvents="none"
                      fill={status === "owned" ? "#171233" : "#B3A9D6"}>
                      {node.tier}
                    </text>
                  </g>
                );
              })}
              <text
                x={cx + Math.cos(-Math.PI / 2 + (bi / 5) * Math.PI * 2) * 141}
                y={cy + Math.sin(-Math.PI / 2 + (bi / 5) * Math.PI * 2) * 141 + 3}
                textAnchor="middle" fontSize={9.5} fill={branch.color}>
                {branch.name.split(" ")[0]}
              </text>
            </g>
          ))}
        </svg>
      </div>
      {recommended && (
        <p className="mt-1 text-center text-sm text-[var(--accent)]">Light this next? <strong>{recommended.name}</strong></p>
      )}
      {inspected && (
        <div className={`arch-card brass-frame mt-2 bg-[var(--surface2)] px-3.5 py-3 ${techStatus(game, inspected) === "owned" ? "tech-node-lit" : ""}`}>
          <p className="font-display text-[16px] font-semibold">
            {inspected.name}
            <span className="text-sm font-normal text-[var(--dim)]">
              {" "}· {inspected.branch === "combo" ? "Combo pane" : `${BRANCHES.find((b) => b.id === inspected.branch)?.name} T${inspected.tier}`}
              {inspected.forkGroup ? " · fork: choose one" : ""}
            </span>
          </p>
          <p className="mt-0.5 text-[13px] text-[var(--dim)]">{inspected.blurb}</p>
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <span className="tnum text-sm">
              ✦ {inspected.lumen} · {fmtCredits(inspected.credits)}
              {techStatus(game, inspected) === "locked" && <span className="block text-xs text-[var(--dim)]">Light the pane before it first.</span>}
              {techStatus(game, inspected) === "fork-blocked" && <span className="block text-xs text-[var(--dim)]">The other fork is lit. Respec to change.</span>}
            </span>
            {techStatus(game, inspected) === "owned"
              ? <span className="text-sm font-semibold text-[var(--accent)]">Lit ✦</span>
              : (
                <button type="button" disabled={techStatus(game, inspected) !== "available"}
                  onClick={() => props.onLight(inspected)}
                  aria-label={`Light ${inspected.name} for ${inspected.lumen} Lumen and ${fmtCredits(inspected.credits)}`}
                  className={`arch-btn focus-ring shrink-0 px-4 py-2.5 text-sm font-bold ${techStatus(game, inspected) === "available" && game.tech.lumen >= inspected.lumen && game.credits >= inspected.credits ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                  Light it
                </button>
              )}
          </div>
        </div>
      )}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">All panes (list view)</h3>
      {TECH_NODES.map((node) => {
        const status = techStatus(game, node);
        return (
          <Row key={node.id} dim={status === "locked" || status === "fork-blocked"}
            title={`${node.name}${status === "owned" ? " ✦" : ""}`}
            sub={`${node.blurb} (${node.branch === "combo" ? "Combo" : `T${node.tier}`})`}
            right={status === "owned"
              ? <span className="shrink-0 text-sm text-[var(--accent)]">Lit</span>
              : (
                <button type="button" disabled={status !== "available"} onClick={() => props.onLight(node)}
                  aria-label={`Light ${node.name} for ${node.lumen} Lumen and ${fmtCredits(node.credits)}`}
                  className={`arch-btn focus-ring shrink-0 px-3 py-2 text-[13px] font-bold ${status === "available" ? "brass-frame bg-[var(--surface)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                  ✦{node.lumen} · {fmtCredits(node.credits)}
                </button>
              )} />
        );
      })}
      <button type="button" onClick={props.onRespec} disabled={game.tech.owned.length === 0}
        className="arch-btn brass-frame focus-ring mt-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold disabled:opacity-50">
        Reglaze window (respec — {game.tech.respecsUsed === 0 ? "first one free" : "10 Lumen ✦"}, full Lumen refund)
      </button>
    </div>
  );
}
