# Review 01 — Audio / DSP Review: Voidclaim Tycoon v1 (shipped, slug `voidclaim-tycoon-2`)

**Reviewer:** #1 — Web Audio / DSP (senior/staff, Core Audio / Chrome Audio calibre)
**Scope:** READ-ONLY review of shipped code. No game/artifact files were edited.
**Primary file:** `client/src/game/audio.ts` (455 lines, all line numbers below are from the shipped source)
**Callers inspected:** `client/src/App.tsx` (1,966 lines), `client/src/game/engine.ts`, `client/src/game/logic.ts`, `client/src/game/fallback2d.ts`, `client/src/main.tsx`
**Intent reference only:** `~/workspace/space-mining-tycoon/SOUND-DESIGN-SPEC.md` (§2, §4.5, §7, §8, §9 cited as "Spec §x")
**Trigger:** Navjot's playtest verdict — *"The game plays well. The audio is clicking and slightly laggy."* Clicking is PRIORITY 1 and is treated below as a confirmed, user-experienced bug.

---

## Verdict / single most likely root cause of the clicking

**The reverb impulse response is being regenerated and swapped into the live `ConvolverNode` continuously during gameplay — up to ~5 times per second — because `setSector()` has no change-guard and its caller in `App.tsx` re-runs on every game-state mutation (which happens on a 200 ms tick).**

Evidence chain, three files:

1. `audio.ts:321-329` — `setSector(s)` unconditionally schedules an IR rebuild; there is no `if (s === sector) return;` guard and the timeout is never coalesced or cancelled:
   ```ts
   function setSector(s: number) {
     sector = s;
     if (ctx && reverb) {
       const sec = SECTORS[s % SECTORS.length]!;
       window.setTimeout(() => { if (ctx && reverb) reverb.buffer = makeIR(sec); }, 60);
     }
   }
   ```
2. `App.tsx:238-246` — the sync effect calls `a.setSector(game.sector)` (plus `setMuted`/`setCathedral`/`setVolumes`/`setReduced`) and its dependency array ends in the whole `game` object, so it re-runs on **every** state mutation, not on sector change.
3. `App.tsx:478, 492-507` — the main game tick is a 200 ms `setInterval` that calls `mutate(...)` unconditionally (`if (idleGain > 0 || dt > 0)` — `dt` is always > 0). `mutate` (`App.tsx:124-133`) clone-on-writes a new `game` object every tick. Net effect: `setSector` fires ~5×/s for the entire session, in the same sector, forever.

Each of those calls does two damaging things (detailed as F-01/F-02 below): (a) runs `makeIR()` — 268k–480k sample iterations with two `Math.exp()` + one `Math.random()` + one modulo per sample — synchronously on the main thread, and (b) assigns `reverb.buffer` on a live, ringing convolver, which truncates the tail and forces the browser to re-partition/re-initialise the convolution. Either alone can click; together, at 5 Hz, they fully explain *both* symptoms: periodic clicking/glitching in everything wet (which at Cathedral 70% is almost everything) **and** the "slightly laggy" feel (main thread repeatedly busy for tens of ms, scheduler and tap handlers queued behind it).

**Fix first (one line in audio + one line in caller):** guard `setSector` with `if (s === sector && ctx) return;`, dedupe/coalesce the pending timeout, and remove the bare `game` entry from the App sync-effect dependency array. Everything else in this review is secondary to that.

---

## Findings

### F-01 — P0 — Live `ConvolverNode.buffer` swap ~5×/s truncates the reverb tail and re-initialises convolution → clicks

