// Voidclaim Tycoon — frozen content & constants (systems-brief verbatim).
// Pure tycoon: expeditions + idle chapel rigs + skills + rose tech + prestige.

export type SkillId = "mining" | "piloting" | "engineering" | "negotiation";
export const SKILL_IDS: SkillId[] = ["mining", "piloting", "engineering", "negotiation"];

export interface SkillState { lvl: number; xp: number }

export interface PendingExpedition {
  claimId: number;
  seed: number;
  startedAt: number;
  stage: string;
  eventIdx: number;
  haulMod: number; // accumulated event multiplier delta, e.g. +0.25
  poolBonus: number; // power-up pool bonus, capped +0.25
  loadout: string[];
  consumable: string | null;
  tapBonus: number;
  eventsDone: number[];
  xpBank: Partial<Record<SkillId, number>>;
  // SX-05 resume fields — all optional so pre-patch markers (which lack
  // them) stay valid and are rebuilt deterministically from seed+claim.
  elapsed?: number;
  duration?: number;
  tapCapPeak?: number; // overdrive: highest effective tap cap reached this run (settlement clamp)
  eventIds?: number[];
  currentEventId?: number | null;
  taps?: number;
  creditsBonusPct?: number;
  richVein?: boolean;
  variance?: number;
  checkBonusTemp?: number;
  debProof?: boolean;
  log?: string[];
  randCalls?: number;
  consumablesUsed?: string[];
}

export interface GameSettings {
  muted: boolean;
  reducedMotion: boolean;
  captions: boolean;
  cathedral: number; // 0..100, default 70 — Navjot asked for lots of reverb
  music: number;
  sfx: number;
  ambience: number;
  batterySaver: boolean;
  textScale: number; // 100 | 115 | 130
  haptics: boolean;
  offlineCapHours: number;
  gameyJuice: "full" | "calm" | "off"; // UI-GAMEY-SPEC §B.6 per-save juice control
}

export interface GameState {
  version: 5;
  credits: number;
  lifetimeCredits: number;
  runLifetime: number;
  shards: number;
  lifetimeShards: number;
  prestiges: number;
  sector: number;
  skills: Record<SkillId, SkillState>;
  perks: Partial<Record<SkillId, Record<string, "A" | "B">>>;
  calling: string | null;
  inspiration: number;
  activeCharges: Record<SkillId, number>;
  rigs: { mk1: number; mk2: number; mk3: number };
  shipTier: number;
  claimsUnlocked: number[];
  selectedClaim: number;
  upgrades: Record<string, number>;
  tech: { lumen: number; lumenEarnedRun: number; owned: string[]; forks: Record<string, string>; respecsUsed: number };
  abilities: { unlocked: string[]; equipped: string[]; readyAt: Record<string, number> };
  consumables: Record<string, number>;
  pendingExpedition: PendingExpedition | null;
  seenEvents: number[];
  sceneViews: string[];
  stats: { expeditions: number; events: number; playSeconds: number; abilitiesFired: number; consumablesUsed: number; rigsBought: number; hauls: number };
  lastSeenEpochMs: number;
  idleRatePerSec: number;
  // PM review P0-2: one-time first-earn explainers already shown for the
  // two non-credit currencies. Optional in the wild (pre-patch saves lack
  // it); sanitizeState normalises it without touching any other field.
  explainedCurrencies: { lumen: boolean; shards: boolean };
  settings: GameSettings;
  tutorialStep: number;
  flags: Record<string, number>; // transient boosts: crackRose, gregWake, chorusUntil, teaBoost, overtimeUntil
  // v17 Phase 2 (v4) additions — all additive, filled by MIGRATIONS[3].
  rigNames: { mk1: string[]; mk2: string[]; mk3: string[] }; // per-rig christened names, index-aligned with counts
  veinPityRuns: number; // runs since the last rich vein; at 6 the next run is guaranteed one
  seededGambleUsed: boolean; // the one seeded first-gamble success has been spent
  dailyCandle: { lastLitDate: string; streak: number; vigil: boolean };
}

export const CURRENT_SAVE_VERSION = 5;

