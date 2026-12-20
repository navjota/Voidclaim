# Voidclaim Tycoon — Sound Design Spec
### Gothic-cute cathedral space: music boxes, choir pads, echoing bells, and a whale in a very large room.

**Status:** Sound spec v1, 20 Dec 2026. Planning/spec only — no production authorised by this document.
**Written to:** `ART-BOOK.md` (gothic-cute-charming-futuristic), `ARCHITECTURE.md` (expeditions
45–75 s, idle rigs, prestige), `BUILD-SPEC.md`, `VOIDENGINE-SPEC.md` (no runtime external APIs,
export-ready, ≤2.5 MB payload, battery budget).
**Direction (Navjot, Sun 20 Dec 2026):** *"lots of reverb and spacey sounds in the game."*
That sentence is a headline requirement, not a garnish: §2 makes cathedral reverb the first sonic
pillar, and every later section (music, SFX, mixing, performance, accessibility) is written so the
game sounds like a small warm chapel floating in an enormous kind void — without ever washing out
UI feedback, dialogue cues, or a phone speaker.

**One-sentence architecture:** a fully procedural WebAudio engine (`core/audio/`, portable, zero
audio files, zero runtime APIs) — a seeded generative music system (music box / choir / strings /
bells) over one shared generated-impulse cathedral reverb, with a dry, short UI layer on top and a
wet, long-tailed world underneath.

**Non-goals (frozen):** no gameplay/economy change, no voice acting in v1, no licensed music, no
sample packs, no runtime audio APIs or CDN audio libraries, no horror stingers (art book P6:
failure is slapstick), no audio-only information (every sound has a visual twin, §10).

---

## 1. Sonic pillars (mirroring art pillars)

Each pillar maps to an art-book pillar. If a sound can't point to at least two, redo it.