- **Where:** `audio.ts:321-329` (`setSector`), triggered from `App.tsx:240` via the unguarded sync effect `App.tsx:227-247`; cadence set by `App.tsx:478` (200 ms tick) + `App.tsx:492-507` (unconditional `mutate`).
- **Evidence:** quoted in the Verdict above. `setSector` also fires on unrelated mutations — purchases, drill taps (`App.tsx:456-473` calls `setExp`, and any `mutate`), settings changes — because the effect depends on `game` identity.
- **What it does wrong:** Assigning `.buffer` on a `ConvolverNode` that is actively processing replaces the IR wholesale. The currently ringing tail (2.8–5.0 s, return gain up to 0.85 × Cathedral at `audio.ts:130`) is cut off instantaneously and the output jumps to the new convolution — a waveform discontinuity at whatever amplitude the tail had reached, i.e. an audible click/pop, several times per second, on the wet path shared by music, SFX and ambience (`send()` at `audio.ts:170-180` routes nearly every voice into `reverbSend`). Chrome/Safari also re-do the FFT partitioning for the new IR on assignment, spiking audio-render cost at the same moment. The spec explicitly anticipated a *single, masked* swap per sector change (Spec §2.2: "accept a tail swap at prestige"; §5: crossfade over the 1.2 s palette lerp) — never a continuous swap in steady state.
- **Impact:** Click probability: near-certain, periodic (~5 Hz opportunities, audibility scales with tail loudness — worst in Derelict, T60 5.0 s, and during prestige/bell stacks). This is the only mechanism in the codebase that produces *recurring* clicks during ordinary idle play, matching the playtest report.
- **Fix:** (1) Early-return in `setSector` when the sector is unchanged and a context exists. (2) Keep at most one pending rebuild (store and `clearTimeout` the previous handle). (3) For a genuine sector change, crossfade: ramp `reverbReturn.gain` to 0 over ~80 ms, swap buffer, ramp back — or use a second convolver for a brief crossfade as Spec §9.1 allows at prestige. (4) In `App.tsx`, drop `game` from the sync effect's deps (list only the fields actually consumed, which the array already enumerates) so the effect only runs when an audio-relevant field changes.

### F-02 — P0 — `makeIR()` is a main-thread block of ~0.27–0.48 M transcendental-heavy iterations, run at up to 5 Hz → scheduler starvation, late notes, "laggy"

- **Where:** `audio.ts:92-113` (`makeIR`), called from `audio.ts:124` (`unlock`) and `audio.ts:326` (`setSector` timeout).
- **Evidence:**
  ```ts
  const len = Math.floor(rate * sec.t60);            // 48 kHz × 5.0 s = 240,000 / channel
  for (let ch = 0; ch < 2; ch++) { … for (let i = 0; i < len; i++) {
    const decay = Math.exp(-6.91 * t / sec.t60);
    const a = 0.08 + sec.bright * 0.5 * Math.exp(-t * 1.6);
    const white = Math.random() * 2 - 1;
    if (t < 0.09 && i % Math.floor(rate * 0.007) === 0) …
  ```
  Per sample: 2× `Math.exp`, 1× `Math.random`, 1× integer modulo, plus a branch. Total per IR: 268,800 iterations (Home, 2.8 s @ 48 kHz) to 480,000 (Derelict, 5.0 s).
- **What it does wrong:** Spec §2.3 requires IR generation be "chunked or <50 ms — measure". This is neither chunked nor measured, and — via F-01 — it is not the intended once-per-sector-change cost but a recurring one. *Estimated* cost (not measured on device; flagged for profiling): roughly 10–40 ms per IR on a mid-range phone, i.e. a 5–20% continuous main-thread duty cycle at 5 Hz, in bursts that each exceed a 16.7 ms frame. During each burst the 90 ms music scheduler (`audio.ts:169`), React rendering, the game tick, and tap handlers all wait — SFX triggered by a tap that lands in a burst start late (lag), and if a burst plus render work stalls the main thread past the scheduler's lookahead, notes are scheduled in the past (see F-04).
- **Impact:** CPU: high and continuous (also battery). Latency: tens of ms added to input→sound on a recurring cycle. Click probability: indirect but real (feeds F-04).
- **Fix:** Fix F-01 first (removes ~all calls). Then: hoist the two `Math.exp` calls into precomputed per-sample recurrence or a coarse control-rate table (decay/a change slowly — compute every 32 samples and interpolate); drop the per-sample modulo (step a tap counter instead); cache one IR per sector in a `Map` so returning to a sector is free; if generation must happen at runtime on sector change, chunk it across frames or accept the spec's <50 ms one-off during the 1.2 s palette lerp.