export function freshState(): GameState {
  return {
    version: 5,
    credits: 100,
    lifetimeCredits: 0,
    runLifetime: 0,
    shards: 0,
    lifetimeShards: 0,
    prestiges: 0,
    sector: 0,
    skills: {
      mining: { lvl: 1, xp: 0 },
      piloting: { lvl: 1, xp: 0 },
      engineering: { lvl: 1, xp: 0 },
      negotiation: { lvl: 1, xp: 0 },
    },
    perks: {},
    calling: null,
    inspiration: 0,
    activeCharges: { mining: 0, piloting: 0, engineering: 0, negotiation: 0 },
    rigs: { mk1: 0, mk2: 0, mk3: 0 },
    shipTier: 0,
    claimsUnlocked: [1],
    selectedClaim: 1,
    upgrades: {},
    tech: { lumen: 0, lumenEarnedRun: 0, owned: [], forks: {}, respecsUsed: 0 },
    abilities: { unlocked: [], equipped: [], readyAt: {} },
    consumables: { drillBit: 0, snoreBubble: 0, borrowedMap: 0, choirCandle: 0 },
    pendingExpedition: null,
    seenEvents: [],
    sceneViews: [],
    stats: { expeditions: 0, events: 0, playSeconds: 0, abilitiesFired: 0, consumablesUsed: 0, rigsBought: 0, hauls: 0 },
    lastSeenEpochMs: 0,
    idleRatePerSec: 0,
    explainedCurrencies: { lumen: false, shards: false },
    settings: {
      muted: false, reducedMotion: false, captions: true, cathedral: 70,
      music: 70, sfx: 80, ambience: 50, batterySaver: false,
      textScale: 100, haptics: true, offlineCapHours: 8, gameyJuice: "full",
    },
    tutorialStep: 0,
    flags: {},
    rigNames: { mk1: [], mk2: [], mk3: [] },
    veinPityRuns: 0,
    seededGambleUsed: false,
    dailyCandle: { lastLitDate: "", streak: 0, vigil: false },
  };
}

// ---- Rig christening names (FUN-REVIEW item 7) ----
export const RIG_NAMES = [
  "Biscuit", "Marmalade", "Pudding", "Waffle", "Crumpet", "Scone", "Muffin",
  "Pretzel", "Noodle", "Pickle", "Buttons", "Teacup", "Lantern", "Ember",
  "Thimble", "Velvet", "Clover", "Juniper", "Sorrel", "Brioche",
];
/** Display name for the index-th rig of a type: "Pebble Pup No. 3 — 'Biscuit'". */
export function rigDisplayName(state: GameState, rigId: "mk1" | "mk2" | "mk3", index: number): string {
  const def = RIGS.find((r) => r.id === rigId);
  const given = state.rigNames?.[rigId]?.[index] ?? RIG_NAMES[index % RIG_NAMES.length]!;
  return `${def?.name ?? "Rig"} No. ${index + 1} — '${given}'`;
}

// ---- Daily Candle dates (Australia/Sydney calendar days) ----
export function sydneyDateString(d: Date = new Date()): string {
  return d.toLocaleDateString("en-CA", { timeZone: "Australia/Sydney" });
}
export function sydneyYesterdayString(): string {
  const now = new Date();
  // Shift by 24h before formatting — close enough for a calendar-day streak.
  return sydneyDateString(new Date(now.getTime() - 24 * 3600 * 1000));
}

// ---- Ores (auto-sell, no inventory) ----
export const ORES = {
  iron: { name: "Iron", price: 2, color: "#E08A4C", shape: "◆" },
  nickel: { name: "Nickel", price: 8, color: "#5FD4C4", shape: "●" },
  titanium: { name: "Titanium", price: 30, color: "#8FC7FF", shape: "▲" },
  platinum: { name: "Platinum", price: 120, color: "#E6DDFF", shape: "✦" },
  voidcrystal: { name: "Voidcrystal", price: 600, color: "#FF4FD8", shape: "⌒" },
} as const;
export type OreId = keyof typeof ORES;