**S1 — Cathedral reverb is the room the game lives in.** *(Navjot's direction, above; art P1+P3.)*
Everything in the world — bells, choir, drill chimes, Greg — rings into a long, warm, generated
cathedral tail (2.5–5 s by sector, §2). The void is not silent; it is *reverberant*, like a nave
with no walls. Reverb is the audio equivalent of candle-glow: it says "this place is loved."
Counter-rule that makes it work: **UI is dry** (§2.4). Buttons answer instantly and close; the
world answers slowly and far away. That contrast is the whole mix.

**S2 — Music box in a cathedral.** *(Art P1+P2.)* The lead voice is a music box / celesta: tiny,
cute, toy-scale, playing simple diatonic melodies — but each note blooms into choir pads, soft
strings and bell partials, so a lullaby fills a vault. Gothic is the *space and harmony* (modes,
plagal cadences, organ-ish pads), never the mood. No minor-key dread, no choir "ahh" horror
clusters, no organ toccata clichés.

**S3 — Warm inside, cold outside.** *(Art P3.)* Player-owned things sound warm: lowpassed,
round, mid-forward (music box, wooden knock, teacup clink, candle-pop). The void sounds cold:
high, sparse, distant (ice pings, far bells, Greg's sub-harmonic song, wind-through-tracery
noise). Warmth = "mine / safe / alive" in audio exactly as amber does in art. Sector changes
recolour the cold layer; the warm layer (Charter motif, UI chime family, candle sounds) never
changes across prestige — the player always recognises home.

**S4 — Bells are the UI language.** *(Art P1+P4.)* Every meaningful state change is a bell, chime
or arch-shaped arpeggio in the current sector's scale: buy = two-note bell, level-up = rose-window
arpeggio (notes = petals), prestige = full peal. Hologram/futuristic moments get the one cold
exception: glassy FM pings (holo-cyan in audio). If it glows amber on screen, it chimes warm; if
it glows cyan, it pings glassy. No generic mobile-game "pop/click/coin" stock sounds.

**S5 — Cosy humour, zero grimdark.** *(Art P6.)* Failure is a descending slide-whistle-adjacent
music-box tumble and a soft *boing* of detuned strings, never a buzz or alarm. Deb is a teacup
clink and a smug two-note motif. Greg snores in sub-sine. The customs drone BEEP-3 beeps in
polite major thirds. Nothing startles: no transient in the game exceeds the loudness rules in §7,
and there is no sound whose job is to punish.

**Anti-pillars (never):** horror/dark-ambient drones; hard sci-fi synthwave arps; chiptune square
leads as the main voice (one retro blip family for holograms only, kept glassy); realistic
industrial drill noise (the drill *sings*, §6); stock library SFX; famous hymn/classical
quotations (all motifs original, §3.4); silence as a default state while playing with sound on —
the chapel always breathes (§5).

---

## 2. Headline pillar: cathedral reverb & spacey sound

### 2.1 The reverb design in one paragraph

One shared stereo **convolution reverb** (the "Cathedral Bus") fed by per-voice sends, using a
**procedurally generated impulse response (IR)** per sector: shaped stereo noise with early-
reflection taps, frequency-dependent decay (highs die first, lows linger), and a slow stereo
wander so the tail feels like air in a vault, not a noise burst. Around it, two cheaper space
effects complete the "spacey" palette: a **ping-pong feedback delay** (dotted-eighth, filtered,
for Crystal Drift echoes and expedition sparkle) and **chorus/detune widening** inside the pad
voices themselves. Long tails are the point — but they are *send* tails under dry sources, ducked
under dialogue and UI (§7), so clarity survives.

### 2.2 Convolution (generated IR) vs algorithmic FDN — comparison and decision

| Criterion | Convolution, generated IR (chosen, primary) | Algorithmic FDN / Schroeder (fallback + delay layer) |
|---|---|---|
| Sound | Real cathedral feel: dense, smooth, frequency-shaped decay; early reflections place sources in a room | Can sound metallic/ringy at long decays; needs careful allpass diffusion to avoid flutter echo |
| CPU (mobile) | Native `ConvolverNode`, FFT-partitioned by the browser, highly optimised; cost scales with IR length. One stereo 3–4 s IR is a known, budgetable load (§9) | Pure JS/WebAudio node graph: 4–8 delay lines + feedback matrix + filters ≈ 30–60 nodes always running; predictable but the graph overhead is ours to pay every block |
| Memory | IR buffer: 4 s × 48 kHz × 2 ch × 4 B ≈ 1.5 MB RAM (not download — generated at runtime) | Negligible |
| Control | Decay/colour baked per sector; crossfading sectors = two convolvers briefly, or accept a tail swap at prestige (ceremony masks it) | Decay/brightness modulatable live (nice for prestige swell) |
| Code risk | IR generation ≈ 60 lines; behaviour identical across browsers | FDN tuning is fiddly; instability/ringing bugs are audible and device-dependent |
| Licensing | Generated noise — owned outright, zero assets | Also owned; no difference |
| Portability | WebAudio everywhere incl. Capacitor WKWebView | Same |

**Decision: hybrid.** (1) One shared convolution Cathedral Bus with generated per-sector IRs —
this is the headline sound. (2) One algorithmic feedback-delay network used *as an echo effect*
(ping-pong delay with filtered feedback), not as the main reverb — it gives Crystal Drift its
crystalline repeats and lets prestige tails swell by raising feedback. (3) Battery Saver tier
shortens the IR (≤2.5 s) before it ever removes reverb; if a future device profile shows the
convolver breaking the frame/audio budget, the FDN can be promoted to main reverb behind the same
send/return interface (§9.3) — game code never knows which is behind the bus.

Hard rules: **never** one convolver per voice; **never** a downloaded IR (licence + payload);
`convolver.normalize = false` with hand-set return gain (browser normalisation varies the wet
level by IR length and would make sector tails inconsistent).

### 2.3 Generated impulse responses (buildable recipe)

`makeCathedralIR(ctx, sector)` returns a stereo `AudioBuffer`, generated on audio unlock and on
sector change (off the critical path: generate during the 1.2 s palette lerp / prestige ceremony;
generation is chunked or <50 ms — measure, §12).

```
for each channel (decorrelated seeds):
  early reflections: 12–20 taps in first 90 ms, sparse, alternating pan,
                     tap gain decaying 0.5→0.08, slight lowpass per tap
  late field:        white noise × exp decay envelope to sector T60
                     one-pole lowpass whose coefficient sweeps down over the tail
                     (bright attack → dark wash: highs T60 ≈ 40% of lows)
                     slow amplitude wander (0.1–0.3 Hz random walk, ±15%)
                     gentle build-up: first 30 ms ramped (no noise "splash" onset)
  stereo width:      channels decorrelated; mid/side check — tail must survive mono (§7.4)
```

| Sector | T60 (tail) | Pre-delay | IR colour | Spatial character |
|---|---|---|---|---|
| Home Belt | 2.8 s | 35 ms | Warm, lows linger, highs soft | Village church at dusk; intimate, first candle |
| Ice Belt | 4.2 s | 55 ms | Bright, long high shimmer, slow wander | Vast frosted nave; amber windows pop hardest — bells ring furthest here |
| Crystal Drift | 3.4 s + ping-pong echo | 45 ms | Bright attack, fast darkening, sparse early taps | Jewel box; crystalline discrete echoes over the wash |
| Derelict Graveyard | 5.0 s | 70 ms | Dark, lowpassed, longest low tail | Golden-hour nostalgia; old hulls, lanterns, long sleepy tails — never spooky |
| Deep loops (4+) | Sector T60 × 1.15 | +10 ms | Slightly darker | Same places, deeper night; candles (and UI) unchanged |

Pre-delay is doing quiet hero work: 35–70 ms of dry source before the wash arrives keeps bells
and chimes intelligible *inside* the huge space — the ear hears "close bell, enormous room"
instead of "mush." Pre-delay lives on the send path (`DelayNode` before the convolver), one per
bus, not per voice.

### 2.4 Wet/dry strategy (the clarity contract)

| Layer | Wet send | Why |
|---|---|---|
| UI (taps, buttons, sheets, toasts) | **0–8%**, short plate tail only via a tiny shared 0.6 s IR or none | Feedback must feel instant and close; reverb on UI reads as lag |
| Music box lead | 35–50% | The lullaby blooms into the vault — headline sound |
| Choir pads / strings | 50–70% (pads are half reverb by design) | Space itself; dry pad level kept low |
| Bells / chimes (world events) | 45–65% | Echoing bells per Navjot's direction |
| Drill / mining | 15–25% on the sung tone, 5% on noise | Present and satisfying; tail sells the cavern |
| Greg / Deb / event characters | 40–60%, pan follows screen position | They are *in* the space with you |
| Ambience (wind, rig chapel hum) | 60–80% | Pure space, no information |
| Dialogue-adjacent cues (cutscene beats, §11) | Ducked: return −6 to −9 dB under cue (§7.3) | Words/captions win; tail returns after |

Plus a user-facing **"Cathedral" slider** (0–100%, default 70%) scaling the reverb return —
Navjot asked for lots of reverb; players who want less (or *more*, to 100%) get one honest knob.
It never affects UI dry level, so feedback clarity is slider-proof.

### 2.5 Spatial depth without expensive 3D audio

No `PannerNode` HRTF in v1 (CPU + unpredictable on phone speakers). Depth is faked the cosy way,
exactly like the art's parallax: **stereo pan** (`StereoPannerNode`, cheap) + **distance gain** +
**reverb-send amount** (farther = quieter, wetter, darker via one shared lowpass on the far send).
Greg drifts left→right across the canvas and his song pans, swells and dries slightly as he
passes centre. Rigs bob: their chapel hum pans by screen x, gain by rig count (capped, §6).
Ship thruster pans subtly with banking. Everything collapses gracefully to mono (§7.4).

---

## 3. Music direction

### 3.1 Generative vs baked loops — trade-offs and decision

| Criterion | Generative/procedural WebAudio (chosen) | Baked loops (composed audio files) |
|---|---|---|
| Payload | ~0 bytes (code only); fits VoidEngine ≤2.5 MB with room to spare | 4 sectors × adaptive stems ≈ 8–20 MB even compressed; breaks payload budget |
| Licensing | Original code + original motifs: owned outright, release-portable (§14 of VoidEngine) | Commissioned = contract/cost; library = licence risk on app-store release |
| Loop fatigue | Never repeats exactly; varies with game state (§4.4) | Audible loop point within minutes in an idle game played for hours |
| Adaptivity | Layers fade by state (idle/expedition/event/prestige) at bar boundaries | Stem crossfades possible but coarse; tempo/key locked |
| Quality risk | Synth voices must be *good* — music box/choir recipes in §4.3 are the craft risk | A good composer beats naive synth; mitigated here by reverb + simple diatonic writing |
| CPU/battery | Voice-capped synth, budget §9; suspends when hidden | Decode + playback is cheap; large files cost storage/download instead |
| Portability | Identical on Muse space, PWA, Capacitor, desktop; offline by construction | Files travel fine but bloat every route; itch.io/store size limits |

**Decision: 100% generative/procedural, all-original.** This is also the only choice consistent
with VoidEngine's "procedural everything, no runtime external APIs" rule and its §10 note
("no audio assets — WebAudio synth"). A future *optional* baked layer (e.g. a recorded choir pad
stem) is allowed only as a build-time asset with provenance in `ASSETS.md`, and only if it beats
the synth in the listening gate (§12) — the generative system must ship complete without it.

### 3.2 Sector music identity (gothic-cute, per sector)

All sectors share: slow harmonic rhythm (one chord per bar, 4/4 at 52–66 BPM felt in half-time),
music-box lead, choir-pad bed, bell punctuation, plagal ("Amen") cadence colour — the cathedral
tell. Sectors differ in mode, tempo, instrumentation emphasis and space (§2.3). Home tonic is
**D** in every sector (the "Charter bell" pitch) so prestige transitions feel like the same chapel
in new light, not a new game; mode changes the colour around it.

| Sector | Mode (on D) | Tempo | Lead / colour voices | Mood line |
|---|---|---|---|---|
| Home Belt | D Dorian (bright minor, raised 6th = hope) | 58 BPM | Music box + warm strings, wooden knock pulse | Village-church dusk; first candle lit |
| Ice Belt | D Lydian (raised 4th = floating) | 52 BPM | Celesta/glock + breathy choir, ice pings, sparse | Frosted chapel windows; vast, bright, sleepy whales |
| Crystal Drift | D Lydian dominant (♯4, ♭7) + pentatonic sparkle | 64 BPM | Music box + FM crystal plucks, ping-pong echoes | Jewel-box glow; crystals hum in choir |
| Derelict Graveyard | D Aeolian→Dorian lift (♭6 verses, ♮6 refrains) | 50 BPM | Low music box + solo soft string, distant bell, lantern creaks | Golden-hour nostalgia; no ghosts |
| Deep loops | Sector mode, −2 BPM, sparser lead | −2 | + sub sine root under pads | Same beloved places at a later hour |

Claim flavour (Dust Belt → Voidcrystal Rift) tints *SFX* pitch/brightness toward the claim's ore
(§6), never the sector's mode — sector owns the harmony, claim owns the sparkle (mirrors art §2.2).

### 3.3 Instrumentation palette (all synthesized, recipes in §4.3)

Music box (lead, the cute) · celesta/glockenspiel (Ice/Crystal sparkle) · choir pad (the
cathedral) · soft string ensemble (warmth, Derelict solo line) · chapel organ pad (prestige and
event swells only — drawbar-additive, kept soft so it never turns toccata) · bells (Charter bell
D3/D4, hand-bells for UI family) · soft synth pluck (expedition pulse) · sub sine (Greg, prestige
root) · breath/wind noise (ambience, filtered) · FM glass ping (holograms, the futuristic accent).

### 3.4 Motifs (original, tiny, everywhere)

- **Charter motif** (the game's four notes): degrees **1–3–5–2** in sector mode, music box,
  ending unresolved — it *wants* the next expedition. Heard at launch, haul return, prestige
  (full peal version), and fragmented in idle melody generation.
- **Deb motif:** two notes, **5–♯4/4** with a teacup clink on the second — a smirk in audio.
- **Greg motif:** slow **1–5–1** sub-sine song with pitch glide (whale-song portamento), 6–10 s.
- **Guild stamp:** one dry wooden *thunk* + bell — bureaucracy-as-kindness.
Motifs are degree-based, so they transpose through sector modes automatically. No quotation of
existing hymns, carols or classical works; modes and plagal cadences are generic musical grammar.

---

## 4. Generative music system design

### 4.1 Structure: layers, not tracks

The music is five independently-faded **layers** over a shared bar clock. Game state sets layer
target gains (§5); the scheduler (§4.5) realises them at bar boundaries. No layer ever starts or
stops abruptly — the chapel breathes in and out.

| Layer | Content | Idle | Expedition | Event choice | Prestige |
|---|---|---|---|---|---|
| L0 Bed | Choir pad + organ-soft root/fifth, whole-bar chords | ● | ● | ● (ducked) | ● swell |
| L1 Lead | Music-box melody (Markov + motif fragments) | ○ sparse | ● | ○ held notes | ● peal melody |
| L2 Pulse | Soft pluck / wooden knock eighth-notes, drill-synced | — | ● | — | — |
| L3 Sparkle | Celesta/FM pings, bell punctuation, ore-colour notes | ○ rare | ● | ○ | ● |
| L4 Sub | Sine root, Greg song, prestige root | — | ○ | — | ● |

● on · ○ sparse/quiet · — off. Crossfades 1–2 bars (expedition entry may tighten to 2 beats so
launch feels responsive; the launch *SFX* carries the instant feedback, music follows).

### 4.2 Harmony: scales and chord progressions

Chords are specified as scale-degree roots with quality implied by the mode; voicings are open
(root–fifth–third-up, choir style) and voice-led by nearest-neighbour movement so pads glide
instead of jumping. One chord per bar; progressions are 4-bar loops with a varied 4th bar.

| Sector | Scale degrees (semitones from D) | 4-bar progression (degree roots) | Cadence colour |
|---|---|---|---|
| Home (Dorian) | 0 2 3 5 7 9 10 | i – ♭VII – IV – i / i – ♭III – IV – ♭VII | Plagal IV–i ("Amen") |
| Ice (Lydian) | 0 2 4 6 7 9 11 | I – II – vi – V / I – iii – II – I | Floating II–I, rarely resolves hard |
| Crystal (Lyd. dom.) | 0 2 4 6 7 9 10 | I – ♭VII – II – I / I – vi – ♭VII – II | Sparkle over a pedal D |
| Derelict (Aeolian→Dorian) | 0 2 3 5 7 8/9 10 | i – ♭VI – ♭III – ♭VII / i – iv – IV(♮6) – i | The ♮6 lift = lantern relit |

Melody generation: seeded Markov chain over scale degrees (transition weights favour step motion
and motif fragments 1–3–5–2), rhythm from a small set of cute patterns (dotted figures, rests —
**rests are mandatory**: density cap ≈ 55% of eighth-note slots idle, 75% expedition), register
D5–D7 music box, phrase lengths 2/4 bars with a breath bar every 8. The generator is seeded from
the same mulberry32 family as VoidEngine (`rng.ts`) so a session is reproducible for QA, but the
seed advances per expedition — no two hauls sound identical.

### 4.3 Voice synthesis recipes (WebAudio, implementable)

All voices: `OscillatorNode`(s) → voice `GainNode` (envelope) → layer bus → dry + reverb send.
Envelopes via `setValueAtTime`/`exponentialRampToValueAtTime` (never linear to zero — clicks).
Frequencies from MIDI: `f = 440·2^((m−69)/12)`; D4 = MIDI 62 is the Charter reference.

| Voice | Recipe | Envelope / notes |
|---|---|---|
| Music box | Sine fundamental + sine 3.01× (gain 0.35) + sine 6.2× (0.08, fast decay); tiny noise tick (5 ms highpass) for the tine strike | Attack 2 ms, exp decay 1.2–2.5 s by pitch (higher = shorter); velocity → brightness |
| Celesta/glock | Sine + 4.2× partial (0.2), brighter tick | Decay 0.8–1.6 s; Ice/Crystal sparkle |
| Choir pad | 3 detuned saws (±6 cents) per note → lowpass 900 Hz → two peaking formant filters (≈730 Hz, ≈1090 Hz, "ah" vowel, Q 4) | Attack 0.8–1.5 s, release 1.5–2.5 s; slow filter LFO 0.07 Hz; the reverb does the rest |
| Soft strings | 2 saws detuned ±4 cents → lowpass 1400 Hz with slow attack opening | Attack 0.4 s, release 0.8 s; Derelict solo = 1 saw + vibrato LFO 5 Hz, depth 4 cents, delayed onset |
| Chapel organ | Additive sines: drawbars 1, 2, 3, 4 × gains 1/0.5/0.25/0.12 + breath noise −30 dB | Attack 60 ms (chiff), release 300 ms into reverb; prestige/event only |
| Bell (Charter/hand) | Inharmonic partials 0.5, 1, 1.19, 1.5, 2.0, 2.74 × f0, gains 0.6/1/0.5/0.4/0.3/0.15, each own decay (low partials longest) | Strike noise 3 ms; total ring 2–6 s into cathedral send |
| Soft pluck (pulse) | Triangle + lowpass envelope 1800→500 Hz | Decay 180 ms; expedition heartbeat, never louder than lead −8 dB |
| FM glass ping | Carrier sine, modulator 3.5× carrier, mod index envelope 4→0 | Decay 0.6–1.2 s; holograms, Voidcrystal, futuristic accent |
| Sub sine | Pure sine 36–73 Hz (D1–D2), gain-staged for phone-speaker safety (§7.4) | Slow swells only; always doubled by an audible harmonic an octave+ up |
| Wind/breath | Filtered noise (bandpass 400–900 Hz, Q 0.7), slow gain/pan LFO | Ambience bed, −28 dB; sector-tinted centre frequency |

### 4.4 Variation so it never loops obviously

1. Markov melody + rhythm patterns + rest density: exact repetition is statistically negligible.
2. Progression variants: 4th-bar substitution, occasional 8-bar extension, pedal-point bars.
3. Layer density follows game state and time-in-state (idle >3 min → lead thins to motif
   fragments; expedition minute 1 → sparkle joins).
4. Humanisation: ±8 ms timing, ±10% velocity, detune drift ±3 cents on pads.
5. Sector/claim tinting: sparkle notes take ore colours as pitches (Iron = low degree …
   Voidcrystal = high FM ping) so mining literally plays the haul.
6. Silence budget: every ~16 bars a near-empty bar (pad + one bell) — the ear resets; cosy games
   are played for hours and *quiet* is a feature. Reduced-audio mode (§10) widens this.

### 4.5 Implementation sketch (scheduler + graph)

```ts
// core/audio/ — portable, no platform imports (VoidEngine §14.1 split applies to audio too)
createAudioEngine(adapter) -> {
  unlock(), suspend(), resume(), setState(state), setSector(sector, {deep}),
  playSfx(id, opts), playCue(id, opts),          // §6, §11
  setBusGain(bus, v), setMuted(b), setCathedral(v), setReducedAudio(b),
  onCaption(cb), probe()                          // §10, §12
}
```
- **Scheduler:** classic lookahead pattern — `setInterval` 25 ms tick, schedule notes up to
  0.12 s ahead of `ctx.currentTime`; bar/beat position derived from audio clock, never from
  `requestAnimationFrame` (frame hitches must not bend tempo). On `visibilitychange` hidden:
  suspend (§9.2) — scheduler stops with the context, no catch-up burst on return.
- **Graph:** voices → layer buses → `musicBus`; SFX voices → `sfxBus`; UI → `uiBus` (dry);
  ambience → `ambBus`; all → master chain (§7.1). Sends: each bus has a `reverbSend` gain →
  pre-delay → convolver → `reverbReturn` (Cathedral slider + ducking) → master. Delay send →
  ping-pong pair (filtered feedback) → master + small reverb send.
- **Voice management:** pool with hard caps (§9.1); steal oldest-quietest; every voice self-
  disconnects on `ended`. No per-frame allocation in the scheduler tick beyond note objects
  (pooled). One `AudioContext` for the app's lifetime; sector change swaps IR + mode, never
  recreates the context.
- **Determinism for QA:** `?audioseed=N` fixes the music RNG; debug overlay shows state, layers,
  voice count, wet/dry levels (mirrors VoidEngine `?debug=1`).

---

## 5. Adaptive states & transitions

| State | Music | Ambience | Entry/exit rule |
|---|---|---|---|
| **Idle calm** (home, rigs praying) | L0 + sparse L1, rare L3 bell | Wind bed, rig chapel hum, distant beacon bell every 40–90 s | Default; entered on load (after unlock), haul-sheet close |
| **Expedition** (45–75 s, decision every ~30 s) | L0+L1+L2+L3; pulse locks to drill; tension = density, never dissonance | Thruster wash under music, ore sparkle notes | Launch SFX instant; layers in over 2 beats–1 bar; last 10 s: sparkle rises (haul coming) |
| **Event decision** (modal open) | L2/L3 out, L1 holds long notes, L0 ducked −4 dB | Character motif + room tone | Duck within 150 ms of card open (reading wins); choice made → stinger (§6) then layers restore over 1 bar |
| **Prestige ceremony** (full tea ceremony ~28 s, short form ~3.5 s; skippable, CUTSCENE §7.5) | Scripted cue sequence (§11 registry): organ swell → Deb toast → shard chimes → Charter peal in *new* sector mode → palette/IR crossfade | Old-sector tail rings into new-sector space | Tap-to-skip fades audio in 300 ms to new-sector idle; never cuts a bell dead |
| **Offline return** (Guild Clerk report) | Warm motif fragment + stamp, then idle | Morning-chapel ambience | Gift, not guilt trip (art §7): no "you were away" minor key |
| **Sheet/panel open** (rigs, skills) | Unchanged, −2 dB if expedition pulse running | Unchanged | UI sounds dry on top; music never stops for a menu |

Transition rules: all musical changes quantise to beat/bar boundaries except ducks and stingers
(feedback is immediate, harmony is patient). Sector change = mode + IR + ambience tint crossfade
over the same 1.2 s as the visual palette lerp. No state may raise overall loudness by more than
+3 dB over idle — expedition excitement is density and brightness, not volume (§7.2).

---

## 6. SFX palette

Priority: **P0** = never dropped (UI confirm, success/fail, prestige) · **P1** = important
feedback · **P2** = flavour, stealable · **P3** = ambient, first to thin under voice cap.
All synthesized; "sample source" is *none* for every row (licence-clean by construction, §3.1).
Durations include natural decay, excluding reverb tail. Wet % = Cathedral send (§2.4).

### 6.1 Core loop & mining

| Sound | Recipe (osc / filter / envelope) | Dur. | Wet | Pri |
|---|---|---|---|---|
| Launch expedition | Thruster swell (filtered noise 300→1200 Hz) + Charter motif first 2 notes, music box | 1.2 s | 30% | P0 |
| Ship thruster loop | Looped noise → bandpass 500 Hz + sine hum 55 Hz; gain/pan follow flight & banking | loop | 20% | P2 |
| Drill beam (sung tone) | Saw+sine at sector-scale degree → lowpass 1600 Hz, slow vibrato; pitch rises with speed-tap combo (spec C pitch-rising blip, kept); pauses with expedition clock during event vignettes, resumes at preserved combo pitch | loop | 20% | P1 |
| Drill impact / sparks | Short noise bursts, highpass 3 kHz, randomised rate ∝ particles; ore-colour ping on rich hits | 40 ms ea | 10% | P2 |
| Speed-tap pop | Music-box note ascending scale per combo step, resets on decay | 0.4 s | 25% | P1 |
| Ore sparkle — Iron | Wooden knock: sine 180 Hz pitch-drop + noise tick (honest rock) | 0.15 s | 10% | P2 |
| Ore sparkle — Nickel | Celesta ping, mid register | 0.6 s | 30% | P2 |
| Ore sparkle — Titanium | Glass ping (FM), bright, short echo | 0.8 s | 40% | P1 |
| Ore sparkle — Platinum | Hand-bell, gentle halo partials | 1.4 s | 50% | P1 |
| Ore sparkle — Voidcrystal | FM ping + inharmonic shimmer + sub thump; the only "neon" sound, magenta in audio | 2.0 s | 60% | P0 |
| Haul return / sell | Confetti-ore arpeggio (notes = ore mix, §4.4.5) + coin-soft bell + Guild stamp thunk | 1.5 s | 40% | P0 |
| Rich vein found | Rising bell arpeggio 1–3–5–8 + sparkle shower | 1.2 s | 50% | P1 |

### 6.2 UI (dry, short, bell family — §2.4 clarity contract)

| Sound | Recipe | Dur. | Wet | Pri |
|---|---|---|---|---|
| Tap / button | Hand-bell tick, degree 5, very short decay (arch-shaped: pitch = button importance) | 90 ms | 0% | P0 |
| Primary CTA (Launch/Buy) | Two-note bell 1–5, warm | 0.5 s | 5% | P0 |
| Sheet open / close | Soft arch sweep: filtered noise + bell gliss up/down 3 notes | 0.3 s | 5% | P1 |
| Tab switch | Single celesta note, degree by tab index | 0.25 s | 0% | P1 |
| Buy rig / upgrade | Bell 1–3 + wooden thunk + rig drop-in bounce (sine pitch-drop) | 0.7 s | 15% | P0 |
| Can't afford / locked | Low wooden knock ×1, gentle — information, not punishment; paired with gate text | 0.2 s | 0% | P1 |
| Level-up | Rose-window arpeggio: 6–8 petal notes rising + choir swell | 1.6 s | 45% | P0 |
| Milestone / achievement toast | Charter motif fragment, celesta | 1.0 s | 30% | P1 |
| Claim unlocked | Bell peal mini (3 bells) + map-unfurl noise sweep | 1.4 s | 45% | P0 |
| Toggle / slider | Tiny tick / filtered noise scrub, throttled 50 ms | 40 ms | 0% | P2 |
| Error (save/network) | Two low soft notes, spoken-calm; never a buzzer | 0.5 s | 0% | P0 |

### 6.3 World, characters, ambience

| Sound | Recipe | Dur. | Wet | Pri |
|---|---|---|---|---|
| Candle flicker / beacon | Near-subliminal noise pops, random 0.2–1 Hz, −34 dB; rig beacon = soft bell tick 1 Hz max, gain ∝ rigs capped | loop | 70% | P3 |
| Rig chapel hum (idle rigs) | Organ-soft chord fragment + drill purr (lowpassed saw 90 Hz), pan by rig x, one voice for the cluster (not per rig) | loop | 60% | P3 |
| Greg song | Sub sine + harmonic, pitch glide 1–5–1, slow tremolo; pan follows drift (§2.5) | 6–10 s | 65% | P1 |
| Greg snore | Breathy noise swell + sub sine pulse, rose-bubble pop on exhale | 2.5 s cycle | 60% | P2 |
| Deb arrival / teacup | Teacup clink (FM ceramic: partials 2.1/3.4/5.1 kHz, 120 ms) + Deb motif 5–4 | 0.9 s | 35% | P1 |
| Deb race | Twin thruster washes panning apart + playful pluck race figures | event | 30% | P1 |
| BEEP-3 customs drone | Polite beeps: sine major thirds, tiny servo whirr (filtered saw gliss) | 0.6 s | 20% | P1 |
| Hermit door / wind chimes | Wind-chime cluster (random pentatonic FM pings) + arch-door creak (filtered saw bend) | 1.8 s | 55% | P1 |
| Guild Clerk stamp | Wooden thunk + bell + paper shuffle (noise burst, bandpass) | 0.6 s | 10% | P1 |
| Platinum Choir crystals | Choir pad chord from crystal positions, harmonising with drill pitch | event | 70% | P1 |
| Solar flare / gravity eddy | Warm noise swell / slow pitch-bend pad gliss — wonder, not alarm | 2–3 s | 60% | P2 |
| Lunchbox open | Tin clasp click + (snack: happy arpeggio / sandwich: sad trombone *music-box* tumble, 2 notes) | 0.8 s | 20% | P1 |

### 6.4 Events, stingers, prestige

| Sound | Recipe | Dur. | Wet | Pri |
|---|---|---|---|---|
| Event card appears | Character motif or sector bell + card sweep; music ducks (§5) | 0.8 s | 35% | P0 |
| Choice hover/select | Dry celesta tick (choice index = degree) | 0.15 s | 0% | P1 |
| Success stinger | Rising Charter fragment 1–3–5(+8 by margin), bells + choir lift | 1.2 s | 50% | P0 |
| Safe-choice stinger | Single warm bell + teacup/knock by flavour | 0.7 s | 35% | P0 |
| Fail stinger (slapstick) | Descending music-box tumble 5–3–2–1, detuned string *boing*, soft thud — funny, never shaming | 1.1 s | 30% | P0 |
| Near-miss / dizzy | Wobbly vibrato bell, pitch sag and recover | 0.9 s | 40% | P1 |
| Prestige available (nudge) | Distant Charter bell, once, no nagging repeats | 2.5 s | 65% | P1 |
| Prestige ceremony | §11 registry cues at ceremony shot boundaries (full) or compressed (short form) | ~28 s full / ~3.5 s short | 70% | P0 |
| Charter Shard gained | Rose-window disc chime: bell + FM tracery ring shimmer | 1.6 s | 60% | P0 |
| Welcome back (offline) | Morning motif fragment + stamp + candle-pop | 1.2 s | 40% | P0 |

Event-specific mapping for spec B's 14 events reuses the rows above (whale = Greg rows, Deb =
teacup/race, choir = Platinum Choir, rift whisper = reversed-feel FM shimmer + sub, kept kind;
bloom = celesta unfurl arpeggio; freighter = lantern creaks + distant bell). No event gets a
unique one-off synth voice — palette discipline is what keeps this buildable.

---

## 7. Mixing, ducking, master chain, settings

### 7.1 Master chain

```
voices → layer/SFX/UI/amb buses ─┬─ dry ──────────────────────────────┐
                                 ├─ reverb send → pre-delay → convolver → return ─┤
                                 └─ delay send → ping-pong FDN → return ──────────┤
        → master gain → highpass 30 Hz → glue compressor → limiter → destination
```
- **Glue compressor:** threshold −18 dB, ratio 2.5, attack 30 ms, release 250 ms, knee 18 —
  gentle cohesion, not pumping. Sidechain-style ducking is done with gain automation (§7.3),
  not a real sidechain (WebAudio has none natively).
- **Limiter:** `DynamicsCompressor` as brickwall-ish limiter: threshold −3 dB, ratio 20,
  attack 2 ms, release 120 ms. Ceiling −1 dBFS true-peak target; nothing in the game may clip,
  ever, including prestige peal + haul arpeggio stacked.
- **Highpass 30 Hz** protects phone speakers from sub energy they can't reproduce (Greg keeps
  his audible harmonic, §4.3).

