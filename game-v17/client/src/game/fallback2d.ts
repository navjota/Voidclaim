// Robust 2D canvas fallback — same API as VoidEngine, full game loop,
// used when WebGL2 fails, context is lost repeatedly, or ?void2d=1.
// The game must never blank-screen.
import type { EngineApi, EventActor, SceneState } from "./engine";
import { EFFECT_PRESETS, type PresetId } from "./presets";

const SECTOR_SKIES = [
  ["#120E2A", "#3B2A7A", "#8A4A5E", "#6B5A4E"],
  ["#071423", "#2E7FA8", "#7FE8C8", "#7D95A8"],
  ["#140B2E", "#6A3DF0", "#C44FD8", "#4A3A66"],
  ["#171208", "#8A6A3A", "#A87A6A", "#6E6250"],
];

export function createFallback2D(sourceCanvas: HTMLCanvasElement): EngineApi {
  // SX-02: a canvas's context mode is locked for life — a canvas that has
  // hosted WebGL returns null from getContext("2d"). When that happens,
  // mount the fallback on a NEW canvas created for 2D mode, inserted in
  // place of the WebGL canvas (which is hidden until dispose restores it).
  let canvas = sourceCanvas;
  let hiddenCanvas: HTMLCanvasElement | null = null;
  if (!sourceCanvas.getContext("2d")) {
    const fresh = document.createElement("canvas");
    fresh.className = sourceCanvas.className;
    fresh.setAttribute("aria-hidden", "true");
    sourceCanvas.parentNode?.insertBefore(fresh, sourceCanvas);
    sourceCanvas.style.display = "none";
    canvas = fresh;
    hiddenCanvas = sourceCanvas;
  }
  const rawCtx = canvas.getContext("2d");
  if (!rawCtx) {
    if (hiddenCanvas) {
      hiddenCanvas.style.display = "";
      canvas.remove();
    }
    throw new Error("Voidclaim: 2D fallback context unavailable");
  }
  const ctx: CanvasRenderingContext2D = rawCtx;
  let w = 390, h = 460, dpr = 1;
  let sector = 0;
  let state: SceneState = "idle";
  let actor: EventActor = null;
  let rigs = { mk1: 0, mk2: 0, mk3: 0 };
  let drill = 0;
  let shakeAmt = 0;
  let reduced = false;
  let battery = false;
  let paused = false;
  let disposed = false;
  let rafId = 0;
  let t = 0;
  let last = performance.now();
  let fps = 60;
  const stars = Array.from({ length: 130 }, (_, i) => ({
    x: ((i * 73.7) % 100) / 100, y: ((i * 41.3) % 100) / 100, r: 0.6 + ((i * 13) % 10) / 6, tw: i * 0.7,
  }));
  const sparks: { x: number; y: number; vx: number; vy: number; life: number; color: string }[] = [];

  function resize() {
    w = canvas.clientWidth || 390;
    h = canvas.clientHeight || 460;
    dpr = Math.min(window.devicePixelRatio || 1, battery ? 1.25 : 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  function arch(x: number, y: number, aw: number, ah: number, fill: string) {
    ctx.beginPath();
    ctx.moveTo(x - aw / 2, y);
    ctx.lineTo(x - aw / 2, y - ah * 0.55);
    ctx.quadraticCurveTo(x - aw / 2, y - ah * 0.9, x, y - ah);
    ctx.quadraticCurveTo(x + aw / 2, y - ah * 0.9, x + aw / 2, y - ah * 0.55);
    ctx.lineTo(x + aw / 2, y);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function drawRig(x: number, y: number, scale: number, mk: number, phase: number) {
    const bob = reduced ? 0 : Math.sin(t * 1.4 + phase) * 3;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(scale, scale);
    // legs
    ctx.strokeStyle = "#B98A44"; ctx.lineWidth = 4; ctx.lineCap = "round";
    for (const dx of [-16, 0, 16]) {
      ctx.beginPath(); ctx.moveTo(dx * 0.5, 6); ctx.lineTo(dx, 26); ctx.stroke();
      ctx.fillStyle = "#E8C47C";
      ctx.beginPath(); ctx.arc(dx, 28, 4, 0, Math.PI * 2); ctx.fill();
    }
    arch(0, 10, 42, 72, mk === 3 ? "#6A2A6E" : "#F2E6D0");
    arch(0, 4, 24, 46, mk === 2 ? "#6FE7E0" : "#FFB347");
    // rose window
    ctx.fillStyle = "#FF8FB3";
    ctx.beginPath(); ctx.arc(0, -46, 9, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#E8C47C"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(0, -46, 9, 0, Math.PI * 2); ctx.stroke();
    // spire + beacon
    ctx.fillStyle = "#2E1A47";
    ctx.beginPath(); ctx.moveTo(-9, -62); ctx.lineTo(0, -92); ctx.lineTo(9, -62); ctx.closePath(); ctx.fill();
    const pulse = 3.4 + (reduced ? 0 : Math.sin(t * 6.28 + phase) * 1.1);
    ctx.fillStyle = "#FFB347";
    ctx.shadowColor = "#FFB347"; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(0, -96, pulse, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }
  function drawShip(x: number, y: number, scale: number, body: string, flip = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * flip, scale);
    // flame
    const fl = state === "flight" ? 34 : 18;
    const grad = ctx.createLinearGradient(-24, 0, -24 - fl, 0);
    grad.addColorStop(0, "rgba(255,201,138,0.95)");
    grad.addColorStop(1, "rgba(255,122,40,0)");
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.moveTo(-22, -7); ctx.lineTo(-24 - fl, 2); ctx.lineTo(-22, 10); ctx.closePath(); ctx.fill();
    // egg hull
    ctx.fillStyle = body;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 25, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#B98A44"; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(0, 0, 30, 25, 0, 0, Math.PI * 2); ctx.stroke();
    // rose canopy
    ctx.fillStyle = "#6FE7E0";
    ctx.shadowColor = "#6FE7E0"; ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.arc(9, -9, 12, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#E8C47C";
    ctx.beginPath(); ctx.arc(9, -9, 12, 0, Math.PI * 2); ctx.stroke();
    // spire + candle
    ctx.fillStyle = "#2E1A47";
    ctx.beginPath(); ctx.moveTo(-14, -20); ctx.lineTo(-8, -44); ctx.lineTo(-2, -20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#FFB347";
    ctx.beginPath(); ctx.arc(-8, -48, 3.6, 0, Math.PI * 2); ctx.fill();
    // fin
    arch(-16, 24, 10, 30, body);
    ctx.restore();
  }
  function drawGreg(x: number, y: number, scale: number) {
    ctx.save();
    ctx.translate(x, y + (reduced ? 0 : Math.sin(t * 0.55) * 6));
    ctx.scale(scale, scale);
    ctx.fillStyle = "#2A3A7A";
    ctx.beginPath(); ctx.ellipse(0, 0, 92, 40, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#D8E2FF";
    ctx.beginPath(); ctx.ellipse(4, 14, 78, 28, 0, 0, Math.PI * 2); ctx.fill();
    // fluke
    ctx.fillStyle = "#2A3A7A";
    ctx.beginPath(); ctx.moveTo(-84, -4); ctx.lineTo(-124, -34); ctx.lineTo(-116, 6); ctx.lineTo(-126, 34); ctx.closePath(); ctx.fill();
    // chapel arches on back
    for (let i = 0; i < 3; i++) {
      arch(-34 + i * 32, -34, 24, 40, "#F2E6D0");
      arch(-34 + i * 32, -36, 13, 26, "#FFB347");
    }
    // eye + blush
    ctx.fillStyle = "#120E2A";
    ctx.beginPath(); ctx.arc(62, -8, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,143,179,0.8)";
    ctx.beginPath(); ctx.ellipse(52, 6, 11, 7, 0, 0, Math.PI * 2); ctx.fill();
    // snore rings
    ctx.strokeStyle = "rgba(111,231,224,0.8)"; ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const r = 7 + i * 7 + (reduced ? 0 : Math.sin(t * 1.8 - i) * 2);
      ctx.beginPath(); ctx.arc(96 + i * 13, -22 - i * 11, Math.max(3, r), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  function frame(now: number) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    if (paused || document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (dt > 0) fps = fps * 0.95 + (1 / dt) * 0.05;
    t += dt;
    const sky = SECTOR_SKIES[sector % SECTOR_SKIES.length]!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (shakeAmt > 0.1 && !reduced) {
      ctx.translate((Math.random() - 0.5) * shakeAmt, (Math.random() - 0.5) * shakeAmt);
      shakeAmt *= 0.86;
    }
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, sky[0]!); grad.addColorStop(0.65, sky[1]!); grad.addColorStop(1, sky[0]!);
    ctx.fillStyle = grad;
    ctx.fillRect(-20, -20, w + 40, h + 40);
    // nebula blobs + pane leading
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = sky[2]!;
    ctx.beginPath(); ctx.ellipse(w * 0.78, h * 0.2, w * 0.42, h * 0.2, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sky[1]!;
    ctx.beginPath(); ctx.ellipse(w * 0.15, h * 0.32, w * 0.38, h * 0.18, -0.3, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(10,6,26,0.35)"; ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) {
      ctx.beginPath(); ctx.moveTo((w / 5) * i, 0); ctx.quadraticCurveTo((w / 5) * i + 18, h / 2, (w / 5) * i, h); ctx.stroke();
    }
    // stars
    for (const s of stars) {
      const tw = reduced ? 0.85 : 0.55 + Math.sin(t * 2 + s.tw) * 0.4;
      ctx.fillStyle = `rgba(255,246,232,${tw})`;
      ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2); ctx.fill();
    }
    // sleepy planet
    ctx.save();
    ctx.beginPath(); ctx.arc(w * 0.16, h * 0.18, 44, 0, Math.PI * 2); ctx.clip();
    const bands = ["#8a6ac8", "#c8a8e8", "#6a4aa8", "#e8c8f0", "#7a5ab8"];
    bands.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(w * 0.16 - 46, h * 0.18 - 46 + i * 19, 92, 19); });
    ctx.restore();
    ctx.strokeStyle = "rgba(232,196,124,0.6)"; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(w * 0.16, h * 0.18, 62, 15, -0.35, 0, Math.PI * 2); ctx.stroke();

    // hero asteroid
    const hx = w * 0.44, hy = h * 0.56, hr = Math.min(w, h) * 0.30;
    ctx.fillStyle = sky[3]!;
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const rr = hr * (0.86 + Math.sin(a * 3.1 + 1.7) * 0.1 + Math.cos(a * 5.3) * 0.06);
      const px = hx + Math.cos(a) * rr, py = hy + Math.sin(a) * rr * 0.88;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    for (const [cx, cy, cr] of [[-0.3, -0.2, 0.16], [0.35, 0.25, 0.2], [0.1, -0.45, 0.12]] as const) {
      ctx.beginPath(); ctx.ellipse(hx + cx * hr, hy + cy * hr, cr * hr, cr * hr * 0.7, 0, 0, Math.PI * 2); ctx.fill();
    }
    // ore glints
    const glintCols = ["#E08A4C", "#5FD4C4", "#8FC7FF", "#FF4FD8"];
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4, rr = hr * (0.35 + ((i * 37) % 50) / 90);
      ctx.fillStyle = glintCols[i % 4]!;
      ctx.shadowColor = glintCols[i % 4]!; ctx.shadowBlur = 8;
      ctx.save();
      ctx.translate(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.8);
      ctx.rotate(a);
      ctx.fillRect(-3.5, -3.5, 7, 7);
      ctx.restore();
    }
    ctx.shadowBlur = 0;
    // door in the rock
    arch(hx - hr * 0.55, hy + hr * 0.42, 26, 44, "#6A2A6E");
    ctx.strokeStyle = "#E8C47C"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hx - hr * 0.55 + 7, hy + hr * 0.42 - 20, 2.6, 0, Math.PI * 2); ctx.stroke();

    // rigs around hero
    const rigList = [...Array(Math.min(6, rigs.mk3)).fill(3), ...Array(Math.min(6, rigs.mk2)).fill(2), ...Array(Math.min(6, rigs.mk1)).fill(1)].slice(0, 6);
    const spots: [number, number][] = [[0.14, 0.34], [0.76, 0.3], [0.1, 0.72], [0.82, 0.68], [0.45, 0.16], [0.66, 0.14]];
    rigList.forEach((mk, i) => {
      const spot = spots[i] ?? [0.5, 0.5];
      drawRig(w * spot[0], h * spot[1], Math.min(w, 520) / 520, mk as number, i * 1.37);
    });

    // actors
    if (actor === "greg") drawGreg(w * 0.72, h * 0.3, Math.min(w, 520) / 560);
    if (actor === "deb") drawShip(w * 0.8, h * 0.3 + (reduced ? 0 : Math.sin(t * 1.3) * 5), 1.05, "#8A2A5E", -1);

    // ship
    let sx = w * 0.74, sy = h * 0.58;
    if (state === "flight") {
      const a = t * 0.55;
      sx = w * 0.5 + Math.cos(a) * w * 0.34;
      sy = h * 0.44 + Math.sin(a * 1.3) * h * 0.16;
    } else if (state === "mine" || state === "event") { sx = w * 0.78; sy = h * 0.46; }
    sy += reduced ? 0 : Math.sin(t * 1.6) * 5;
    if (state === "mine") {
      const tx = hx + hr * 0.55, ty = hy - hr * 0.25;
      ctx.strokeStyle = `rgba(255,226,176,${0.65 + drill * 0.35})`;
      ctx.lineWidth = 2.5 + drill * 4;
      ctx.shadowColor = "#FFB347"; ctx.shadowBlur = 12 + drill * 16;
      ctx.beginPath(); ctx.moveTo(sx - 18, sy + 8); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.shadowBlur = 0;
      if (!reduced && Math.random() < 0.75) {
        sparks.push({ x: tx, y: ty, vx: (Math.random() - 0.3) * 130, vy: -Math.random() * 110, life: 0.7, color: drill > 0.4 ? "#FFD98A" : "#E08A4C" });
      }
    }
    drawShip(sx, sy, 1.12, "#F2E6D0", -1);
    drill = Math.max(0, drill - dt * 0.55);

    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]!;
      p.life -= dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 60 * dt;
      if (p.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.min(1, p.life * 1.6);
      ctx.beginPath(); ctx.arc(p.x, p.y, 2.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // candle vignette
    const vg = ctx.createRadialGradient(w / 2, h * 0.55, h * 0.25, w / 2, h * 0.55, h * 0.95);
    vg.addColorStop(0, "rgba(255,179,71,0.05)");
    vg.addColorStop(1, "rgba(6,3,18,0.5)");
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  }
  rafId = requestAnimationFrame(frame);

  return {
    setSector(s: number) { sector = s; },
    setSceneState(s: SceneState) { state = s; },
    setRigs(mk1, mk2, mk3) { rigs = { mk1, mk2, mk3 }; },
    setShipTier() { /* silhouette unchanged in 2D */ },
    setEventActor(a: EventActor) { actor = a; },
    setDrill(i: number) { drill = Math.min(1, Math.max(drill, i)); },
    burst(color: string, count = 36) {
      for (let i = 0; i < (reduced ? 8 : count); i++) {
        sparks.push({
          x: w * 0.6, y: h * 0.45,
          vx: (Math.random() - 0.5) * 260, vy: -Math.random() * 200,
          life: 0.9 + Math.random() * 0.7, color,
        });
      }
    },
    shake(amount: number) { shakeAmt = Math.min(14, shakeAmt + amount * 16); },
    // C3 fallback parity: the 2D layout is known, so world→screen is a
    // fixed linear map tuned to where the fallback draws the ship/hero.
    worldToScreen(x: number, y: number, _z: number) {
      return {
        x: Math.min(96, Math.max(4, 50 + x * 5.2)),
        y: Math.min(92, Math.max(6, 54 - y * 6.5)),
      };
    },
    spawnPreset(presetId: PresetId, opts?: { countScale?: number }) {
      const p = EFFECT_PRESETS[presetId];
      if (!p) return;
      const scale = (opts?.countScale ?? 1) * (battery ? 0.5 : 1);
      const count = Math.max(1, Math.round(p.count * scale * 0.6));
      const ax = p.anchor === "ship" ? w * 0.72 : p.anchor === "laser" ? w * 0.6 : w * 0.44;
      const ay = p.anchor === "ship" ? h * 0.48 : p.anchor === "laser" ? h * 0.45 : h * 0.56;
      for (let i = 0; i < (reduced ? Math.min(8, count) : count); i++) {
        const a = (i / Math.max(1, count)) * Math.PI * 2;
        sparks.push({
          x: ax, y: ay,
          vx: Math.cos(a) * (60 + Math.random() * 120), vy: Math.sin(a) * 90 - 60,
          life: 0.7 + Math.random() * 0.6, color: p.color,
        });
      }
      if (p.trauma && !reduced) shakeAmt = Math.min(14, shakeAmt + p.trauma * 10);
    },
    setReducedMotion(v: boolean) { reduced = v; },
    setBatterySaver(v: boolean) { battery = v; resize(); },
    pause() { paused = true; },
    resume() { paused = false; last = performance.now(); },
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      // SX-02: if we mounted on a fresh canvas, remove it and unhide the
      // WebGL canvas so a rebuilt WebGL engine can take over again.
      if (hiddenCanvas) {
        canvas.remove();
        hiddenCanvas.style.display = "";
        hiddenCanvas = null;
      }
    },
    probe() { return { drawCalls: 0, triangles: 0, fps: Math.round(fps), mode: "2d-fallback" }; },
  };
}