### F-03 — P1 — No suspend/resume lifecycle: no `visibilitychange`/`pagehide` suspend, no `statechange` handling, `interrupted` state never recovered → return-to-tab pile-up and stalls

- **Where:** `audio.ts` — absence: `grep` for `suspend`, `statechange`, `interrupted` in `audio.ts` and `App.tsx` returns nothing. Only recovery path is `audio.ts:93-96` (`unlock` resumes **only** `ctx.state === "suspended"`). `App.tsx:541-546` handles `visibilitychange` solely to save the game; audio is never suspended.
- **What it does wrong:** Spec §8 and §4.5 require: hidden → ramp master to 0, `ctx.suspend()`, scheduler halts, *no catch-up burst on return*. Shipped behaviour: the 90 ms `setInterval` scheduler keeps firing (throttled by the browser to ≥1 s, or paused in iOS Safari) while `nextBar` falls arbitrarily far behind `ctx.currentTime`; the context itself may be put into iOS's `interrupted` state by a call/Siri/route change, which `unlock()` does not check for (it tests only `"suspended"`), so sound can stay dead — or resume into F-04's past-scheduling burst — until a tap happens to hit a handler that calls `unlockAudio` (root `onPointerDown`, `App.tsx:917`, is the saving grace).
- **Impact:** Click probability: high on every background/foreground cycle (one compressed burst of stale notes). Latency: unbounded scheduler drift while hidden. CPU/battery: context + convolver keep rendering while hidden on desktop/Android.
- **Fix:** Add `visibilitychange`/`pagehide` handling mirroring Spec §8 (fade master 150 ms → `suspend()`; on visible, `resume()` and reset `nextBar = ctx.currentTime + 0.15` before restarting). Listen to `ctx.onstatechange`; in `unlock()`, attempt `resume()` for both `"suspended"` and `"interrupted"`. Always re-anchor `nextBar` on resume.

### F-04 — P1 — Scheduler schedules notes in the past after any main-thread stall > 350 ms → bunched onsets, envelope corruption, thump/click

- **Where:** `audio.ts:254-309` (`schedule`), specifically the loop head at `audio.ts:263`: `while (nextBar < ctx.currentTime + 0.35) { const at = nextBar; … }` with no `at = Math.max(at, ctx.currentTime + ε)` clamp and no skip-ahead/drop of stale bars.
- **What it does wrong:** When the loop runs late (F-02 bursts, a GC pause, a heavy React commit, background throttling per F-03), the first bar it emits has `at` in the past. In `tone()` (`audio.ts:186-190`) the envelope is then anchored in the past — `setValueAtTime(0, at)`, attack ramp ending at `at+0.008`, decay ending at `at+dur` — so by the time the oscillator actually starts (Web Audio clamps past start times to "now"), part or all of the attack has already elapsed: the voice enters mid-envelope at a non-zero gain, i.e. a step onset. Six pad oscillators (`audio.ts:270-291`) plus a bar of melody/plucks/bell all land on the same render quantum. The result is a periodic "catch-up clump" — perceived as a click/thump followed by rhythm slip, i.e. exactly "clicking and slightly laggy".
- **Impact:** Click probability: moderate in steady state (any >350 ms stall), high after tab-return. Latency/tempo integrity: bars are emitted late but `nextBar += barDur` keeps the *grid*, so music audibly lurches.
- **Fix:** At loop entry, if `nextBar < ctx.currentTime - 0.05`, re-anchor: `nextBar = ctx.currentTime + 0.1; bar++` (drop the stale bar — an idle game tolerates a skipped bar far better than a compressed one). Clamp every `at` to `>= ctx.currentTime + 0.01` inside `tone()`/`noiseBurst()` as a belt-and-braces guard.

### F-05 — P1 — `noiseBurst()` starts at full amplitude with no attack ramp, on a buffer whose first sample is full-scale random → onset click on every noise SFX

