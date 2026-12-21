import {
  SKILLS, SKILL_IDS, PERKS, CAPSTONES, CALLINGS, fmt, xpToNext, skillTitle,
  type GameState, type SkillId,
} from "../game/data";
import { Row } from "../components/Row";

export function SkillsSheet(props: {
  game: GameState;
  onPerk: (skill: SkillId, at: number, pick: "A" | "B") => void;
  onCalling: (id: string) => void;
  onActive: (skill: SkillId) => void;
}) {
  const { game } = props;
  const anyCallingEligible = !!game.calling || CALLINGS.some((c) => c.needs.every((sk) => game.skills[sk].lvl >= 12));
  return (
    <div>
      <p className="mb-3 text-sm text-[var(--dim)]">
        Skills grow by doing — expeditions, events, drilling, rigs. Perks at 5/10/15/20/25, capstone at 30, actives at 10.
        {game.inspiration > 0 ? ` Inspiration banked: ${Math.floor(game.inspiration)} (double XP until spent).` : ""}
      </p>
      {SKILL_IDS.map((id) => {
        const def = SKILLS[id];
        const sk = game.skills[id];
        const need = xpToNext(sk.lvl);
        const frac = Math.min(1, sk.xp / need);
        const pending = PERKS[id].filter((p) => sk.lvl >= p.at && !game.perks[id]?.[String(p.at)]);
        const chosen = PERKS[id].filter((p) => game.perks[id]?.[String(p.at)]);
        return (
          <div key={id} className="arch-card brass-frame mb-2 bg-[var(--surface2)] px-3.5 py-3">
            <div className="flex items-center gap-3">
              <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 text-xl"
                style={{ borderColor: def.color, color: def.color, boxShadow: `0 0 14px ${def.color}55` }}>
                {def.icon}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[16px] font-semibold leading-tight">
                  {def.name} <span className="tnum" style={{ color: def.color }}>Lv {sk.lvl}</span>
                  <span className="text-sm font-normal text-[var(--dim)]"> · {skillTitle(id, sk.lvl)}</span>
                </p>
                <p className="text-[13px] text-[var(--dim)]">{def.effect}</p>
                <div className="relative mt-1.5 h-2 overflow-hidden rounded-full bg-[rgba(13,10,31,0.7)]" role="progressbar"
                  aria-valuenow={Math.round(frac * 100)} aria-valuemin={0} aria-valuemax={100}
                  aria-label={`${def.name} XP to level ${sk.lvl + 1}`}>
                  <div className="h-full rounded-full transition-[width] duration-500 ease-out" style={{ width: `${frac * 100}%`, background: def.color }} />
                  <span aria-hidden className="absolute top-1/2 h-[5px] w-[5px] -translate-y-1/2 rounded-full bg-[#FFB347] shadow-[0_0_6px_#FFB347] transition-[left] duration-500 ease-out"
                    style={{ left: `calc(${frac * 100}% - 3px)` }} />
                </div>
                <p className="tnum mt-0.5 text-[11px] text-[var(--dim)]">{fmt(sk.xp)} / {fmt(need)} XP to Lv {sk.lvl + 1}</p>
              </div>
            </div>
            {chosen.length > 0 && (
              <p className="mt-2 text-xs text-[var(--dim)]">
                Perks: {chosen.map((p) => game.perks[id]?.[String(p.at)] === "A" ? p.a.name : p.b.name).join(" · ")}
                {sk.lvl >= 30 ? ` · ${CAPSTONES[id].name} (capstone)` : ""}
              </p>
            )}
            {pending.map((perk) => (
              <div key={perk.at} className="mt-2.5">
                <p className="text-sm font-semibold text-[var(--accent)]">Level {perk.at} perk — choose one:</p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {(["A", "B"] as const).map((pick) => {
                    const opt = pick === "A" ? perk.a : perk.b;
                    return (
                      <button key={pick} type="button" onClick={() => props.onPerk(id, perk.at, pick)}
                        aria-label={`Choose ${opt.name}: ${opt.blurb}`}
                        className="arch-btn brass-frame focus-ring bg-[var(--surface)] px-3 py-2.5 text-left">
                        <span className="block text-sm font-bold" style={{ color: def.color }}>{opt.name}</span>
                        <span className="block text-xs text-[var(--dim)]">{opt.blurb}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {sk.lvl >= 8 && (
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <p className="text-[13px] text-[var(--dim)]">
                <span className="font-semibold text-[var(--text)]">{def.activeName}</span>
                {sk.lvl >= 10 ? ` · ${def.activeBlurb}` : ` · unlocks at Lv 10`}
              </p>
              <button type="button" disabled={sk.lvl < 10 || game.activeCharges[id] <= 0}
                onClick={() => props.onActive(id)}
                aria-label={`Fire ${def.activeName}, ${game.activeCharges[id]} charges`}
                className={`arch-btn focus-ring shrink-0 px-3.5 py-2.5 text-sm font-bold ${sk.lvl >= 10 && game.activeCharges[id] > 0 ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface)] text-[var(--dim)]"}`}>
                Fire ({game.activeCharges[id]})
              </button>
            </div>
            )}
          </div>
        );
      })}
      {anyCallingEligible && (
      <>
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Calling</h3>
      <p className="mb-2 text-sm text-[var(--dim)]">
        Two skills at 12+ earn a Calling — one identity, real bonuses. {game.calling ? `Current: ${CALLINGS.find((c) => c.id === game.calling)?.name}. Switching costs ₡50k (free at prestige).` : "None yet."}
      </p>
      {CALLINGS.map((c) => {
        const eligible = c.needs.every((sk) => game.skills[sk].lvl >= 12);
        const current = game.calling === c.id;
        return (
          <Row key={c.id} dim={!eligible && !current}
            title={`${c.name}${current ? " · current" : ""}`}
            sub={`${c.blurb} Needs ${c.needs.map((sk) => `${SKILLS[sk].name} 12`).join(" + ")}.`}
            right={current
              ? <span className="shrink-0 text-sm text-[var(--accent)]">✦</span>
              : (
                <button type="button" onClick={() => props.onCalling(c.id)}
                  aria-label={`Choose Calling ${c.name}`}
                  className={`arch-btn focus-ring shrink-0 px-3.5 py-2.5 text-sm font-bold ${eligible ? "candle-glow bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)] text-[var(--dim)]"}`}>
                  Choose
                </button>
              )} />
        );
      })}
      </>
      )}
    </div>
  );
}
