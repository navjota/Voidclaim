# Voidclaim — Audio/Cutscene Brief (4/4)
Frozen specs, no redesign. 0 audio files/APIs/libs, no VO, no horror/punish sounds, visual twin per sound. Budgets: audio≤25KB gz, cutscene≤150KB, total≤2.5MB; voices≤32/24/16 High/Bal/Battery; draws≤90/75/55, tris≤120k/90k/60k; JS≤4ms/frame shared.

## 1. WebAudio graph (`core/audio/`)
`createAudioEngine(adapter)->{unlock,suspend,resume,setState,setSector,playSfx,playCue,setBusGain,setMuted,setCathedral,setReducedAudio,onCaption,now,probe}` states idle/expedition/event/prestige/offline/sheet.
Voices→layers→musicBus; SFX→sfxBus; UI→uiBus dry; amb→ambBus. Each: dry→master + reverbSend→pre-delay→convolver→return→master; delaySend→ping-pong filtered delay→master. Master gain→HP30Hz→glue(-18dB,2.5:1)→limiter(-3dB,20:1,ceil-1dBFS).
One ctx lifetime, sector=IR+mode swap. Scheduler 25ms/0.12s lookahead on ctx clock, never rAF. Pool caps, steal oldest-quietest P0>P1>P2>P3, music reserves10, self-disconnect, no frame alloc. `?audioseed/?debug`.
Idle-20LUFS, exped-18, stinger≤-8dBFS, UI≤-16, transient≤+12dB/1s. Mono-safe; <120Hz needs harmonic. Duck: dialogue bed-4+return-6..-9dB 120/600ms; stinger lead+pulse-5 bar-restore; Greg sparkle-6.

## 2. Cathedral reverb + slider
One stereo ConvolverNode, normalize=false; never per-voice/downloaded IR. Generated IR: decorrelated, 12-20 early taps/90ms, late noise exp-decay, LP sweeps down (highs T60~40% lows), wander±15%, 30ms ramp. Gen on unlock/sector during 1.2s lerp <50ms. Pre-delay on send.
Home2.8s/35ms warm · Ice4.2/55 bright · Crystal3.4+ping-pong/45 sparse · Derelict5.0/70 dark · deep T60x1.15+10ms.
Wet: UI0-8 dry, music-box35-50, choir50-70, bells45-65, drill15-25, chars40-60 pan=x, amb60-80. Depth pan+gain+wet+farLP, no HRTF. IR≤1.5/1.2/0.8MB, Battery shortens IR first; FDN fallback same interface.
**Cathedral slider 0-100 default70**: return only, never UI. Local settings: mute,music70/SFX80/amb50/Cathedral70,captions,reduced; smoothing+test chime. Reduced: lead/pulse off,bed-12,sparse,P0/P1-6,wet≤30,attack≥30ms,captions on.

## 3. Generative music
5 layers/bar clock, bar-boundary gains (exped≤2 beats). 4/4, chord/bar, tonic D. L0 choir/organ bed all states · L1 music-box Markov sparse-idle/exped/held-event/peal-prestige · L2 pluck pulse exped · L3 celesta/FM/bell/ore · L4 sub/Greg.
Home Dorian58 Ice Lydian52 Crystal Lyd-dom64 Derelict Aeol→Dorian50 deep-2. Degree progressions spec4.2, open voicing, plagal. Markov+Charter1-3-5-2, density55% idle/75% exped, D5-D7, breath/empty bars, humanise. Motifs Deb5-#4+teacup, Greg1-5-1 glide, stamp.
Voices: box sine+3.01x.35+6.2x.08; celesta+4.2x; choir 3saws±6c LP900 formants730/1090; strings±4c LP1400; organ additive prestige; bell partials.5/1/1.19/1.5/2/2.74; pluck; FM mod3.5x; sub+harmonic; wind BP. Exp ramps. No state>+3dB idle.

## 4. SFX v1 =45 synth
Core12: launch P0, thruster, drill-sung combo-pitch pauses w/event, sparks≤12/s, speed-tap, ore Iron/Nickel/Titanium/Platinum/VoidcrystalP0, haul P0, rich-vein.
UI dry11: tap/CTA P0, sheet, tab, buy P0, cant-afford, level-up P0, milestone, claim P0, toggle, error P0.
World12: candle, rig-hum, Greg song/snore, Deb teacup/race, BEEP-3, hermit chimes, stamp, Platinum Choir, flare/eddy, lunchbox.
Event10: card P0, choice, success/safe/fail-slapstick P0, near-miss, prestige-nudge, shard P0, welcome-back P0, blips≤8/s. Events reuse rows only.