- **Where:** `audio.ts:208-225` (`noiseBurst`): buffer filled with `data[i] = (Math.random()*2-1) * (1 - i/len)` (first sample up to ±1.0), and the gain does `g.gain.setValueAtTime(opts.gain, at)` — an instantaneous 0→`gain` step — with only the *decay* ramped (`audio.ts:218-220`). No attack/`linearRamp` at onset.
- **What it does wrong:** A gain step multiplied by a noise sample of arbitrary amplitude is the textbook click generator. The downstream biquad softens it for the `lowpass` instances (`launch` 500 Hz, `stamp` 300 Hz) but the `bandpass` instances at 700–5,200 Hz (`drill`, `haul`, `failSoft`, `candle`, `ore`-adjacent bursts) pass the transient substantially intact. Affected IDs include `launch`, `drill` (every 3rd drill tap, `App.tsx:469`), `stamp`, `sheet`, `noodle`, `candle`, `failSoft`, `haul`.
- **Impact:** Click probability: per-event, deterministic — every noise SFX carries a small onset tick; during fast drill-tapping this reads as constant clicking layered over the intended sound.
- **Fix:** Give the gain a 2–5 ms `linearRampToValueAtTime(gain, at + 0.003)` from 0, and/or shape the buffer's first ~64 samples with a raised-cosine fade-in (the `(1 - i/len)` envelope already shapes the tail; mirror it at the head). This is cheap and removes the whole class.

### F-06 — P1 — Ambience loop buffer does not wrap: loop point is a waveform discontinuity every 4 s

- **Where:** `audio.ts:228-248` (`startAmbience`): a 4 s buffer is generated by a one-pole lowpass random walk (`lp += 0.02 * (white - lp); data[i] = lp * 2.4`) and played with `src.loop = true` (`audio.ts:240`). `lp` starts at 0, so `data[0] ≈ 0`, but the final sample is whatever the random walk reached (typically non-trivially non-zero after 192k steps).
- **What it does wrong:** Looping jumps from `data[len-1]` back to `data[0]` — a step discontinuity every 4.0 s, forever, in a source sent 75% wet (`send(g, 0.75)`, `audio.ts:246`) into the longest reverb. The 420 Hz bandpass (Q 0.6) and low gain (0.05) soften it to a soft periodic thump/tick rather than a sharp click, but it is periodic, ever-present, and in the most exposed (quiet idle) part of the game.
- **Impact:** Click probability: one soft discontinuity per 4 s during all idle play; plausibly part of what a player describes as "the audio is clicking" in quiet moments.
- **Fix:** Crossfade the loop: generate `len + fade` samples and blend the tail into the head over the last ~0.25 s (`data[i] = data[i]*(1-k) + data[i-len]*k`-style wrap), or force the walk back to 0 over the final 10% with a raised-cosine window. Any of these removes the step entirely.

### F-07 — P1 — No `latencyHint: "interactive"` on the `AudioContext` → needlessly large output latency ("slightly laggy")

- **Where:** `audio.ts:99`: `ctx = new AC();` — no constructor options anywhere (grep for `latencyHint`/`baseLatency`: none).
- **What it does wrong:** The default latency category lets the browser pick a power-friendly larger render buffer; on Android Chrome and some desktop paths that is 256–512+ frames plus output buffering, vs the minimum quantum an `interactive` hint requests. All SFX are triggered synchronously from tap handlers (`play()` uses `at = ctx.currentTime`, `audio.ts:185`, `343`) so output latency is directly tap→sound latency — the user-facing "laggy". The music scheduler's conservative 0.35 s lookahead (`audio.ts:263`) adds no SFX latency but means state-driven music changes are also quantised to bar boundaries up to ~4.8 s out (see F-09).
- **Impact:** Latency: an avoidable ~10–30 ms (platform-dependent) on every tap/click sound. Not a click source.
- **Fix:** `new AC({ latencyHint: "interactive" })`. Log `ctx.baseLatency`/`outputLatency` in `probe()` so future lag reports are measurable rather than vibes.

### F-08 — P1 — Voice cap is unenforced where it matters: scheduler pads bypass `voices`, and the cap is a per-call check that multi-partial voices overshoot → unbounded oscillator stack into one convolver

