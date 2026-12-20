# PM REVIEW — Voidclaim Tycoon v1

**Reviewer:** Senior Product Manager (external teardown, dev-team distribution)
**Build reviewed:** `voidclaim-tycoon-2` (shipped source, `client/src/App.tsx`, `game/data.ts`, `game/content.ts`, `game/logic.ts`)
**Date:** 21 Dec 2026 (AEDT)
**Distribution:** Dev team only. This is not a marketing document.

---

## 1. VERDICT

**Do not ship this to anyone who doesn't already love you.**

The core loop works — that is established, not debated: the founder playtested it, it is fun, and the performance patches (5 Hz rebuild cascade, reverb IR churn) have landed and been device-verified. Launch → drill → event → haul → rig is a real loop with real charm.

Everything around that loop is a product management failure. You built the endgame first and the first session last. A new player is greeted by four paragraphs of lore, three unexplained currencies, and five fully-stocked system panels — Skills, a 33-node tech tree, six Callings, six power-ups, four consumables, four workshop upgrade lines, four ships, five claims, and a prestige system that is ~62–66 minutes of play away — **all visible, all tappable, all unexplained, from minute zero.** Your own design pillar says "simple surface, exciting depth." You shipped the depth as the surface.

Who is this for, today? The person who built it and the person who commissioned it. A cold player will bounce inside two minutes, not because the game is bad, but because the game never tells them what it is, what anything means, or what to do next after the first rig.

**Ship decision:** Keep live for the existing player. Do not promote, share, or onboard anyone new until the P0 list in §7 is done. None of the P0s are engineering problems. They are "we never wrote the instructions" problems, and they are embarrassing for a team that found time to implement a save-file JSON importer.

---

## 2. FIRST-SESSION / ONBOARDING FAILURE ANALYSIS (Minute 0–2)

Here is the new player's actual first two minutes, from the shipped code:

**Minute 0:00 — The intro dialog (`VIGNETTES.intro`, App.tsx).** Four screens of story: a ceramic egg-ship named Pebble, Greg the space whale who "snores in B-flat," a rival named Deb who is "unimpressed, but fair." It is well-written. It is also the *only* onboarding in the game, and it contains **zero operational information**:

- No goal. The words "prestige," "₡1,000,000," and "earn" as an objective appear nowhere. The player is never told what winning looks like.
- No currency definitions. ₡, ◆, ✦ are never named, let alone explained.
- No mention of rigs as the point of the game — one clause, "Buy chapel rigs that pray and mine while you're away," buried in screen 3 of 4, is the entire tutorial for the game's core idle system.
- The exit button reads **"Begin — light the first candle."** Poetic. A new player does not know if that starts a tutorial, a cutscene, or the game.

**Minute 0:30 — The home screen.** The player lands on a HUD showing **₡100**, **◆ 0**, **✦ 0**, and a sector name. Three currencies, two of them at zero, none of them labelled with words. The only definitions in the entire product are HTML `title` attributes on the ◆/✦ chips ("Charter Shards: +3% yield each, forever") — **tooltips that cannot be seen on a touch device, which is the primary platform.** The one genuinely good line in the first session is here: "No rigs yet — expeditions pay the bills." One line. It should have been the design template for the whole onboarding. It wasn't.

**Minute 0:35 — The Launch button.** "Launch Expedition — Dust Belt · ~60s." Why am I launching? What do I get? The button doesn't say. The claim chips above it show a locked claim demanding "₡600 · Mining 2" — two gates the player cannot interpret, in the first minute, for content they don't know they want. The coach mark says "Tap Launch — your first expedition is on the Guild." Good. That is the high point of the tutorial, and it is one sentence long.

**Minute 0:40–1:40 — The expedition.** A progress bar labelled "haul ≈ ₡300" (the ≈ estimate formula is never explained), a flight phase whose entire content is the text **"Pebble is on her way…"** — dead air — then a DRILL button. The drill's value proposition ("bonus yield") is only quantified *after* you tap ("drill bonus +X% (cap +25%)"). The cap, the diminishing returns, and why tapping matters are never taught. Mid-flight, an event card interrupts with skill checks ("Mining check · 73%") — 73% *of what, improved by what*, is never stated anywhere in the UI. The player is being graded by a system that was never introduced.

