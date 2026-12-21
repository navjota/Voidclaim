// VoidEngine — WebGL2/Three.js renderer for Voidclaim Tycoon.
// Gothic-cute PBR: candle-warm chapel rigs vs cold violet void, stained-glass
// nebula sky, sleepy planet, Pebble ship, Deb rival, Greg space whale.
// Bundled three@0.170.0 (route logged in DATA-PLAN.md); 2D fallback separate.
import * as THREE from "three";
import { EFFECT_PRESETS, type PresetId } from "./presets";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

export type SceneState = "idle" | "flight" | "mine" | "event" | "return" | "prestige";
export type EventActor = "greg" | "deb" | null;

export interface EngineApi {
  setSector(sector: number): void;
  setSceneState(state: SceneState): void;
  setRigs(mk1: number, mk2: number, mk3: number): void;
  setShipTier(tier: number): void;
  setEventActor(actor: EventActor): void;
  setDrill(intensity: number): void; // 0..1 tap-drill glow/shake
  burst(color: string, count?: number): void;
  shake(amount: number): void;
  // UI-GAMEY-SPEC C3: project a world position to DOM percentages
  // (null when behind the camera). Scratch-vector based: no allocation.
  worldToScreen(x: number, y: number, z: number): { x: number; y: number } | null;
  // §B.3/B.7: spawn an ECS effect from a registry preset row.
  spawnPreset(presetId: PresetId, opts?: { countScale?: number }): void;
  setReducedMotion(v: boolean): void;
  setBatterySaver(v: boolean): void;
  pause(): void;
  resume(): void;
  // keepContext: free GPU resources but leave the WebGL context restorable
  // (used on the context-loss path, where forceContextLoss would prevent
  // the browser from ever firing webglcontextrestored).
  dispose(options?: { keepContext?: boolean }): void;
  probe(): { drawCalls: number; triangles: number; fps: number; mode: string };
}

interface Palette {
  skyTop: string; skyBottom: string; nebA: string; nebB: string;
  rock: string; rockHi: string; sun: string; fog: string; hemiSky: string;
}
const PALETTES: Palette[] = [
  { skyTop: "#120E2A", skyBottom: "#241640", nebA: "#3B2A7A", nebB: "#8A4A5E", rock: "#6B5A4E", rockHi: "#A88A70", sun: "#FFE8C8", fog: "#241640", hemiSky: "#3B2A7A" },
  { skyTop: "#071423", skyBottom: "#12344D", nebA: "#2E7FA8", nebB: "#7FE8C8", rock: "#7D95A8", rockHi: "#D8F2FF", sun: "#D8F2FF", fog: "#12344D", hemiSky: "#2E7FA8" },
  { skyTop: "#140B2E", skyBottom: "#2A1450", nebA: "#6A3DF0", nebB: "#C44FD8", rock: "#4A3A66", rockHi: "#9A7FD8", sun: "#E6DDFF", fog: "#2A1450", hemiSky: "#6A3DF0" },
  { skyTop: "#171208", skyBottom: "#2E2113", nebA: "#8A6A3A", nebB: "#A87A6A", rock: "#6E6250", rockHi: "#C4A87A", sun: "#FFD9A0", fog: "#2E2113", hemiSky: "#8A6A3A" },
];

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Patch 3: the sky gradient/noise shader is baked to an equirect texture
// whenever the palette changes (bakeSky below) and the dome samples that
// texture per frame — one texture fetch instead of ~4 noise evaluations
// plus atan per pixel, every frame, at full DPR.
const SKY_BAKE_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const SKY_BAKE_FRAG = `
varying vec2 vUv;
uniform vec3 uTop; uniform vec3 uBottom; uniform vec3 uNebA; uniform vec3 uNebB; uniform float uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
void main(){
  // Reconstruct the dome direction for this texel. The mapping matches
  // THREE.SphereGeometry's uv layout, so the dome samples the bake 1:1.
  float theta = (1.0 - vUv.y) * 3.14159265;
  float phi = vUv.x * 6.28318531;
  vec3 vDir = vec3(-cos(phi) * sin(theta), cos(theta), sin(phi) * sin(theta));
  float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uBottom, uTop, pow(h, 0.8));
  vec2 p = vDir.xy * 2.2 + vec2(vDir.z * 1.3, uTime * 0.004);
  float n = noise(p) * 0.6 + noise(p * 2.3) * 0.4;
  col += uNebA * smoothstep(0.45, 0.95, n) * 0.34;
  col += uNebB * smoothstep(0.62, 1.0, noise(p * 1.4 + 7.0)) * 0.2;
  // stained-glass panes: voronoi-ish cells with dark leading
  vec2 g = vec2(atan(vDir.x, vDir.z) * 3.0, vDir.y * 4.0);
  vec2 cell = fract(g) - 0.5;
  float edge = smoothstep(0.46, 0.5, max(abs(cell.x), abs(cell.y)));
  float pane = hash(floor(g));
  col *= 0.92 + pane * 0.16;
  col = mix(col, col * 0.45, edge * 0.32);
  gl_FragColor = vec4(col, 1.0);
}`;
const SKY_SAMPLE_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const SKY_SAMPLE_FRAG = `varying vec2 vUv; uniform sampler2D uMap; void main(){ gl_FragColor = texture2D(uMap, vUv); }`;