- **Where:** `audio.ts:53` (`voices` counter), `audio.ts:183` and `audio.ts:209` (`if (!ctx || voices > 30) return;` — checked only on entry to `tone`/`noiseBurst`), increments per partial at `audio.ts:201`, but the choir pad block `audio.ts:270-291` creates oscillators directly and **never touches `voices`**.
- **What it does wrong:** Steady-state live-voice estimate (from the code, not a measurement): pads 6 osc/bar lasting 1.2 bars → ~12 alive across the bar overlap; melody at density 0.55–0.78 over 8 steps/bar, each `tone` = 3 oscillators (fundamental + 2 partials) × 1.6 s → ~10–14 alive; expedition plucks 4/bar × 0.5 s; bells = 6 oscillators × 3.2 s whenever `bar % 4 === 3` (80% chance) and on many SFX (`bell()` `audio.ts:311-316` = fundamental + 5 partials). Total routinely 30–50 simultaneous oscillators plus per-voice filters/panners/send gains, all summed into one convolver + feedback delay. Spec §9.1 budgets ≤32 (High) / ≤24 (Balanced) / ≤16 (Battery Saver) **with priority stealing**; shipped code has one soft 30 cap, no tiers, no stealing, and a bypass. Each pad note also builds its own `BiquadFilter` (`audio.ts:278`) instead of sharing one pad filter.
- **Impact:** CPU: the native-node count is the main sustained audio-render load; on a mid phone already spending main-thread time on F-02, this pushes the render thread toward missed 128-frame (2.67 ms @ 48 kHz) quanta — missed quanta *are* underrun clicks, distinct from F-01's tail cuts. Click probability: moderate, load-dependent (worst during prestige stacks, see F-11).
- **Fix:** Count pads in `voices` (or a separate pad counter with its own cap); check the cap *per partial* or reserve `parts.length` up front; implement oldest-quietest stealing per Spec §9.1; route all pad notes through one shared lowpass per bar (or one per chord) instead of per-note filters; honour the battery-saver tier (App already has `game.settings.batterySaver`, currently only sent to the graphics engine, `App.tsx:236`).

### F-09 — P2 — Scheduler deviates from spec and schedules a whole bar in one burst: 90 ms tick, 0.35 s lookahead, ~50–70 nodes created per bar-tick

- **Where:** `audio.ts:169` (`setInterval(schedule, 90)`), `audio.ts:263-308` (entire bar emitted inside one `while` iteration). Spec §4.5: 25 ms tick, 0.12 s lookahead.
- **What it does wrong:** Because scheduling is bar-granular (bar = 4 beats at 50–64 BPM = 3.75–4.8 s), a single tick that crosses the lookahead boundary instantiates the whole bar at once: 6 pad osc + 6 filters + 6 gains + 6 send-gains, up to 8 melody tones × (1 out-gain + 1 panner-check + up to 2 send gains + 3 osc + 3 osc-gains) ≈ 40+ nodes, 4 plucks, possibly a 6-oscillator bell — roughly 50–70 node constructions plus automation-event scheduling in one main-thread burst every ~4 s. It also means `setState` density changes (idle→expedition) can't be heard until the next bar is emitted, up to a full bar late — a second, musical sense in which the audio feels "laggy" even when SFX are prompt.
- **Impact:** CPU: spiky main-thread bursts (compounds F-02 for the graphics/runtime reviewers). Latency: musical responsiveness up to ~4.8 s. Click probability: low direct, but the burst is a stall source feeding F-04.
- **Fix:** Move to the spec pattern (25–30 ms tick, ~0.12–0.15 s horizon, schedule per-step not per-bar: keep a step index and emit only the steps whose time falls inside the horizon). Node creation per tick drops to single digits and state changes land within a beat.

### F-10 — P2 — No node ever disconnects: zero `disconnect()` calls in the file; every one-shot leaves its gain/panner/send gains wired to live buses

