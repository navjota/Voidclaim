// Procedural WebAudio — zero audio files. Cathedral convolution reverb is the
// headline pillar (Navjot: "lots of reverb and spacey sounds"), with a
// Cathedral slider. Generative music-box / choir / bells in sector modes,
// UI kept dry for clarity. Every sound has a visual/caption twin in the UI.

export type AudioState = "idle" | "expedition" | "event" | "prestige" | "sheet";
export type SfxId =
  | "launch" | "drill" | "tap" | "buy" | "cantAfford" | "levelUp" | "haul"
  | "ore" | "eventCard" | "success" | "safe" | "failSoft" | "gregSong"
  | "gregSnore" | "teacup" | "stamp" | "prestige" | "uiTap" | "claim"
  | "powerUp" | "candle" | "bell" | "noodle" | "welcomeBack" | "sheet";

interface SectorAudio { t60: number; predelayMs: number; bright: number; root: number; scale: number[]; chords: number[][] }
const SECTORS: SectorAudio[] = [
  // Home: D Dorian 58bpm-ish, warm 2.8s
  { t60: 2.8, predelayMs: 35, bright: 0.55, root: 146.83, scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 7], [-4, 0, 3], [5, 9, 12], [3, 7, 10]] },
  // Ice: D Lydian, vast bright 4.2s
  { t60: 4.2, predelayMs: 55, bright: 0.85, root: 146.83, scale: [0, 2, 4, 6, 7, 9, 11], chords: [[0, 4, 7], [2, 6, 9], [7, 11, 14], [4, 7, 11]] },
  // Crystal: Lydian-dominant, crystalline 3.4s
  { t60: 3.4, predelayMs: 45, bright: 0.95, root: 164.81, scale: [0, 2, 4, 6, 7, 9, 10], chords: [[0, 4, 7], [6, 10, 14], [2, 6, 9], [9, 12, 16]] },
  // Derelict: Aeolian→Dorian, dark long 5.0s
  { t60: 5.0, predelayMs: 70, bright: 0.35, root: 130.81, scale: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 3, 7], [-2, 2, 5], [3, 7, 10], [5, 8, 12]] },
];

export interface AudioApi {
  unlock(): void;
  setState(s: AudioState): void;
  setSector(sector: number): void;
  play(id: SfxId, opts?: { combo?: number; pan?: number }): void;
  setMuted(v: boolean): void;
  setCathedral(v: number): void; // 0..100
  setVolumes(music: number, sfx: number, ambience: number): void;
  setReduced(v: boolean): void;
  // C7: smoothed RMS levels for sound-reactive UI (0 when not running).
  getLevel(): { music: number; master: number };
  onCaption: ((text: string) => void) | null;
  probe(): { running: boolean; sector: number; cathedral: number };
  dispose(): void;
}