### 7.2 Loudness rules

Idle music ≈ −20 LUFS integrated target; expedition ≈ −18; stingers peak −8 dBFS max; UI ticks
−16 dBFS peak (present, never startling). No sudden transient may exceed the preceding 1 s average
by >12 dB (the anti-jumpscare rule, S5). All levels verified on phone speaker *and* headphones
(§12) — a mix that only works on headphones fails.

### 7.3 Ducking rules

| Trigger | Ducked | Amount / timing |
|---|---|---|
| Event card / cutscene dialogue cue (§11) | Music bed + reverb return | −4 dB bed, −6…−9 dB return; attack 120 ms, release 600 ms after cue |
| Success/fail/prestige stinger | Music lead + pulse | −5 dB for stinger duration, bar-quantised restore |
| Greg song | Sparkle layer | −6 dB (the whale is the soloist) |
| UI interaction burst (rapid taps) | Nothing — UI is dry and short by design | — |

Ducking the *reverb return* (not the sends) is the key move: tails already ringing dip politely
under dialogue, then bloom back — the cathedral holds its breath.

### 7.4 Mono & phone-speaker safety

Every voice checked in mono: stereo decorrelation lives in reverb/pads only, never in information.
No essential pitch below 120 Hz without an audible harmonic. Music-box lead sits 800 Hz–4 kHz
where phone speakers are honest. Stereo width is a headphone luxury, not a requirement.

