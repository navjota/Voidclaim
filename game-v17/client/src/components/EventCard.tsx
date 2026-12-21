import { SKILLS, type GameState } from "../game/data";
import { successChance, type Derived } from "../game/logic";
import type { GameEvent } from "../game/content";
import gregDebArt from "../assets/greg-deb.jpg";

export function EventCard(props: {
  ev: GameEvent; game: GameState; derived: Derived; result: string | null;
  checkBonusTemp: number; debProof: boolean; onChoose: (i: number) => void;
  dice?: string | null; // FUN-REVIEW item 3: the roll readout, e.g. "Mining Lv 2 · 45% · rolled ✓"
  panelClassName?: string; // Phase 3 C5: dealt-card entry variant
  reaction?: string | null; // Phase 3 C8: character reaction key
}) {
  const { ev, game, derived, result } = props;
  const showArt = ev.id === 2 || ev.id === 3 || ev.id === 15 || ev.id === 16;
  return (
    <div className="absolute inset-x-0 bottom-0 z-40" role="dialog" aria-modal="true" aria-label={`Event: ${ev.name}`}>
      <div data-reaction={props.reaction ?? undefined} data-speaker={ev.speaker}
        className={`arch-sheet brass-frame mx-2 mb-2 overflow-hidden bg-[rgba(23,18,51,0.97)] ${props.panelClassName ?? "sheet-in"}`}
        style={{ borderTopColor: ev.speakerColor, boxShadow: `0 0 24px ${ev.speakerColor}44, inset 0 0 0 1px rgba(232,196,124,0.12)` }}>
        {showArt && (
          <div className="bust overflow-hidden">
            <img src={gregDebArt} alt="" className="h-28 w-full object-cover object-[50%_30%] opacity-80" />
          </div>
        )}
        <div className="px-4 pb-4 pt-3">
          <p className="text-xs font-semibold tracking-wide" style={{ color: ev.speakerColor }}>
            {!showArt && <span className="bust mr-1.5 inline-block" aria-hidden>{ev.speaker === "BEEP-3" ? "◉" : ev.speaker === "Guild Clerk" ? "§" : "✦"}</span>}
            {ev.speaker} · {ev.name}
          </p>
          <p className="font-display mt-1 text-[17px] leading-snug">{ev.flavour}</p>
          {game.settings.captions && <p className="mt-1 text-xs text-[var(--dim)]">{ev.caption}</p>}
          {result ? (
            <div role="status" className="mt-3 rounded-xl border border-[var(--brass)] bg-[var(--surface2)] px-3.5 py-3">
              {props.dice && (
                <p data-testid="event-dice" className="tnum dice-roll mb-1.5 text-sm font-semibold text-[var(--brass-hi)]">
                  ⚄ {props.dice}
                </p>
              )}
              <p className="text-[15px] text-[var(--accent)]">{result}</p>
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-2">
              {ev.choices.map((choice, i) => {
                const chance = choice.safe || !choice.skill || choice.dc === undefined
                  ? null
                  : successChance(game, derived, choice.skill, choice.dc, props.checkBonusTemp);
                const gain = Math.round(choice.success.haulPct * 100);
                const loss = Math.round(Math.max(-10, choice.fail.haulPct * 100));
                return (
                  <button key={i} type="button" onClick={() => props.onChoose(i)}
                    aria-label={`${choice.label}${choice.safe ? ", safe option" : `, ${props.debProof ? 100 : chance}% success`}`}
                    className={`arch-btn focus-ring flex min-h-[56px] items-center justify-between gap-3 px-4 py-2.5 text-left ${choice.safe ? "brass-frame bg-[var(--surface2)]" : "candle-glow bg-[var(--accent)] font-semibold text-[var(--on-accent)]"}`}>
                    <span>
                      <span className="block text-[15px]">{choice.label}</span>
                      <span className={`block text-xs ${choice.safe ? "text-[var(--dim)]" : "text-[rgba(58,36,8,0.75)]"}`}>
                        {choice.safe
                          ? `Safe · ${gain > 0 ? `+${gain}% haul` : "no risk"}${choice.success.xp ? ` · +${choice.success.xp} XP` : ""}`
                          : `${choice.skill ? SKILLS[choice.skill].name : ""} check · ${props.debProof ? "Deb-proofed: auto-success" : `${chance}%`} · win +${gain}% / miss ${loss}% max`}
                      </span>
                    </span>
                    <span aria-hidden className="text-lg">{choice.safe ? "☕" : "✦"}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