**Minute ~1:45 — The haul report.** A data dump: per-ore lines, "drill +X% · events +Y% · +N Lumen ✦," a log list, and a two-column grid of XP lines. The big number (+₡) is clear. Everything else is accounting the player hasn't been taught to read, presented all at once, in the moment that should be pure reward.

**Minute 2:00 — Silence.** After the first rig purchase, the coach system goes quiet **forever**. `coachText()` in App.tsx has exactly four states. Tutorial steps 2, 4 and 5 advance the state machine and show the player *nothing*. From here on, nothing in the game ever explains: what Lumen is for, what the Tech window is, what a perk choice means, what a power-up slot is, what a consumable does, what prestige is, or what the player should do next. The player is now alone with five nav tabs full of locked content.

**Bounce points, in order:** (1) intro screen 2, when the lore keeps coming and the game doesn't; (2) the first event card, when a percentage appears from a system never introduced; (3) the first time the player opens Skills or Tech out of curiosity and meets a wall of locked, unexplained machinery — the moment they conclude "this game is more complicated than I have time for." They are wrong about the game. They are right about the UI.

---

## 3. INSTRUCTIONS TO ADD

### 3.1 First-run flow (replace the current intro sequence)

The lore is not the onboarding. Keep the intro vignette — *after* the player knows what game they're playing. New sequence:

1. **Beat 0 — The contract (one screen, before any lore).** Three lines, plain language: what you do, what you're building toward, that you can't lose. Text drafted in §3.3, Card A. Button: **"Start earning"** — a verb the player understands.
2. **Beat 1 — First launch is free and immediate.** Skip the claim chips entirely on run 1. One button, pulsing: "Launch Expedition — free, ~1 minute." The coach already does half of this; promote it from a coach mark to the screen's only content.
3. **Beat 2 — During the first flight, teach by caption.** Flight phase shows rotating one-liners: "Your ship mines automatically." → "Tap DRILL when mining starts to earn up to +25% more." → "Events are choices. There's always a safe option." Dead air becomes the tutorial.
4. **Beat 3 — First event is scripted-safe.** Guarantee event #1 is "The Glinting Rock" (claimMin 1) with the % explained in-line the first time only: "(Your Mining skill sets this chance. It grows as you play.)" One parenthetical, once, kills the biggest confusion in the game.
5. **Beat 4 — First haul report is a celebration, not a ledger.** Big number, one line ("Iron and nickel, sold automatically"), and a single highlighted next step. Detail collapses behind "Show breakdown." (See §4.)
6. **Beat 5 — The rig purchase is the graduation.** The existing "Buy first rig — ₡300" button on the report is the best onboarding moment in the game. After purchase, one closing line: "Your rig earns while you're away. That's the company. Everything else makes it faster." *Then* unlock the rest of the UI progressively (§5).
7. **Beat 6 — Lore last.** Offer the intro vignette as "Meet the crew" *after* the first rig, when Greg and Deb are people the player has context for. It is currently in the Settings "Vignette gallery" anyway — the game already knows it's a gallery piece, not a tutorial.

### 3.2 Contextual tooltips (first-time-only, dismiss on tap, never repeated)

- **First ◆ earned:** "Charter Shard ◆ — +3% to everything, forever. Earned by prestiging."
- **First ✦ earned:** "Lumen ✦ — spend it in Tech to light rose-window panes for permanent bonuses."
- **First perk pending:** "Perk choice: pick either. Both are good; there's no wrong answer, and you can't undo it — so pick the fun one." (Honesty about irreversibility is currently absent.)
- **First consumable drop:** "Consumable: arm it in Launch before an expedition for a one-run boost."
- **First power-up unlock:** "Power-up equipped: tap its button beside Launch during an expedition."
- **Prestige tab first open before ready:** the existing progress card stays, plus: "Most players prestige first after about an hour of runs and rigs." Set the expectation the UI currently hides.