// ---- Claims ----
export interface Claim {
  id: number; name: string; cost: number; miningGate: number; prestigeGate: number;
  haul: number; ores: { ore: OreId; units: number }[]; rigMult: number; xpMult: number;
  blurb: string;
}
export const CLAIMS: Claim[] = [
  { id: 1, name: "Dust Belt", cost: 0, miningGate: 1, prestigeGate: 0, haul: 300, rigMult: 1, xpMult: 1,
    ores: [{ ore: "iron", units: 130 }, { ore: "nickel", units: 5 }],
    blurb: "Sleepy rocks, honest iron. Greg naps out here." },
  { id: 2, name: "Nickel Shoals", cost: 600, miningGate: 2, prestigeGate: 0, haul: 1100, rigMult: 1.25, xpMult: 1.4,
    ores: [{ ore: "nickel", units: 100 }, { ore: "iron", units: 50 }, { ore: "titanium", units: 7 }],
    blurb: "Teal shallows of nickel. Deb races here on weekends." },
  { id: 3, name: "Titanium Reach", cost: 45000, miningGate: 5, prestigeGate: 0, haul: 2600, rigMult: 1.56, xpMult: 1.9,
    ores: [{ ore: "titanium", units: 60 }, { ore: "nickel", units: 50 }, { ore: "platinum", units: 3 }],
    blurb: "Tall blue spires. The choir rigs hum in harmony." },
  { id: 4, name: "Platinum Deep", cost: 90000, miningGate: 7, prestigeGate: 0, haul: 4800, rigMult: 1.95, xpMult: 2.5,
    ores: [{ ore: "platinum", units: 30 }, { ore: "titanium", units: 30 }, { ore: "nickel", units: 38 }],
    blurb: "A drowned cathedral of platinum. Bring candles." },
  { id: 5, name: "Voidcrystal Rift", cost: 1800000, miningGate: 10, prestigeGate: 1, haul: 19000, rigMult: 2.44, xpMult: 3.2,
    ores: [{ ore: "voidcrystal", units: 22 }, { ore: "platinum", units: 35 }, { ore: "titanium", units: 53 }],
    blurb: "The void sings back. Pink crystals, soft light." },
];

// ---- Rigs ----
export interface RigDef {
  id: "mk1" | "mk2" | "mk3"; name: string; title: string; baseCost: number;
  ore: OreId; unitsPerSec: number; creditsPerMin: number; claimGate: number; blurb: string;
}
export const RIGS: RigDef[] = [
  { id: "mk1", name: "Pebble Pup", title: "Rig Mk1", baseCost: 3000, ore: "iron", unitsPerSec: 0.5, creditsPerMin: 60, claimGate: 1,
    blurb: "A tripod chapel that prays and drills. First one is subsidised to ₡300 by the Guild." },
  { id: "mk2", name: "Rock Hound", title: "Rig Mk2", baseCost: 24000, ore: "nickel", unitsPerSec: 0.75, creditsPerMin: 360, claimGate: 2,
    blurb: "Twin stained-glass windows, organ-pipe arms, loyal as anything." },
  { id: "mk3", name: "The Intern", title: "Rig Mk3", baseCost: 192000, ore: "titanium", unitsPerSec: 1, creditsPerMin: 1800, claimGate: 3,
    blurb: "Eager, tireless, paid in exposure to candlelight." },
];
export function rigCost(def: RigDef, owned: number): number {
  if (def.id === "mk1" && owned === 0) return 300; // Guild subsidy, first rig
  if (def.id === "mk1") return Math.round(3000 * Math.pow(1.15, owned - 1));
  return Math.round(def.baseCost * Math.pow(1.15, owned));
}