### 7.5 Settings (player-facing)

| Setting | Range / default | Notes |
|---|---|---|
| Master mute | on/off, default sound **on** after first-tap unlock (§8) | Visible in HUD/settings; persisted; kills haptics too (spec C rule) |
| Music volume | 0–100%, default 70% | Per-bus slider |
| SFX volume | 0–100%, default 80% | Includes UI family |
| Ambience volume | 0–100%, default 50% | Wind/rig hum/Greg bed |
| Cathedral (reverb) | 0–100%, default 70% | §2.4; the Navjot knob |
| Captions for audio events | on/off, default off (auto-on when muted, reduced-audio, or no-audio) | §10, §11 registry |
| Reduced audio mode | on/off, default off | §10 |

Persistence: audio settings are **local platform settings** (like VoidEngine quality tier), stored
via the platform adapter — *not* new required fields in the frozen save schema. The existing
`settings:{muted,reducedMotion}` save fields stay as-is; `muted` mirrors master mute for
back-compat. Sliders apply live with 30 ms smoothing (no zipper noise), and a soft test chime
plays on release so the player hears the change they made.

---

## 8. Mobile autoplay, iOS quirks, backgrounding

- **Unlock on first tap:** `AudioContext` is created/resumed inside the first user gesture
  (any tap — ideally the first Launch). Before unlock the game is fully playable silent; no
  "tap to enable sound" blocking modal. On unlock, fade music in over 1.5 s from the current
  state (idle bed first, lead joins next bar) — the chapel lights come up, they don't slam on.
  Spec C's "muted default until first interaction" is honoured as *silent until unlock*; the
  player's persisted mute preference, if set, still wins after unlock.