Replace every `title=`-attribute tooltip on the HUD with a tap on the chip opening a one-line explainer. Title attributes on touch are not a tooltip strategy; they are an admission you didn't build one.

### 3.3 "How to play" text — drafted in full, drop-in ready

**Card A — shown at first run (Beat 0), and as the top of the Help sheet:**

> **How to play**
>
> You're building a space-mining company. There are only three things to learn:
>
> **1. Launch.** Tap Launch Expedition. Your ship flies out (about a minute), mines, and sells everything automatically. Tap DRILL while it mines to earn up to +25% more. When something happens mid-flight, pick an option — there's always a safe choice, and you can never lose more than 10%.
>
> **2. Buy a rig.** After your first haul you can afford your first chapel rig (₡300 — the Guild subsidises it). Rigs mine on their own, even while the app is closed (half rate, up to 8 hours). This is how your company grows while you sleep.
>
> **3. Spend to earn faster.** Everything else in the game is just spending what you earn, on things that make you earn faster.
>
> No fail state. No bankruptcy. If you're ever unsure what to do: launch, drill, buy a rig.

**Card B — "The currencies" (Help sheet, second card; also what the HUD chip taps should show):**

> **Credits (₡)** — the money. Earned from hauls and rigs. Buys rigs, ships, claims and upgrades.
>
> **Lumen (✦)** — earned from expeditions, claims and milestones. Spend it in Tech to light rose-window panes — permanent bonuses that last until you prestige.
>
> **Charter Shards (◆)** — earned only by prestiging. Each shard is +3% to everything, forever. This is the score that never resets.

**Card C — "The long game" (Help sheet, third card):**

> **Claims** are richer mining areas. Charter a new one when you can afford it — richer rocks are the fastest way to grow.
>
> **Skills** (Mining, Piloting, Engineering, Negotiation) level up on their own as you play. Higher skills mean better event odds and small permanent bonuses. When a perk choice appears in Skills, pick whichever sounds fun — there are no wrong answers.
>
> **Tech** is the rose window. Lighting panes costs Lumen and credits and gives permanent bonuses. Follow the glowing "Light this next?" suggestion until you have your own plan.
>
> **Prestige.** Earn ₡1,000,000 in a single run and you can renew your charter: credits, rigs, claims and panes reset, you sail to a new sector — and you keep your skills, your perks, and your new Charter Shards. Prestige is the game. Everything before it is the tutorial the game forgot to label.

**Placement:** a persistent **"?" button in the HUD** (where the sector name currently hides below 420px), a "How to play" entry at the *top* of Settings, and Card A as Beat 0. If a player has to dig through Settings past four volume sliders to find out how to play, you have failed — which is the current design.

---

## 4. UI IMPROVEMENTS — SCREEN BY SCREEN

### Home / expedition view
- **The footer status line is a debug readout, not UI.** "webgl2+bloom · sound on, Cathedral 70%" is developer telemetry rendered at 11px under the main button. No player has ever needed to know the bloom pipeline. Cut it. Touch players should see, at most, nothing there at all.
- **Currency chips are glyphs without words.** ◆ and ✦ at 0 for the first hour are dead pixels that make the HUD look like it belongs to a more complicated game. Fix per §3.2: word labels ("Shards", "Lumen") and tap-to-explain. Until a currency is first earned, show it dimmed with its name — a goal, not a mystery.
- **The sector name disappears under 420px viewport width** (`hidden … min-[420px]:block`). Your flagship device class is a phone. The player loses location context on exactly the screens you designed for. Move it into the prestige sheet only; it's flavour, not information.
- **Claim chips leak the whole economy in minute one.** A locked chip reading "₡600 · Mining 2" is three unexplained numbers. Until the first rig is bought, show only the selected claim. Locked claims appear when the previous one is owned — progression as reveal, not as a price list.
- **"Pebble is on her way…" is a loading screen pretending to be gameplay.** The flight phase has zero interaction and zero information. Either shorten it, or use it (§3.1 Beat 2). Doing neither is the worst option, and it's the shipped one.
- **Power-up buttons are 56px wide with 10px text** (`w-14`, `text-[10px]`) — below comfortable tap size, labelled with a truncated first word. They sit beside the primary CTA competing for the thumb. When none are unlocked (the entire early game) the row is mercifully empty; keep it that way by not pre-announcing them elsewhere (§5).

