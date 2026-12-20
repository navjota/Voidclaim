# Voidclaim Tycoon — Art Book & Light Lore
### Gothic, cute, charming, a little futuristic. A cathedral you can cuddle, mining the void.

**Status:** Art bible v1, 20 Dec 2026. Single art vision; this document supersedes the *look*
in `spec/C-ui-graphics.md` where they conflict (see §9 Conflicts). It does **not** change any
frozen constant in `ARCHITECTURE.md`, economy, progression, or engine scope: the game remains
polished procedural 2D canvas (VoidEngine), phone-first portrait, cosy, no fail state.
Concept plates are mood/target reference — the builder translates them into simple procedural
shapes, gradients and glow, not literal detail. **Readable at phone size beats detailed.**

**Concept plates** (in `assets/`):
1. `assets/art-01-cover-key-art.webp` — Cover: cathedral mining rig on an asteroid, stained-glass
   nebula, rose-window radar, neon-rune drill spire, chibi crew, sleepy planet.
2. `assets/art-02-cast-sheet.webp` — Cast: Founder, Miner, Pilot, Engineer (+ acolyte bot), Deb,
   each in a stained-glass arch niche in their colour signature.
3. `assets/art-03-greg-and-deb-ship.webp` — Greg the space whale with chapel harness; Deb's plum
   rose-window rival ship.
4. `assets/art-04-sector-triptych.webp` — Ice Belt / Crystal Drift / Derelict Graveyard, same ship,
   palette-only change. This is the prestige-sector proof.

---

## 1. Visual pillars

Each pillar is one line. If a screen, sprite or panel can't point to at least two pillars, redo it.

**P1 — Cathedrals that mine.** *Every machine is a little chapel: pointed arches, rose windows,
flying buttresses and spires, shrunk to toy size.*
In game: rigs are mini-chapels anchored to asteroids (arch window = status light, spire = drill
mast, buttresses = landing legs); ship canopy is a rose window; panels/buttons are arch-shaped;
claim icons are arch niches. Gothic is the *architecture*, never the mood.

**P2 — Cute proportions, soft geometry.** *Chibi everything: big heads, round hulls, stubby
spires, no sharp menace.*
In game: characters ~2 heads tall; ships/rigs/asteroids are plump ovals with one tall accent
(spire/antenna); corners are rounded except the arch point; even Deb's ship and derelicts look
huggable. Silhouette rule: readable as a black blob at 48px.

**P3 — Candle-glow vs cold void.** *Warm amber light lives inside; the universe outside is deep
violet-blue and quiet.*
In game: every player-owned thing emits warm `#FFB347–#FFD98A` window/beacon glow; backgrounds
stay cold and dark so warmth = "mine / safe / alive". Event cards glow warm; locked/danger
states go cold grey-violet, never red-alert horror. This contrast is the whole lighting model.

**P4 — Stained glass is the sky.** *Nebulae are leaded-glass panes; holograms are tracery.*
In game: backdrop nebula = large soft colour panes separated by faint dark tracery curves
(procedural: 5–8 radial gradients + 3–5 thin bezier "leading" strokes, low alpha); HUD holograms,
skill rings, radar and XP bars use rose-window geometry (circle + petals) in neon cyan/violet.
Futuristic = hologram tracery, not chrome sci-fi panels.

**P5 — Lace, brass and bone.** *Blackened brass filigree and bone-white ceramic dress every hull;
velvet-dark paint underneath.*
In game: hulls = velvet plum/indigo or bone-white ceramic with brass trim lines, tiny filigree
curls at joints (2–3 bezier curls max per sprite at phone size), lace collar/scarf motifs on
characters. Ornament is *trim*, never texture noise. If filigree can't be seen at 100% phone
zoom, cut it.

**P6 — Cosy humour, zero grimdark.** *The void is sleepy, kind and slightly silly — Greg snores,
the planet naps, failure is slapstick.*
In game: sleepy faces on planet/whale, tea with Deb, sandwich lunchboxes, acolyte rigs that
"pray" (bob) while mining. No skulls, blood, spikes-as-threat, desaturated horror, or
"dark souls" grading. Gothic = pretty and old and loved, like a village church at Christmas.