- **iOS Safari/WKWebView quirks:** context starts `suspended`/`interrupted` (phone call, Siri,
  route change) — listen to `statechange`, attempt `resume()` on next gesture, never spin-retry.
  Sample rate may be 44.1 or 48 kHz: IR generation and all recipes use `ctx.sampleRate`, no
  hard-coded rates. The hardware silent switch may mute WebAudio in some iOS contexts and cannot
  be overridden from the web — if sound is on but nothing is audible we cannot detect it reliably,
  so settings copy includes one cosy line ("No sound? Check the silent switch — Greg is shy.")
  rather than fake diagnostics. Bluetooth/headphone route changes can glitch one buffer; the
  limiter (§7.1) keeps it polite.
- **Backgrounding:** `visibilitychange` hidden or `pagehide` → ramp master to 0 in 150 ms, then
  `ctx.suspend()`; scheduler halts; no audio plays for offline earnings (the Guild Clerk report
  greets you on return instead). On visible: resume only if it was playing and not muted;
  re-enter at idle state regardless of where the expedition animation left off (game state, not
  audio, owns resumption — cf. `pendingExpedition`).
- **Interruptions mid-expedition:** audio state is derived from game state on every resume
  (`setState(currentGameState)`), so a call during mining returns to expedition layers, not idle.