export function createAudio(): AudioApi {
  let ctx: AudioContext | null = null;
  let master: GainNode, musicBus: GainNode, sfxBus: GainNode, uiBus: GainNode, ambBus: GainNode;
  // C7 analysers: music bus tapped inline, master tapped inline; levels
  // are computed on read from pre-allocated buffers (no per-frame alloc).
  let musicAnalyser: AnalyserNode | null = null;
  let masterAnalyser: AnalyserNode | null = null;
  const levelBuf = new Uint8Array(128);
  let levelMusic = 0;
  let levelMaster = 0;
  let reverb: ConvolverNode, reverbReturn: GainNode, reverbSend: GainNode;
  let delaySend: GainNode;
  let sector = 0;
  let state: AudioState = "idle";
  let muted = false;
  let cathedral = 70;
  let vols = { music: 70, sfx: 80, ambience: 50 };
  let reduced = false;
  let scheduler: number | null = null;
  let nextBar = 0;
  let bar = 0;
  let melodyDegree = 4;
  let voices = 0;
  // Patch 1: one cached impulse response per sector — generated at most
  // once, then selected from cache; never regenerated on repeat calls.
  const irCache = new Map<number, AudioBuffer>();

  function getLevel(): { music: number; master: number } {
    if (!ctx || muted) return { music: 0, master: 0 };
    const rms = (an: AnalyserNode | null): number => {
      if (!an) return 0;
      an.getByteTimeDomainData(levelBuf);
      let sum = 0;
      for (let i = 0; i < levelBuf.length; i++) {
        const v = ((levelBuf[i] ?? 128) - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / levelBuf.length) * 3.2);
    };
    levelMusic += (rms(musicAnalyser) - levelMusic) * 0.45;
    levelMaster += (rms(masterAnalyser) - levelMaster) * 0.45;
    return { music: levelMusic, master: levelMaster };
  }

  const api: AudioApi = {
    onCaption: null,
    unlock, setState, setSector, play, setMuted, setCathedral, setVolumes, setReduced, getLevel,
    probe: () => ({ running: !!ctx && ctx.state === "running", sector, cathedral }),
    dispose() {
      if (scheduler !== null) window.clearInterval(scheduler);
      void ctx?.close().catch(() => undefined);
      ctx = null;
    },
  };

  function caption(text: string) { api.onCaption?.(text); }

  function makeIR(sec: SectorAudio): AudioBuffer {
    const rate = ctx!.sampleRate;
    const len = Math.floor(rate * sec.t60);
    const buf = ctx!.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        const decay = Math.exp(-6.91 * t / sec.t60);
        // highs decay faster: one-pole LP coefficient sweeps down
        const a = 0.08 + sec.bright * 0.5 * Math.exp(-t * 1.6);
        const white = Math.random() * 2 - 1;
        lp += a * (white - lp);
        // early reflections: sparse taps in first 90ms
        let early = 0;
        if (t < 0.09 && i % Math.floor(rate * 0.007) === 0) early = (Math.random() * 2 - 1) * 0.5 * (1 - t / 0.09);
        data[i] = (lp * 1.6 + early) * decay;
      }
    }
    return buf;
  }

  function cachedIR(secIndex: number): AudioBuffer {
    const idx = ((secIndex % SECTORS.length) + SECTORS.length) % SECTORS.length;
    const existing = irCache.get(idx);
    if (existing) return existing;
    const buf = makeIR(SECTORS[idx]!);
    irCache.set(idx, buf);
    return buf;
  }

  function unlock() {
    if (ctx) {
      if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
      return;
    }
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC({ latencyHint: "interactive" });
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass"; hp.frequency.value = 30;
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18; glue.ratio.value = 2.5; glue.attack.value = 0.01; glue.release.value = 0.24;
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -3; limiter.ratio.value = 20; limiter.attack.value = 0.002; limiter.release.value = 0.12;
    masterAnalyser = ctx.createAnalyser();
    masterAnalyser.fftSize = 256;
    master.connect(masterAnalyser); masterAnalyser.connect(hp);
    hp.connect(glue); glue.connect(limiter); limiter.connect(ctx.destination);
    musicAnalyser = ctx.createAnalyser();
    musicAnalyser.fftSize = 256;
    musicAnalyser.connect(master);

    reverb = ctx.createConvolver();
    reverb.normalize = false;
    const sec = SECTORS[sector % SECTORS.length]!;
    reverb.buffer = cachedIR(sector);
    const predelay = ctx.createDelay(0.2);
    predelay.delayTime.value = sec.predelayMs / 1000;
    reverbSend = ctx.createGain(); reverbSend.gain.value = 1;
    reverbReturn = ctx.createGain();
    reverbReturn.gain.value = (cathedral / 100) * 0.85;
    reverbSend.connect(predelay); predelay.connect(reverb); reverb.connect(reverbReturn); reverbReturn.connect(master);

    // ping-pong-ish filtered delay for spacey echoes
    const delay = ctx.createDelay(1.5);
    delay.delayTime.value = 0.42;
    const delayFb = ctx.createGain(); delayFb.gain.value = 0.34;
    const delayLp = ctx.createBiquadFilter(); delayLp.type = "lowpass"; delayLp.frequency.value = 2400;
    delaySend = ctx.createGain(); delaySend.gain.value = 0.5;
    const delayOut = ctx.createGain(); delayOut.gain.value = 0.4;
    delaySend.connect(delay); delay.connect(delayLp); delayLp.connect(delayFb); delayFb.connect(delay);
    delayLp.connect(delayOut); delayOut.connect(master); delayOut.connect(reverbSend);

    const mkBus = (vol: number, dest?: AudioNode) => {
      const g = ctx!.createGain();
      g.gain.value = vol;
      g.connect(dest ?? master);
      return g;
    };
    musicBus = mkBus(vols.music / 100 * 0.5, musicAnalyser ?? master);
    sfxBus = mkBus(vols.sfx / 100 * 0.8);
    uiBus = mkBus(0.5);
    ambBus = mkBus(vols.ambience / 100 * 0.4);
    startAmbience();
    nextBar = ctx.currentTime + 0.15;
    scheduler = window.setInterval(schedule, 90);
  }

  function send(node: AudioNode, wet: number, delayWet = 0) {
    if (!ctx) return;
    if (wet > 0) {
      const g = ctx.createGain(); g.gain.value = wet;
      node.connect(g); g.connect(reverbSend);
    }
    if (delayWet > 0) {
      const g = ctx.createGain(); g.gain.value = delayWet;
      node.connect(g); g.connect(delaySend);
    }
  }

  function tone(opts: {
    freq: number; type?: OscillatorType; at?: number; dur: number; gain: number;
    bus: GainNode; wet?: number; delayWet?: number; glideTo?: number; pan?: number;
    attack?: number; partials?: [number, number][];
  }) {
    if (!ctx || voices > 30) return;
    const at = opts.at ?? ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, at);
    out.gain.linearRampToValueAtTime(opts.gain, at + (opts.attack ?? 0.008));
    out.gain.exponentialRampToValueAtTime(0.0004, at + opts.dur);
    let dest: AudioNode = out;
    if (opts.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, opts.pan));
      out.connect(p); dest = p;
    }
    dest.connect(opts.bus);
    send(dest, opts.wet ?? 0, opts.delayWet ?? 0);
    const parts: [number, number][] = [[1, 1], ...(opts.partials ?? [])];
    for (const [mult, amp] of parts) {
      const osc = ctx.createOscillator();
      osc.type = opts.type ?? "sine";
      osc.frequency.setValueAtTime(opts.freq * mult, at);
      if (opts.glideTo) osc.frequency.exponentialRampToValueAtTime(opts.glideTo * mult, at + opts.dur * 0.8);
      const og = ctx.createGain(); og.gain.value = amp;
      osc.connect(og); og.connect(out);
      voices++;
      osc.start(at); osc.stop(at + opts.dur + 0.05);
      osc.onended = () => { voices = Math.max(0, voices - 1); };
    }
  }

  function noiseBurst(opts: { at?: number; dur: number; gain: number; freq: number; q?: number; bus: GainNode; wet?: number; type?: BiquadFilterType }) {
    if (!ctx || voices > 30) return;
    const at = opts.at ?? ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * opts.dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Patch 2: 4 ms raised-cosine head on the noise itself, so the burst
    // never starts at a random full-scale sample (onset click).
    const attackSec = Math.min(0.004, opts.dur * 0.25);
    const attackSamples = Math.max(1, Math.floor(ctx.sampleRate * attackSec));
    for (let i = 0; i < len; i++) {
      let v = (Math.random() * 2 - 1) * (1 - i / len);
      if (i < attackSamples) v *= 0.5 - 0.5 * Math.cos((Math.PI * i) / attackSamples);
      data[i] = v;
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type ?? "bandpass"; filter.frequency.value = opts.freq; filter.Q.value = opts.q ?? 0.9;
    const g = ctx.createGain();
    // Patch 2: matching 4 ms attack ramp on the gain — no step at onset.
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(opts.gain, at + attackSec);
    g.gain.exponentialRampToValueAtTime(0.0004, at + opts.dur);
    src.connect(filter); filter.connect(g); g.connect(opts.bus);
    send(g, opts.wet ?? 0);
    voices++;
    src.start(at);
    src.onended = () => { voices = Math.max(0, voices - 1); };
  }

  function startAmbience() {
    if (!ctx) return;
    // void wind: filtered noise, very slow swell, lots of reverb
    const len = ctx.sampleRate * 4;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Patch 2: wrap-crossfade. Generate fade-length extra noise past the
    // loop end, then blend the buffer head from that continuation into
    // the start (raised cosine), so the last sample flows into the first
    // with no waveform discontinuity at the 4.0 s loop point.
    const fade = Math.floor(ctx.sampleRate * 0.5);
    const raw = new Float32Array(len + fade);
    let lp = 0;
    for (let i = 0; i < raw.length; i++) { lp += 0.02 * ((Math.random() * 2 - 1) - lp); raw[i] = lp * 2.4; }
    for (let i = 0; i < len; i++) {
      if (i < fade) {
        const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fade);
        data[i] = raw[i]! * w + raw[len + i]! * (1 - w);
      } else {
        data[i] = raw[i]!;
      }
    }
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = "bandpass"; filter.frequency.value = 420; filter.Q.value = 0.6;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain(); lfoGain.gain.value = 180;
    lfo.connect(lfoGain); lfoGain.connect(filter.frequency);
    src.connect(filter); filter.connect(g); g.connect(ambBus);
    send(g, 0.75);
    src.start(); lfo.start();
  }

  const semi = (root: number, semis: number) => root * Math.pow(2, semis / 12);

  function schedule() {
    if (!ctx || muted) { if (ctx) nextBar = Math.max(nextBar, ctx.currentTime + 0.1); return; }
    const sec = SECTORS[sector % SECTORS.length]!;
    const bpm = sector % 4 === 1 ? 52 : sector % 4 === 2 ? 64 : sector % 4 === 3 ? 50 : 58;
    const beat = 60 / bpm;
    const barDur = beat * 4;
    // Patch 2: re-anchor after a stall (tab hidden, long main-thread
    // block). If nextBar has fallen behind the clock, drop the stale
    // bar(s) — advancing the chord counter with them — instead of
    // burst-scheduling notes in the past.
    if (nextBar < ctx.currentTime - 0.05) {
      const missed = Math.max(1, Math.ceil((ctx.currentTime + 0.1 - nextBar) / barDur));
      bar += missed;
      nextBar += missed * barDur;
    }
    while (nextBar < ctx.currentTime + 0.35) {
      const at = nextBar;
      const chord = sec.chords[bar % sec.chords.length]!;
      // L0 choir/organ bed — detuned saws through LP, heavy reverb
      for (const note of chord) {
        for (const detune of [-6, 6]) {
          if (!ctx) break;
          const osc = ctx.createOscillator();
          osc.type = "sawtooth";
          osc.frequency.value = semi(sec.root, note);
          osc.detune.value = detune;
          const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 820;
          const g = ctx.createGain();
          const peak = reduced ? 0.012 : 0.02;
          g.gain.setValueAtTime(0, at);
          g.gain.linearRampToValueAtTime(peak, at + barDur * 0.35);
          g.gain.linearRampToValueAtTime(0.0001, at + barDur * 1.15);
          osc.connect(lp); lp.connect(g); g.connect(musicBus);
          send(g, 0.65);
          osc.start(at); osc.stop(at + barDur * 1.2);
        }
      }
      // L1 music-box melody (Markov-ish walk on the scale, sparse)
      const density = state === "expedition" ? 0.78 : state === "event" ? 0.4 : 0.55;
      for (let step = 0; step < 8; step++) {
        if (Math.random() > density * (reduced ? 0.5 : 1)) continue;
        const move = [0, 0, 1, -1, 2, -2, 3][Math.floor(Math.random() * 7)] ?? 0;
        melodyDegree = Math.max(0, Math.min(sec.scale.length * 2 - 1, melodyDegree + move));
        const semis = (sec.scale[melodyDegree % sec.scale.length] ?? 0) + 12 * Math.floor(melodyDegree / sec.scale.length) + 12;
        tone({
          freq: semi(sec.root, semis), at: at + step * beat * 0.5 + (Math.random() - 0.5) * 0.02,
          dur: 1.6, gain: 0.055, bus: musicBus, wet: 0.45, delayWet: 0.18,
          partials: [[3.01, 0.35], [6.2, 0.08]],
        });
      }
      // L2 pluck pulse on expeditions
      if (state === "expedition" && !reduced) {
        for (let step = 0; step < 4; step++) {
          tone({
            freq: semi(sec.root, (chord[step % chord.length] ?? 0) + 12), type: "triangle",
            at: at + step * beat, dur: 0.5, gain: 0.04, bus: musicBus, wet: 0.3, delayWet: 0.22,
          });
        }
      }
      // occasional distant bell
      if (bar % 4 === 3 && Math.random() < 0.8) {
        bell(semi(sec.root, 12), at + beat * 2, 0.09);
      }
      bar++;
      nextBar += barDur;
    }
  }

  function bell(freq: number, at?: number, gain = 0.12) {
    tone({
      freq, at, dur: 3.2, gain, bus: musicBus, wet: 0.6, delayWet: 0.12,
      partials: [[0.5, 0.6], [1.19, 0.5], [1.5, 0.35], [2, 0.5], [2.74, 0.28]],
    });
  }

  function setState(s: AudioState) { state = s; }
  function setSector(s: number) {
    if (s === sector) return;
    sector = s;
    if (ctx && reverb) {
      // select the cached IR for this sector (generated at most once)
      // during the visual 1.2s palette lerp; unchanged sector never
      // reaches here, so the live convolver buffer is never swapped
      // in steady state.
      window.setTimeout(() => { if (ctx && reverb) reverb.buffer = cachedIR(s); }, 60);
    }
  }
  function setMuted(v: boolean) {
    if (v === muted) return;
    muted = v;
    if (ctx && master) master.gain.linearRampToValueAtTime(v ? 0 : 0.9, ctx.currentTime + 0.15);
  }
  function setCathedral(v: number) {
    const clamped = Math.max(0, Math.min(100, v));
    if (clamped === cathedral) return;
    cathedral = clamped;
    if (ctx && reverbReturn) {
      reverbReturn.gain.linearRampToValueAtTime((cathedral / 100) * 0.85, ctx.currentTime + 0.12);
    }
  }
  function setVolumes(music: number, sfx: number, ambience: number) {
    if (music === vols.music && sfx === vols.sfx && ambience === vols.ambience) return;
    vols = { music, sfx, ambience };
    if (!ctx) return;
    musicBus.gain.linearRampToValueAtTime(music / 100 * 0.5, ctx.currentTime + 0.1);
    sfxBus.gain.linearRampToValueAtTime(sfx / 100 * 0.8, ctx.currentTime + 0.1);
    ambBus.gain.linearRampToValueAtTime(ambience / 100 * 0.4, ctx.currentTime + 0.1);
  }
  function setReduced(v: boolean) {
    if (v === reduced) return;
    reduced = v;
  }

  function play(id: SfxId, opts: { combo?: number; pan?: number } = {}) {
    if (!ctx || muted) {
      // captions still fire when muted — sound-off parity
      const caps: Partial<Record<SfxId, string>> = {
        gregSnore: "[Greg snores, contentedly]", gregSong: "[Greg sings]",
        teacup: "[teacup clinks]", stamp: "[stamp: approved]", bell: "[chapel bell, once]",
        noodle: "[contented slurping]", candle: "[a candle is lit]",
      };
      const c = caps[id];
      if (c) caption(c);
      return;
    }
    const now = ctx.currentTime;
    const sec = SECTORS[sector % SECTORS.length]!;
    const root = sec.root;
    switch (id) {
      case "launch":
        noiseBurst({ dur: 1.1, gain: 0.16, freq: 500, type: "lowpass", bus: sfxBus, wet: 0.35 });
        tone({ freq: semi(root, 0), glideTo: semi(root, 12), dur: 1.2, gain: 0.07, bus: sfxBus, wet: 0.5, delayWet: 0.2 });
        bell(semi(root, 19), now + 0.15, 0.07);
        break;
      case "drill": {
        // v17 tuning patch: combo now runs to ×5 (game/combo.ts). The
        // pitch multiplier is compressed (×5 combo → ×2.4 pitch) so the
        // drill keeps climbing audibly without going shrill; it was a
        // raw combo multiplier clamped at 2.
        const combo = 1 + (Math.min(5, Math.max(1, opts.combo ?? 1)) - 1) * 0.35;
        tone({ freq: semi(root, 12) * combo, type: "sawtooth", dur: 0.22, gain: 0.035, bus: sfxBus, wet: 0.2 });
        noiseBurst({ dur: 0.14, gain: 0.05, freq: 2600 * combo, bus: sfxBus, wet: 0.18 });
        break;
      }
      case "tap":
        tone({ freq: semi(root, 24), dur: 0.35, gain: 0.05, bus: sfxBus, wet: 0.35, partials: [[3.01, 0.3]] });
        break;
      case "buy":
        bell(semi(root, 12), now, 0.1);
        tone({ freq: semi(root, 19), at: now + 0.09, dur: 0.9, gain: 0.06, bus: sfxBus, wet: 0.45, partials: [[3.01, 0.3]] });
        tone({ freq: semi(root, 24), at: now + 0.18, dur: 1.1, gain: 0.06, bus: sfxBus, wet: 0.45, partials: [[3.01, 0.3]] });
        break;
      case "cantAfford":
        tone({ freq: semi(root, 3), type: "triangle", dur: 0.3, gain: 0.06, bus: uiBus });
        tone({ freq: semi(root, 1), type: "triangle", at: now + 0.12, dur: 0.35, gain: 0.06, bus: uiBus });
        break;
      case "levelUp":
        [0, 4, 7, 12].forEach((n, i) => tone({ freq: semi(root, 12 + n), at: now + i * 0.11, dur: 1.4, gain: 0.07, bus: sfxBus, wet: 0.55, partials: [[3.01, 0.3]] }));
        bell(semi(root, 24), now + 0.45, 0.08);
        caption("[a skill blooms]");
        break;
      case "haul":
        [12, 16, 19, 24].forEach((n, i) => tone({ freq: semi(root, n), at: now + i * 0.09, dur: 1.2, gain: 0.065, bus: sfxBus, wet: 0.5, partials: [[3.01, 0.32]] }));
        noiseBurst({ dur: 0.5, gain: 0.05, freq: 5200, bus: sfxBus, wet: 0.4 });
        break;
      case "ore":
        tone({ freq: semi(root, 26 + Math.random() * 6), dur: 0.7, gain: 0.045, bus: sfxBus, wet: 0.5, delayWet: 0.25, partials: [[4.2, 0.25]] });
        break;
      case "eventCard":
        tone({ freq: semi(root, 7), type: "triangle", dur: 0.8, gain: 0.06, bus: sfxBus, wet: 0.5 });
        tone({ freq: semi(root, 10), type: "triangle", at: now + 0.14, dur: 1.0, gain: 0.06, bus: sfxBus, wet: 0.5 });
        break;
      case "success":
        [12, 19, 24].forEach((n, i) => tone({ freq: semi(root, n), at: now + i * 0.1, dur: 1.3, gain: 0.07, bus: sfxBus, wet: 0.55, partials: [[3.01, 0.3]] }));
        break;
      case "safe":
        tone({ freq: semi(root, 12), dur: 1.0, gain: 0.055, bus: sfxBus, wet: 0.5, partials: [[3.01, 0.28]] });
        tone({ freq: semi(root, 16), at: now + 0.16, dur: 1.1, gain: 0.05, bus: sfxBus, wet: 0.5 });
        break;
      case "failSoft":
        tone({ freq: semi(root, 10), glideTo: semi(root, 7), type: "triangle", dur: 0.55, gain: 0.06, bus: sfxBus, wet: 0.45 });
        noiseBurst({ dur: 0.18, gain: 0.04, freq: 700, bus: sfxBus, wet: 0.3 });
        break;
      case "gregSong":
        [0, 7, 12].forEach((n, i) => tone({ freq: semi(root / 2, n), at: now + i * 0.42, dur: 1.5, gain: 0.11, bus: sfxBus, wet: 0.65, glideTo: semi(root / 2, n + 1), pan: opts.pan }));
        caption("[Greg sings]");
        break;
      case "gregSnore":
        tone({ freq: 58, glideTo: 46, type: "sine", dur: 1.4, gain: 0.14, bus: sfxBus, wet: 0.6, pan: opts.pan, partials: [[2, 0.4], [3, 0.15]] });
        caption("[Greg snores, contentedly]");
        break;
      case "teacup":
        tone({ freq: 3400, dur: 0.4, gain: 0.05, bus: sfxBus, wet: 0.4, partials: [[1.5, 0.4], [2.3, 0.2]] });
        tone({ freq: 2900, at: now + 0.16, dur: 0.35, gain: 0.04, bus: sfxBus, wet: 0.4 });
        caption("[teacup clinks]");
        break;
      case "stamp":
        noiseBurst({ dur: 0.12, gain: 0.16, freq: 300, type: "lowpass", bus: sfxBus, wet: 0.3 });
        tone({ freq: semi(root, 0), dur: 0.7, gain: 0.09, bus: sfxBus, wet: 0.5 });
        caption("[stamp: approved]");
        break;
      case "prestige": {
        // organ swell -> shard chimes -> peal in the new sector mode
        [0, 3, 7, 12].forEach((n) => {
          tone({ freq: semi(root, n), type: "sawtooth", dur: 3.4, gain: 0.045, bus: musicBus, wet: 0.7, attack: 0.6, partials: [[2, 0.4], [3, 0.2]] });
        });
        [24, 28, 31, 36].forEach((n, i) => tone({ freq: semi(root, n), at: now + 0.8 + i * 0.22, dur: 1.8, gain: 0.06, bus: sfxBus, wet: 0.65, partials: [[3.01, 0.3]] }));
        bell(semi(root, 12), now + 1.9, 0.13);
        bell(semi(root, 19), now + 2.5, 0.11);
        caption("[the Charter bell] [shards chime]");
        break;
      }
      case "uiTap":
        tone({ freq: semi(root, 19), dur: 0.16, gain: 0.035, bus: uiBus });
        break;
      case "claim":
        bell(semi(root, 7), now, 0.1);
        tone({ freq: semi(root, 19), at: now + 0.12, dur: 1.2, gain: 0.06, bus: sfxBus, wet: 0.55, partials: [[3.01, 0.3]] });
        break;
      case "powerUp":
        tone({ freq: semi(root, 12), glideTo: semi(root, 24), dur: 0.7, gain: 0.07, bus: sfxBus, wet: 0.55, delayWet: 0.3 });
        break;
      case "candle":
        noiseBurst({ dur: 0.3, gain: 0.05, freq: 1800, bus: sfxBus, wet: 0.5 });
        tone({ freq: semi(root, 24), at: now + 0.08, dur: 1.2, gain: 0.045, bus: sfxBus, wet: 0.6, partials: [[3.01, 0.3]] });
        caption("[a candle is lit]");
        break;
      case "bell":
        bell(semi(root, 12), now, 0.13);
        caption("[chapel bell, once]");
        break;
      case "noodle":
        tone({ freq: 700, glideTo: 1500, dur: 0.45, gain: 0.05, bus: sfxBus, wet: 0.35 });
        noiseBurst({ at: now + 0.3, dur: 0.2, gain: 0.04, freq: 1100, bus: sfxBus, wet: 0.3 });
        caption("[contented slurping]");
        break;
      case "welcomeBack":
        [12, 16, 19].forEach((n, i) => tone({ freq: semi(root, n), at: now + i * 0.14, dur: 1.4, gain: 0.06, bus: sfxBus, wet: 0.6, partials: [[3.01, 0.3]] }));
        bell(semi(root, 12), now + 0.5, 0.08);
        break;
      case "sheet":
        noiseBurst({ dur: 0.22, gain: 0.035, freq: 900, type: "lowpass", bus: uiBus });
        break;
    }
  }

  return api;
}