// ---- Ships ----
export interface ShipDef { tier: number; name: string; cost: number; expMult: number; duration: number; rigMult: number; blurb: string }
export const SHIPS: ShipDef[] = [
  { tier: 0, name: "Pebble Scout", cost: 0, expMult: 1, duration: 60, rigMult: 1, blurb: "A ceramic egg with a rose window. Yours." },
  { tier: 1, name: "Pebble Hauler", cost: 15000, expMult: 1.35, duration: 55, rigMult: 1.2, blurb: "Longer hull, twin buttress fins, room for snacks." },
  { tier: 2, name: "Pebble Prospector", cost: 90000, expMult: 1.8, duration: 50, rigMult: 1.44, blurb: "Brass-trimmed, second rose window, a little bell." },
  { tier: 3, name: "Voidrunner", cost: 720000, expMult: 2.5, duration: 45, rigMult: 1.73, blurb: "Certified. The void parts politely." },
];

// ---- Repeatable upgrades (post first rig, cap 10, x1.15) ----
export interface UpgradeDef { id: string; name: string; baseCost: number; fx: Fx; blurb: string }
export const UPGRADES: UpgradeDef[] = [
  { id: "spare", name: "Spare Candles", baseCost: 250, fx: { yield: 2, rig: 2 }, blurb: "+2% expedition yield and rig output per level." },
  { id: "drill", name: "Sharper Drillheads", baseCost: 600, fx: { yield: 4 }, blurb: "+4% expedition yield per level." },
  { id: "servo", name: "Servo Acolytes", baseCost: 600, fx: { rig: 5 }, blurb: "+5% rig output per level." },
  { id: "drones", name: "Lantern Drones", baseCost: 800, fx: { yield: 2.5, rig: 2.5 }, blurb: "+2.5% to both expeditions and rigs per level." },
];
export function upgradeCost(def: UpgradeDef, owned: number): number {
  return Math.round(def.baseCost * Math.pow(1.15, owned));
}

// ---- Effect buckets (additive percent points within a bucket) ----
export interface Fx {
  yield?: number;   // expedition haul
  price?: number;   // sell price
  rig?: number;     // rig output
  dur?: number;     // expedition duration (negative = faster)
  xp?: number;      // skill XP
  eventGain?: number;
  check?: number;   // event success points
  tapCap?: number;  // tap-drill cap points above 25
  overdrive?: number; // Resonance Amplifier: combo ceiling ×25, tap cap grows past ×5 combo
  rare?: number;    // rich-vein chance points
  offlineCapH?: number;
  surveyCap?: number;
}

// ---- Skills ----
export interface SkillDef {
  id: SkillId; name: string; color: string; icon: string; effect: string;
  titles: [number, string][]; activeName: string; activeBlurb: string;
}
export const SKILLS: Record<SkillId, SkillDef> = {
  mining: { id: "mining", name: "Mining", color: "#E08A4C", icon: "◆", effect: "+2% expedition yield per level",
    titles: [[1, "Pebble-Tapper"], [5, "Rock Whisperer"], [10, "Vein Reader"], [20, "Choir of Picks"], [30, "The Mountain's Confessor"], [50, "Saint of the Deep"]],
    activeName: "Crack the Rose", activeBlurb: "Next expedition finds a rich vein (+50% haul)." },
  piloting: { id: "piloting", name: "Piloting", color: "#6FE7E0", icon: "➤", effect: "−1% expedition time per level (cap −25%)",
    titles: [[1, "Wobbly Novice"], [5, "Lane Keeper"], [10, "Eddy Dancer"], [20, "Greg's Shadow"], [30, "Void Courier"], [50, "The Ninth Wind"]],
    activeName: "Greg's Wake", activeBlurb: "Greg tows you: next 3 expeditions −25% time." },
  engineering: { id: "engineering", name: "Engineering", color: "#9BD49B", icon: "⚙", effect: "+2% rig output per level",
    titles: [[1, "Candle Lighter"], [5, "Rig Tender"], [10, "Chapel Wright"], [20, "Bell Founder"], [30, "Acolyte Chorus Master"], [50, "Architect of Bells"]],
    activeName: "Acolyte Chorus", activeBlurb: "Rigs sing at double output for 10 minutes." },
  negotiation: { id: "negotiation", name: "Negotiation", color: "#FF8FB3", icon: "❀", effect: "+2% sell price per level",
    titles: [[1, "Polite Asker"], [5, "Tea Pourer"], [10, "Guild Friend"], [20, "Deb's Equal"], [30, "Tea & Tariffs"], [50, "The Velvet Stamp"]],
    activeName: "Tea & Tariffs", activeBlurb: "Deb bids against the Guild: +30% price next haul." },
};
export function xpToNext(lvl: number): number { return Math.round(50 * Math.pow(lvl, 1.6)); }
export function skillTitle(id: SkillId, lvl: number): string {
  let t = SKILLS[id].titles[0]?.[1] ?? "";
  for (const [at, name] of SKILLS[id].titles) if (lvl >= at) t = name;
  return t;
}