- **No audio in notifications, ever.** Cosy rule: the game never makes noise the player didn't
  ask for by opening it.

## 9. Performance & file-size budgets

### 9.1 Budgets (mid phone, alongside VoidEngine §9)

| Budget | High | Balanced | Battery Saver |
|---|---|---|---|
| Audio files downloaded | **0 bytes** | 0 | 0 |
| Audio code (min+gzip) | ≤25 KB | ≤25 KB | ≤25 KB |
| IR memory (RAM, generated) | ≤1.5 MB (≤5 s stereo) | ≤1.2 MB | ≤0.8 MB (≤2.5 s) |
| Simultaneous voices | ≤32 | ≤24 | ≤16 |
| Convolvers | 1 (+1 brief crossfade at prestige) | 1 | 1, short IR |
| Scheduler tick | 25 ms, ≤1 ms JS per tick | same | 40 ms tick, sparser layers |
| Audio CPU target | ≤5% of one core sustained; measure, don't guess (§12) | ≤4% | ≤3% |
| Battery contribution | Within VoidEngine ≤~8%/hour active-play envelope; audio must not be the reason a tier drops | lower | lowest |

Combined budget (QA 20 Dec): audio runs inside VoidEngine §9.1 frame/battery envelopes
alongside cutscene staging (CUTSCENE §9.1 tier caps 90/75/55 draw calls). Scheduler tick
+ director track evaluation share the ≤4 ms JS frame budget; ceremony full-column
rendering + full peal is the combined worst case and is the §12 budget-test scene.
Voice allocation under cap pressure: P0 > P1 > P2 > P3 (§6); music layers reserve 10 voices
(bed 4, lead 2, pulse 1, sparkle 3); SFX steal from P3 ambience first. Drill spark bursts are
rate-limited (≤12/s) and pooled — speed-tapping must never become a denial-of-service on the
audio thread. Reverb tail length is the last thing cut: Battery shortens IR and thins layers
before wet level drops, because the tail *is* the game's sound (S1).

### 9.2 What we deliberately don't do