- **Where:** whole file — `grep disconnect client/src/game/audio.ts` returns **0** hits. `tone()`'s `osc.onended` (`audio.ts:203`) only decrements the counter; `noiseBurst`'s `onended` (`audio.ts:224`) likewise. `send()` (`audio.ts:170-180`) creates 1–2 extra `GainNode`s per voice wired into the persistent `reverbSend`/`delaySend`.
- **What it does wrong:** One-shot node creation is idiomatic Web Audio and browsers *can* GC finished sources — but only once they're unreachable; here the tail of every voice (out gain → bus; send gains → reverb send) stays connected to persistent nodes, which in practice retards collection and leaves the render graph walking dead branches. In an idle game designed to run for hours, with ~15–25 voices/minute of music alone plus drill SFX, this is a slow graph/memory creep whose cost lands exactly where the game can least afford it. Explicit `disconnect()` on `ended` is the standard hygiene the spec implies ("every voice self-disconnects on `ended`", Spec §4.5).
- **Impact:** CPU: gradual, session-length-dependent growth in graph traversal; click probability rises late in long sessions as F-08 pressure compounds. Hard to attribute without profiling — listed P2 for that reason.
- **Fix:** In each `onended`, `disconnect()` the oscillator/source, its per-partial gains, the out gain, and the send gains created for that voice (keep references in a small per-voice array). Do the same for pad voices in `schedule()`.

### F-11 — P2 — Gain staging relies on a compressor-as-limiter with a 2 ms attack and no lookahead; stacked prestige/haul voices can overshoot and pump

- **Where:** master chain `audio.ts:103-112` (glue: threshold −18 dB, ratio 2.5, attack 10 ms — spec §7.1 asked 30 ms; limiter: threshold −3 dB, ratio 20, attack 2 ms, release 120 ms), `master.gain = 0.9`. Return staging: `reverbReturn` up to 0.85 (`audio.ts:130`), delay return 0.4 with 0.34 feedback (`audio.ts:138-145`).
- **What it does wrong:** A `DynamicsCompressorNode` is not a true-peak brickwall: with 2 ms attack, fast transients (bell strikes: 6 partials summing at `audio.ts:311-316`; `prestige` at `audio.ts:415-424` fires 4 saw tones × 3 partials + 4 chimes + 2 bells ≈ 30+ oscillators inside 2.5 s, on top of the running music) overshoot the −3 dB threshold for the attack window and are then pulled down audibly (pumping). Compressor overshoot into the destination is clipping's close cousin and can be *heard* as harsh ticks on the loudest stacks — the §12 "budget-test scene" in the spec is precisely this ceremony stack, and nothing in the code reserves headroom or voices for it. Note also `App.tsx:575` fires `sfx("buy"); sfx("bell")` back-to-back — `buy` already contains a bell (`audio.ts:368`), so that path double-rings by construction.
- **Impact:** Click/clip probability: low in idle, moderate at prestige/haul/level-up stacks. Loudness: transient overshoot past the intended −1 dBFS ceiling is plausible (not measured).
- **Fix:** Lower `master.gain` to ~0.7 for headroom, slow the glue attack to the spec's 30 ms, drop simultaneous-stack gains in `prestige` (or duck `musicBus` −5 dB for its duration per Spec §7.3 — no ducking exists anywhere in the shipped code, despite event/stinger ducking being specified), and remove the duplicate bell at `App.tsx:575`.

### F-12 — P2 — Envelope tails end at a non-zero value and are then hard-stopped (small, real, and trivially fixable)

- **Where:** `audio.ts:188-190` (`tone`): `exponentialRampToValueAtTime(0.0004, at + dur)` then `osc.stop(at + dur + 0.05)` — after the ramp completes the gain *holds* 0.0004 (absolute, not relative) for 50 ms and the oscillator is then stopped at that level. Pad voices `audio.ts:286-290`: linear ramp ends at 0.0001 at `barDur*1.15`, stop at `barDur*1.2`.
- **What it does wrong:** A stop at non-zero gain is a small step discontinuity. For loud voices (`gregSnore` gain 0.14, `audio.ts:398`) the step is 0.0004/0.14 ≈ −51 dB below peak — individually near-inaudible, but bells/music-box notes end this way many times per minute and the steps sum in the reverb send. Spec §4.3's rule was "never linear to zero — clicks"; the shipped exponential-to-0.0004 mostly honours the *spirit*, so this is **not** a primary suspect — it is listed for completeness and because the fix is one line.
- **Impact:** Click probability: low. 
- **Fix:** Ramp to 0.0004 at `at + dur - 0.05` and add a final `linearRampToValueAtTime(0, at + dur)` before `stop(at + dur + 0.02)`; or simply `setTargetAtTime(0, at + dur - 0.1, 0.03)` and stop after ~5τ.