// Perks: choose A or B at 5/10/15/20/25, capstone at 30 (auto).
export interface PerkDef { at: number; a: { name: string; blurb: string; fx: Fx }; b: { name: string; blurb: string; fx: Fx } }
export const PERKS: Record<SkillId, PerkDef[]> = {
  mining: [
    { at: 5, a: { name: "Deep Veins", blurb: "+8% expedition yield.", fx: { yield: 8 } }, b: { name: "Wide Drill", blurb: "Tap-drill cap rises to +40%.", fx: { tapCap: 15 } } },
    { at: 10, a: { name: "Vein Sense", blurb: "+10% rich-vein chance.", fx: { rare: 10 } }, b: { name: "Splitter Head", blurb: "+6% yield, every 5th haul richer.", fx: { yield: 6, rare: 5 } } },
    { at: 15, a: { name: "Candlelit Shift", blurb: "+10% yield after time away.", fx: { yield: 10 } }, b: { name: "Night Streak", blurb: "+4% yield, streaks love you.", fx: { yield: 4, xp: 10 } } },
    { at: 20, a: { name: "Void Touch", blurb: "+12% yield in deep claims.", fx: { yield: 12 } }, b: { name: "Honest Ore", blurb: "+8% price on common ore.", fx: { price: 8 } } },
    { at: 25, a: { name: "Greg's Favourite", blurb: "Greg events twice as likely, +6% yield.", fx: { yield: 6, eventGain: 10 } }, b: { name: "Deb-Proof", blurb: "Event losses halved in spirit: +8% event gains.", fx: { eventGain: 8 } } },
  ],
  piloting: [
    { at: 5, a: { name: "Shortcuts", blurb: "−10% expedition time.", fx: { dur: -10 } }, b: { name: "Scenic Route", blurb: "+25% event XP, +5% event gains.", fx: { xp: 25, eventGain: 5 } } },
    { at: 10, a: { name: "Steady Hands", blurb: "+5% event success.", fx: { check: 5 } }, b: { name: "Daredevil", blurb: "Risky choices pay double-ish: +15% event gains.", fx: { eventGain: 15 } } },
    { at: 15, a: { name: "Wake Rider", blurb: "−8% time, Greg leaves a slipstream.", fx: { dur: -8 } }, b: { name: "Eddy Surfer", blurb: "+5% success, flares are friends.", fx: { check: 5, eventGain: 5 } } },
    { at: 20, a: { name: "Second Thoughts", blurb: "+6% event gains (reroll energy).", fx: { eventGain: 6 } }, b: { name: "Full Commit", blurb: "+8% event success.", fx: { check: 8 } } },
    { at: 25, a: { name: "Choir Slipstream", blurb: "−10% time after drilling hard.", fx: { dur: -10 } }, b: { name: "Silent Running", blurb: "First event each run is gentle: +6% success.", fx: { check: 6 } } },
  ],
  engineering: [
    { at: 5, a: { name: "Well-Oiled", blurb: "+10% rig output.", fx: { rig: 10 } }, b: { name: "Field Repairs", blurb: "+8% expedition yield.", fx: { yield: 8 } } },
    { at: 10, a: { name: "Long Rest", blurb: "Offline cap +2 hours.", fx: { offlineCapH: 2 } }, b: { name: "Double Shift", blurb: "+15% rig output while you're here.", fx: { rig: 15 } } },
    { at: 15, a: { name: "Tenth Rig Free", blurb: "Every 10th rig is on the house (rigs +5%).", fx: { rig: 5 } }, b: { name: "Bespoke Brass", blurb: "+8% rig output.", fx: { rig: 8 } } },
    { at: 20, a: { name: "Deep Survey", blurb: "Survey bonus cap rises; rigs +8%.", fx: { rig: 8, surveyCap: 30 } }, b: { name: "Wide Survey", blurb: "+3% expedition yield per rig (cap +80%).", fx: { surveyCap: 30 } } },
    { at: 25, a: { name: "Sabbath Bells", blurb: "Offline cap 12h, offline XP richer.", fx: { offlineCapH: 4, xp: 10 } }, b: { name: "Returning Bells", blurb: "+12% rig output after time away.", fx: { rig: 12 } } },
  ],
  negotiation: [
    { at: 5, a: { name: "Good Manners", blurb: "+5% sell price.", fx: { price: 5 } }, b: { name: "Cheerful Haggle", blurb: "+10% event gains.", fx: { eventGain: 10 } } },
    { at: 10, a: { name: "Generous Tipper", blurb: "+8% price (tips come back).", fx: { price: 8 } }, b: { name: "Guild Standing", blurb: "+6% price on small hauls.", fx: { price: 6 } } },
    { at: 15, a: { name: "Tea with Deb", blurb: "Deb events likelier; +5% price after tea.", fx: { price: 5, eventGain: 8 } }, b: { name: "Clerk's Friend", blurb: "Claims feel cheaper: +5% price.", fx: { price: 5, xp: 10 } } },
    { at: 20, a: { name: "Rift Broker", blurb: "+10% price on rare ore.", fx: { price: 10 } }, b: { name: "Bulk Deals", blurb: "+7% price on common ore.", fx: { price: 7 } } },
    { at: 25, a: { name: "Auction House", blurb: "+12% price when it matters.", fx: { price: 12 } }, b: { name: "Soft Insurance", blurb: "Event losses sting half: +8% event gains.", fx: { eventGain: 8 } } },
  ],
};
export const CAPSTONES: Record<SkillId, { name: string; blurb: string; fx: Fx }> = {
  mining: { name: "Rock Confessor", blurb: "Capstone: +10% yield, rich veins sing.", fx: { yield: 10, rare: 10 } },
  piloting: { name: "Void Courier", blurb: "Capstone: −15% time, +5% success.", fx: { dur: -15, check: 5 } },
  engineering: { name: "Chapel Wizard", blurb: "Capstone: +15% rig output.", fx: { rig: 15 } },
  negotiation: { name: "Guild Favourite", blurb: "Capstone: +10% sell price.", fx: { price: 10 } },
};

