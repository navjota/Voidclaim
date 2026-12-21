import { useState } from "react";
import { fmtDuration, type GameState } from "../game/data";
import { validateImportState } from "../game/logic";

export function SettingsSheet(props: {
  game: GameState; engineMode: string; padName: string | null;
  mutate: (fn: (s: GameState) => void) => void;
  saveNow: (force?: boolean) => void;
  toast: (t: string, c?: string) => void;
  sfx: (id: "bell" | "uiTap" | "safe") => void;
  onHelp: () => void;
  onReset: () => Promise<void>;
}) {
  const { game } = props;
  const [exportText, setExportText] = useState("");
  const [importText, setImportText] = useState("");
  const [confirmImport, setConfirmImport] = useState(false);
  const [resetArmed, setResetArmed] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  // Echo presets write exact cathedral values; the stored number is never
  // rewritten on load — the highlight is just the nearest preset to it.
  const nearestEcho = [35, 55, 70].reduce(
    (best, v) => (Math.abs(v - game.settings.cathedral) < Math.abs(best - game.settings.cathedral) ? v : best),
    70,
  );
  const set = (patch: Partial<GameState["settings"]>) => {
    props.mutate((st) => { st.settings = { ...st.settings, ...patch }; });
    props.saveNow(true);
  };
  const slider = (label: string, value: number, onChange: (v: number) => void, hint?: string) => (
    <label className="arch-wide brass-frame mb-2 block bg-[var(--surface2)] px-3.5 py-3">
      <span className="flex items-center justify-between text-sm font-semibold">
        {label} <span className="tnum text-[var(--accent)]">{value}%</span>
      </span>
      {hint && <span className="mt-0.5 block text-xs text-[var(--dim)]">{hint}</span>}
      <input type="range" min={0} max={100} value={value} aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[#FFB347]" />
    </label>
  );
  const toggle = (label: string, value: boolean, onChange: (v: boolean) => void, hint?: string) => (
    <button type="button" aria-pressed={value} onClick={() => { onChange(!value); props.sfx("uiTap"); }}
      className="arch-wide brass-frame focus-ring mb-2 flex w-full items-center justify-between gap-3 bg-[var(--surface2)] px-3.5 py-3 text-left">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-[var(--dim)]">{hint}</span>}
      </span>
      <span aria-hidden className={`flex h-8 w-14 shrink-0 items-center rounded-full px-1 ${value ? "justify-end bg-[var(--accent)]" : "justify-start bg-[var(--border)]"}`}>
        <span className="h-6 w-6 rounded-full bg-[#F6ECD8]" />
      </span>
    </button>
  );
  return (
    <div>
      <button type="button" onClick={props.onHelp}
        className="arch-btn candle-glow focus-ring mb-3 flex w-full items-center justify-between bg-[var(--accent)] px-4 py-3.5 text-left text-base font-bold text-[var(--on-accent)]">
        <span>How to play</span>
        <span aria-hidden className="text-lg">?</span>
      </button>
      {toggle("Mute all sound", game.settings.muted, (v) => set({ muted: v }),
        "Captions keep telling the story either way.")}
      <div className="arch-card brass-frame mb-2 bg-[var(--surface2)] px-3.5 py-3">
        <span className="block text-sm font-semibold">Game feel (juice)</span>
        <span className="mt-2 flex gap-1.5" role="group" aria-label="Game feel">
          {(["full", "calm", "off"] as const).map((mode) => (
            <button key={mode} type="button" aria-pressed={game.settings.gameyJuice === mode}
              onClick={() => set({ gameyJuice: mode })}
              className={`arch-btn focus-ring px-3 py-2 text-sm font-bold capitalize ${game.settings.gameyJuice === mode ? "bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)]"}`}>
              {mode}
            </button>
          ))}
        </span>
        <span className="mt-2 block text-xs text-[var(--dim)]">
          Bursts, shakes and floaters. Calm halves them; off silences the juice (sounds stay).
        </span>
      </div>
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Sound</h3>
      <div className="arch-card brass-frame mb-2 bg-[var(--surface2)] px-3.5 py-3">
        <span className="block text-sm font-semibold">Echo</span>
        <span className="mt-2 flex gap-1.5">
          {([["Cosy", 35], ["Chapel", 55], ["Cathedral", 70]] as [string, number][]).map(([label, value]) => (
            <button key={label} type="button" aria-pressed={nearestEcho === value}
              onClick={() => set({ cathedral: value })}
              className={`arch-btn focus-ring px-3 py-2 text-sm font-bold ${nearestEcho === value ? "bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)]"}`}>
              {label}
            </button>
          ))}
        </span>
        <span className="mt-2 block text-xs text-[var(--dim)]">
          How vast the void echoes. Cathedral is the tuned sound the game was mixed for.
        </span>
      </div>
      <button type="button" onClick={() => props.sfx("bell")}
        className="arch-btn brass-frame focus-ring mb-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold">
        Ring the chapel bell (test the echo)
      </button>
      {slider("Music", game.settings.music, (v) => set({ music: v }), "Generative music-box, choir and bells.")}
      {slider("Effects", game.settings.sfx, (v) => set({ sfx: v }))}
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Comfort & access</h3>
      {toggle("Captions", game.settings.captions, (v) => set({ captions: v }), "[Greg snores, contentedly]")}
      {toggle("Reduced motion", game.settings.reducedMotion, (v) => set({ reducedMotion: v }),
        "Calmer camera, fewer particles, fades instead of blooms.")}
      {toggle("Battery saver", game.settings.batterySaver, (v) => set({ batterySaver: v }),
        "30fps, softer resolution, bloom rests.")}
      {toggle("Haptics", game.settings.haptics, (v) => set({ haptics: v }))}
      <div className="arch-wide brass-frame mb-2 flex items-center justify-between bg-[var(--surface2)] px-3.5 py-3">
        <span className="text-sm font-semibold">Text size</span>
        <span className="flex gap-1.5">
          {[100, 115, 130].map((v) => (
            <button key={v} type="button" aria-pressed={game.settings.textScale === v}
              onClick={() => set({ textScale: v })}
              className={`arch-btn focus-ring px-3 py-2 text-sm font-bold ${game.settings.textScale === v ? "bg-[var(--accent)] text-[var(--on-accent)]" : "brass-frame bg-[var(--surface)]"}`}>
              {v}%
            </button>
          ))}
        </span>
      </div>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Renderer: {props.engineMode}. Controller: {props.padName ?? "none connected — touch and keyboard always work"}.
        Keyboard: Space launch/drill · 1–5 panels · Q/E claims · Z/X/C power-ups · Esc close.
      </p>
      <h3 className="font-display mb-2 mt-4 text-base font-bold">Save data</h3>
      <p className="mb-2 text-xs text-[var(--dim)]">
        Autosaves on every action and every 15s. Expeditions {game.stats.expeditions} · hauls {game.stats.hauls} ·
        events {game.stats.events} · play time {fmtDuration(game.stats.playSeconds)}.
      </p>
      <button type="button" aria-expanded={showAdvanced}
        onClick={() => setShowAdvanced(!showAdvanced)}
        className="arch-btn brass-frame focus-ring mb-2 flex w-full items-center justify-between bg-[var(--surface2)] px-4 py-3 text-sm font-semibold">
        <span>Advanced</span>
        <span aria-hidden>{showAdvanced ? "▴" : "▾"}</span>
      </button>
      {showAdvanced && (
        <>
      <button type="button"
        onClick={() => {
          const payload = JSON.stringify({ app: "voidclaim-tycoon", version: 2, exportedAt: new Date().toISOString(), state: game }, null, 1);
          setExportText(payload);
          const blob = new Blob([payload], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "voidclaim-tycoon-save.json";
          a.click();
          URL.revokeObjectURL(url);
          props.toast("Save exported as JSON.");
        }}
        className="arch-btn brass-frame focus-ring mb-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold">
        Export save (JSON download)
      </button>
      {exportText && (
        <textarea readOnly value={exportText} aria-label="Exported save JSON" rows={4}
          className="mb-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[11px]" />
      )}
      <textarea value={importText} onChange={(e) => { setImportText(e.target.value); setConfirmImport(false); }}
        aria-label="Paste save JSON to import" rows={3} placeholder="Paste an exported save here to import…"
        className="mb-2 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[11px]" />
      <button type="button" disabled={!importText.trim()}
        onClick={() => {
          if (!confirmImport) { setConfirmImport(true); return; }
          // SX-07: deep-validate + render-validate the imported state IN
          // MEMORY first (validateImportState runs the full sanitise +
          // derive pipeline). Only a state that survives validation is
          // applied and saved; a rejected import is never persisted in
          // any form and leaves the current game untouched.
          let parsed: unknown;
          try {
            parsed = JSON.parse(importText);
          } catch {
            props.toast("That save file couldn't be read — nothing was changed.");
            setConfirmImport(false);
            return;
          }
          const envelope = parsed as { app?: unknown; state?: unknown } | null;
          const raw = envelope && typeof envelope === "object" && envelope.app === "voidclaim-tycoon"
            ? envelope.state
            : parsed;
          const clean = validateImportState(raw);
          if (!clean) {
            props.toast("That save file couldn't be read — nothing was changed.");
            setConfirmImport(false);
            return;
          }
          props.mutate((st) => { Object.assign(st, clean); });
          props.saveNow(true);
          setImportText("");
          setConfirmImport(false);
          props.toast("Save imported. The candles relight around it.");
        }}
        className="arch-btn brass-frame focus-ring mb-2 w-full bg-[var(--surface2)] px-4 py-3 text-sm font-semibold disabled:opacity-50">
        {confirmImport ? "Tap again to replace current save" : "Import save"}
      </button>
        </>
      )}
      <button type="button"
        onClick={() => {
          if (!resetArmed) { setResetArmed(true); return; }
          void props.onReset();
        }}
        className={`arch-btn focus-ring mt-2 w-full px-4 py-3 text-sm font-bold ${resetArmed ? "bg-[#8A2A3A] text-white" : "brass-frame bg-[var(--surface2)] text-[var(--rose)]"}`}>
        {resetArmed ? "Tap again — erase company and start over?" : "Reset company"}
      </button>
    </div>
  );
}
