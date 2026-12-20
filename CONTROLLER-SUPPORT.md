# Voidclaim Tycoon — Controller Support

Status: planning/spec only (20 Dec 2026). No production yet. Pillar: simple surface, exciting depth — controller is an optional comfort layer, never required; touch remains first-class.

## Approach
- Browser **Gamepad API** (`navigator.getGamepads()`, `gamepadconnected/disconnected`), polled in the render loop. Works in Muse space/browser for Bluetooth/USB pads (Xbox, PlayStation, Switch Pro, generic) subject to OS/browser pairing.
- Standard mapping assumed (`gamepad.mapping === "standard"`); non-standard pads get a sensible fallback + remap screen.
- One input abstraction: `InputAction` events (Confirm, Back, Navigate, PowerUp1–4, Camera, Pause) fed by touch, keyboard/mouse, or gamepad. Game logic never reads raw buttons.

## Mapping (default, remappable)
| Control | Action |
|---|---|
| Left stick / D-pad | Navigate arch sheets, menus, tech-tree rose window, claim picker |
| Right stick | Camera orbit/look in expeditions and cutscenes (gentle, clamped; release eases back) |
| A / Cross | Confirm, advance dialogue, collect |
| B / Circle | Back, close sheet, skip-hold in cutscenes |
| X / Square | Context action (inspect ore/crew, talk) |
| Y / Triangle | Open charter/status sheet |
| LB/RB | Switch tabs / cycle claims |
| LT/RT | Power-ups (hold LT = radial, RT = fire selected) — or RT/LT direct slots |
| Menu/Start | Pause/settings |
| View/Select | Toggle HUD/help overlay |
| Stick click | Reset camera |

Dead zones ~0.15, navigation repeat delay 350ms then 90ms, analogue triggers threshold 0.4. Rumble (`vibrationActuator`) optional, off by default, small pulses for rich vein/prestige only.

## Focus navigation
- Every sheet is a focus graph: one clearly highlighted focus (brass arch outline + candle glow, never colour alone), predictable spatial movement, wrap only where sensible.
- Focus memory per sheet; opening a sheet focuses its primary action; closing returns focus to the opener.
- No focus traps: B always backs out one level; Start always reaches pause.
- Tech tree: stick moves pane-to-pane along branches, A lights/inspects, recommended next node pre-focused.

## Prompts switch automatically
- Last-used input wins: touch → tap prompts, keyboard → key caps, gamepad → button glyphs (Xbox/PlayStation/Nintendo labels by pad id, generic fallback).
- Prompts update live on connect/disconnect; disconnect mid-expedition pauses and shows "controller disconnected — tap to continue" (no lost progress, idle rigs keep ticking).
- First connect shows a one-card "Controller connected" with the 5 core buttons; dismiss with A or tap. No tutorial wall.

## Accessibility
- Full remapping, hold-vs-toggle options, stick sensitivity/invert, rumble off, one-hand friendly layout option (all core actions reachable left side).
- No timed button mashing; QTEs are hold/choice based. Reduced-motion also calms camera stick.
- Controller never gates content: every action has touch + keyboard equivalents.

## Testing
- Probe: simulated gamepad state in builder tests for focus graph traversal of every sheet, prompt switching, disconnect pause.
- Device matrix before release: Xbox + DualSense + Switch Pro on iOS/Android/desktop browsers; check pairing, glyph labels, rumble support variance.
- Fun gate addition: complete first expedition + buy first tech node controller-only, no touch.

## Release portability
- Same Gamepad API code ships in browser/PWA/itch.io build unchanged.
- Capacitor iOS/Android: WebView gamepad support varies — verify on device; fallback is native plugin bridging to the same `InputAction` layer.
- Desktop (Tauri): Gamepad API in webview or native gilrs/SDL bridge behind the same abstraction.
- No controller-specific save data except remap/settings (in settings JSON, exportable).

## Cost
Small: input abstraction + focus graphs are the real work (design discipline in every sheet), mapping/prompts are thin. Build it in from production start; retrofitting focus navigation later is the expensive path.