**Anti-pillars (never):** grimdark/horror; hard sci-fi chrome/greebles; realistic proportions;
neon cyberpunk saturation everywhere (neon is an accent: runes, holograms, Voidcrystal only);
photoreal PBR in the 2D build (PBR values in §6 are a material *language* for shading choices).

---

## 2. Palette system

Rule of 70/20/10: ~70% cold void/panel darks, ~20% bone/brass/warm glow, ~10% sector/ore accent.
Warm amber appears in **every** sector — it is the player's colour and never recolours.

### 2.1 Base UI palette (all sectors)
| Token | Hex | Use |
|---|---|---|
| `void-900` | `#0D0A1F` | Deepest background / scrim |
| `void-800` | `#171233` | Panel fill (bottom sheets) |
| `void-700` | `#221A47` | Card fill, raised surfaces |
| `void-600` | `#32265E` | Borders' shadow side, disabled fill |
| `bone-100` | `#FFF6E8` | Primary text on dark (warm white, not blue-white) |
| `bone-300` | `#E8DCC4` | Secondary text / ceramic hull light |
| `bone-500` | `#B8A888` | Muted text (large/bold only), ceramic shade |
| `brass-300` | `#E8C47C` | Brass highlight, filigree, trim |
| `brass-500` | `#B98A44` | Brass mid, panel tracery borders |
| `brass-700` | `#7A5A2E` | Brass shadow, divider lines |
| `candle-300` | `#FFD98A` | Candle glow core, CTA highlight |
| `candle-500` | `#FFB347` | Candle glow, primary CTA fill, beacons |
| `candle-700` | `#E07B2A` | CTA pressed / glow edge |
| `holo-cyan` | `#6FE7E0` | Hologram tracery, Piloting, links/info |
| `holo-violet` | `#B18CFF` | Hologram secondary, Prestige/shards |
| `rose` | `#FF8FB3` | Charm accent: hearts, Greg blush, Deb trim (sparing) |
| `good` | `#8FE3A8` | Success text/icons (never colour-alone) |
| `warn` | `#FFCF6B` | Caution (amber family — no alarm red in normal play) |

Contrast: body text `bone-100` on `void-800` ≈ 13:1; `bone-300` on `void-800` ≈ 9:1; CTA label
`#2A1A08` (dark umber) on `candle-500` ≈ 7:1. Accent colours only for ≥18px bold numbers/icons.

### 2.2 Sector palettes (prestige cycle + Home Belt start)
Sector changes sky, nebula panes, rock and accent only. UI tokens, candle-glow, brass and ore
colours never change — the player always recognises home. Lerp palettes over 1.2s on prestige
(per spec C). Lighting mood in one line each.

| Sector | Sky top→bottom | Nebula panes | Rock base / rim | Accent | Lighting mood |
|---|---|---|---|---|---|
| **Home Belt** (start) | `#120E2A → #241640` | indigo `#3B2A7A`, rust-rose `#8A4A5E` | `#6B5A4E` / `#A88A70` | candle `#FFB347` | Village-church dusk; first candle lit. |
| **Ice Belt** (prestige 1) | `#071423 → #12344D` | cyan `#2E7FA8`, ice `#BFEFFF`, aurora mint `#7FE8C8` | `#7D95A8` / `#D8F2FF` | ice `#BFEFFF` | Frosted chapel windows; breath-fog blue, amber windows pop hardest here. |
| **Crystal Drift** (prestige 2) | `#140B2E → #2A1450` | violet `#6A3DF0`, emerald `#2FA87A`, magenta `#C44FD8` | `#4A3A66` / `#9A7FD8` | emerald `#7DFFB0` | Jewel-box glow; crystals are secondary light sources, keep UI calm. |
| **Derelict Graveyard** (prestige 3) | `#171208 → #2E2113` | amber-grey `#8A6A3A`, dove `#6E6250`, faint rose `#A87A6A` | `#6E6250` / `#C4A87A` | amber `#FFB347` | Golden-hour nostalgia; sleepy old hulls, lanterns, no ghosts. |
| **Deep loops** (prestige 4+) | Same three, sky −10% lightness, nebula saturation +10% | — | — | — | "Deep" prefix; same places, deeper night, candles unchanged. |