No HRTF panners, no per-voice convolvers, no `AudioWorklet` custom DSP in v1 (main-thread
scheduler + native nodes suffice; worklet is the escape hatch if profiling ever demands it), no
Tone.js or other audio library dependency (native WebAudio keeps the licence/payload/portability
story identical to VoidEngine's; if a library is ever adopted it must be MIT-class and recorded
in `ASSETS.md`).

### 9.3 Fallback ladder

WebAudio unavailable/blocked → game fully playable silent, captions default on, settings show one
cosy line. Convolver too costly on a device profile → FDN promoted behind the same bus (§2.2).
Context repeatedly interrupted → stay silent until next explicit tap; never fight the OS.

---

## 10. Accessibility

- **No audio-only information.** Every sound in §6 has a visual twin already in spec C/art book:
  haul numbers tween, success % is printed before choosing, level-up ring + toast, gate text on
  locked cards, Greg/Deb visible in scene, prestige progress is a filling tracery ring. Audio is
  confirmation and atmosphere, never the sole carrier of state. (Mirror of the ore rule: shape +
  label, never colour alone.)
- **Captions for audio events:** optional caption line (bottom of canvas, arch pill, bone-100 on
  void-800, ≥14 px) naming meaningful sounds: `[distant bell]`, `[Greg sings]`, `[teacup clink —
  Deb approves]`, `[crystals harmonise]`. Throttled (≤1 per 2 s, P0/P1 only), synced with the
  existing `aria-live` status line rather than competing with it (one live region,
  priority choice > dialogue > caption > credits, §11). Default off; auto-on when muted,
  reduced-audio, or no-audio fallback. During cutscenes captions render in the dialogue
  arch-sheet instead of the pill, and registry captions (§11) are exempt from the
  ≤1/2 s ambient throttle (authored beats, ≤1 per shot).
- **Reduced-audio mode** (setting, independent of mute): music lead/pulse off, bed −12 dB and
  sparser (silence budget doubled), SFX limited to P0/P1 at −6 dB, Cathedral wet capped at 30%
  (long tails can be fatiguing/overwhelming), no sudden transients (stingers softened, attack
  ≥30 ms), captions on. For sensory sensitivity, shared rooms, and 2 a.m. mining alike.
- **Haptics as audio's twin, not replacement:** existing spec C haptics (tap 10 ms, muted setting
  kills them) align with P0 sounds (buy, level-up, prestige) so feedback survives silent play.
- **Volume safety:** limiter ceiling (§7.1), anti-jumpscare rule (§7.2), sliders with test chime
  (§7.5), mute reachable in ≤2 taps from anywhere. No flashing-synced audio strobes; beacon
  sounds ≤1 Hz matching the visual rule.

---

## 11. Cutscene cue interface (contract with CUTSCENE-SPEC.md)

### Unified cue registry (QA-reconciled 20 Dec 2026 — identical in both specs)

One registry, one interface. This table supersedes both draft cue tables (cutscene
`audio.cue/duckMusic/setSceneAmbience` and sound §11 draft names). Nothing has shipped, so
renaming now is free; after ship, ids are frozen. `cue.*` = scene-timed beats owned by the
director; `sfx.*` = immediate gameplay/UI sounds (sound §6) that scenes may also trigger.
Ambience is **not** a cue: it is derived from `audio.setState()` + `audio.setSector()`
(sound §5) — there are no `amb.*` ids. Music ducking is declared per cue, never improvised:
`duck:'dialogue'` = music bed −4 dB, reverb return −6 dB, attack 120 ms, release 600 ms
after the beat/hold ends; `duck:'stinger'` = lead+pulse −5 dB for the cue, bar-quantised
restore (sound §7.3). Captions: one caption system, one setting (see Accessibility note
below the table); caption text lives here, not in scene data.

```ts
audio.playCue(id: CueId, opts?: { at?: AudioTime, gain?: number, pan?: -1|0|1,
    duck?: 'dialogue'|'stinger'|'none' })
  -> { startedAt: AudioTime, durationMs: number, cancel(fadeMs): void, done: Promise<void> }
audio.playSfx(id: SfxId, opts?: { gain?: number, pan?: -1|0|1, rate?: number }): void
audio.now(): AudioTime
audio.setState(state: 'idle'|'expedition'|'event'|'prestige'|'offline'|'sheet'): void
audio.setSector(sector, opts?: { deep?: boolean }): void
audio.onCaption(cb: (text: string) => void): void
```

Clock rule (reconciles director `f(t)` with sound §11.2.1): the director's pausable scene
clock is master for visuals and dialogue holds; cues are scheduled against `audio.now()`
at dispatch. `durationMs` is authoritative for tail audibility (skip/FF fade planning) but
never gates a dialogue hold — holds are player-paced. Skip/FF calls `cancel(300)` on live
cues (300 ms fade both sides); fast-forward mutes blips and cancels beat cues, music duck
persists, no pitch-shifting. Unknown id = dev console warning + no-op, never a crash.
Muted/reduced-audio: cues still run their timers/captions at zero gain, so scene timing is
identical silent or sounding. Blips are rate-capped ≤8/s, priority P2, and silent at
instant text speed.

| Cue id | Fired when | Duck | Caption |
|---|---|---|---|
| `cue.scene.enter` / `cue.scene.exit` | arch matte in / out | dialogue / none | — |
| `cue.intro.first-candle` | intro shot 1, title arch | dialogue | `[a candle is lit]` |
| `cue.event.reveal` | event vignette shot 1 | dialogue | — (event title is on screen) |
| `cue.event.success` / `cue.event.safe` / `cue.event.fail-soft` | outcome beat | stinger | — (result line is on screen) |
| `cue.deb.arrive` / `cue.deb.depart` | Deb ship enters / leaves | dialogue / none | `[Deb arrives, unimpressed]` |
| `cue.deb.teacup-sip` / `cue.deb.teacup-clink` | sip / toast contact outside prestige | dialogue | `[teacup clinks]` |
| `cue.greg.snore` | snore bubble cycle | dialogue | `[Greg snores, contentedly]` |
| `cue.greg.song-start` / `cue.greg.song-end` | Greg song begins/ends (pan follows drift) | stinger | `[Greg sings]` |
| `cue.greg.sing-respond` | sing-to-him success | stinger | `[Greg hums along]` |
| `cue.guild.stamp` | Clerk stamp (prestige shot 1, offline report) | dialogue | `[stamp: approved]` |
| `cue.rig.land` / `cue.rig.bell` | first-rig drop / chapel bell | stinger / dialogue | `[chapel bell, once]` |
| `cue.vignette.thumbs-up` | thumbs-up beat | none | — |
| `cue.vignette.noodle-slurp` | slurp loop peak | dialogue | `[contented slurping]` |
| `cue.prestige.organ-swell` | ceremony shot 1 (Clerk stamp) | dialogue | — |
| `cue.prestige.deb-toast` | ceremony shot 2, cup contact | dialogue | `[teacup clinks]` |
| `cue.prestige.shard-chimes` | ceremony shot 3, petal by petal | stinger | `[shards chime]` |
| `cue.prestige.peal` | ceremony shot 3→4, Charter peal in **new** sector mode; IR crossfades under it | stinger | `[the Charter bell]` |
| `cue.prestige.sector-reveal` | ceremony shot 4, palette/sky bloom | dialogue | — (sector name is title card) |
| `sfx.dialogue.blip.<speaker>` | typewriter, ≤8/s (speaker variants: founder/miner/pilot/engineer/deb/clerk) | none | — |
| `sfx.ui.choice-pick` | choice selected (advance = `sfx.ui.tap`, sound §6.2) | none | — |