### Haul report
- **This is an accountant's receipt stapled to a reward moment.** Ore-by-ore lines, drill %, event %, Lumen, a bullet log, *and* a two-column XP grid — five information layers competing with the one number the player cares about. Restructure: big credits number, one plain-language summary line, everything else behind "Show breakdown." XP lines in a 2-col grid at 12px are unreadable and unread.
- The **"A perk choice awaits in Skills"** banner is good. It is also the only cross-panel signposting in the game. More of this, everywhere (see the always-on next-goal line, §6).

### Launch sheet (Expeditions)
- **This sheet should not exist as a separate destination.** The nav's first tab, "Launch," duplicates the home screen's claim chips and Launch button, then adds two sections (power-ups, consumables) that are empty/locked for the entire early game. A new player opening it finds a catalogue of things they can't have. Fold claim selection into home (already there), and surface power-ups/consumables *in context* during expeditions, not as a museum.
- **The consumables explainer copy is broken.** "Choir Candles refresh power-up cooldowns from the Skills panel of life — check your pockets after rich hauls." "Skills panel of life" is not a place in this game. This sentence survived to ship. It tells the player the text was never read by a second human.
- The sheet's one good line — "Hauls auto-sell; losses are capped at −10%, and there's always a safe option" — is the most reassuring sentence in the product and it's buried in a sheet most players will never open. Promote it to the home screen and the How to Play card (done in §3.3).

### Rigs sheet
- **The best sheet in the game, and it's three shops in a trench coat.** Rigs, then Ship, then Workshop upgrades — three different purchase rhythms stacked in one scroll. A first-time visitor cannot tell which of the three matters. Order and gate: rigs first (always), ship collapsed until the first rig is owned, workshop hidden until the first rig is owned (it already dims its rows pre-rig — dimming is not hiding; a dimmed unaffordable shop still reads as homework).
- **"Buy ×10"** appears after your first rig. Bulk-buy in the first session teaches spreadsheet, not tycoon. Gate it behind owning 5+ of a rig.
- The subsidised first rig is labelled "Buy (subsidised)" with the ₡300 price — good. But the *list* price logic (₡3,000 base, subsidy to 300) means the second rig appears to cost 10× the first with no explanation. One line: "Guild subsidy applied — next rig ₡3,000." Price shocks without narration read as bugs.

### Skills sheet
- **Four enormous cards, each containing a disabled button.** Every skill card shows an active ability with a greyed "Fire (0)" button and "unlocks at Lv 10" — four dead controls on the first open. Disabled UI is a promise the game makes constantly and keeps rarely. Hide the active row until Lv 10 is near (Lv 8+).
- **Perk choices are the sheet's real content and they're signalled by a 10px pink dot** on the nav tab. A binary, permanent, un-respec-able choice deserves a banner, a modal, a moment — it gets a dot the size of a notification badge for a social app.
- **The Calling section is six rows of "you can't have this."** Six named identities, all ineligible, all rendered, from the first time the sheet opens. This is a menu in a restaurant that only lists dishes the kitchen can't make. Hide Callings entirely until one is eligible (§5).
- Skill *effects* ("+2% expedition yield per level") are stated — good — but event-check math is not: nowhere does any screen say "your Mining level sets your event odds." The single most useful sentence in the Skills sheet does not exist.