Claim flavour within a sector (Dust Belt → Voidcrystal Rift) shifts rock tint/ore glints toward
the claim's ore colour, not the whole sky — sector owns the sky, claim owns the rock.

### 2.3 Ore rarity colours (fixed forever, shape + label always accompany colour)
| Ore | Hex | Shape language | Glow |
|---|---|---|---|
| Iron | `#E08A4C` rust | chunky nugget, matte | none (honest rock) |
| Nickel | `#5FD4C4` teal-silver | smooth oval pebble | faint sheen dot |
| Titanium | `#8FC7FF` ice-blue | long shard / spire crystal | soft edge glow |
| Platinum | `#E6DDFF` white-violet | faceted rose-cut gem | gentle halo |
| Voidcrystal | `#FF4FD8` magenta | pointed-arch crystal, inner tracery | pulsing neon halo (only neon ore) |
| Charter Shard (prestige) | `#B18CFF` holo-violet + brass edge | tiny rose-window disc | tracery ring |

Rarity reads by *light*, not just hue: common = matte, rare = glowing. A colour-blind player can
sort ores by shape + glow + label (spec C accessibility rule kept).


---

## 3. Typography, icons, UI shape language

**Type.** Display/headings: a soft serif with slight gothic flavour — system-available stack
only (no webfont dependency in v1): `"Iowan Old Style", "Palatino Linotype", Palatino, Georgia,
serif` for titles, sector names, event headlines, big numbers' labels. Body/UI/numbers: system
sans (`-apple-system, "Segoe UI", Roboto, sans-serif`), tabular-nums for credits. The serif is
the "cathedral", the sans is the "futuristic instrument" — never set body copy or buttons in
blackletter; a blackletter *initial cap* is allowed on the prestige/sector title only, if legible
at 28px, else skip it. Minimum sizes: body 14px, captions 12px muted, CTA 17px semibold,
credits 22–28px. Sentence case everywhere; no ALL-CAPS shouting except tiny eyebrow labels
(11px, letterspaced, brass).

**Shape language — the arch is the UI.**
- Panels/sheets: bottom sheets with a **pointed-arch top edge** (two quadratic curves meeting in
  a soft point at centre, radius ≈ sheet width/2, point height ~18px) instead of plain rounded
  corners; drag handle = tiny brass rose-window disc.
- Buttons/CTA: "arch-top pill" — flat/rounded bottom, gently pointed arch top. Primary CTA =
  candle fill + brass tracery border (1.5px `brass-500`, inner 1px `candle-300` line offset 3px);
  secondary = `void-700` fill + brass border; disabled = `void-600`, bone-500 text, no glow.
- Cards (rigs, claims, events): arch-niche cards — arched top, 1px brass border, a small
  rose-window medallion top-centre holding the icon. Locked cards: cold grey-violet fill, arch
  outline only, gate text visible (per spec B).
- Progress/XP: rose-window rings and arch-topped bars; fill = skill colour (§4), track `void-600`,
  a candle dot at the fill head. Prestige progress = shard tracery ring filling petal by petal.
- Dividers: brass hairline with a centre diamond/rose dot. Scrollbars hidden; sheets scroll.