### F-13 — P2 — Settings automation is re-issued every game mutation: ramp churn on master/bus gains

- **Where:** `audio.ts:331-345` (`setMuted`, `setCathedral`, `setVolumes` all use `linearRampToValueAtTime` unconditionally), called from the same unguarded App sync effect as F-01 (`App.tsx:241-243`) — i.e. ~5×/s, with unchanged values.
- **What it does wrong:** Each call schedules fresh automation events on `master`, `musicBus`, `sfxBus`, `ambBus`, `reverbReturn`. With 0.10–0.15 s ramps and a 200 ms cadence the ramps mostly complete, so this is not a click source in steady state — but it is pure waste, it makes the *real* value changes (a user dragging the Cathedral slider) queue behind stale identical ramps, and `setMuted`'s 0.15 s ramp from a mid-ramp value is exactly how zipper-ish artefacts sneak in when mute is toggled rapidly.
- **Impact:** CPU: negligible–small. Click probability: very low.
- **Fix:** Cache last-applied values in each setter and early-return if unchanged (same medicine as F-01); use `setTargetAtTime` with a ~30 ms time constant for slider-driven gains per Spec §7.5 ("30 ms smoothing, no zipper noise").

### F-14 — P2 — Per-event buffer allocation in `noiseBurst()` (no pooled noise buffer)

