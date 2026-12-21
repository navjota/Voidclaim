// The 21 expedition events (systems-brief §2; ids 15–21 added v17 Phase 2) + rose-window tech tree (§5).
// Every event has a safe option; losses capped at −10% of haul; success % shown.
import type { Fx, SkillId } from "./data";

export interface EventOutcome {
  haulPct: number; // e.g. +0.25 / -0.10 / 0
  xpSkill?: SkillId;
  xp?: number;
  durPct?: number; // remaining-time modifier
  creditsPct?: number; // bonus credits as % of haul
  note: string;
}
export interface EventChoice {
  label: string;
  skill?: SkillId;
  dc?: number;
  safe?: boolean;
  success: EventOutcome;
  fail: EventOutcome;
}
export interface GameEvent {
  id: number;
  name: string;
  speaker: string;
  speakerColor: string;
  claimMin: number;
  claimMax: number;
  flavour: string;
  caption: string;
  choices: EventChoice[];
  // FUN-REVIEW item 1: chained follow-ups only enter the pool once this
  // event id is in the player's seenEvents.
  requiresSeen?: number;
}

export const EVENTS: GameEvent[] = [
  { id: 1, name: "The Glinting Rock", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 1, claimMax: 5,
    flavour: "A rock glints at you. Politely. Like it knows something.",
    caption: "[a rock glints, politely]",
    choices: [
      { label: "Drill the glint", skill: "mining", dc: 2, success: { haulPct: 0.25, xpSkill: "mining", xp: 20, note: "Rich seam! The rock was showing off, fairly." }, fail: { haulPct: 0.05, xpSkill: "mining", xp: 10, note: "Just a shiny pebble. Still, +5%." } },
      { label: "Scan it first", skill: "engineering", dc: 2, success: { haulPct: 0.10, xpSkill: "engineering", xp: 30, note: "Scan says: mostly treasure, some gravel." }, fail: { haulPct: 0.05, xpSkill: "engineering", xp: 15, note: "Scanner beeps approvingly at nothing." } },
      { label: "Leave it be", safe: true, success: { haulPct: 0, xpSkill: "mining", xp: 15, note: "You nod to the rock. It respects that." }, fail: { haulPct: 0, note: "" } },
    ] },
  { id: 2, name: "Greg, Asleep", speaker: "Greg", speakerColor: "#8FC7FF", claimMin: 1, claimMax: 5,
    flavour: "Greg the space whale is asleep across your lane, snoring in B-flat. A chapel bell on his back chimes softly.",
    caption: "[Greg snores, contentedly]",
    choices: [
      { label: "Sing him a lullaby", skill: "negotiation", dc: 3, success: { haulPct: 0.30, xpSkill: "negotiation", xp: 25, note: "Greg hums along and nudges a rich asteroid your way." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 20, note: "Greg snores louder. Appreciative, probably." } },
      { label: "Ride his wake", skill: "piloting", dc: 5, success: { haulPct: 0.15, durPct: -0.20, xpSkill: "piloting", xp: 25, note: "Surfing a whale's dream-current. Faster and richer!" }, fail: { haulPct: -0.05, xpSkill: "piloting", xp: 12, note: "A gentle bump. Greg doesn't notice. −5%." } },
      { label: "Steer wide, quietly", safe: true, success: { haulPct: 0.05, xpSkill: "piloting", xp: 12, note: "You tiptoe past in space. +5% for manners." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 3, name: "Deb, Unimpressed", speaker: "Deb", speakerColor: "#FF8FB3", claimMin: 2, claimMax: 5,
    flavour: "Deb's plum ship slides alongside. \"Nice rigs,\" she says, in the tone of a woman with nicer rigs. Tea steam curls from her hatch.",
    caption: "[Deb arrives, unimpressed] [teacup clinks]",
    choices: [
      { label: "Trade claim maps", skill: "negotiation", dc: 6, success: { haulPct: 0.20, xpSkill: "negotiation", xp: 30, note: "Deb's map is annoyingly excellent. +20%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 20, note: "She trades you a map of her own garden." } },
      { label: "Race her to the vein", skill: "piloting", dc: 7, success: { haulPct: 0.35, xpSkill: "piloting", xp: 30, note: "You win by a candle-flame. Deb applauds, once." }, fail: { haulPct: -0.10, xpSkill: "piloting", xp: 15, note: "Deb wins, sipping tea. −10%, lesson learned." } },
      { label: "Accept the tea", safe: true, success: { haulPct: 0, xpSkill: "negotiation", xp: 40, note: "Excellent tea. Rivalry paused, skills sharpened." }, fail: { haulPct: 0, note: "" } },
    ] },
  { id: 4, name: "The Wobbly Drill Bit", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 2, claimMax: 5,
    flavour: "The drill bit wobbles like a loose tooth. BEEP-3 displays a concerned emoticon it invented itself.",
    caption: "[drill wobbles, musically]",
    choices: [
      { label: "Repair it mid-flight", skill: "engineering", dc: 6, success: { haulPct: 0.20, xpSkill: "engineering", xp: 30, note: "Fixed, tuned, and faintly glowing. +20%." }, fail: { haulPct: -0.05, xpSkill: "engineering", xp: 15, note: "Mostly fixed. −5% to the wobble tax." } },
      { label: "Push through the wobble", skill: "mining", dc: 7, success: { haulPct: 0.30, xpSkill: "mining", xp: 30, note: "The wobble finds cracks nobody else could. +30%!" }, fail: { haulPct: -0.10, xpSkill: "mining", xp: 15, note: "The bit retires early. −10%." } },
      { label: "Fit the spare bit", safe: true, success: { haulPct: 0.05, xpSkill: "engineering", xp: 15, note: "Spare fitted. Steady as she goes, +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 5, name: "Someone's Lunchbox", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 2, claimMax: 5,
    flavour: "A lunchbox floats by, labelled \"DEB — DO NOT\". It rattles. Sandwiches, or secrets?",
    caption: "[a lunchbox rattles, suspiciously]",
    choices: [
      { label: "Open it (50/50)", skill: "mining", dc: 8, success: { haulPct: 0, creditsPct: 0.25, xpSkill: "mining", xp: 15, note: "Inside: a Guild voucher worth 25% of your haul. And a sandwich." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 25, note: "Just a sandwich. A very good sandwich, honestly." } },
      { label: "Sell it back to Deb", skill: "negotiation", dc: 5, success: { haulPct: 0.15, xpSkill: "negotiation", xp: 25, note: "Deb pays ransom in ore maps. +15%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 20, note: "She pays in sandwich. Fair trade." } },
      { label: "Return it, no charge", safe: true, success: { haulPct: 0.05, xpSkill: "negotiation", xp: 20, note: "Deb is briefly, visibly touched. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 6, name: "Solar Flare, Friendly", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 3, claimMax: 5,
    flavour: "A solar flare rolls past like a warm tide. The stained glass in your canopy throws rainbows everywhere.",
    caption: "[a flare hums past, warmly]",
    choices: [
      { label: "Ride the flare", skill: "piloting", dc: 10, success: { haulPct: 0.40, xpSkill: "piloting", xp: 35, note: "Flare-surfing into a rich field. +40%!" }, fail: { haulPct: -0.10, xpSkill: "piloting", xp: 18, note: "Singed eyebrows, metaphorically. −10%." } },
      { label: "Raise the chapel shield", skill: "engineering", dc: 10, success: { haulPct: 0.20, xpSkill: "engineering", xp: 35, note: "Shield sings, ore glows brighter. +20%." }, fail: { haulPct: 0.05, xpSkill: "engineering", xp: 18, note: "Shield holds. +5% and a light tan." } },
      { label: "Nap through it", safe: true, success: { haulPct: 0, xpSkill: "piloting", xp: 45, note: "A sun-warmed nap. Pilots call this training." }, fail: { haulPct: 0, note: "" } },
    ] },
  { id: 7, name: "The Old Beacon", speaker: "Guild Clerk", speakerColor: "#E8C47C", claimMin: 3, claimMax: 5,
    flavour: "A Guild beacon from the first charter blinks in slow, formal Morse. It has been waiting to be useful for a century.",
    caption: "[an old beacon blinks, formally]",
    choices: [
      { label: "Decode the charter marks", skill: "engineering", dc: 11, success: { haulPct: 0.35, xpSkill: "engineering", xp: 40, note: "The beacon remembers a rich claim. +35%." }, fail: { haulPct: 0, xpSkill: "engineering", xp: 25, note: "It mostly says \"mind the Greg\". Noted." } },
      { label: "Answer in kind", skill: "negotiation", dc: 9, success: { haulPct: 0.25, xpSkill: "negotiation", xp: 40, note: "The Clerk stamps your chart APPROVED. +25%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 25, note: "Polite blinking, no stamp. Yet." } },
      { label: "Log it and move on", safe: true, success: { haulPct: 0.05, xpSkill: "engineering", xp: 20, note: "Logged. The beacon seems pleased. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 8, name: "The Door in the Rock", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 3, claimMax: 5,
    flavour: "There is a door in this asteroid. Brass knocker, welcome mat, faint smell of soup. Nobody admits to building it.",
    caption: "[soup smell, impossibly, in space]",
    choices: [
      { label: "Knock politely", skill: "negotiation", dc: 12, success: { haulPct: 0.30, xpSkill: "negotiation", xp: 40, note: "A hermit trades ore for gossip. +30%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 25, note: "No answer. The mat says \"back in 5 centuries\"." } },
      { label: "Pick the brass lock", skill: "engineering", dc: 13, success: { haulPct: 0.40, xpSkill: "engineering", xp: 40, note: "Inside: a pantry of platinum. +40%!" }, fail: { haulPct: -0.05, xpSkill: "engineering", xp: 20, note: "The lock picks you back. −5%." } },
      { label: "Leave a note", safe: true, success: { haulPct: 0.10, xpSkill: "negotiation", xp: 20, note: "Your note is answered with ore. +10%." }, fail: { haulPct: 0.10, note: "" } },
    ] },
  { id: 9, name: "Gravity Eddy", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 3, claimMax: 5,
    flavour: "Space swirls here like bathwater. Pebble's candle flame leans sideways, curious.",
    caption: "[gravity swirls, gently]",
    choices: [
      { label: "Slingshot the eddy", skill: "piloting", dc: 12, success: { haulPct: 0.35, durPct: -0.25, xpSkill: "piloting", xp: 40, note: "Wheee, but professionally. +35%, much faster." }, fail: { haulPct: -0.10, xpSkill: "piloting", xp: 20, note: "Dizzy. The ore is dizzy too. −10%." } },
      { label: "Anchor and drill the rim", skill: "mining", dc: 11, success: { haulPct: 0.25, xpSkill: "mining", xp: 40, note: "The rim is rich where gravity kneaded it. +25%." }, fail: { haulPct: 0.05, xpSkill: "mining", xp: 20, note: "Steady work. +5%." } },
      { label: "Drift through slowly", safe: true, success: { haulPct: 0.05, xpSkill: "piloting", xp: 20, note: "A calm drift, candles steady. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 10, name: "The Platinum Choir", speaker: "Platinum Choir", speakerColor: "#E6DDFF", claimMin: 4, claimMax: 5,
    flavour: "Platinum crystals resonate in four-part harmony. The whole asteroid is humming a hymn in D Dorian.",
    caption: "[crystals sing in four parts]",
    choices: [
      { label: "Harmonise with the drill", skill: "mining", dc: 16, success: { haulPct: 0.40, xpSkill: "mining", xp: 50, note: "Your drill finds the fifth part. +40%!" }, fail: { haulPct: -0.05, xpSkill: "mining", xp: 25, note: "Slightly flat. The choir forgives. −5%." } },
      { label: "Record it for the Guild", skill: "negotiation", dc: 14, success: { haulPct: 0.30, xpSkill: "negotiation", xp: 50, note: "The Guild pays royalties in ore. +30%." }, fail: { haulPct: 0.10, xpSkill: "negotiation", xp: 25, note: "A bootleg recording. +10%." } },
      { label: "Just listen", safe: true, success: { haulPct: 0.05, xpSkill: "mining", xp: 60, note: "You listen. The mountain teaches. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 11, name: "Derelict Freighter", speaker: "Guild Clerk", speakerColor: "#E8C47C", claimMin: 4, claimMax: 5,
    flavour: "An old Guild freighter drifts, lights on, nobody home, kettle still warm. Salvage rights are very clear about kettles.",
    caption: "[a kettle whistles, somewhere aboard]",
    choices: [
      { label: "Board and salvage", skill: "engineering", dc: 16, success: { haulPct: 0.40, xpSkill: "engineering", xp: 50, note: "Cargo hold full of forgotten platinum. +40%." }, fail: { haulPct: -0.05, xpSkill: "engineering", xp: 25, note: "Mostly kettle steam. −5%." } },
      { label: "Tow it home", skill: "piloting", dc: 17, success: { haulPct: 0.35, xpSkill: "piloting", xp: 50, note: "The Guild pays a hero's tow fee. +35%." }, fail: { haulPct: -0.10, xpSkill: "piloting", xp: 25, note: "It tows you, briefly. −10%." } },
      { label: "Mark it for salvage", safe: true, success: { haulPct: 0.15, xpSkill: "engineering", xp: 25, note: "Finder's fee, stamped and sealed. +15%." }, fail: { haulPct: 0.15, note: "" } },
    ] },
  { id: 12, name: "Void Whispers", speaker: "The Void", speakerColor: "#FF4FD8", claimMin: 5, claimMax: 5,
    flavour: "The Rift whispers coordinates in your own voice, slightly kinder. Voidcrystal pulses pink in time.",
    caption: "[the void whispers, kindly]",
    choices: [
      { label: "Listen all the way", skill: "mining", dc: 20, success: { haulPct: 0.50, xpSkill: "mining", xp: 60, note: "The whispers were a map. +50%!" }, fail: { haulPct: -0.10, xpSkill: "mining", xp: 30, note: "Mostly your grocery list. −10%." } },
      { label: "Whisper back a bargain", skill: "negotiation", dc: 20, success: { haulPct: 0.40, xpSkill: "negotiation", xp: 60, note: "The void accepts your terms. +40%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 35, note: "The void counters with silence." } },
      { label: "Hum over it", safe: true, success: { haulPct: 0.10, xpSkill: "mining", xp: 30, note: "Your humming wins. +10%." }, fail: { haulPct: 0.10, note: "" } },
    ] },
  { id: 13, name: "Crystal Bloom", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 5, claimMax: 5,
    flavour: "A voidcrystal flower is blooming in fast-forward, petals of pink glass unfolding toward your candlelight.",
    caption: "[crystal petals unfold, chiming]",
    choices: [
      { label: "Harvest at peak bloom", skill: "mining", dc: 22, success: { haulPct: 0.60, xpSkill: "mining", xp: 70, note: "Perfect timing. The bloom becomes treasure. +60%!" }, fail: { haulPct: -0.05, xpSkill: "mining", xp: 35, note: "A petal too early. −5%." } },
      { label: "Photograph it for Deb", skill: "negotiation", dc: 18, success: { haulPct: 0.30, xpSkill: "negotiation", xp: 60, note: "Deb pays for the print. Framed. +30%." }, fail: { haulPct: 0.10, xpSkill: "negotiation", xp: 30, note: "Blurry but heartfelt. +10%." } },
      { label: "Water it (somehow)", safe: true, success: { haulPct: 0.15, xpSkill: "engineering", xp: 35, note: "It blooms brighter for you. +15%." }, fail: { haulPct: 0.15, note: "" } },
    ] },
  { id: 14, name: "Guild Audit Drone", speaker: "Guild Clerk", speakerColor: "#E8C47C", claimMin: 1, claimMax: 5,
    flavour: "A Guild audit drone hovers, stamp raised, waiting to approve of you. It has never not approved of anyone. Standards.",
    caption: "[stamp: pending approval]",
    choices: [
      { label: "Charm the drone", skill: "negotiation", dc: 6, success: { haulPct: 0.20, xpSkill: "negotiation", xp: 25, note: "Stamped: EXEMPLARY. +20% guild bonus." }, fail: { haulPct: -0.05, xpSkill: "negotiation", xp: 15, note: "Stamped: ADEQUATE. −5% paperwork." } },
      { label: "Show off a barrel roll", skill: "piloting", dc: 6, success: { haulPct: 0.15, xpSkill: "piloting", xp: 25, note: "Stamped: SHOWY (positive). +15%." }, fail: { haulPct: 0, xpSkill: "piloting", xp: 15, note: "Stamped: DIZZY." } },
      { label: "Declare everything honestly", safe: true, success: { haulPct: 0.05, xpSkill: "negotiation", xp: 15, note: "Stamped: APPROVED. +5%, as always." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  // ---- v17 Phase 2 (FUN-REVIEW item 1): claim-1/2 pool expansion ----
  { id: 15, name: "Deb, Introduced", speaker: "Deb", speakerColor: "#FF8FB3", claimMin: 1, claimMax: 2,
    flavour: "A plum ship matches your speed exactly. \"Deb,\" says the pilot, like a business card. \"I mine the good rocks. You'll want to keep up.\"",
    caption: "[Deb arrives, formally unimpressed]",
    choices: [
      { label: "Ask what the good rocks are", skill: "negotiation", dc: 3, success: { haulPct: 0.20, xpSkill: "negotiation", xp: 25, note: "Deb points at three rocks and pretends she didn't. +20%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 18, note: "\"Figure it out, chapel.\" She says it warmly. Probably." } },
      { label: "Offer her your spare candle", skill: "engineering", dc: 2, success: { haulPct: 0.15, xpSkill: "engineering", xp: 25, note: "Deb trades a tuning tip for the candle. Fair, and glowing. +15%." }, fail: { haulPct: 0.05, xpSkill: "engineering", xp: 15, note: "She already has six. Still takes it, politely. +5%." } },
      { label: "Tip your canopy, keep mining", safe: true, success: { haulPct: 0.05, xpSkill: "negotiation", xp: 20, note: "A rival, acknowledged. The void approves of manners. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 16, name: "Greg Remembers", speaker: "Greg", speakerColor: "#8FC7FF", claimMin: 1, claimMax: 5, requiresSeen: 2,
    flavour: "Greg surfaces alongside, one eye open. He hums — off-key, deliberate — the lullaby you sang him. He remembers.",
    caption: "[Greg hums your lullaby, badly]",
    choices: [
      { label: "Hum the second verse back", skill: "negotiation", dc: 4, success: { haulPct: 0.30, xpSkill: "negotiation", xp: 30, note: "Greg rolls happily and the wake carries rich ore with it. +30%!" }, fail: { haulPct: 0.05, xpSkill: "negotiation", xp: 20, note: "You invent a second verse. Greg pretends it's canon. +5%." } },
      { label: "Drift in his slipstream", skill: "piloting", dc: 5, success: { haulPct: 0.15, durPct: -0.20, xpSkill: "piloting", xp: 25, note: "A whale's memory is a tailwind. Faster and richer!" }, fail: { haulPct: 0, xpSkill: "piloting", xp: 15, note: "Greg slows so you can keep up. Embarrassing. Kind." } },
      { label: "Wave a fin back, carry on", safe: true, success: { haulPct: 0.05, xpSkill: "piloting", xp: 15, note: "Friendship, low-maintenance model. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 17, name: "The Loose Candle", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 1, claimMax: 2,
    flavour: "A lit candle drifts past your canopy, upright, unbothered, still burning in vacuum. BEEP-3 files this under 'normal, apparently'.",
    caption: "[a candle burns, impossibly]",
    choices: [
      { label: "Scoop it up carefully", skill: "engineering", dc: 2, success: { haulPct: 0.15, xpSkill: "engineering", xp: 25, note: "Chapel-grade wax. The drill burns steadier near it. +15%." }, fail: { haulPct: 0.05, xpSkill: "engineering", xp: 12, note: "It dodges. Candles are quicker than they look. +5%." } },
      { label: "Follow where it's drifting", skill: "piloting", dc: 3, success: { haulPct: 0.20, xpSkill: "piloting", xp: 25, note: "It was drifting toward the good rocks. Of course it was. +20%." }, fail: { haulPct: 0, xpSkill: "piloting", xp: 15, note: "It drifts into Greg's lane. He can keep it." } },
      { label: "Let it pass, make a wish", safe: true, success: { haulPct: 0.05, xpSkill: "mining", xp: 15, note: "You wish for ore. The candle winks. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 18, name: "The Tiny Audit", speaker: "Guild Clerk", speakerColor: "#E8C47C", claimMin: 1, claimMax: 2,
    flavour: "A second, much smaller audit drone arrives. It is auditing the first drone. It carries a stamp the size of a thimble.",
    caption: "[stamp: miniature, pending]",
    choices: [
      { label: "Present your smallest paperwork", skill: "negotiation", dc: 3, success: { haulPct: 0.20, xpSkill: "negotiation", xp: 25, note: "Stamped: ADORABLY COMPLIANT. +20% guild bonus." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 15, note: "Stamped: TOO BIG. The paperwork, not you." } },
      { label: "Hold still for inspection", skill: "engineering", dc: 2, success: { haulPct: 0.10, xpSkill: "engineering", xp: 25, note: "It finds one (1) loose bolt and tightens it. +10%." }, fail: { haulPct: 0.05, xpSkill: "engineering", xp: 12, note: "It tightens a bolt that was decorative. +5%." } },
      { label: "Wave it through", safe: true, success: { haulPct: 0.05, xpSkill: "negotiation", xp: 15, note: "Stamped in passing: FINE. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 19, name: "The Drifting Hymnal", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 1, claimMax: 2,
    flavour: "A hymnal floats open to a page of mining songs, the notes gently glowing. Someone underlined the good verse twice.",
    caption: "[a hymnal drifts, singing faintly]",
    choices: [
      { label: "Sing the underlined verse", skill: "negotiation", dc: 3, success: { haulPct: 0.25, xpSkill: "negotiation", xp: 25, note: "The rocks resonate. The verse was load-bearing. +25%!" }, fail: { haulPct: 0.05, xpSkill: "negotiation", xp: 18, note: "Wrong key, right spirit. +5%." } },
      { label: "Copy the charts inside", skill: "engineering", dc: 3, success: { haulPct: 0.15, xpSkill: "engineering", xp: 30, note: "Hand-drawn vein maps in the margins. +15%." }, fail: { haulPct: 0.05, xpSkill: "engineering", xp: 15, note: "Mostly doodles of Greg. Adorable, not useful. +5%." } },
      { label: "Close it gently, let it drift", safe: true, success: { haulPct: 0.05, xpSkill: "mining", xp: 15, note: "It drifts on, humming. You hum too. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 20, name: "The Stamp Relay", speaker: "Guild Clerk", speakerColor: "#E8C47C", claimMin: 2, claimMax: 5,
    flavour: "Three Guild drones pass a single stamp between them like a relay baton. Your charter is the finish line. Nobody knows why.",
    caption: "[stamp: in transit]",
    choices: [
      { label: "Catch the stamp mid-pass", skill: "piloting", dc: 6, success: { haulPct: 0.25, xpSkill: "piloting", xp: 30, note: "Caught, stamped, APPROVED at speed. +25%!" }, fail: { haulPct: -0.05, xpSkill: "piloting", xp: 15, note: "Fumbled. Stamped: ATHLETIC. −5%." } },
      { label: "File form 7-G (Stamp, Anticipated)", skill: "negotiation", dc: 5, success: { haulPct: 0.20, xpSkill: "negotiation", xp: 30, note: "Pre-approved. The drones are furious, respectfully. +20%." }, fail: { haulPct: 0, xpSkill: "negotiation", xp: 20, note: "Wrong form. There's always a wrong form." } },
      { label: "Wait at the finish line", safe: true, success: { haulPct: 0.05, xpSkill: "negotiation", xp: 20, note: "Stamped eventually: PATIENT. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
  { id: 21, name: "Pebble's Scoop", speaker: "BEEP-3", speakerColor: "#FFB347", claimMin: 1, claimMax: 2,
    flavour: "Something small and bright keeps pace with the ship, just off the bow. BEEP-3 labels it 'probably treasure, possibly a firefly with ambition'.",
    caption: "[something glints off the bow]",
    choices: [
      { label: "Open the scoop and slow down", skill: "piloting", dc: 2, success: { haulPct: 0.20, xpSkill: "piloting", xp: 25, note: "Treasure. The firefly theory is retired. +20%." }, fail: { haulPct: 0.05, xpSkill: "piloting", xp: 12, note: "It was the firefly. It salutes and leaves. +5%." } },
      { label: "Net it with the drill arm", skill: "mining", dc: 3, success: { haulPct: 0.25, xpSkill: "mining", xp: 25, note: "A glinting knot of nickel, netted clean. +25%!" }, fail: { haulPct: 0, xpSkill: "mining", xp: 15, note: "It zigzags. Show-off." } },
      { label: "Let it lead for a while", safe: true, success: { haulPct: 0.05, xpSkill: "piloting", xp: 18, note: "It leads you past a fat iron seam. +5%." }, fail: { haulPct: 0.05, note: "" } },
    ] },
];

// ---- Rose-window tech tree: 5 petal branches x 5 tiers + 3 combos ----
// Costs per tier (systems-brief §5): T1 5✦/₡250, T2 12/2.5k, T3 22/12k (fork),
// T4 36/60k, T5 55/200k. Combo 10/8k.
export type BranchId = "chapel" | "ships" | "acolyte" | "voidglass" | "diplomacy";
export interface TechNode {
  id: string; branch: BranchId | "combo"; tier: number; name: string; blurb: string;
  lumen: number; credits: number; gate: string; fx: Fx; unlocks?: string;
  forkGroup?: string; // T3 forks: choose one of the pair
}
export const BRANCHES: { id: BranchId; name: string; color: string; skill: SkillId }[] = [
  { id: "chapel", name: "Chapel Rigs", color: "#FFB347", skill: "engineering" },
  { id: "ships", name: "Pilgrim Ships", color: "#6FE7E0", skill: "piloting" },
  { id: "acolyte", name: "Acolyte Automation", color: "#9BD49B", skill: "engineering" },
  { id: "voidglass", name: "Voidglass", color: "#FF4FD8", skill: "mining" },
  { id: "diplomacy", name: "Greg & Guild Diplomacy", color: "#FF8FB3", skill: "negotiation" },
];
const T = (tier: number) => [
  { lumen: 5, credits: 250 }, { lumen: 12, credits: 2500 }, { lumen: 22, credits: 12000 },
  { lumen: 36, credits: 60000 }, { lumen: 55, credits: 200000 },
][tier - 1] ?? { lumen: 55, credits: 200000 };

function node(id: string, branch: TechNode["branch"], tier: number, name: string, blurb: string, fx: Fx, extra: Partial<TechNode> = {}): TechNode {
  const cost = branch === "combo" ? { lumen: 10, credits: 8000 } : T(tier);
  return { id, branch, tier, name, blurb, fx, lumen: cost.lumen, credits: cost.credits, gate: "", ...extra };
}

export const TECH_NODES: TechNode[] = [
  // Chapel Rigs
  node("chapel1", "chapel", 1, "Drillhead Candles", "+15% rig output. Unlocks Candleflare power-up.", { rig: 15 }, { unlocks: "candleflare" }),
  node("chapel2", "chapel", 2, "Buttress Servos", "Survey bonus stronger; rigs +10%.", { rig: 10, surveyCap: 25 }),
  node("chapel3a", "chapel", 3, "Choir Loft", "Rigs +20%, a third power-up slot hums open.", { rig: 20 }, { forkGroup: "chapel3" }),
  node("chapel3b", "chapel", 3, "Vigil Candles", "Offline cap +2h; rigs +10% while away.", { rig: 10, offlineCapH: 2 }, { forkGroup: "chapel3" }),
  node("chapel4", "chapel", 4, "Reliquary Drills", "Rigs mine a richer mix: +15% rig output.", { rig: 15 }),
  node("chapel5", "chapel", 5, "Grand Rose Engine", "Rigs +35%. The rose window turns, slowly, forever.", { rig: 35 }),
  // Pilgrim Ships
  node("ships1", "ships", 1, "Candle Thrusters", "−10% expedition time.", { dur: -10 }),
  node("ships2", "ships", 2, "Rose Canopy", "+5% event success; you see events coming.", { check: 5 }),
  node("ships3a", "ships", 3, "Comet Trim", "Tap-drill meter charges faster: tap cap +10.", { tapCap: 10 }, { forkGroup: "ships3" }),
  node("ships3b", "ships", 3, "Slow Pilgrim", "+15% time, +30% haul, one more event.", { dur: 15, yield: 30 }, { forkGroup: "ships3" }),
  node("ships4", "ships", 4, "Debris Charts", "Rich veins +8% likelier; event gains +10%.", { rare: 8, eventGain: 10 }),
  node("ships5", "ships", 5, "Pilgrim's Psalm", "+30% expedition yield. Unlocks Void Psalm.", { yield: 30 }, { unlocks: "psalm" }),
  // Acolyte Automation
  node("acol1", "acolyte", 1, "Novice Acolytes", "+10% rig output. They sing while they work.", { rig: 10 }),
  node("acol2", "acolyte", 2, "Ledger of Bells", "Rigs +10%; the books balance themselves.", { rig: 10, price: 3 }),
  node("acol3a", "acolyte", 3, "Tireless Choir", "+25% rig output while you're here.", { rig: 25 }, { forkGroup: "acol3" }),
  node("acol3b", "acolyte", 3, "Night Office", "Offline cap +2h; acolytes shop for you.", { offlineCapH: 2, rig: 8 }, { forkGroup: "acol3" }),
  node("acol4", "acolyte", 4, "Acolyte Expeditions", "Acolytes run side trips: +12% yield.", { yield: 12 }),
  node("acol5", "acolyte", 5, "The Abbot", "+30% rig output. He has seen things. Kind things.", { rig: 30 }),
  // Voidglass
  node("void1", "voidglass", 1, "Voidglass Lens", "Rich veins +5% likelier.", { rare: 5 }),
  node("void2", "voidglass", 2, "Leaded Glass", "+20% skill XP. Learning, stained beautifully.", { xp: 20 }),
  node("void3a", "voidglass", 3, "Prism Drill", "Tap-drill cap +15 (to +40%).", { tapCap: 15 }, { forkGroup: "void3" }),
  node("void3b", "voidglass", 3, "Resonance Panes", "Event gains +25%, losses halved in spirit.", { eventGain: 25 }, { forkGroup: "void3" }),
  node("void4", "voidglass", 4, "Cathedral Panes", "Rare ore sells +15% better; yield +8%.", { price: 15, yield: 8 }),
  node("void5", "voidglass", 5, "The Ninth Window", "A second power-up slot; yield +15%. Nobody built it. It was just there.", { yield: 15 }),
  // Diplomacy
  node("dip1", "diplomacy", 1, "Tea with Deb", "Deb events likelier; +8% event gains.", { eventGain: 8 }),
  node("dip2", "diplomacy", 2, "Guild Stamp", "+8% sell price. Approved, obviously.", { price: 8 }),
  node("dip3a", "diplomacy", 3, "Greg's Lullaby", "Unlocks Greg's Blessing; +5% yield.", { yield: 5 }, { forkGroup: "dip3", unlocks: "gregblessing" }),
  node("dip3b", "diplomacy", 3, "Velvet Ledger", "+10% price; tips grow teeth.", { price: 10 }, { forkGroup: "dip3" }),
  node("dip4", "diplomacy", 4, "Fast Lane Charter", "Safe choices pay double XP; +6% success.", { check: 6, xp: 10 }),
  node("dip5", "diplomacy", 5, "Whale Diplomacy", "+15% price. Greg co-signs your charter. With a fin.", { price: 15 }),
  // Combos (need T2 in both branches)
  node("combo1", "combo", 0, "Candle Refraction", "Chapel+Voidglass: rigs +10%, yield +5%.", { rig: 10, yield: 5 }),
  node("combo2", "combo", 0, "Pilgrim's Ledger", "Ships+Diplomacy: +5% success, Greg & Deb bring Lumen.", { check: 5 }),
  node("combo3", "combo", 0, "Abbot's Choir", "Acolyte+Chapel: rigs +15%, bells ring hourly.", { rig: 15 }),
  // Feature patch (21 Dec 2026, Nav playtest): the midgame tap-boost
  // unlock. Combo-branch pricing (10✦/₡8,000) plus the T2-in-both gate
  // puts it past the early game — a stretch goal from a ₡1.6k save,
  // well short of the ₡45k Titanium Reach / T4 panes.
  node("combo4", "combo", 0, "Resonance Amplifier", "Voidglass+Ships: the drill's song, amplified. Combo ceiling rises to ×25 — and past ×5, every point of combo adds +5% to the tap-drill cap.", { overdrive: 1 }),
];
export const COMBO_NEEDS: Record<string, [BranchId, BranchId]> = {
  combo1: ["chapel", "voidglass"],
  combo2: ["ships", "diplomacy"],
  combo3: ["acolyte", "chapel"],
  combo4: ["voidglass", "ships"],
};