## 5. Cue registry
`playCue(id,{at,gain,pan,duck})->{startedAt,durationMs,cancel(fadeMs),done}` +playSfx/now/onCaption. Director clock masters holds; cues at audio.now(), duration never gates hold. Skip/FF cancel(300), blips muted FF, duck persists. Unknown=no-op. Muted timers/captions 0-gain. Ambience=setState+setSector, no amb.*.
scene.enter/exit · intro.first-candle`[a candle is lit]` · event.reveal/success/safe/fail-soft · deb.arrive/depart/teacup-sip/clink · greg.snore/song-start/end(pan=drift)/sing-respond · guild.stamp · rig.land/bell · vignette.thumbs-up/noodle-slurp · prestige.organ-swell/deb-toast/shard-chimes/peal(new mode,IR xfade)/sector-reveal · sfx.dialogue.blip.<speaker> · sfx.ui.choice-pick (all `cue.` unless sfx). Captions: `[Deb arrives, unimpressed] [teacup clinks] [Greg snores, contentedly] [Greg sings] [Greg hums along] [stamp: approved] [chapel bell, once] [contented slurping] [shards chime] [the Charter bell]`; reveal/success/safe/fail/thumbs-up/organ/sector-reveal none (on-screen text). Blip speakers founder/miner/pilot/engineer/deb/clerk. Prestige short3.5s organ→shards→peal→toast; full28s at shots; full first then short.

## 6. Director (`core/cutscene/`)
director/timeline+validator/camera/puppets/dialogue DOM/scenes data. Shots x tracks camera/actor/dialogue/fx/audio/hud/stage/marker, pure f(sceneTime); hold line/choice pauses clock. Named anchors only, copy keys+tokens. Validator rejects unknown ids, shot>8s no gate, >40s, choice no-safe/loss>10%, no exit.
Overlay: sting clocks run; vignette exped paused, income runs, combo paused; ceremony income runs. One scene, ceremony>event>sting>ambient. Commit before scene; exit restores snapshot. setStageMode/camera.cutscene/actors.
Arch mattes sting outline/vignette6% canvas55%/ceremony12% full-column. Shots orbit/dolly/push-in/two-shot/over-shoulder/hero-low/top-down/static; el-8..70 r5.5-34 FOV40-52 ≤14deg/s subject upper55% shake≤.35. Enter600-900ms exit to current gameplay.
Puppets chibi hierarchy ≤8calls/2500tris cap3/2/2, FK+breath/look-at/springs/IK-lite arms/squash, face atlas6 blink-masked, no lip-sync. Founder/Miner/Pilot/Engineer/Deb+Clerk; gestures idle/wave/thumbs-up/teacup/drill/noodle/scroll/stamp/shrug/dizzy/nap/point/celebrate/bow/sing/tinker. Greg param-only.
Culling: field/stars/laser/distant rigs/particles60% to fit caps; ceremony DPR≤1.75; 2D fallback same data.
HUD vignette credits/rate live+rose radar72px+haul paused; ceremony out. Dialogue≤38dvh, type45cps, choices≥56px stakes/safe/buttons/no timer. sceneViews in save, prefs local.

## 7. Templates v1
Intro14s: dolly title/first-candle Launch live1.5s → Founder scroll → Miner wave → expedition. First event Glinting Rock.
Events14: reveal→reaction→choice hold→outcome→resume; short3s from 6th.
Deb12s: arrival→sip line→Trade/Race/Tea→branch; short after1st.
Greg12s: snore drift→eye/blush→Sing/Steer/Ride→outcome; short5s.
Prestige28s commit-first: stamp→Deb toast→shard ring/numbers→sector reveal→bow→home; short4s.
Space-Noodles9s ambient/gallery: orbit Miner slurp HUD/radar live→push-in thumbs-up→Engineer bg→home, no choice.
Gate: director+puppets+noodles phone playtest before fan-out.

## 8. Skip/captions/iOS
Skip≥48px+long-press from frame1 to skipTo/choice/end 300ms fade, never auto-pick/lose rewards. FF x3. Gallery no rewards. Auto-play lines, manual choices. Reduced-motion static/fade no shake. Background pause/resume; kill mid-event same seed; interrupt≤300ms restore.
Captions default off, auto muted/reduced/no-audio; scene sheet else pill≥14px; registry exempt 1/2s throttle; one aria-live choice>dialogue>caption>credits; 200% text.
Ctx in first gesture, silent playable before, fade1.5s, mute persists. iOS interrupted resume next gesture; sampleRate from ctx; silent-switch hint copy. Hidden ramp0/suspend, no notification audio; visible setState(current). No WebAudio=silent+captions.

## 9. Gate
Bell≥2.5s sector-blind+dry UI and 10min idle no-fatigue are pass/fail. Expedition/prestige-skip/Greg-Deb/silent-parity/cadence/skip/noodles≥7/10 sound-off/probe ceremony/restore/SR/mono/phone+headphones.