- **Where:** `audio.ts:211-215` — every burst does `ctx.createBuffer(1, len, ctx.sampleRate)` and fills it sample-by-sample. Called on the drill path (`App.tsx:469`, every 3rd tap) and for `launch` (1.1 s buffer = ~53k samples generated on the tap handler's critical path).
- **What it does wrong:** Spec §9.1 requires drill bursts be "pooled". A single shared 1–2 s white-noise buffer, reused with random `playbackRate`/offset per burst, is the standard pattern; per-event allocation + fill is avoidable main-thread work and GC pressure precisely on the highest-frequency interaction in the game (speed-tapping).
- **Impact:** Latency: sub-ms to a few ms per burst — small, but it is *on* the tap path that already suffers F-02/F-07. Click probability: none directly.
- **Fix:** Create one noise buffer lazily at `unlock()`; `noiseBurst` reuses it with `src.playbackRate` jitter and lets the filter/gain shape each instance.

---

## Classic clicking causes explicitly RULED OUT (absent in shipped code)

Checked by grep/read; these are **not** the bug, and no fix effort should be spent on them:

1. **`ScriptProcessorNode`** — absent (grep: no hits). No legacy callback-buffer underrun path exists. No `AudioWorklet` either — acceptable per Spec §9.2; native nodes suffice if the graph is managed (F-08/F-10).
2. **Multiple `AudioContext`s / context churn** — absent. Exactly one context, created once in `unlock()` (`audio.ts:91-99`), guarded by `if (ctx) { resume; return; }`; sector changes swap IR/mode, never the context (that part matches Spec §4.5). `dispose()` (`audio.ts:81-85`) clears the interval and closes the context cleanly. (React `StrictMode` in `main.tsx:16-24` double-invokes effects in dev only; the boot effect's cleanup disposes correctly, and production is unaffected.)
3. **Sample-rate mismatch / hard-coded rates** — absent. `makeIR` (`audio.ts:94`), `noiseBurst` (`audio.ts:212`) and ambience (`audio.ts:231`) all use `ctx.sampleRate`; no 44,100/48,000 literal exists in the file. IRs and buffers are generated *at* the context rate, so no resampling artefacts.
4. **Per-voice convolvers** — absent, correctly. One shared `ConvolverNode` (`audio.ts:120-131`) with per-voice send gains, `normalize = false` with hand-set return — exactly per Spec §2.2/§2.3. The convolver *architecture* is right; only its buffer-swap cadence (F-01) is wrong.
5. **Zero-attack oscillator envelopes as a general pattern** — mostly absent. `tone()` ramps from 0 with an 8 ms default attack (`audio.ts:187-189`); the hard-onset problem is specific to `noiseBurst` (F-05), not systemic.
6. **Scheduler driven by `requestAnimationFrame`** — absent. The music scheduler is a `setInterval` on the audio clock (`nextBar` derived from `ctx.currentTime`), per Spec §4.5's rule that frame hitches must not bend tempo. (Its *parameters* are the problem — F-09 — not its clock source.)
7. **Autoplay-policy violation** — absent. The context is created/resumed inside user-gesture handlers (`unlockAudio` on root `onPointerDown` `App.tsx:917`, and at the head of gameplay actions e.g. `App.tsx:267, 552, 785`); the game is playable silent before unlock. The gap is only in *interruption* recovery (F-03).
8. **Feedback-delay instability** — absent. Delay feedback gain is 0.34 with a 2,400 Hz lowpass in the loop (`audio.ts:138-145`) — comfortably stable, no runaway howl path.

---

## For the other reviewers (cross-cutting)

**For the runtime/main-thread reviewer:**
- The single most damaging pattern in the app is the **unguarded sync effect** (`App.tsx:227-247`, deps include the whole `game` object) combined with the **unconditional 200 ms `mutate`** (`App.tsx:478-507`, deep-clone via `JSON.parse(JSON.stringify(prev))` at `App.tsx:126`). It re-drives *every* subsystem ~5×/s. Audio pays with F-01/F-02/F-13; you will find the same cadence hitting React re-renders (`setNowMs` + `setGame` every tick) and the graphics engine (below). Fixing the effect's deps + adding change-guards in the setters is a cross-cutting win, not an audio-only one.
- `makeIR` (F-02) and the per-bar node burst (F-09) are main-thread tenants competing with your frame budget; the audio scheduler's 90 ms interval and the game's 200 ms interval and the gamepad `requestAnimationFrame` poll (`App.tsx:847, 875`) all contend on the same thread.
- Nothing suspends on `visibilitychange` except saving (`App.tsx:541-546`) — audio (F-03) and, from `engine.ts:588-590`, the render loop *does* check `document.hidden`, so graphics already handles this better than audio does.

**For the graphics reviewer:**
- The same sync effect calls `engine.setSector(game.sector)` ~5×/s, and `engine.ts:728-741` (`setSector`) has **no change-guard either**: it re-snapshots `paletteFrom` and resets `paletteT = 0` on every call, so the 1.2 s palette lerp (`engine.ts:604-619`) is perpetually restarted — expect palette/sector visuals to look stuck mid-lerp or to shimmer, and note the audio IR swap (F-01) was *intended* to be masked by this lerp, which currently never completes.
- Audio's per-bar burst (F-09) and IR generation (F-02) will show up in your frame-time traces as periodic non-render spikes roughly every 200 ms (IR) and every ~4 s (bar burst); don't chase them as render costs.
- `fallback2d.ts` is audio-free (no audio references) — the 2D fallback neither causes nor masks any finding here; audio behaviour is identical in both render modes.

---

## Recommended fix order

1. **F-01 + F-02 (P0):** change-guard `setSector` in `audio.ts`, remove bare `game` from the App sync-effect deps, coalesce the IR timeout, cache IRs per sector. *Expected to remove the bulk of the clicking and much of the lag in one small change.*
2. **F-05 + F-06 (P1):** attack-ramp `noiseBurst`; wrap-crossfade the ambience loop. Removes the two remaining *deterministic* click generators.
3. **F-03 + F-04 (P1):** visibility suspend/resume with `nextBar` re-anchor; drop stale bars instead of scheduling them in the past.
4. **F-07 (P1):** `latencyHint: "interactive"`; expose `baseLatency` in `probe()`.
5. **F-08…F-14 (P2):** voice accounting incl. pads, per-tick step scheduling, `disconnect()` hygiene, headroom/ducking, pooled noise buffer, setter value-caching.

**Verification suggestion (for whoever fixes):** after fix 1, leave the game idle and muted-off for 60 s with `probe()` + a `Performance` trace: expect zero `makeIR` calls in steady state, zero `reverb.buffer` assignments, scheduler ticks ≤1 ms, and no periodic main-thread spikes at 200 ms cadence. Then background/foreground the tab and confirm no catch-up burst (F-03/F-04).