export const CALLINGS = [
  { id: "shepherd", name: "Shepherd", needs: ["mining", "piloting"] as SkillId[], blurb: "Greg tows your richest veins home: +10% yield, −5% time.", fx: { yield: 10, dur: -5 } as Fx },
  { id: "chapel", name: "Chapel Keeper", needs: ["mining", "engineering"] as SkillId[], blurb: "Rigs and drills in harmony: +8% rigs, +8% yield.", fx: { rig: 8, yield: 8 } as Fx },
  { id: "broker", name: "Broker", needs: ["mining", "negotiation"] as SkillId[], blurb: "Rich ore sells itself: +12% price.", fx: { price: 12 } as Fx },
  { id: "courier", name: "Courier", needs: ["piloting", "engineering"] as SkillId[], blurb: "Saved time becomes yield: −12% time, +5% yield.", fx: { dur: -12, yield: 5 } as Fx },
  { id: "diplomat", name: "Diplomat", needs: ["piloting", "negotiation"] as SkillId[], blurb: "Safe choices shine, Deb co-ops: +10% event gains, +5% success.", fx: { eventGain: 10, check: 5 } as Fx },
  { id: "steward", name: "Steward", needs: ["engineering", "negotiation"] as SkillId[], blurb: "The company runs itself kindly: +10% rigs, +5% price.", fx: { rig: 10, price: 5 } as Fx },
];