Prestige timing (reconciles 28 s tea vs 3.5 s cue sheet): the sound §11.3 t=0–3.5 s sheet
is the **short form** (organ-swell → shard-chimes → peal → deb-toast → idle, compressed).
Full ceremony fires the same ids at shot boundaries (stamp/organ shot 1, deb-toast shot 2,
shard-chimes+peal shot 3, sector-reveal shot 4) — note deb-toast therefore precedes the
peal in full form and follows it in short form; both are authored, neither is a bug.
Default pending Navjot's taste call (§12): full ceremony first prestige, short form after.

Caption/accessibility rule (reconciles both drafts): captions default **off**, auto-on
when muted, reduced-audio, or no-audio fallback; one setting, persisted locally. During a
scene they render in the dialogue arch-sheet; outside scenes as the arch pill (sound §10).
Dialogue lines are always shown and are not captions. Registry captions are exempt from
the ≤1/2 s ambient-caption throttle (they are authored beats, ≤1 per shot by construction);
ambient P0/P1 captions keep the throttle. One `aria-live=polite` region, priority:
choice > dialogue line > caption > credits/haul (throttled 1 s) — never competing regions.

Intro, Greg and Deb cues follow the same shape; Greg pan is updated by the director
via repeated `pan` opts or a declared ramp on `cue.greg.song-start`.

## 12. Implementation phases, cost, fun-gate listening criteria

### 12.1 Phases (production only on Navjot's go-ahead; estimates are builder-agent sessions)

| Phase | Deliverable | Est. |
|---|---|---|
| A0 | Audio engine skeleton: context/unlock, buses, master chain, Cathedral convolver + IR generator, settings/mute | 1 session |
| A1 | SFX palette §6.2 UI + §6.1 core loop; drill combo pitch; haul arpeggio | 1 session |
| A2 | Generative music: scheduler, bed/lead/pulse/sparkle, Home + Ice modes, adaptive states §5 | 1–2 sessions |
| A3 | Crystal/Derelict modes + ping-pong echo, character/event sounds §6.3–6.4, prestige cues §11 | 1 session |
| A4 | Captions, reduced-audio, mono/phone-speaker pass, battery/voice profiling, listening gate fixes | 1 session |
| **Total** | | **5–6 sessions**, no external cost, no licences, 0 audio bytes |

Order matters: reverb + UI dryness (A0) before music (A2) — if the room doesn't feel right with
one bell, more notes won't fix it. Fun gate after A2 (one sector fully sounding) before A3 spends
on the remaining sectors — the efficiency guardrail applied to audio: prove the loop is lovely in
Home Belt, then colour it.

### 12.2 Fun-gate listening criteria (acceptance; test on phone speaker + headphones)

1. **The bell test:** one Charter bell in each sector — tail clearly audible ≥2.5 s, sector
   character distinguishable blind (Ice vast/bright, Derelict dark/long), UI tap immediately
   after still feels instant and dry. This is Navjot's direction, verified.
2. **Ten-minute idle test:** leave idle music running 10 min; no obvious loop point, no fatigue,
   silence bars noticed as pleasant. Tester can hum the Charter motif afterwards.
3. **Expedition test:** full 45–75 s expedition — launch instant, pulse drives without rushing,
   event duck makes reading easy, success/fail stingers unambiguous *and* fail makes tester
   smile, not wince.
4. **Prestige test:** ceremony peal lands in the new mode; skip at 1 s still ends musically clean.
5. **Greg/Deb test:** Greg song pans with the drift and ducks sparkle; Deb's teacup reads as
   character, not crockery accident.
6. **Silent-parity test:** full loop muted + captions on — nothing about state, success or timing
   is lost (§10). Reduced-audio mode passes the same loop.
7. **Budget test:** voice count, scheduler tick, audio CPU and battery within §9.1 on the test
   phone; background/foreground and interruption recovery per §8; mono fold-down checked.
8. **Loudness test:** §7.2 targets met; no clip on stacked prestige + haul; no startle transient.

Failing 1 or 2 fails the gate regardless of the rest — reverb and non-fatiguing generative music
are the product here.

---

## 13. Conflicts & open questions

**Conflicts flagged (none change frozen constants):**
1. **Save schema:** `ARCHITECTURE.md` freezes `settings:{muted,reducedMotion}`. Per-bus sliders,
   Cathedral, captions and reduced-audio are therefore **local platform settings** (§7.5), like
   VoidEngine quality tier — no schema change. If cross-device settings sync is ever wanted, it
   needs a schema amendment + migration (VoidEngine §14.2), coordinator decision.
2. **Spec C "muted default until first interaction":** interpreted as silent-until-unlock with
   sound on by default afterwards (§8). If Navjot prefers opt-in sound (muted until explicitly
   enabled), that's a one-line default change — but the reverb headline suggests sound-on.
3. **VoidEngine §10 "no audio assets (WebAudio synth, spec C §6)":** this spec is that synth,
   specified. Payload budget holds (0 audio bytes, ≤25 KB code).
4. **Battery envelope:** VoidEngine ≤~8%/hour active play assumed graphics costs; audio budgets
   (§9.1) are set to fit inside it, but the combined number must be measured at A4 — if it
   overruns, Battery tier thins audio layers before graphics tiers move.
5. **CUTSCENE-SPEC.md:** reconciled QA 20 Dec 2026 — §11 registry is identical in both
   specs and supersedes both drafts (interface, names, duck amounts, caption rule, prestige
   timing). Any future divergence is resolved by amending both §11/§10 tables together,
   not by code. Save amendment `sceneViews` counts + local presentation/audio settings:
   see CUTSCENE §12.4. Event stakes copy prints spec B's −10% cap (inside the frozen 15%
   ceiling); no audio copy may advertise −15%.

**Open questions for Navjot (defaults chosen above; override freely):**
1. Cathedral slider default 70% — or start at 100% ("lots of reverb") and let players turn it down?
2. Sound on by default after first tap (chosen), or opt-in?
3. Music-box lead as the main voice — or should choir lead and music box sparkle?
4. Any reference tracks/games whose *space* (not melodies) captures the target? Useful for A0 tuning.
5. Greg: sub-sine song (chosen) vs more literal whale-song FM sweeps — how cute vs how whale?
6. Should Deb get a fuller rival theme in later sectors, or stay a two-note smirk forever?

*End of sound design spec v1. Amendments: edit this file, note date + reason; builder never
invents a sound, motif, or audio dependency that isn't here or in the art book.*
