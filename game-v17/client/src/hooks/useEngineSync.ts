// useEngineSync — engine/audio lifecycle + scene-state sync, extracted
// from App.tsx (CANNIBALISE-PLAN refactor step 1). Bodies moved
// verbatim; only the wiring (params instead of closure variables) changed.
import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { createEngine, type EngineApi, type SceneState } from "../game/engine";
import { createFallback2D } from "../game/fallback2d";
import { createAudio, type AudioApi } from "../game/audio";
import type { GameState } from "../game/data";
import type { Phase } from "../game/session";

export function useEngineSync(opts: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  engineRef: RefObject<EngineApi | null>;
  audioRef: RefObject<AudioApi | null>;
  gameRef: { current: GameState | null };
  phaseRef: { current: Phase };
  game: GameState | null;
  phase: Phase;
  overlayOpen: boolean;
  gameLoaded: boolean;
  setEngineMode: (mode: string) => void;
  setCaption: Dispatch<SetStateAction<string>>;
  toast: (text: string, color?: string) => void;
}) {
  const {
    canvasRef, engineRef, audioRef, gameRef, phaseRef, game, phase,
    overlayOpen, gameLoaded, setEngineMode, setCaption, toast,
  } = opts;

  // ---- engine + audio boot (after save loads, when the canvas exists) ----
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!gameLoaded || !canvas || engineRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const forced2d = params.get("void2d") === "1";
    // SX-02: engine lifecycle with a working context-loss path. `losses`
    // counts losses since the last successful restore and RESETS on
    // webglcontextrestored — a transient loss never permanently degrades
    // the session.
    let losses = 0;
    let active: EngineApi | null = null;
    let fallbackFromLoss = false;
    let tornDown = false;

    const syncEngine = (e: EngineApi) => {
      const s = gameRef.current;
      if (!s) return;
      e.setSector(s.sector);
      e.setRigs(s.rigs.mk1, s.rigs.mk2, s.rigs.mk3);
      e.setShipTier(s.shipTier);
      e.setReducedMotion(s.settings.reducedMotion);
      e.setBatterySaver(s.settings.batterySaver);
      const map: Record<Phase, SceneState> = { idle: "idle", flight: "flight", mine: "mine", event: "event", report: "return" };
      e.setSceneState(map[phaseRef.current]);
    };
    const startFallback = (reason: string) => {
      const e = createFallback2D(canvas);
      active = e;
      engineRef.current = e;
      setEngineMode(`2d-fallback (${reason})`);
      syncEngine(e);
    };
    const startWebGL = () => {
      try {
        const e = createEngine(canvas);
        active = e;
        engineRef.current = e;
        fallbackFromLoss = false;
        setEngineMode(e.probe().mode);
        syncEngine(e);
      } catch {
        startFallback("WebGL unavailable");
      }
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      losses++;
      toast("Relighting the candles…");
      if (forced2d || fallbackFromLoss || !active) return;
      // The engine's own listener has already stopped its render loop.
      // Free its GPU resources but keep the context restorable (no
      // forceContextLoss), then engage the 2D fallback — which mounts on
      // a fresh canvas, since this one can never host a 2D context.
      active.dispose({ keepContext: true });
      fallbackFromLoss = true;
      startFallback("context lost");
    };
    const onRestored = () => {
      const hadLoss = losses > 0;
      losses = 0;
      if (!hadLoss || !fallbackFromLoss || tornDown) return;
      // Rebuild the WebGL engine via the normal setup path and return to
      // WebGL rendering; disposing the fallback unhides this canvas.
      active?.dispose();
      startWebGL();
      toast("The candles are lit again.");
    };
    if (forced2d) startFallback("forced");
    else startWebGL();
    // QA probe hook: exposes engine.probe() for the verification
    // harness's draw-call budget checks (UI-GAMEY-SPEC §D.4).
    (window as unknown as { __vcProbe?: unknown }).__vcProbe = () => engineRef.current?.probe() ?? null;
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    const audio = createAudio();
    audio.onCaption = (text) => {
      setCaption(text);
      window.setTimeout(() => setCaption((c) => (c === text ? "" : c)), 3200);
    };
    audioRef.current = audio;
    return () => {
      tornDown = true;
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      active?.dispose();
      audio.dispose();
      engineRef.current = null;
      audioRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameLoaded]);

  // Sync engine/audio with game + phase
  useEffect(() => {
    if (!game) return;
    const e = engineRef.current;
    if (e) {
      e.setSector(game.sector);
      e.setRigs(game.rigs.mk1, game.rigs.mk2, game.rigs.mk3);
      e.setShipTier(game.shipTier);
      e.setReducedMotion(game.settings.reducedMotion);
      e.setBatterySaver(game.settings.batterySaver);
    }
    const a = audioRef.current;
    if (a) {
      a.setSector(game.sector);
      a.setMuted(game.settings.muted);
      a.setCathedral(game.settings.cathedral);
      a.setVolumes(game.settings.music, game.settings.sfx, game.settings.sfx);
      a.setReduced(game.settings.reducedMotion);
    }
  }, [game?.sector, game?.rigs.mk1, game?.rigs.mk2, game?.rigs.mk3, game?.shipTier,
      game?.settings.reducedMotion, game?.settings.batterySaver, game?.settings.muted,
      game?.settings.cathedral, game?.settings.music, game?.settings.sfx, game?.settings.ambience]);

  useEffect(() => {
    phaseRef.current = phase;
    const map: Record<Phase, SceneState> = { idle: "idle", flight: "flight", mine: "mine", event: "event", report: "return" };
    engineRef.current?.setSceneState(map[phase]);
    audioRef.current?.setState(
      phase === "flight" || phase === "mine" ? "expedition" : phase === "event" ? "event" : "idle",
    );
  }, [phase]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    if (overlayOpen) e.pause();
    else e.resume();
  }, [overlayOpen, gameLoaded]);

}