export function createEngine(canvas: HTMLCanvasElement): EngineApi {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // probe() honesty fix: with the composer, info auto-resets per pass
  // and probe() only ever saw the final fullscreen quad. Accumulate
  // across the frame's passes and reset once per frame in animate().
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x241640, 0.011);
  const camera = new THREE.PerspectiveCamera(44, 1, 0.1, 300);
  camera.position.set(0, 3.2, 26);

  const rand = mulberry(20261220);

  // ---- shared materials (stylised PBR) ----
  const M = {
    brass: new THREE.MeshStandardMaterial({ color: 0x8a6a34, metalness: 0.9, roughness: 0.35 }),
    brassTrim: new THREE.MeshStandardMaterial({ color: 0xe8c47c, metalness: 0.9, roughness: 0.28 }),
    ceramic: new THREE.MeshStandardMaterial({ color: 0xf2e6d0, metalness: 0, roughness: 0.45 }),
    velvet: new THREE.MeshStandardMaterial({ color: 0x6a2a6e, metalness: 0.1, roughness: 0.85 }),
    plum: new THREE.MeshStandardMaterial({ color: 0x8a2a5e, metalness: 0.1, roughness: 0.6 }),
    candle: new THREE.MeshStandardMaterial({ color: 0xffb347, emissive: 0xff9a2a, emissiveIntensity: 2.2, roughness: 0.2 }),
    glassWarm: new THREE.MeshStandardMaterial({ color: 0xffc98a, emissive: 0xffa640, emissiveIntensity: 1.5, roughness: 0.15 }),
    glassRose: new THREE.MeshStandardMaterial({ color: 0xff8fb3, emissive: 0xff5f9e, emissiveIntensity: 1.4, roughness: 0.15 }),
    glassTeal: new THREE.MeshStandardMaterial({ color: 0x6fe7e0, emissive: 0x2ec8c0, emissiveIntensity: 1.3, roughness: 0.15 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x8a7460, roughness: 0.95, flatShading: true, vertexColors: true }),
    rockPlain: new THREE.MeshStandardMaterial({ color: 0x5a4a52, roughness: 0.95, flatShading: true }),
    greg: new THREE.MeshStandardMaterial({ color: 0x2a3a7a, roughness: 0.6, emissive: 0x1a2a6a, emissiveIntensity: 0.35 }),
    gregBelly: new THREE.MeshStandardMaterial({ color: 0xd8e2ff, roughness: 0.7 }),
    crystal: new THREE.MeshStandardMaterial({ color: 0xff4fd8, emissive: 0xd81fb8, emissiveIntensity: 1.6, roughness: 0.1 }),
    oreIron: new THREE.MeshStandardMaterial({ color: 0xe08a4c, emissive: 0x9a4a1a, emissiveIntensity: 0.7, roughness: 0.4 }),
    oreNickel: new THREE.MeshStandardMaterial({ color: 0x5fd4c4, emissive: 0x1a8a7a, emissiveIntensity: 0.7, roughness: 0.3 }),
    oreTi: new THREE.MeshStandardMaterial({ color: 0x8fc7ff, emissive: 0x2a6ac8, emissiveIntensity: 0.7, roughness: 0.2 }),
    flame: new THREE.MeshBasicMaterial({ color: 0xffc98a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }),
    laser: new THREE.MeshBasicMaterial({ color: 0xffe2b0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }),
  };

  // ---- sky dome + stars + planet ----
  const skyUniforms = {
    uTop: { value: new THREE.Color(PALETTES[0]!.skyTop) },
    uBottom: { value: new THREE.Color(PALETTES[0]!.skyBottom) },
    uNebA: { value: new THREE.Color(PALETTES[0]!.nebA) },
    uNebB: { value: new THREE.Color(PALETTES[0]!.nebB) },
    uTime: { value: 0 },
  };
  // Patch 3: bake the sky shader into this equirect texture on palette
  // change; the dome below only samples it. Linear values are stored raw
  // (NoColorSpace) so the composer/direct paths see exactly what the old
  // per-pixel shader produced.
  const skyBakeTarget = new THREE.WebGLRenderTarget(1024, 512, {
    depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
  });
  const skyBakeScene = new THREE.Scene();
  const skyBakeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  skyBakeScene.add(new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({ vertexShader: SKY_BAKE_VERT, fragmentShader: SKY_BAKE_FRAG, uniforms: skyUniforms, depthWrite: false, depthTest: false }),
  ));
  function bakeSky() {
    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(skyBakeTarget);
    renderer.render(skyBakeScene, skyBakeCamera);
    renderer.setRenderTarget(prevTarget);
  }
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(120, 32, 20),
    new THREE.ShaderMaterial({ vertexShader: SKY_SAMPLE_VERT, fragmentShader: SKY_SAMPLE_FRAG, uniforms: { uMap: { value: skyBakeTarget.texture } }, side: THREE.BackSide, depthWrite: false, fog: false }),
  );
  sky.renderOrder = -10;
  scene.add(sky);
  bakeSky();

  function makeStars(count: number, size: number, radius: number) {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const v = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize().multiplyScalar(radius);
      pos.set([v.x, v.y, Math.min(v.z, -10)], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: 0xfff6e8, size, sizeAttenuation: true, transparent: true, opacity: 0.9, fog: false, depthWrite: false });
    const pts = new THREE.Points(geo, mat);
    pts.renderOrder = -9;
    return pts;
  }
  const stars = [makeStars(160, 0.55, 95), makeStars(110, 0.85, 85), makeStars(60, 1.3, 75)];
  stars.forEach((s) => scene.add(s));

  // sleepy planet with bands
  const planetCanvas = document.createElement("canvas");
  planetCanvas.width = 256; planetCanvas.height = 128;
  const pctx = planetCanvas.getContext("2d")!;
  const bands = ["#8a6ac8", "#c8a8e8", "#6a4aa8", "#e8c8f0", "#7a5ab8", "#b898e0", "#5a3a98"];
  bands.forEach((c, i) => { pctx.fillStyle = c; pctx.fillRect(0, (i * 128) / bands.length, 256, 128 / bands.length + 1); });
  pctx.fillStyle = "rgba(255,143,179,0.8)";
  pctx.beginPath(); pctx.ellipse(180, 78, 34, 13, 0, 0, Math.PI * 2); pctx.fill();
  const planetTex = new THREE.CanvasTexture(planetCanvas);
  planetTex.colorSpace = THREE.SRGBColorSpace;
  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(11, 40, 28),
    new THREE.MeshStandardMaterial({ map: planetTex, roughness: 0.85, emissive: 0x2a1a4a, emissiveIntensity: 0.25 }),
  );
  planet.position.set(-26, 13, -58);
  scene.add(planet);
  const planetRing = new THREE.Mesh(
    new THREE.TorusGeometry(15.5, 0.35, 8, 64),
    new THREE.MeshStandardMaterial({ color: 0xe8c47c, metalness: 0.6, roughness: 0.4, transparent: true, opacity: 0.55 }),
  );
  planetRing.position.copy(planet.position);
  planetRing.rotation.x = Math.PI / 2.4;
  scene.add(planetRing);

  // ---- lights ----
  const sun = new THREE.DirectionalLight(0xffe8c8, 2.3);
  sun.position.set(18, 22, 14);
  scene.add(sun);
  const hemi = new THREE.HemisphereLight(0x3b2a7a, 0x171233, 0.85);
  scene.add(hemi);
  scene.add(new THREE.AmbientLight(0x8e86b8, 0.35));
  const candleLight = new THREE.PointLight(0xffb347, 260, 34, 2);
  candleLight.position.set(0, 4, 6);
  scene.add(candleLight);
  const eventLight = new THREE.PointLight(0xff8fb3, 0, 40, 2);
  eventLight.position.set(9, 5, 4);
  scene.add(eventLight);

  // ---- hero asteroid (seeded jitter + vertex colour veins) ----
  function asteroidGeometry(radius: number, detail: number, seed: number) {
    const geo = new THREE.IcosahedronGeometry(radius, detail);
    const r = mulberry(seed);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const base = new THREE.Color(0xffffff);
    const vein = new THREE.Color(0xffc98a);
    const v = new THREE.Vector3();
    const craters = Array.from({ length: 5 }, () => new THREE.Vector3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize());
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const n = v.clone().normalize();
      const fbm = Math.sin(n.x * 5.1 + seed) * 0.4 + Math.sin(n.y * 7.3) * 0.35 + Math.sin(n.z * 6.2) * 0.25;
      let scale = 0.92 + fbm * 0.13;
      for (const c of craters) {
        const d = n.angleTo(c);
        if (d < 0.55) scale -= (0.55 - d) * 0.22;
      }
      v.copy(n).multiplyScalar(radius * scale);
      pos.setXYZ(i, v.x, v.y * 0.88, v.z);
      const veinAmt = Math.max(0, Math.sin(n.x * 9 + n.y * 13) - 0.82) * 4;
      const col = base.clone().lerp(vein, Math.min(1, veinAmt));
      colors.set([col.r, col.g, col.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const hero = new THREE.Group();
  const heroRock = new THREE.Mesh(asteroidGeometry(5.6, 3, 42), M.rock);
  hero.add(heroRock);
  // ore glints + crystals on hero
  const glintMats = [M.oreIron, M.oreNickel, M.oreTi, M.crystal];
  for (let i = 0; i < 16; i++) {
    const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 1.4 - 0.4, rand() * 1.2 + 0.25).normalize();
    const mat = glintMats[i % glintMats.length]!;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 + rand() * 0.3), mat);
    gem.position.copy(dir.multiplyScalar(5.15));
    gem.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    hero.add(gem);
  }
  // little door + lantern on the hero rock (the Door in the Rock lives here)
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.35, 0.18), M.velvet);
  door.position.set(-3.4, -1.7, 4.35);
  door.rotation.y = -0.5;
  hero.add(door);
  const doorArch = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.09, 8, 20, Math.PI), M.brassTrim);
  doorArch.position.set(-3.4, -1.02, 4.45);
  doorArch.rotation.y = -0.5;
  hero.add(doorArch);
  hero.position.set(0, -0.6, 0);
  scene.add(hero);

  // ---- asteroid field (instanced) ----
  const fieldGeo = asteroidGeometry(1, 1, 7);
  const field = new THREE.InstancedMesh(fieldGeo, M.rockPlain, 34);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 34; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 17 + rand() * 26;
    dummy.position.set(Math.cos(angle) * dist, (rand() - 0.42) * 22, -8 - rand() * 30);
    dummy.rotation.set(rand() * 3, rand() * 3, rand() * 3);
    const sc = 0.7 + rand() * 2.6;
    dummy.scale.set(sc, sc * 0.85, sc);
    dummy.updateMatrix();
    field.setMatrixAt(i, dummy.matrix);
  }
  scene.add(field);
  // distant chapel silhouettes
  for (let i = 0; i < 5; i++) {
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.8, 4.5, 6), M.velvet);
    spire.position.set(-24 + i * 12 + rand() * 4, 2 + rand() * 6, -34 - rand() * 8);
    scene.add(spire);
    const win = new THREE.Mesh(new THREE.CircleGeometry(0.32, 12), M.glassWarm);
    win.position.set(spire.position.x, spire.position.y - 0.6, spire.position.z + 0.85);
    scene.add(win);
  }

  // ---- chapel rig builder ----
  function archShape(w: number, h: number) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(-w / 2, h * 0.55);
    s.quadraticCurveTo(-w / 2, h * 0.88, 0, h);
    s.quadraticCurveTo(w / 2, h * 0.88, w / 2, h * 0.55);
    s.lineTo(w / 2, 0);
    s.closePath();
    return s;
  }
  function buildRig(mk: number): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = mk === 3 ? M.velvet : M.ceramic;
    const body = new THREE.Mesh(
      new THREE.ExtrudeGeometry(archShape(1.5, 2.5), { depth: 1.1, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08 }),
      bodyMat,
    );
    body.position.z = -0.55;
    g.add(body);
    // stained-glass arch window
    const win = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.85, 1.6)), mk === 2 ? M.glassTeal : M.glassWarm);
    win.position.set(0, 0.55, 0.66);
    g.add(win);
    if (mk >= 2) {
      const win2 = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.5, 1.0)), M.glassRose);
      win2.position.set(0, 0.75, 0.67);
      g.add(win2);
    }
    // rose window disc + brass torus + spokes
    const rose = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), M.glassRose);
    rose.add(disc);
    rose.add(new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.05, 8, 24), M.brassTrim));
    for (let i = 0; i < 6; i++) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.64, 0.03), M.brass);
      spoke.rotation.z = (i * Math.PI) / 6;
      rose.add(spoke);
    }
    rose.position.set(0, 2.05, 0.66);
    g.add(rose);
    // spire + candle beacon
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.34, 1.15, 8), M.velvet);
    spire.position.y = 3.0;
    g.add(spire);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), M.candle);
    beacon.position.y = 3.68;
    beacon.name = "beacon";
    g.add(beacon);
    // buttress legs with brass feet
    const legCount = mk === 1 ? 3 : 4;
    for (let i = 0; i < legCount; i++) {
      const a = (i / legCount) * Math.PI * 2 + 0.5;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 1.5, 6), M.brass);
      leg.position.set(Math.cos(a) * 0.85, -0.55, Math.sin(a) * 0.85);
      leg.rotation.z = Math.cos(a) * 0.42;
      leg.rotation.x = -Math.sin(a) * 0.42;
      g.add(leg);
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), M.brassTrim);
      foot.position.set(Math.cos(a) * 1.18, -1.28, Math.sin(a) * 1.18);
      g.add(foot);
    }
    // rotating drill
    const drill = new THREE.Mesh(new THREE.ConeGeometry(0.3, 1.3, 10), M.brassTrim);
    drill.rotation.x = Math.PI;
    drill.position.y = -1.15;
    drill.name = "drill";
    g.add(drill);
    if (mk === 3) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.09, 8, 32), M.brassTrim);
      ring.rotation.x = Math.PI / 2.3;
      ring.position.y = 1.5;
      ring.name = "halo";
      g.add(ring);
    }
    return g;
  }
  const rigGroup = new THREE.Group();
  scene.add(rigGroup);
  let rigMeshes: THREE.Group[] = [];
  let rigCounts: [number, number, number] | null = null;
  // Patch 1: dispose geometries of removed groups so rebuilds stop
  // leaking GPU resources. Materials are shared (M table) — never disposed.
  function disposeGeometries(root: THREE.Object3D) {
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
  }
  const RIG_SPOTS: [number, number, number][] = [
    [-4.6, 2.6, 2.2], [4.7, 3.0, 1.8], [-5.6, -2.4, 1.2],
    [5.8, -2.0, 1.4], [0.2, 5.6, 0.6], [-2.8, 5.0, -1.6],
  ];
  function layoutRigs(mk1: number, mk2: number, mk3: number) {
    for (const m of rigMeshes) {
      rigGroup.remove(m);
      disposeGeometries(m);
    }
    rigMeshes = [];
    const list = [...Array(Math.min(6, mk3)).fill(3), ...Array(Math.min(6, mk2)).fill(2), ...Array(Math.min(6, mk1)).fill(1)].slice(0, 6);
    list.forEach((mk, i) => {
      const rig = buildRig(mk as number);
      const spot = RIG_SPOTS[i] ?? [0, 0, 0];
      rig.position.set(spot[0], spot[1], spot[2]);
      rig.scale.setScalar(0.82);
      rig.userData.phase = i * 1.37;
      rigGroup.add(rig);
      rigMeshes.push(rig);
    });
  }

  // ---- Pebble ship (and Deb variant) ----
  function buildShip(bodyMat: THREE.Material, trimMat: THREE.Material, tier: number) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1.05, 28, 22), bodyMat);
    hull.scale.set(1, 1.18, 1.32);
    g.add(hull);
    // rose canopy
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), M.glassTeal);
    canopy.position.set(0, 0.62, 0.42);
    canopy.rotation.x = 0.5;
    g.add(canopy);
    const canopyRing = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.06, 8, 24), trimMat);
    canopyRing.position.copy(canopy.position);
    canopyRing.rotation.x = Math.PI / 2 + 0.5;
    g.add(canopyRing);
    // seam torus + spire antenna + candle
    const seam = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.05, 8, 32), trimMat);
    seam.rotation.x = Math.PI / 2;
    seam.scale.set(1, 1.3, 1);
    g.add(seam);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.95, 8), M.velvet);
    spire.position.set(0, 1.55, -0.25);
    g.add(spire);
    const candleTop = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), M.candle);
    candleTop.position.set(0, 2.08, -0.25);
    g.add(candleTop);
    // buttress fins
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(0.16, 1.25), { depth: 0.85, bevelEnabled: false }), bodyMat);
      fin.position.set(side * 1.0, -0.75, -0.75);
      fin.rotation.z = side * 0.5;
      g.add(fin);
      const finWin = new THREE.Mesh(new THREE.CircleGeometry(0.17, 14), M.glassWarm);
      finWin.position.set(side * 1.32, -0.25, -0.32);
      finWin.rotation.y = side * Math.PI / 2.4;
      g.add(finWin);
    }
    if (tier >= 2) {
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.34, 12), M.brassTrim);
      bell.position.set(0, -1.32, 0.3);
      g.add(bell);
    }
    // engine flame
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.7, 14), M.flame);
    flame.rotation.x = -Math.PI / 2;
    flame.position.set(0, -0.15, -1.95);
    flame.name = "flame";
    g.add(flame);
    const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 0.4, 14), trimMat);
    nozzle.rotation.x = Math.PI / 2;
    nozzle.position.set(0, -0.15, -1.3);
    g.add(nozzle);
    return g;
  }
  const ship = new THREE.Group();
  let shipTier = 0;
  ship.add(buildShip(M.ceramic, M.brass, 0));
  ship.position.set(5.3, 1.4, 5);
  scene.add(ship);
  const debShip = buildShip(M.plum, M.brass, 2);
  debShip.position.set(13, 3.4, 1);
  debShip.rotation.y = -0.7;
  debShip.visible = false;
  scene.add(debShip);
  // Deb's hanging lantern
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), M.glassRose);
  lantern.position.set(0, -1.7, 0.9);
  debShip.add(lantern);

  // ---- Greg the space whale ----
  const greg = new THREE.Group();
  {
    const body = new THREE.Mesh(new THREE.SphereGeometry(2.6, 32, 24), M.greg);
    body.scale.set(1.9, 0.92, 1);
    greg.add(body);
    const belly = new THREE.Mesh(new THREE.SphereGeometry(2.45, 28, 20), M.gregBelly);
    belly.scale.set(1.75, 0.8, 0.92);
    belly.position.y = -0.55;
    greg.add(belly);
    const fluke = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 4), M.greg);
    fluke.scale.set(1, 1, 0.18);
    fluke.position.set(-5.6, 0.5, 0);
    fluke.rotation.z = Math.PI / 2.3;
    fluke.name = "fluke";
    greg.add(fluke);
    for (const side of [-1, 1]) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.0, 6), M.greg);
      fin.scale.z = 0.25;
      fin.position.set(1.6, -1.5, side * 2.3);
      fin.rotation.x = side * 0.9;
      greg.add(fin);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), new THREE.MeshBasicMaterial({ color: 0x120e2a }));
      eye.position.set(4.15, 0.55, side * 1.55);
      greg.add(eye);
      const blush = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16), new THREE.MeshBasicMaterial({ color: 0xff8fb3, transparent: true, opacity: 0.75 }));
      blush.position.set(3.9, -0.05, side * 1.95);
      blush.rotation.y = side * 0.9;
      greg.add(blush);
    }
    // chapel arches + bell on his back
    for (let i = 0; i < 3; i++) {
      const arch = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(0.9, 1.5), { depth: 0.3, bevelEnabled: false }), M.ceramic);
      arch.position.set(-1.6 + i * 1.5, 2.1, -0.15);
      greg.add(arch);
      const win = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.55, 1.0)), M.glassWarm);
      win.position.set(-1.6 + i * 1.5, 2.3, 0.18);
      greg.add(win);
    }
    const bell = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.5, 12), M.brassTrim);
    bell.position.set(0.1, 4.05, 0);
    greg.add(bell);
    // snore discs
    for (let i = 0; i < 3; i++) {
      const disc = new THREE.Mesh(new THREE.TorusGeometry(0.3 + i * 0.22, 0.045, 6, 24), M.glassTeal);
      disc.position.set(5.1 + i * 0.55, 1.15 + i * 0.5, 0);
      disc.rotation.y = Math.PI / 2;
      disc.name = `snore${i}`;
      greg.add(disc);
    }
  }
  greg.position.set(15, 4.5, -4);
  greg.rotation.y = -0.35;
  greg.visible = false;
  scene.add(greg);

  // ---- laser (ship -> hero) ----
  const laserGeo = new THREE.CylinderGeometry(0.05, 0.11, 1, 8, 1, true);
  laserGeo.translate(0, 0.5, 0);
  const laser = new THREE.Mesh(laserGeo, M.laser);
  laser.visible = false;
  laser.renderOrder = 20;
  scene.add(laser);
  const laserGlow = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), M.flame);
  laserGlow.visible = false;
  scene.add(laserGlow);
  // C6 tracery ring: ONE reused line-loop circle (1 transient draw call,
  // 0 triangles), toggled/scaled by the comboRing preset through the
  // effect-lifetime system — never allocated per spawn.
  const ringPoints: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    ringPoints.push(new THREE.Vector3(Math.cos(a) * 1.9, Math.sin(a) * 1.9, 0));
  }
  const ringMesh = new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(ringPoints),
    new THREE.LineBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0 }),
  );
  ringMesh.visible = false;
  ringMesh.renderOrder = 25;
  scene.add(ringMesh);
  let ringT = 1; // effect-entity lifetime state: 0..1, 1 = expired
  const heroAnchor = new THREE.Vector3(0, 2.5, 3);

  // ---- particles (pooled Points) ----
  const PMAX = 700;
  const pPos = new Float32Array(PMAX * 3);
  const pCol = new Float32Array(PMAX * 3);
  const pVel = new Float32Array(PMAX * 3);
  const pLife = new Float32Array(PMAX);
  let pHead = 0;
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(pCol, 3));
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const sctx = sprite.getContext("2d")!;
  const grad = sctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.4, "rgba(255,255,255,0.55)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 64, 64);
  const pTex = new THREE.CanvasTexture(sprite);
  const particles = new THREE.Points(pGeo, new THREE.PointsMaterial({
    size: 0.55, map: pTex, vertexColors: true, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  particles.renderOrder = 30;
  particles.frustumCulled = false;
  scene.add(particles);
  const tmpColor = new THREE.Color();
  function spawn(x: number, y: number, z: number, color: string, count: number, speed: number, life: number) {
    tmpColor.set(color);
    for (let n = 0; n < count; n++) {
      const i = pHead; pHead = (pHead + 1) % PMAX;
      pPos.set([x, y, z], i * 3);
      const th = rand() * Math.PI * 2, ph = Math.acos(rand() * 2 - 1);
      const sp = speed * (0.35 + rand() * 0.85);
      pVel.set([Math.sin(ph) * Math.cos(th) * sp, Math.cos(ph) * sp + speed * 0.25, Math.sin(ph) * Math.sin(th) * sp], i * 3);
      pCol.set([tmpColor.r, tmpColor.g, tmpColor.b], i * 3);
      pLife[i] = life * (0.6 + rand() * 0.7);
    }
  }

  // ---- post: bloom (graceful fallback to direct) ----
  let composer: EffectComposer | null = null;
  try {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.55, 0.6, 1.0);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
  } catch {
    composer = null;
  }

  // ---- state ----
  let sceneState: SceneState = "idle";
  let reducedMotion = false;
  let batterySaver = false;
  let drillIntensity = 0;
  // C4: trauma-based shake (replaces the ad-hoc additive shakeAmt):
  // camera offset = trauma² × max, trauma decays at 1.6/s.
  let trauma = 0;
  let paused = false;
  let disposed = false;
  let actor: EventActor = null;
  let sectorIdx = 0;
  const camTarget = new THREE.Vector3(0, 3.2, 26);
  const lookTarget = new THREE.Vector3(0, 0.4, 0);
  const paletteFrom = { ...PALETTES[0]! };
  let paletteT = 1;

  function resize() {
    const w = canvas.clientWidth || 390;
    const h = canvas.clientHeight || 460;
    const dpr = Math.min(window.devicePixelRatio || 1, batterySaver ? 1.25 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    // Patch 3: keep the composer's buffers at the same pixel ratio as the
    // renderer, otherwise bloom render targets disagree with the canvas size.
    composer?.setPixelRatio(dpr);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 50 : 44;
    camera.updateProjectionMatrix();
  }
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const clock = new THREE.Clock();
  let elapsed = 0;
  let fpsAvg = 60;
  let frameSkip = 0;
  let rafId = 0;
  // SX-02: set while the WebGL context is lost; the render loop stops
  // cleanly and the flag RESETS on webglcontextrestored, so one transient
  // loss never permanently degrades the session.
  let contextLost = false;
  const shipHome = new THREE.Vector3(5.3, 1.4, 5);
  const shipMine = new THREE.Vector3(6.4, 2.6, 6.5);
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  // §A.2.9 allocation fixes: scratch objects for the two per-frame
  // allocations (laser target, palette-lerp colours).
  const laserTarget = new THREE.Vector3(2.9, 1.15, 3.4);
  const mixScratch = new THREE.Color();
  function mixInto(out: THREE.Color, a: string, b: string, t: number) {
    out.set(a);
    mixScratch.set(b);
    out.lerp(mixScratch, t);
  }

  // PaletteLerpSystem (§B.3 named system): 1.2 s sector palette swap.
  function PaletteLerpSystem(dt: number) {
    if (paletteT >= 1) return;
    paletteT = Math.min(1, paletteT + dt / 1.2);
    const target = PALETTES[sectorIdx % PALETTES.length]!;
    mixInto(skyUniforms.uTop.value, paletteFrom.skyTop, target.skyTop, paletteT);
    mixInto(skyUniforms.uBottom.value, paletteFrom.skyBottom, target.skyBottom, paletteT);
    mixInto(skyUniforms.uNebA.value, paletteFrom.nebA, target.nebA, paletteT);
    mixInto(skyUniforms.uNebB.value, paletteFrom.nebB, target.nebB, paletteT);
    mixInto((scene.fog as THREE.FogExp2).color, paletteFrom.fog, target.fog, paletteT);
    mixInto(M.rock.color, paletteFrom.rock, target.rockHi, paletteT);
    mixInto(sun.color, paletteFrom.sun, target.sun, paletteT);
    mixInto(hemi.color, paletteFrom.hemiSky, target.hemiSky, paletteT);
    // Patch 3: palette colours moved — rebake the sky texture. This runs
    // only during the 1.2s sector-swap lerp; steady state never rebakes.
    bakeSky();
  }

  // ParticleIntegrateSystem (§B.3 named system): the pooled particle
  // loop over the pre-allocated typed arrays — index-based, no churn.
  function ParticleIntegrateSystem(dt: number) {
    for (let i = 0; i < PMAX; i++) {
      if ((pLife[i] ?? 0) <= 0) continue;
      pLife[i] = (pLife[i] ?? 0) - dt;
      const j = i * 3;
      pPos[j] = (pPos[j] ?? 0) + (pVel[j] ?? 0) * dt;
      pPos[j + 1] = (pPos[j + 1] ?? 0) + (pVel[j + 1] ?? 0) * dt;
      pPos[j + 2] = (pPos[j + 2] ?? 0) + (pVel[j + 2] ?? 0) * dt;
      pVel[j + 1] = (pVel[j + 1] ?? 0) + dt * 0.6; // sparks float up, cosy
      if ((pLife[i] ?? 0) <= 0) pPos[j + 1] = -999;
    }
    (pGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (pGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  // LifetimeSystem (§B.3): expires transient effect entities (the
  // tracery ring) back to their idle state.
  function EffectLifetimeSystem(dt: number) {
    if (ringT >= 1) { ringMesh.visible = false; return; }
    ringT = Math.min(1, ringT + dt / 0.7);
    ringMesh.position.copy(ship.position);
    const s = 0.6 + ringT * 1.4;
    ringMesh.scale.set(s, s, s);
    (ringMesh.material as THREE.LineBasicMaterial).opacity = (1 - ringT) * 0.9;
    ringMesh.visible = ringT < 1;
  }

  function animate() {
    if (disposed || contextLost) return;
    rafId = requestAnimationFrame(animate);
    if (paused || document.hidden) { clock.getDelta(); return; }
    // Patch 3: render every other frame while idling at home (and in
    // battery-saver mode) — dt accumulates across the skipped frame, so
    // animation speed is unchanged, only the render rate halves.
    if (batterySaver || sceneState === "idle") { frameSkip = (frameSkip + 1) % 2; if (frameSkip) return; }
    const dt = Math.min(0.05, clock.getDelta());
    elapsed += dt;
    if (dt > 0) fpsAvg = fpsAvg * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    const t = elapsed;
    const calm = reducedMotion ? 0.25 : 1;

    skyUniforms.uTime.value = reducedMotion ? 0 : t;
    planet.rotation.y += dt * 0.008 * calm;
    hero.rotation.y += dt * 0.02 * calm;
    field.rotation.y += dt * 0.004 * calm;
    stars.forEach((s, i) => { s.rotation.y += dt * 0.002 * (i + 1) * calm; });

    PaletteLerpSystem(dt);

    // candle flicker
    candleLight.intensity = 165 + Math.sin(t * 7.3) * 16 + Math.sin(t * 13.7) * 10;
    eventLight.intensity += ((actor ? 200 : 0) - eventLight.intensity) * dt * 2;

    // rigs: praying bob + drill spin + beacon pulse
    for (const rig of rigMeshes) {
      const phase = (rig.userData.phase as number) ?? 0;
      rig.position.y += Math.sin(t * 1.4 + phase) * 0.0016 * calm;
      rig.rotation.z = Math.sin(t * 0.9 + phase) * 0.03 * calm;
      const drill = rig.getObjectByName("drill");
      if (drill) drill.rotation.y += dt * (sceneState === "mine" ? 9 : 3.5);
      const beacon = rig.getObjectByName("beacon");
      if (beacon) { const s = 1 + Math.sin(t * 6.28 + phase) * 0.22; beacon.scale.setScalar(s); }
      const halo = rig.getObjectByName("halo");
      if (halo) halo.rotation.z += dt * 0.5;
    }

    // ship behaviour per state
    const bobY = Math.sin(t * 1.6) * 0.22 * calm;
    let shipGoal = tmpV.copy(shipHome);
    if (sceneState === "flight") {
      const a = t * 0.55;
      shipGoal.set(Math.cos(a) * 11, 3.4 + Math.sin(t * 1.1) * 1.2, Math.sin(a) * 6 + 3);
    } else if (sceneState === "mine" || sceneState === "event") {
      shipGoal.copy(shipMine);
    } else if (sceneState === "return") {
      shipGoal.set(9.5, 0.6, 7.5);
    }
    ship.position.lerp(shipGoal, 1 - Math.pow(0.02, dt));
    ship.position.y += bobY * dt * 2.2;
    ship.rotation.y = Math.sin(t * 0.5) * 0.24 * calm + (sceneState === "mine" ? 0.55 : 0.15);
    ship.rotation.z = Math.sin(t * 1.2) * 0.05 * calm;
    const flame = ship.getObjectByName("flame");
    if (flame) {
      const base = sceneState === "flight" ? 1.7 : sceneState === "mine" ? 0.55 : 0.9;
      flame.scale.set(1, base * (1 + Math.sin(t * 23) * 0.16 * calm), 1);
    }
    if (sceneState === "flight" && !reducedMotion) {
      spawn(ship.position.x, ship.position.y - 0.2, ship.position.z - 1.6, "#FFB347", 2, 0.7, 0.9);
    }

    // laser while mining
    const mining = sceneState === "mine";
    laser.visible = mining;
    laserGlow.visible = mining;
    if (mining) {
      const from = tmpV2.set(ship.position.x - 0.7, ship.position.y - 0.5, ship.position.z - 0.4);
      const to = laserTarget.set(2.9, 1.15 + Math.sin(t * 2.2) * 0.5, 3.4);
      laser.position.copy(from);
      laser.lookAt(to);
      laser.rotateX(Math.PI / 2);
      laser.scale.set(1 + drillIntensity * 1.6, from.distanceTo(to), 1 + drillIntensity * 1.6);
      laserGlow.position.copy(to);
      laserGlow.scale.setScalar(1 + drillIntensity * 1.3 + Math.sin(t * 18) * 0.15);
      if (!reducedMotion) spawn(to.x, to.y, to.z, drillIntensity > 0.4 ? "#FFD98A" : "#E08A4C", drillIntensity > 0.4 ? 5 : 2, 2.6, 0.7);
    }
    drillIntensity = Math.max(0, drillIntensity - dt * 0.55);

    // actors
    greg.visible = actor === "greg" || greg.position.x < 14.4;
    if (actor === "greg") greg.position.x += (9.5 - greg.position.x) * dt * 0.7;
    else greg.position.x += (16 - greg.position.x) * dt * 0.5;
    greg.position.y = 4.3 + Math.sin(t * 0.55) * 0.4 * calm;
    greg.rotation.z = Math.sin(t * 0.4) * 0.035 * calm;
    const fluke = greg.getObjectByName("fluke");
    if (fluke) fluke.rotation.y = Math.sin(t * 1.1) * 0.35 * calm;
    for (let i = 0; i < 3; i++) {
      const disc = greg.getObjectByName(`snore${i}`);
      if (disc) { const s = 1 + Math.sin(t * 1.8 - i * 0.9) * 0.3; disc.scale.setScalar(Math.max(0.4, s)); }
    }
    debShip.visible = actor === "deb" || debShip.position.x < 12.6;
    if (actor === "deb") debShip.position.x += (10.6 - debShip.position.x) * dt * 0.9;
    else debShip.position.x += (14.5 - debShip.position.x) * dt * 0.6;
    debShip.position.y = 3.2 + Math.sin(t * 1.3 + 2) * 0.25 * calm;
    debShip.rotation.y = -0.7 + Math.sin(t * 0.6) * 0.08;

    // camera per state
    if (sceneState === "mine") camTarget.set(1.5, 3.4, 21.5);
    else if (sceneState === "event") camTarget.set(2.5, 3.6, 20);
    else if (sceneState === "flight") camTarget.set(0, 4.2, 27);
    else if (sceneState === "prestige") camTarget.set(0, 5.5, 31);
    else camTarget.set(0, 3.2, 26);
    camera.position.lerp(camTarget, 1 - Math.pow(0.05, dt));
    // CameraSystem shake: trauma model — offset = trauma² × max,
    // decay 1.6/s; reduced motion forces trauma to rest.
    if (trauma > 0.001 && !reducedMotion) {
      const sh = trauma * trauma * 0.85;
      camera.position.x += (rand() - 0.5) * 2 * sh;
      camera.position.y += (rand() - 0.5) * 2 * sh;
      trauma = Math.max(0, trauma - dt * 1.6);
    } else {
      trauma = 0;
    }
    camera.lookAt(lookTarget);

    ParticleIntegrateSystem(dt);
    EffectLifetimeSystem(dt);

    renderer.info.reset();
    if (composer && !batterySaver) composer.render();
    else renderer.render(scene, camera);
  }
  // SX-02: context lost/restored handling. On lost: preventDefault so the
  // browser may restore, and stop the render loop cleanly (App engages the
  // 2D fallback and rebuilds this engine on restore). On restored: clear
  // the lost flag and restart the loop if this instance is still alive.
  const onContextLost = (e: Event) => {
    e.preventDefault();
    contextLost = true;
    cancelAnimationFrame(rafId);
  };
  const onContextRestored = () => {
    contextLost = false;
    if (disposed) return;
    clock.getDelta();
    rafId = requestAnimationFrame(animate);
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  animate();

  return {
    setSector(sector: number) {
      if (sector === sectorIdx) return;
      const cur = PALETTES[sectorIdx % PALETTES.length]!;
      Object.assign(paletteFrom, cur);
      sectorIdx = sector;
      paletteT = reducedMotion ? 1 : 0;
      if (reducedMotion) {
        const target = PALETTES[sector % PALETTES.length]!;
        skyUniforms.uTop.value.set(target.skyTop);
        skyUniforms.uBottom.value.set(target.skyBottom);
        skyUniforms.uNebA.value.set(target.nebA);
        skyUniforms.uNebB.value.set(target.nebB);
        (scene.fog as THREE.FogExp2).color.set(target.fog);
        M.rock.color.set(target.rockHi);
        bakeSky();
      }
    },
    setSceneState(state: SceneState) { sceneState = state; },
    setRigs(mk1, mk2, mk3) {
      if (rigCounts && rigCounts[0] === mk1 && rigCounts[1] === mk2 && rigCounts[2] === mk3) return;
      rigCounts = [mk1, mk2, mk3];
      layoutRigs(mk1, mk2, mk3);
    },
    setShipTier(tier: number) {
      if (tier === shipTier) return;
      shipTier = tier;
      for (const child of [...ship.children]) {
        ship.remove(child);
        disposeGeometries(child);
      }
      ship.add(buildShip(M.ceramic, tier >= 2 ? M.brassTrim : M.brass, tier));
    },
    setEventActor(a: EventActor) { actor = a; },
    setDrill(intensity: number) { drillIntensity = Math.min(1, Math.max(drillIntensity, intensity)); },
    burst(color: string, count = 42) {
      spawn(ship.position.x, ship.position.y + 0.6, ship.position.z, color, reducedMotion ? Math.min(10, count) : count, 4.2, 1.5);
      spawn(0, 2.5, 3, color, reducedMotion ? 8 : Math.floor(count / 2), 3.4, 1.6);
    },
    shake(amount: number) { trauma = Math.min(1, trauma + amount * 2); },
    worldToScreen(x: number, y: number, z: number) {
      tmpV.set(x, y, z).project(camera);
      if (tmpV.z > 1 || tmpV.z < -1) return null;
      return { x: (tmpV.x * 0.5 + 0.5) * 100, y: (-tmpV.y * 0.5 + 0.5) * 100 };
    },
    spawnPreset(presetId: PresetId, opts?: { countScale?: number }) {
      const p = EFFECT_PRESETS[presetId];
      if (!p) return;
      const at = p.anchor === "ship" ? ship.position : p.anchor === "laser" ? laserTarget : heroAnchor;
      const scale = (opts?.countScale ?? 1) * (batterySaver ? 0.5 : 1);
      const count = Math.max(1, Math.round(p.count * scale));
      spawn(at.x, at.y + (p.anchor === "ship" ? 0.6 : 0), at.z, p.color,
        reducedMotion ? Math.min(10, count) : count, p.speed, p.life);
      if (p.trauma && !reducedMotion) trauma = Math.min(1, trauma + p.trauma);
      if (p.ring && !reducedMotion) {
        ringT = 0;
        ringMesh.visible = true;
        ringMesh.position.copy(ship.position);
        (ringMesh.material as THREE.LineBasicMaterial).color.set(p.color);
      }
    },
    setReducedMotion(v: boolean) {
      if (v === reducedMotion) return;
      reducedMotion = v;
    },
    setBatterySaver(v: boolean) {
      if (v === batterySaver) return;
      batterySaver = v;
      resize();
    },
    pause() { paused = true; },
    resume() { paused = false; clock.getDelta(); },
    dispose(options?: { keepContext?: boolean }) {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      // SX-02: actually free GPU resources — traverse the scene (and the
      // sky-bake scene) disposing every geometry, material and texture.
      // Shared materials/textures tolerate repeated dispose() calls.
      const disposeMaterial = (mat: THREE.Material) => {
        for (const key of Object.keys(mat)) {
          const val = (mat as unknown as Record<string, unknown>)[key];
          if (val && (val as THREE.Texture).isTexture) (val as THREE.Texture).dispose();
        }
        mat.dispose();
      };
      const disposeTree = (root: THREE.Object3D) => {
        root.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
          const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
          if (Array.isArray(material)) material.forEach(disposeMaterial);
          else if (material) disposeMaterial(material);
        });
      };
      disposeTree(scene);
      disposeTree(skyBakeScene);
      skyBakeTarget.dispose();
      // Composer: dispose each pass (bloom targets, fullscreen quads),
      // then the composer itself (its two render targets + copy pass).
      if (composer) {
        for (const pass of composer.passes) pass.dispose();
        composer.dispose();
        composer = null;
      }
      renderer.dispose();
      // Final step: release the context itself — unless the caller is the
      // context-loss path, where the context must stay restorable.
      if (!options?.keepContext) renderer.forceContextLoss();
    },
    probe() {
      return {
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        fps: Math.round(fpsAvg),
        mode: composer && !batterySaver ? "webgl2+bloom" : "webgl2",
      };
    },
  };
}