**Icons.** Single style: chunky rounded silhouettes, 2px-equivalent stroke, bone/brass fill with
one accent, drawn as inline SVG (not emoji — replaces spec C's emoji action bar). Set: Launch =
arched rocket/chapel-ship; Rigs = mini chapel-rig; Skills = rose window; Prestige = shard disc;
ore icons per §2.3 shapes; skill icons: Mining = spire-drill, Piloting = scarf + star, Engineering
= gear-rose, Negotiation = teacup + speech arch. Icons must pass the 24px squint test; detail
lives in colour blocks, not linework.

**Glow rules.** Glow means *warm/alive/rare*. Allowed: CTA soft candle halo, beacons, windows,
Voidcrystal, level-up ring, event-card edge. Forbidden: glow on body text, glow on every card,
cyan glow as default UI (holo-cyan is for holograms/info only). Canvas glow budget stays as
spec C: ≤6 `shadowBlur` draws/frame, rest pre-baked gradients.

**Touch & layout (unchanged from spec C, restated as art constraints).** Portrait, canvas top
~55%, action bar bottom; targets ≥48px (CTA 56px, tabs ≥64×56px, choices ≥56px, close 48px),
≥8px spacing, safe-area padding, max-width 520px column on larger screens with stained-glass
nebula filling the sides. One-thumb: primary action always bottom-centre reachable. Reduced
motion + battery saver per spec C; art must still read with particles off (silhouette + palette
carry it).

---

## 4. Character designs

**Proportions (all humanoids):** chibi ~2 heads tall, head ≈ 45% of height, stubby limbs, big
eyes with one candle-warm highlight, rosy cheek dots. **Expressions:** warm default (soft smile);
event reactions limited to 4 reusable faces — delighted, determined, dizzy/slapstick, sleepy —
never angry/scared-horror. **Costume grammar:** frock-coat spacesuits (long coat tails = gothic,
sealed suit + helmet ring = futuristic), lace collar or scarf, brass key/gear charms, one
arch-shaped chest window or medallion in the character's colour. Each character owns ONE colour
signature + ONE silhouette prop; at phone size you identify them by colour+prop alone.
Plate 2 is the reference; simplify filigree to 2–3 curls in-game (event-card busts, ~96–128px).

| Character | Silhouette & prop | Colour signature | Costume motifs | Personality in one line |
|---|---|---|---|---|
| **The Founder** (player) | Upright, coat tails, holding charter scroll | Bone-cream `#FFF6E8` + brass, amber chest-window | Frock-coat suit, key charm, scroll with wax seal = shard disc | One-person charter, big dreams, guild stamp. Customisation (later): coat colour + scarf, never body type gating. |
| **Miner** (Mining) | Stocky/wide, oversized spire-drill taller than them | Rust-orange `#E07B2A` | Helmet with candle-lamp, soot-smudge cheeks, gear earring | Cheerful, loud, names every rock. |
| **Pilot** (Piloting) | Slim/tallest, long scarf flowing | Teal `#2FA8A0` + holo-cyan | Goggles up, rose-window star-chart hologram, scarf = comet tail | Calm, dry, naps through solar flares (event 6). |
| **Engineer** (Engineering) | Round, tool belt, acolyte bot on shoulder | Sage green `#8FBF7A` | Apron over suit, round glasses, bot with candle beacon | Chief Grease Wizard; talks to rigs like parishioners. |
| **Negotiator** (Negotiation)* | Elegant, teacup + ledger | Rose `#FF8FB3` + plum | Lace cuffs, ledger with brass corners, heart-shaped medallion | Guild favourite; every sale is a tea party. |

\* Spec B has 4 skills but no named negotiator crew; the Founder covers Negotiation in v1 UI
(scroll = contract). The Negotiator design is reserved for event/buyer art and future crew —
do not add a 5th skill or crew system for art's sake. Skill UI colours: Mining rust, Piloting
holo-cyan, Engineering sage, Negotiation rose — used consistently in bars, icons, toasts.

**Deb, the rival prospector.** Plum-and-black velvet suit, lace collar, huge plum hair bun with
brass star pin, holo monocle (rose-window lens, violet), teacup always in hand, arms crossed,
confident smirk — competitive, kind, never villainous. Colour signature: plum `#6A2A6E` + violet
`#B18CFF` + rose trim. Her ship (plate 3): round plum hull, single magenta rose-window cockpit,
lace filigree, brass spire antenna, hanging lantern. Deb appears in event 3 (trade maps / race /
share tea); her expressions: smirk (default), impressed (you win), delighted (tea). She is the
only character allowed a slightly sharper silhouette (bun + coat point) — still chibi-round.

**Greg, the space whale.** Enormous round indigo whale, tiny fins, closed happy eyes, gentle
smile, rose blush; stained-glass constellation patterns glowing teal/rose along his flank
(tracery lines + colour panes in his skin). Wears a **chapel harness**: miniature pointed-arch
chapel on his back (amber windows, brass bell, lace straps, hanging lanterns) — nobody knows who
built it; Greg doesn't mind. In-game (event 2, Ice Belt weight ×2): Greg drifts across the canvas
at parallax depth, snore bubbles = tiny rose windows; singing to him = musical-note tracery.
Greg is never rideable-as-vehicle, never harmed, never explained. Name confirmed: Greg
(spec B said "possibly Greg" — art book canonises Greg; see §9).

**Event characters (busts only, same grammar):**
- **Guild Clerk** (events 7/11, prestige, offline report): elderly, huge brass stamp, spectacles
  like two rose windows, dove-grey + brass; stamps everything, including Greg once. Voice of
  bureaucracy-as-kindness: "Stamped. Approved. Mind the whale."
- **BEEP-3, customs drone** (event 14): round bone-white ceramic orb, single arch eye-window
  glowing candle-amber, tiny brass wings, lace-trimmed declaration scroll; pleased = eye becomes
  a heart-ish arch. Cute, not surveillance-menacing.
- **The Hermit of the Door Asteroid** (event 8): only ever seen as eyes + teacup through a
  pointed-arch door in a rock; knitted scarf, wind-chime alarm. Never fully revealed.
- **Old Guild Beacon / Platinum Choir** (events 7/10): not characters — a brass beacon-chapel and
  resonating crystal organ-pipes; art treats them as "sleeping architecture", warm light = awake.

---

## 5. Ships, rigs, asteroids, ores, backgrounds

**Ship line ("Pebble" family, spec B names kept).** Round bone-white ceramic hull (plump egg),
rose-window canopy glowing candle-amber, one brass spire antenna, stubby flying-buttress fins,
lace filigree along the hull seam, engine = candle-flame teardrop (white→amber→transparent,
additive) with holo-cyan tracery ring. Tiers add: Pebble → Pebble II (Bigger) (longer hull, twin
buttress fins) → Certified Rock Enjoyer (gold trim, second rose window, tiny chapel bell).
Golden trim also = 400-shard "Charter Legend" reward (spec B) — same trim, don't invent another.
Deb's ship is the plum mirror of the Pebble (same round grammar, plum/rose/violet).

**Rigs = acolyte chapels.** Mk1 "Pebble Pup": tripod buttress legs, arch window (amber = working),
spire drill mast, blinking candle beacon. Mk2 "Rock Hound": twin arch windows, twin drill arms
like organ pipes. Mk3 "The Intern (Does Everything)": ring of arches + dome rose window, hopper
like a collection plate that fills with ore glints. Idle rigs bob gently ("praying" — §7 lore);
max 6 drawn + `+N` pips (spec C). Rig window glow pulses slowly (1Hz beacon, no flashing >3/s).

**Asteroids.** Seeded rounded polygons (spec C: 9–13 vertices, smoothed), but *plump*: radius
jitter tightened to 0.82–1.12 so rocks look like loaves, not shards (except Titanium Reach /
Crystal Drift, where spire-crystals grow from the loaf). Craters = soft dimples with warm rim
light top-left; ore veins = glowing dots/short strokes in ore colour; hero asteroid may carry a
tiny arch door or lantern as a charm detail at claim ≥3. Rim light always candle-warm from the
ship side, cool sector rim opposite — two-tone rim is the house shading.

**Ores in scene.** Glints use §2.3 shapes; drill beam = white core + ore-coloured glow + tracery
ring at impact; haul return = confetti-ore (ore shapes, not paper) + candle sparkles. Speed-tap
thickens beam + brightens runes on the drill spire (neon violet runes = futuristic accent).

**Backgrounds.** Three star layers + stained-glass nebula panes + sleepy planet (round, closed-eye
face optional at Home Belt, plain gradient + terminator in Deep loops) + distant chapel-rig
silhouettes with amber windows (other charters, far away — the universe is inhabited and kind).
Vignette deep-violet. Day-cycle hue shift ±6°/90s (spec C) reads as "light through glass moving".


---

## 6. Material language (PBR guidance, translated to 2D)

The build is 2D canvas, not a PBR renderer. These values are the *shading recipe*: metalness →
how much the highlight takes the material's colour vs white; roughness → highlight size/softness;
emissive → glow colour/strength. Builder implements via gradient stops, rim arcs, additive glow
sprites. If a future 3D/art pass happens, these numbers are the starting PBR values verbatim.

| Material | Base colour | Metalness | Roughness | Emissive | 2D translation |
|---|---|---|---|---|---|
| Blackened brass | `#8A6A34` | 0.9 | 0.35 | — | Warm gradient, sharp small highlight, dark edges; filigree lines `brass-300` |
| Bone-white ceramic | `#F2E6D0` | 0.0 | 0.45 | — | Soft diffuse, warm shadow side `bone-500`, no specular dot |
| Velvet-dark hull paint (plum/indigo) | `#2E1A47` / `#6A2A6E` | 0.1 | 0.85 | — | Near-matte, colour shows only at rim; lace trim carries detail |
| Stained glass (windows/nebula) | sector pane colours | 0.0 | 0.15 | pane colour ×0.6 | Saturated panes + dark leading lines + additive halo |
| Candle glass / beacon | `#FFB347` | 0.0 | 0.2 | `#FFB347` ×1.0 | Bright core `candle-300`, radial halo, slow pulse |
| Hologram tracery | `#6FE7E0` / `#B18CFF` | 0.0 | 0.0 | colour ×0.8, additive | Thin lines, alpha 0.5–0.9, no fill or 10% fill |
| Asteroid rock | sector rock base | 0.0 | 0.95 | — | Flat fill + dimple shading + two-tone rim (§5) |
| Ice (Ice Belt) | `#BFEFFF` | 0.0 | 0.25 | `#6FE7E0` ×0.15 | Pale translucent look: light fill, cyan rim, white sparkle dots |
| Crystal (Drift/ores) | ore/sector colour | 0.0 | 0.1 | colour ×0.5 (Voidcrystal ×1.0) | Facet triangles, bright edge lines, halo for rare only |
| Greg's skin | `#2A3A7A` indigo | 0.0 | 0.6 | constellation panes ×0.4 | Smooth gradient belly-light, tracery pattern alpha 0.35 |

Rules: only brass is truly metallic; only Voidcrystal/candles/holograms emit strongly; everything
player-owned has a warm emissive somewhere; nothing is pure black (`void-900` is the floor) or
pure white (`bone-100` is the ceiling).

---

## 7. Light lore (charming, brief, mechanics-justifying)

**Why cathedral mining rigs?** A few centuries ago the first prospectors found the belts too
big, too dark and too lonely for plain machines, so the Guild of Small Charters wrote the
**Voidclaim Charter**: anyone may claim a rock, provided they keep a light on it. Prospectors —
homesick, theatrical people — built their rigs like the chapels they'd left behind: arch windows
so the light looked like home, spires so they could find their claim in the dark, rose windows
because the radar looked better that way and nobody stopped them. It stuck. Now every charter
rig is a little chapel, every ship carries a bell, and the Guild stamp is legally required to be
"a bit fancy". The futuristic bits (hologram tracery, neon runes, acolyte bots) arrived later
and were immediately decorated with lace. Nobody remembers why. Greg approves.

**The Charter & prestige.** A charter covers one sector. When your lifetime haul passes a
million credits, the Guild offers you a **new charter in a new sector** — Ice Belt, then Crystal
Drift, then Derelict Graveyard, then deeper still. You leave rigs and credits behind (they're
donated to the next prospector; the lanterns stay lit), but your **skills and Charter Shards**
travel with you: shards are rose-window discs cut from your old rig's window, and each one makes
every future haul a little richer (+3%), because experience, like stained glass, colours the
light. Prestige is never forced and never a punishment — it's moving house, with a ceremony and
tea. Deb always attends. She brings her own cup.

**Skills grow by doing** because the Charter says so, in calligraphy: *"No one may be taught the
void; the void teaches, and the Guild merely stamps."* Mining, Piloting, Engineering and
Negotiation level up from expeditions, events, rig-tending and selling — fail an event and you
still learn (half XP), because the Guild counts a good story as training.

**Expeditions & events.** You fly out yourself because rich veins, Voidcrystal and interesting
trouble only show up for a person, not a machine (5–10× idle rate; the void rewards company).
Events are the belt being sociable: Deb racing you, a hermit behind a door, a customs drone who
loves forms, crystals that hum in choir. Losses are capped and safe options always exist because
the Charter's second clause is *"no charter shall be ruined by a sandwich"* (see: lunchboxes).

**Idle rigs & offline earnings.** Rigs are **acolyte chapels**: tireless little machines that bob
and drill and keep their candle lit while you're away, tended by the Engineer's bots. They mine
common ore only — Voidcrystal refuses to be mined by anyone who isn't there to say hello. When
you return, the Guild Clerk's report ("While you were away…") is a gift, not a guilt trip:
earnings cap at 8 hours because even acolytes observe a rest day, and the Charter insists you
sleep too.

**Sectors.** The **Home Belt** is everyone's first parish: rust-red dust, friendly rocks. The
**Ice Belt** is a frosted chapel — aurora glass, sleepy whales (Greg summers there), nickel-rich.
The **Crystal Drift** is a jewel box where crystals grow like organ pipes and occasionally bloom;
titanium sings there. The **Derelict Graveyard** is not spooky: it's where old freighters retire,
hulls like sleepy whales, lanterns still lit by the Guild so nobody feels forgotten; platinum
settles in their shadows. Deeper loops are the same beloved places at a later hour.

**Greg.** A space whale of unknown age and excellent temperament. The chapel harness appeared
one morning; the Guild stamped it retroactively. Sing to him and he may nudge a rich rock your
way; ride his wake if you're brave; mostly he snores, and the snoring is considered a navigational
aid. **Deb.** Rival, neighbour, tea enthusiast. She races you because racing is how prospectors
say hello. Trade maps, share tea, lose gracefully — she waves either way. **Ore mythology:**
iron is honest, nickel is shiny-ish, titanium is fancy scaffolding, platinum is rent money, and
Voidcrystal is a splinter of the first rose window, which is why it whispers in spreadsheet and
must not be licked.

---

## 8. Do / Don't cohesion checklist + art QA gate

**Do**
- [ ] Arch shapes for panels, buttons, cards, doors, crystals, chest windows (P1 everywhere).
- [ ] Warm candle glow on everything player-owned; cold violet void behind it (P3).
- [ ] Chibi/round silhouettes; one tall accent per sprite (spire, bun, scarf, drill).
- [ ] Brass + bone + velvet-dark as the material trio; filigree as trim (≤3 curls/sprite).
- [ ] Sector = sky/rock/accent swap only; UI, ore, candle colours frozen across prestige.
- [ ] Ore rarity by shape + glow + label, never colour alone.
- [ ] Serif display + sans body; sentence case; honest numbers (% and ₡ before committing).
- [ ] Sleepy/kind details: blush, snore bubbles, tea, lanterns, "welcome back" warmth.

**Don't**
- [ ] No grimdark: no skulls, blood, horror grading, menacing spikes, alarm-red UI.
- [ ] No chrome hard-sci-fi, greeble noise, realistic proportions, or photoreal textures.
- [ ] No neon except runes/holograms/Voidcrystal; no glow on body text or every card.
- [ ] No emoji as UI icons (SVG set, §3); no blackletter body text; no ALL-CAPS shouting.
- [ ] No new colours outside §2 without art-book amendment; no pure black/white.
- [ ] No detail that vanishes at phone size — if it needs zoom, it doesn't ship.
- [ ] No ads/FOMO/premium-currency art, ever (spec B tone rule).

**Art QA gate (builder runs before calling a screen done; coordinator spot-checks screenshots)**
1. **Phone screenshot test:** at 390×844 (and 360×740), main scene + each panel: primary CTA,
   credits, and state (idle/expedition/event) identifiable in 3 seconds by a fresh viewer.
2. **Silhouette test:** ship, rig, Deb's ship, Greg, each ore — black-fill versions recognisable
   at 48px (ores at 24px). Fail = simplify shape, not add detail.
3. **Palette compliance:** sample screenshot colours; ≥90% of pixels within §2 tokens/sector
   palette (anti-aliasing excepted); candle-amber present; no pure black/white; no alarm red.
4. **Contrast:** body text ≥4.5:1, large/CTA ≥3:1 (targets in §2.1); locked states still legible.
5. **Sector swap test:** same screenshot in all 3 prestige sectors — layout identical, mood
   distinct, UI/ore/candle unchanged (plate 4 is the reference).
6. **Reduced-motion/battery test:** particles off, 30fps — scene still reads via silhouette +
   palette; no flashing >3/s anywhere.
7. **Pillar test:** each screen names ≥2 pillars it expresses; event cards name character +
   colour signature correctly (Deb plum, Greg indigo, BEEP-3 bone/amber).
8. **Performance:** spec C budgets hold (≤140 draw calls, ≤6 shadowBlur, 60fps target) with the
   arch/tracery art included — pre-render arch panels/asteroids/rigs to offscreen where static.

---

## 9. Conflicts with existing spec (art supersedes look; mechanics untouched)

1. **Spec C sector palettes** (Dust/Nickel/Titanium/Platinum/Rift skies; Crystal Drift emerald
   `#0d1a12→#1d3a24`): superseded by §2.2 — sector owns sky, claim owns rock tint; Crystal Drift
   becomes violet/emerald (plate 4), not green-dark. Ice Belt & Derelict Graveyard values kept
   close to spec C. Builder: use §2.2 hexes.
2. **Spec C ship** ("sleek wedge hull, cyan canopy, wing fins"): superseded by §5 round
   bone-ceramic Pebble with rose-window amber canopy + buttress fins. Cyan moves to holograms.
3. **Spec C rig** (tripod/mast/dome, generic): superseded by §5 acolyte-chapel rigs (arch window,
   spire mast, buttress legs). Mk1/2/3 progression shape kept.
4. **Spec C action bar emoji** (🚀⛏✦◆) and plain bottom sheets: superseded by §3 SVG icons +
   arch-top sheets/buttons. Layout, sizes, states unchanged.
5. **Spec C asteroid jitter 0.72–1.15**: tightened to 0.82–1.12 for plump rocks (§5); seeded
   polygon + crater method unchanged.
6. **Spec B whale name** ("possibly Greg"): canonised as **Greg**. Spec B cast otherwise kept
   verbatim (Deb, guild clerk, BEEP-3, hermit via events); Negotiator crew design reserved,
   no new system (§4).
7. **No conflicts** with ARCHITECTURE.md constants, economy, XP, prestige maths, save schema,
   VoidEngine scope/perf budgets, or spec B events/gates. PBR values (§6) are shading guidance
   for 2D, not a renderer change.

*End of art book v1. Amendments: edit this file, note date + reason; builder never invents a
colour, character or material that isn't here.*