// ---- Sectors (prestige cycle) ----
export const SECTORS = [
  { name: "Home Reach", blurb: "Warm nebula, sleepy planet, Greg's nap spot." },
  { name: "Ice Belt", blurb: "Vast bright reverb, candle-glow on blue ice. +5% nickel luck." },
  { name: "Crystal Drift", blurb: "Crystalline echoes, green-violet glass. +5% titanium luck." },
  { name: "Derelict Graveyard", blurb: "Dark, long echoes, kind ghosts. +5% platinum luck." },
];
// Art-strip colours per sector (nebula pair from the engine palettes) —
// used by the Prestige "Next sector" preview card (FUN-REVIEW item 9).
export const SECTOR_ART = [
  { from: "#3B2A7A", to: "#8A4A5E" },
  { from: "#2E7FA8", to: "#7FE8C8" },
  { from: "#6A3DF0", to: "#C44FD8" },
  { from: "#8A6A3A", to: "#A87A6A" },
];
export function sectorName(sector: number): string {
  if (sector < SECTORS.length) return SECTORS[sector]?.name ?? "Home Reach";
  return `Deep Reach ${sector - 2}`;
}

// ---- Power-ups (pool capped +25% per expedition) ----
export interface PowerUp {
  id: string; name: string; icon: string; pool: number; cooldownSec: number;
  unlock: string; blurb: string;
}
export const POWERUPS: PowerUp[] = [
  { id: "candleflare", name: "Candleflare", icon: "✦", pool: 0.15, cooldownSec: 90, unlock: "Tech: Drillhead Candles", blurb: "+15% haul this expedition. The drill burns brighter." },
  { id: "gregblessing", name: "Greg's Blessing", icon: "≈", pool: 0.10, cooldownSec: 180, unlock: "Tech: Greg's Lullaby", blurb: "+10% haul and richer ore. Greg hums approval." },
  { id: "debproof", name: "Deb-Proofing", icon: "❀", pool: 0, cooldownSec: 150, unlock: "Negotiation 10", blurb: "Auto-succeeds the next event check. Deb respects paperwork." },
  { id: "surge", name: "Drill Surge", icon: "ϟ", pool: 0, cooldownSec: 120, unlock: "Mining 10", blurb: "Tap-drill counts double for 12 seconds." },
  { id: "overtime", name: "Choir Overtime", icon: "♪", pool: 0, cooldownSec: 600, unlock: "Engineering 10", blurb: "Rigs at double output for 60 seconds." },
  { id: "psalm", name: "Void Psalm", icon: "✦", pool: 0.25, cooldownSec: 240, unlock: "Tech: Pilgrim's Psalm / 10 shards", blurb: "+25% haul. The void harmonises." },
];
export const CONSUMABLES = [
  { id: "drillBit", name: "Spare Drill Bit", icon: "⊕", blurb: "+10% haul this expedition." },
  { id: "snoreBubble", name: "Snore Bubble", icon: "○", blurb: "+20% event success this expedition." },
  { id: "borrowedMap", name: "Deb's Borrowed Map", icon: "⌖", blurb: "Richer ore, one extra event." },
  { id: "choirCandle", name: "Choir Candle", icon: "✧", blurb: "Refreshes power-up cooldowns." },
];

// ---- Formatting ----
export function fmt(n: number): string {
  if (!isFinite(n)) return "∞";
  const abs = Math.abs(n);
  if (abs < 1000) return `${Math.floor(n)}`;
  if (abs < 1e6) return `${trim(n / 1e3)}k`;
  if (abs < 1e9) return `${trim(n / 1e6)}M`;
  if (abs < 1e12) return `${trim(n / 1e9)}B`;
  return `${trim(n / 1e12)}T`;
}
function trim(v: number): string {
  return v >= 100 ? `${Math.floor(v)}` : v >= 10 ? v.toFixed(1).replace(/\.0$/, "") : v.toFixed(2).replace(/0$/, "").replace(/\.$/, "");
}
export function fmtCredits(n: number): string { return `₡${fmt(n)}`; }
export function fmtDuration(sec: number): string {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

// Seeded RNG (mulberry32) — expedition seeds are anti-reroll.
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