### Tech sheet (Rose-Window)
- **You built two UIs for one system and shipped both in the same sheet.** A 300×300 SVG rose window whose nodes are unlabelled circles containing only a tier number (1–5), with branch names truncated to their first word around the rim — *and* a complete list view of all 33 nodes underneath. The window is beautiful and unusable: to learn what a pane does you must tap it and read the inspector card. The list is usable and ugly. Pick the list as the primary interface; keep the window as a header visual that fills in as panes light. Maintaining both is double the surface for the same decisions.
- **Forks are a trap for the uninformed.** Tier-3 forks lock the sibling permanently (short of a respec), and the only warning is in the inspector card *after* selection ("The other fork is lit. Respec to change."). The fork choice itself carries no "choose carefully" copy at decision time.
- **"Reglaze window (respec)"** is a button whose label requires a glossary. Rename in plain language: "Reset the window (refund all Lumen)". The flavour can live in the flavour text; the button label is not flavour text.
- The **"Light this next?" recommendation** is the best decision-support in the game. It should be the model for every other system (see §6, next-goal line).

### Prestige sheet
- **A whole nav tab — one of five — dedicated to a button that is disabled for the first ~62–66 minutes of play.** The progress card itself is honestly good (this-run total, projection, keep/reset lists — the keep/reset two-column breakdown is the clearest system explanation in the product, and it's for the system furthest away). But tab real estate is the scarcest resource in this UI, and you've spent 20% of it on a locked door.
- The keep/reset lists prove the team *can* explain a system plainly when forced. The scandal is that this standard was applied to prestige and nothing else.
- **Charter honours (10/25/50/100 lifetime shards)** are described in one paragraph of body text and visualised nowhere. Milestones the player can't see are milestones that don't exist.

### Settings sheet
- **Settings is where good intentions go to be buried.** The first thing in Settings — above accessibility, above save data — is a **reverb slider**. Then three more volume sliders. Then toggles. Then a *vignette gallery*. Then save export/import with **raw JSON text areas**. Then reset. This ordering tells the player exactly what the team valued: its own audio toy first, the player's safety last.
- **"Cathedral" (reverb %) is a sound-designer's control exposed to players as a percentage.** No player thinks "I would like 55% cathedral." It exists because the reverb is the project's pet feature. Pets are not product. Verdict in §5.
- **Export/import save as paste-a-JSON textareas is a support incident waiting to happen** and occupies prime Settings real estate for a feature ~0% of players will use. Move behind an "Advanced" disclosure, collapsed by default.
- **The Vignette Gallery does not belong in Settings.** Rewatchable story scenes are content; settings are controls. Move to Help/“Meet the crew.”
- The keyboard/controller reference paragraph is jammed into a 12px footer note mid-sheet. Controls documentation deserves the Help sheet, in a table, at readable size.
- Credit where due: captions default ON, reduced motion and battery saver exist, text size is a real control. The accessibility bones are better than the onboarding. Sit with what that says about priorities.

### Dialogs / events / vignettes
- **Event cards are the best UI in the game** — chance shown, win/loss shown, safe option visually distinct, clock paused. This is the standard. Two flaws: (a) "% success" with no stated driver (§2); (b) vocabulary — "Deb-proofed: auto-success" uses an unexplained proper noun as a mechanic label.
- **Vignettes are skippable and never gate rewards** ("Skip anytime, rewards never lost") — correct. But the intro vignette is *positioned* as mandatory onboarding while containing no instructions, which is the worst of both worlds (§2).

---

## 5. SIMPLIFY GAMEPLAY AND OPTIONS — SYSTEM BY SYSTEM

The governing fact: v1 ships **5 claims, 3 rig types, 4 ships, 4 upgrade lines × 10 levels, 4 skills × (30 levels, 5 binary perk forks, a capstone, an active ability), 6 Callings, 33 tech nodes in 5 branches with 5 fork pairs and 3 combos, 6 power-ups, 4 consumables, prestige with shards/honours/4+ sectors, offline earnings, inspiration/double-XP, and a survey bonus.** For a cosy idle game whose entire pitch is "simple surface." Every verdict below is about *when the player meets it*, not whether it may exist.

| System / option | Verdict | Why |
|---|---|---|
| Expeditions + events + tap-drill | **KEEP — this is the game** | The loop. Everything else is in service to it. |
| Rigs (3 types) | **KEEP** | The idle engine. Correctly the first purchase. |
| Claims (5) | **KEEP, fix the pacing cliff** | Charter costs run ₡600 → ₡45,000 → ₡90,000 → ₡1.8M. The 75× jump from Nickel Shoals to Titanium Reach is a wall disguised as a price. The second claim teaches "claims are how I grow"; the third teaches "never mind." Smooth it or add a visible savings goal (" saving for Titanium Reach" progress on the claim chip). |
| Ships (4 tiers) | **KEEP, gate the display** | One row, clear numbers — fine. Collapse until first rig owned. |
| Workshop upgrades (4 × Lv 10) | **GATE + SHRINK** | Four near-identical "+2–5% to a bucket" lines are a grind menu, not decisions. Show only after first rig; consider merging to 2 lines (Yield, Rigs). Nobody has ever felt joy choosing between +2% and +2.5% to both. |
| Skills (4) | **KEEP the system, GATE the sheet** | Auto-growth is perfect for this game. But the sheet is a wall of disabled actives and future perks. Until the first perk is pending, the Skills tab should show four one-line summaries ("Mining Lv 3 — +6% yield, grows as you mine"). Unlock the full sheet at the first real decision. |
| Perks (20 binary choices) | **KEEP, make them legible** | Most pairs are "+X% bucket A" vs "+Y% bucket B" — indistinguishable to anyone who can't see the buckets. Add one plain consequence line per choice ("Better hauls" / "Faster runs") above the numbers. And state, once, that the choice is permanent. |
| Skill actives (4, at Lv 10) | **GATE the UI** | Four "Fire (0)" dead buttons from minute zero (§4). Hide until Lv 8. |
| Callings (6) | **CUT from the v1 surface** | Require two skills at 12+ — hours away — yet occupy a full section of the Skills sheet from the start, all ineligible. This is endgame content wearing a "coming soon" sign it never put up. Hide the entire section until the player is eligible for at least one Calling; introduce it then as an event, not a menu that was always there. |
| Tech tree (33 nodes) | **KEEP, GATE the complexity** | The tree itself is the game's best long-term system. But: hide **combo nodes** until the player holds T2 in a relevant branch; hide **respec** until the first fork is lit (a reset button for a window with two panes lit is noise); the fork warning goes *on the choice*, not in the post-hoc inspector. |
| Power-ups (6) | **KEEP, stop advertising the locked ones** | The Launch sheet lists all six with "Locked — Tech: Greg's Lullaby" style requirements — a catalogue of absences. Show a power-up in any list only once unlocked, plus at most one "next unlock" teaser. Slots beside the CTA stay empty until then (they already behave this way in the button row — the sheet contradicts the home screen's own good instinct). |
| Consumables (4) | **GATE entirely** | Arming consumables is a pre-launch optimisation step taught nowhere, for items that drop ~1 in 5 hauls. Until the player owns their first consumable, the word should not appear in the UI. After first drop: one tooltip (§3.2), one row. Also fix or delete the "Skills panel of life" sentence — it's wrong copy in a shipped product. |
| Prestige | **GATE the tab** | Replace the Prestige nav tab with a locked/teaser state until runLifetime ≥ 10% of ₡1M ("Prestige — the long game. Earn ₡1M in a run to unlock the full story." + progress bar), then the full sheet. Free the nav slot in the early game; five tabs where one is a promise and one (Launch) is a duplicate is really a three-tab game pretending to have five. |
| Inspiration (double XP bank) | **SURFACE or CUT** | An invisible currency that accumulates offline and modifies XP. It is mentioned in exactly two places (Skills header parenthesis, offline report). If a system can't be explained in one line on the screen where it matters, it doesn't ship. One line on the offline report — "Banked: double XP for your next runs" — or remove it. |
| Survey bonus | **SURFACE or CUT** | Rigs silently boost expedition yield; the only mention is a conditional clause in the Rigs sheet header. Either show it on the home screen ("Rigs boost hauls +X%") where the player can connect cause and effect, or accept it's a hidden number and stop listing it in patch-note copy. Hidden synergies are "exciting depth" only if the player can discover them; a number in a sheet header is not discovery. |
| **Settings: "Cathedral" reverb % slider** | **CUT as a slider; replace with a preset** | Nobody tunes reverb by percentage. Replace with **Echo: Cosy / Chapel (default) / Cathedral** — three named presets — or fix it at the tuned 70% and delete the control. A slider implies the default is wrong. You tuned 70% as the headline sound; have the confidence to ship it. |
| Settings: Music / Effects / Ambience sliders | **MERGE** | Three 0–100 sliders is a mixing desk. Players want: sound on/off, and maybe music quieter. Keep Mute (move it to the TOP of Settings, where a panicking player with a sleeping baby looks first), keep Music, fold Effects+Ambience into one "Effects" slider. |
| Settings: Battery saver, Reduced motion, Captions, Text size, Haptics | **KEEP** | Real accessibility/comfort controls, correctly built. Captions default-on is genuinely good practice. |
| Settings: Vignette gallery | **MOVE** | Content, not a setting. → Help / "Meet the crew." |
| Settings: Export/Import save (JSON text areas) | **MOVE behind "Advanced"** | Power-user tooling in prime real estate, one paste away from a destroyed save (there is a confirm tap — good — but the text areas themselves invite accidents). Collapse under Advanced, collapsed by default. |
| Settings: Reset company | **KEEP** | Double-tap armed, clearly labelled. The one dangerous control presented correctly. |

**Net effect if §5 is applied:** the first-session UI is: one Launch button, one Rigs tab, and three locked teasers. That is "simple surface." The other ~40 systems arrive as *events in the player's story* — a perk pending, a first consumable, a Calling earned — instead of as furniture in an empty room.

---

## 6. PLAYABILITY

- **Pacing: a 60-second loop with a hole in the middle.** Flight = dead air ("on her way…"), mining = one-button tapping, event = the only decision. The ratio is backwards: the phase with the least agency is fully automated waiting, and the phase with the most (events, 2–3 per run) arrives as interruption rather than rhythm. Shorten base duration for the first ship (60s is a long first date), or make flight skippable after the first run of a session ("Skip flight" — the haul is seeded anyway; the anti-reroll seed design already protects you).
- **Tap-drill is a chore wearing a bonus costume.** Hold-to-drill or auto-drill at a lower cap would respect the player's thumb; as-is, optimal play is 40 seconds of tapping a button for up to +25%, with diminishing returns the UI only reveals after the fact. On the "cosy, no fail state" pillar, mandatory-feeling tapping is off-brand. Offer: tap = full +25% cap; hold = same; idle = +10% floor. Cosy games don't punish stillness.
- **Feedback loops: the game celebrates the wrong things loudly and the right things quietly.** Lighting a tech pane, levelling a skill, a rich vein — these get toasts. But the *causal* feedback is missing: when a haul is bigger, the report never says *why* in plain words ("Your rigs' survey bonus added +₡40"). Players can't learn a system they can't see working. Every bonus that fires should leave a named fingerprint on the report's summary line.
- **Reward clarity: one great number, then a spreadsheet.** Covered in §4 (haul report). The fix is hierarchy, not less data.
- **Dead time between sessions is handled; dead time *within* the loop is not.** Offline earnings with a collect screen: good. The 8h cap is communicated. In-session: after Collect on a haul report, the game offers no suggestion unless it's the first-rig moment. **Add an always-on "Next goal" line** under the credits total — the coach system, extended past tutorial step 5 and made permanent: "Next: charter Nickel Shoals (₡600) — ₡140 to go" / "Next: Mining Lv 5 perk choice ready." One line, always current, always answering "what now?" This single change does more for retention than any system in §5.
- **Decision quality: events are good; purchases are not decisions.** Event choices show odds and stakes — real decisions. Purchases are almost all "buy the thing when the number turns gold" — no trade-offs (credits are single-purpose per shop, costs are linear-ish, nothing competes). The few real trade-offs (perk forks, tech forks, claim order) are exactly the ones the UI explains worst. Invert the effort.
- **Mobile one-hand use: mostly right, with exceptions.** Primary CTA sits above the bottom nav in thumb reach; event choices are bottom-anchored and ≥56px; sheets are bottom sheets. Failures: power-up buttons at 56px wide with 10px labels; claim chips wrapping into a multi-row block that pushes the CTA down on narrow screens; the Settings button competing with two currency chips in the header. And the game is portrait-locked at max-width 520px by design — fine — but then every element must earn its vertical space, and the flight-phase dead air spends the scarcest resource (attention in the top half) on nothing.
- **No return hook beyond the offline cap.** No daily beat, no "Greg visits at…" tease, nothing that says *come back at a specific time for a specific thing*. The offline report is a good welcome-back; there is no equivalent reason-to-return. The tea/noodles vignettes and Deb/Greg encounters are charm assets the schedule never uses as appointments.

---

## 7. PRIORITISED ACTION LIST

Each item is patch-sized (≤3 changes). Order is the order I would demand them. Nothing here is new content; it is presentation, gating, and copy. That is the point.

### P0 — before any new player touches this

1. **Ship the instructions.** (a) Add the "?" Help button to the HUD opening a Help sheet with Cards A/B/C (§3.3) verbatim. (b) Replace intro Beat 0 with Card A's contract screen; move the lore vignette behind "Meet the crew." (c) Add "How to play" as the first entry in Settings.
2. **Make currencies legible.** (a) Word labels on the ◆/✦ HUD chips; tap a chip → one-line explainer (kill the `title=` tooltips). (b) First-earn toasts for ◆ and ✦ per §3.2. (c) Dim-and-name unearned currencies instead of showing naked zeros.
3. **Hide the endgame.** (a) Prestige tab → locked teaser with progress until 10% of ₡1M run earnings. (b) Callings section hidden until a Calling is eligible; skill actives hidden until Lv 8; consumables and locked power-ups removed from all lists until first owned/unlocked. (c) Launch nav tab removed (home already launches); nav becomes Launch-context-free: Rigs / Skills / Tech / Prestige / Help.

### P1 — before any promotion or sharing push

4. **The permanent Next Goal line.** Extend `coachText()` beyond the tutorial into a derived next-goal (next claim + ₡ to go, perk pending, rig milestone, prestige %) displayed under the credits total at all times in idle phase.
5. **Haul report hierarchy.** Summary-first layout: credits, one plain-language why-line naming the biggest bonus, "Show breakdown" disclosure for ores/drill/event/Lumen/XP detail.
6. **Settings diet.** (a) Mute to the top; Music + one Effects slider; Cathedral % slider → Echo preset (Cosy/Chapel/Cathedral). (b) Vignette gallery → Help ("Meet the crew"). (c) Export/import → collapsed "Advanced" section; delete the footer debug line ("webgl2+bloom · sound on, Cathedral 70%") from the home screen.

### P2 — first content patch after P0/P1

7. **Tech sheet: one interface.** List becomes primary; rose window demoted to a progress header that fills as panes light. Fork choices get an explicit "permanent — the other pane locks until respec" warning at decision time; "Reglaze window" renamed "Reset the window (refund all Lumen)."
8. **Flight-phase fix.** First-run teaching captions (§3.1 Beat 2); "Skip flight" after the session's first run; hold-to-drill with an idle floor (+10%) so stillness isn't punished.
9. **Claim pacing + invisible systems.** Titanium Reach cost cliff addressed (price cut or an explicit mid-goal — e.g. a ₡20k "Reach Survey" milestone with its own reward); Inspiration and Survey bonus each get exactly one plain-language line on the screen where they pay out, or they are cut.

---

**Closing note to the team.** The engineering is ahead of the product. You fixed a 5 Hz rebuild cascade and a live reverb-buffer swap before you wrote a help screen. The game underneath — the loop, the writing, the events, the offline model — is genuinely good, and the founder's playtest proves it. What stands between this and a game a stranger can love is not more systems. It is one help sheet, three labelled currencies, and the discipline to hide your best work until the player is ready for it. Do the P0s. Then we'll talk about growth.

— PM
