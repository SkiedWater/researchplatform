// Fiction Fight: verses, characters, categories and the scorecard. Shared by client and server, no side effects.
import * as anime from "./data/fiction-anime";
import * as comics from "./data/fiction-comics";
import type { DraftState, Item, JudgeResult, Room, Slot } from "./types";

export interface FictionSettings {
  /** Verse ids in the pool. Blue Lock never mixes with the others. */
  verses: string[];
  /** Category keys the host switched off. */
  off: string[];
  /** Rerolls per player in snake, skips per player at auction. */
  rerolls: number;
  judge: "stats" | "ai";
  scoring: "total" | "points";
  /** Mixed drafts: score everyone inside their own verse, or scale the verses against each other. */
  mix: "own" | "scaled";
  /** Teams mode: fighters per team. */
  teamSize: number;
}

interface Verse {
  id: string;
  name: string;
  kind: "anime" | "comics" | "football";
  /** The verse's own categories as [name, what it means], only used when it's the only verse in the draft. */
  powers: [string, string][];
  /** Scaled mixes: the most this verse can score in strength, speed and durability, then in hax. The third number is the curve; higher keeps everyone but the top few low. */
  scale: [body: number, hax: number, curve?: number];
  haxLabel?: string;
  raw: string;
}

export const VERSES: Verse[] = [
  { id: "naruto", name: "Naruto", kind: "anime", powers: [
      ["Chakra", "Reserves and staying power"],
      ["Eyes", "Sharingan, Byakugan, Rinnegan, or sensing without them"],
      ["Clan", "Bloodline and clan techniques"],
      ["Ninjutsu", "Range and mastery of jutsu"],
      ["Genjutsu", "Casting illusions and breaking them"],
      ["Taijutsu", "Hand-to-hand fighting"],
      ["Summoning", "What answers the call, tailed beasts included"],
      ["Medical ninja", "Healing the team"],
      ["Sensei", "Who they trained, and how well"],
    ], scale: [2600, 3400], raw: anime.NARUTO },
  { id: "bleach", name: "Bleach", kind: "anime", powers: [
      ["Reiatsu", "Spiritual pressure"],
      ["Swordsmanship", "Skill with a blade in hand"],
      ["Shikai", "First release. Soul Reapers only"],
      ["Bankai", "Final release. No bankai shown, no score"],
      ["Resurrección", "Released form. Arrancar only"],
      ["Quincy powers", "Schrift, Vollständig and reishi control"],
      ["Kido", "Spells and barriers"],
      ["Healing", "Putting teammates back together"],
      ["Sensei", "Training the next one up"],
    ], scale: [3000, 3200], raw: anime.BLEACH },
  { id: "dragonball", name: "Dragon Ball Super", kind: "anime", powers: [
      ["Power level", "Raw output at full power"],
      ["Ki control", "Precision, sensing and efficiency"],
      ["Transformation", "Best form they reach"],
      ["Signature move", "Kamehameha, Final Flash, Hakai and the rest"],
      ["Martial arts", "Technique without the ki"],
      ["Potential", "How far they can still climb"],
      ["Regeneration", "Coming back from pieces"],
      ["Sensei", "Training others"],
    ], scale: [9000, 7800, 2], raw: anime.DRAGONBALL },
  { id: "onepiece", name: "One Piece", kind: "anime", powers: [
      ["Devil Fruit", "The fruit and how well it's mastered"],
      ["Armament haki", "Hardening, Ryuo and coated attacks"],
      ["Observation haki", "Reading attacks and seeing ahead"],
      ["Conqueror's haki", "Only those born with it score"],
      ["Weapon skill", "Swords, guns, staffs and slingshots"],
      ["Bounty", "Price on their head, or rank in the Marines"],
      ["Willpower", "Getting back up"],
      ["First mate", "The right hand every captain needs"],
      ["Ship's doctor", "Keeping the crew alive"],
    ], scale: [2400, 2400], raw: anime.ONEPIECE },
  { id: "jojo", name: "JoJo's Bizarre Adventure", kind: "anime", powers: [
      ["Stand power", "How hard the Stand hits"],
      ["Stand speed", "How fast it acts, time stop included"],
      ["Stand range", "How far it reaches"],
      ["Stand precision", "Fine control under pressure"],
      ["Potential", "New Acts, Requiem and evolution"],
      ["Golden heart", "Resolve and doing what's right"],
      ["Hamon & Spin", "Hamon, the Spin and Pillar Man powers"],
      ["Healing", "Closing wounds, their own or a friend's"],
    ], scale: [500, 4500], haxLabel: "Stand ability / hax", raw: anime.JOJO },
  { id: "tokyorev", name: "Tokyo Revengers", kind: "anime", powers: [
      ["Brawling", "One on one, fists only"],
      ["Charisma", "Who follows them, and why"],
      ["Gang", "Strength of the crew behind them"],
      ["Loyalty", "Would they ever switch sides"],
      ["Vice captain", "Holding the gang together as number two"],
      ["Dirty fighting", "Weapons, ambushes and numbers"],
      ["Willpower", "Staying on their feet"],
      ["Dark impulse", "What happens when they snap"],
    ], scale: [40, 10], raw: anime.TOKYOREV },
  { id: "demonslayer", name: "Demon Slayer", kind: "anime", powers: [
      ["Breathing style", "Mastery of their breathing"],
      ["Swordsmanship", "Skill with a nichirin blade"],
      ["Hashira", "Rank and standing in the Corps"],
      ["Slayer mark", "Awakening the mark"],
      ["Transparent world", "Seeing through the body"],
      ["Blood demon art", "Demons only"],
      ["Twelve Kizuki", "Rank among Muzan's demons"],
      ["Regeneration", "Growing back"],
      ["Senses", "Smell, hearing, sight or touch"],
    ], scale: [350, 600], raw: anime.DEMONSLAYER },
  { id: "jjk", name: "Jujutsu Kaisen", kind: "anime", powers: [
      ["Cursed energy", "Reserves and output"],
      ["Cursed technique", "The innate technique itself"],
      ["Domain expansion", "A complete domain wins this"],
      ["Reverse cursed technique", "Healing with positive energy"],
      ["Black Flash", "Landing it, and how often"],
      ["Hand to hand", "Close combat"],
      ["Cursed tools", "Weapons and how they use them"],
      ["Sorcerer grade", "Grade four up to special"],
      ["Cursed spirit", "How much of a curse they are"],
    ], scale: [1100, 3000], raw: anime.JJK },
  { id: "opm", name: "One Punch Man", kind: "anime", powers: [
      ["Hero rank", "Standing in the Hero Association"],
      ["Disaster level", "The threat they'd be rated as"],
      ["Martial arts", "Trained technique"],
      ["Psychic power", "Espers and energy"],
      ["Tech", "Cyborg parts, robots and gadgets"],
      ["Limit break", "Growing past their limiter"],
      ["Regeneration", "Recovering from anything"],
      ["Willpower", "Standing up when it's hopeless"],
    ], scale: [7500, 4500, 5], raw: anime.OPM },
  { id: "mha", name: "My Hero Academia", kind: "anime", powers: [
      ["Quirk power", "Peak output"],
      ["Quirk control", "Precision without hurting themselves"],
      ["Quirk versatility", "How many ways it can be used"],
      ["Quirk awakening", "How far the quirk has evolved"],
      ["Combat skill", "Fighting on technique"],
      ["Hero ranking", "Billboard standing or promise. Villains score low"],
      ["Rescue work", "Getting people out safely"],
      ["Plus ultra", "Going past the limit"],
      ["Mentor", "Raising the next generation"],
    ], scale: [900, 1500], raw: anime.MHA },
  { id: "hxh", name: "Hunter x Hunter", kind: "anime", powers: [
      ["Aura", "Reserves and output"],
      ["Aura control", "Ten, Zetsu, Ren, Gyo, Ko and En"],
      ["Hatsu", "Their own Nen ability"],
      ["Enhancement", "Strengthening the body"],
      ["Transmutation", "Changing what aura is like"],
      ["Conjuration", "Making objects from aura"],
      ["Specialization", "Specialists only"],
      ["Manipulation", "Controlling people and things"],
      ["Emission", "Sending aura out"],
    ], scale: [600, 1600], raw: anime.HXH },
  { id: "marvel", name: "Marvel", kind: "comics", powers: [
      ["Fighting skill", "Hand-to-hand technique"],
      ["Magic", "Sorcery and mystic power"],
      ["Mutant gift", "The X-gene. Mutants only"],
      ["Cosmic power", "Energy on a cosmic scale"],
      ["Tech & gear", "Suits, weapons and artifacts"],
      ["Healing factor", "Recovering mid-fight"],
      ["Willpower", "Refusing to stay down"],
      ["Worthiness", "Would the hammer move"],
    ], scale: [9999, 9999, 6], raw: comics.MARVEL },
  { id: "dc", name: "DC", kind: "comics", powers: [
      ["Fighting skill", "Hand-to-hand technique"],
      ["Detective work", "Solving it before the fight"],
      ["Prep time", "Give them a week"],
      ["Gadgets", "Gear, rings and artifacts"],
      ["Magic", "Sorcery and divine power"],
      ["Energy projection", "Heat vision, constructs and blasts"],
      ["Willpower", "What a power ring looks for"],
      ["Fear factor", "Who villains and heroes dread"],
    ], scale: [9999, 9999, 6], raw: comics.DC },
  { id: "comics", name: "Other comics", kind: "comics", powers: [
      ["Fighting skill", "Hand-to-hand technique"],
      ["Weapons", "Blades, guns and gear"],
      ["Healing factor", "Recovering mid-fight"],
      ["Flight", "Speed and control in the air"],
      ["Brutality", "How far they'll go"],
      ["Willpower", "Refusing to stay down"],
    ], scale: [9000, 9500, 6], raw: comics.COMICS },
  { id: "bluelock", name: "Blue Lock", kind: "football", powers: [], scale: [9999, 9999], raw: anime.BLUELOCK },
];
export const VERSE_BY_ID = new Map(VERSES.map((v) => [v.id, v]));

const ids = (kind: Verse["kind"]) => VERSES.filter((v) => v.kind === kind).map((v) => v.id);
export const POOLS = [
  { label: "All anime", verses: ids("anime") },
  { label: "All comics", verses: ids("comics") },
  { label: "Marvel only", verses: ["marvel"] },
  { label: "DC only", verses: ["dc"] },
  { label: "Everything", verses: [...ids("anime"), ...ids("comics")] },
];

/** Short name for a mix of verses, e.g. in the room header. */
export const poolLabel = (verses: string[]) =>
  verses.length === 1
    ? VERSE_BY_ID.get(verses[0])!.name
    : (POOLS.find((p) => p.verses.length === verses.length && p.verses.every((v) => verses.includes(v)))?.label ?? `${verses.length} verses`);

const FIGHT = ["captain", "strength", "speed", "durability", "iq", "battleiq", "hax", "support"] as const;
const FOOTBALL = ["Captain", "Shooting", "Pace", "Dribbling", "Passing", "Defending", "Physical", "Vision", "Ego", "Weapon", "Flow", "Super sub"];
const FIGHT_LABEL: Record<(typeof FIGHT)[number], string> = {
  captain: "Captain",
  strength: "Strength",
  speed: "Speed",
  durability: "Durability",
  iq: "IQ",
  battleiq: "Battle IQ",
  hax: "Power / hax",
  support: "Support",
};

export interface Fighter {
  id: string;
  name: string;
  title: string;
  verse: string;
  base: number[];
  powers: number[];
}

export const FIGHTERS: Fighter[] = VERSES.flatMap((v) =>
  v.raw
    .trim()
    .split("\n")
    .map((line) => {
      const [name, title, base, powers = ""] = line.split("|");
      const nums = (s: string) => (s ? s.split(" ").map(Number) : []);
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return { id: `${v.id}-${slug}`, name, title, verse: v.id, base: nums(base), powers: nums(powers) };
    }),
);
const FIGHTER_BY_ID = new Map(FIGHTERS.map((f) => [f.id, f]));

export const MIN_CATEGORIES = 3;
export const REROLL_OPTIONS = Array.from({ length: 16 }, (_, i) => i);
export const MAX_SCORE = 9999;
export const TEAM_SIZES = [3, 4, 5, 6, 8];
export const FICTION_DEFAULTS: FictionSettings = {
  verses: ["naruto"],
  off: [],
  rerolls: 3,
  judge: "stats",
  scoring: "total",
  mix: "scaled",
  teamSize: 5,
};

export interface Category {
  key: string;
  label: string;
  /** One of the verse's own powers. */
  power?: boolean;
  hint?: string;
}

/** Every category these verses offer, in draft order. */
export function allCategories(verses: string[]): Category[] {
  if (verses[0] === "bluelock") return FOOTBALL.map((label, i) => ({ key: `fb${i}`, label }));
  const only = verses.length === 1 ? VERSE_BY_ID.get(verses[0]) : undefined;
  return [
    ...FIGHT.slice(0, 7).map((key) => ({ key: key as string, label: key === "hax" && only?.haxLabel ? only.haxLabel : FIGHT_LABEL[key] })),
    ...(only?.powers ?? []).map(([label, hint], i) => ({ key: `p${i}`, label, hint, power: true })),
    { key: "support1", label: "Support 1" },
    { key: "support2", label: "Support 2" },
  ];
}

export const categories = (s: FictionSettings) => allCategories(s.verses).filter((c) => !s.off.includes(c.key));

export function sanitizeFiction(input: Partial<FictionSettings> | undefined): FictionSettings {
  const s = { ...FICTION_DEFAULTS, ...input };
  let verses = Array.isArray(s.verses) ? VERSES.map((v) => v.id).filter((id) => s.verses.includes(id)) : [];
  if (verses.includes("bluelock")) verses = ["bluelock"];
  if (!verses.length) verses = [...FICTION_DEFAULTS.verses];
  const all = allCategories(verses).map((c) => c.key);
  let off = Array.isArray(s.off) ? all.filter((k) => s.off.includes(k)) : [];
  if (all.length - off.length < MIN_CATEGORIES) off = [];
  return {
    verses,
    off,
    rerolls: REROLL_OPTIONS.includes(Number(s.rerolls)) ? Number(s.rerolls) : FICTION_DEFAULTS.rerolls,
    judge: s.judge === "ai" ? "ai" : "stats",
    scoring: s.scoring === "points" ? "points" : "total",
    mix: s.mix === "own" ? "own" : "scaled",
    teamSize: TEAM_SIZES.includes(Number(s.teamSize)) ? Number(s.teamSize) : FICTION_DEFAULTS.teamSize,
  };
}

const isScaled = (s: FictionSettings) => s.verses.length > 1 && s.mix === "scaled";

/** Fixed fraction per character and category, so two 88s don't tie at 9999 scale. */
function spread(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return (((h ^ (h >>> 15)) >>> 0) % 1000) / 1000 - 0.5;
}

/** Turns the 0-100 rating in the data into a 0-9999 score. Steep on purpose: an 80 is worth about half a 100. */
function score(rating: number, seed: string, max = MAX_SCORE, curve = 3) {
  if (rating <= 0) return 0;
  // Less than half a point either way, so nobody overtakes a higher rating.
  const r = rating >= 100 ? 100 : rating + spread(seed) * 0.9;
  return Math.max(1, Math.round(max * (r / 100) ** curve));
}

/** A fighter's score in one category, 0-9999. Scaled mixes cap the physical stats and hax at the verse's reach. */
export function statOf(f: Fighter, key: string, scaled: boolean): number {
  const seed = f.id + key.replace(/^support\d$/, "support");
  if (key.startsWith("fb")) return score(f.base[Number(key.slice(2))], seed);
  if (/^p\d$/.test(key)) return score(f.powers[Number(key.slice(1))], seed);
  const stat = key.replace(/\d$/, "") as (typeof FIGHT)[number];
  const raw = f.base[FIGHT.indexOf(stat)];
  const physical = stat === "strength" || stat === "speed" || stat === "durability";
  if (!scaled || !(physical || stat === "hax")) return score(raw, seed);
  const [body, hax, curve] = VERSE_BY_ID.get(f.verse)!.scale;
  return score(raw, seed, physical ? body : hax, curve);
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/** The rows a team is measured on: verse powers fold into power / hax, both supports count once. */
export function teamStats(s: FictionSettings): { key: string; label: string; keys: string[] }[] {
  const rows: { key: string; label: string; keys: string[] }[] = [];
  for (const c of categories(s)) {
    const group = c.power || c.key === "hax" ? "hax" : c.key.startsWith("support") ? "support" : c.key;
    const row = rows.find((r) => r.key === group);
    if (row) row.keys.push(c.key);
    else rows.push({ key: group, label: group === "support" || c.power ? FIGHT_LABEL[group as "hax" | "support"] : c.label, keys: [c.key] });
  }
  return rows;
}

const groupValue = (f: Fighter, keys: string[], scaled: boolean) => mean(keys.map((k) => statOf(f, k, scaled)));

export function overall(f: Fighter, s: FictionSettings) {
  return mean(teamStats(s).map((r) => groupValue(f, r.keys, isScaled(s))));
}

export const fighterById = (id: string) => FIGHTER_BY_ID.get(id);
export const fighterPool = (s: FictionSettings) => FIGHTERS.filter((f) => s.verses.includes(f.verse));

/** Undoes the curve, for prices and colours. */
export const outOf100 = (value: number) => 100 * Math.cbrt(value / MAX_SCORE);

// Ranking a whole pool happens several times per pick, so each settings object keeps its items.
const itemCache = new WeakMap<FictionSettings, Map<string, Item>>();

export function fighterItem(id: string, s: FictionSettings): Item | null {
  const f = FIGHTER_BY_ID.get(id);
  if (!f) return null;
  let items = itemCache.get(s);
  if (!items) itemCache.set(s, (items = new Map()));
  const known = items.get(id);
  if (known) return known;
  const rating = Math.round(overall(f, s));
  const item: Item = {
    id: f.id,
    name: f.name,
    sub: `${f.title} · ${VERSE_BY_ID.get(f.verse)!.name}`,
    tags: [f.verse],
    rating,
    price: Math.max(1, Math.round((Math.max(0, outOf100(rating) - 45) / 50) ** 2 * 16)),
  };
  items.set(id, item);
  return item;
}

export function fictionSlots(s: FictionSettings, teams: boolean): Slot[] {
  if (teams) return Array.from({ length: s.teamSize }, (_, i) => ({ role: "ovr", label: `Fighter ${i + 1}`, x: 0, y: 0 }));
  return categories(s).map((c) => ({ role: c.key, label: c.label, x: 0, y: 0 }));
}

/** What a fighter is worth in a slot: that category's number, or the overall rating on a team. */
export function slotValue(id: string, slot: Slot, s: FictionSettings): number {
  const f = FIGHTER_BY_ID.get(id);
  if (!f) return 0;
  return slot.role === "ovr" ? Math.round(overall(f, s)) : statOf(f, slot.role, isScaled(s));
}

/** Open slot where this fighter scores highest (-1 when the line-up is full). */
export function bestOpenSlot(d: DraftState, playerId: string, id: string, s: FictionSettings) {
  let best = -1;
  let top = -1;
  d.slots[playerId].forEach((slot, i) => {
    const v = d.teams[playerId][i] ? -1 : slotValue(id, slot, s);
    if (v > top) [best, top] = [i, v];
  });
  return best;
}

// ------------------------------------------------------------------ the scorecard
export interface FightRow {
  key: string;
  label: string;
  /** One entry per player id. itemId is missing on team averages. */
  cells: Record<string, { value: number; itemId?: string }>;
  winners: string[];
  note?: string;
}

export interface FightCard {
  by: "stats" | "ai";
  scoring: "total" | "points";
  rows: FightRow[];
  totals: Record<string, number>;
  points: Record<string, number>;
}

/** Rows straight from the character stats. The AI judge starts from these and replaces the numbers. */
export function statRows(room: Room): FightRow[] {
  const d = room.draft!;
  const s = room.settings.fiction!;
  if (room.settings.mode === "teams")
    return teamStats(s).map((row) => ({
      key: row.key,
      label: row.label,
      winners: [],
      cells: Object.fromEntries(
        d.order.map((pid) => {
          const team = d.teams[pid].flatMap((p) => (p ? [FIGHTER_BY_ID.get(p.itemId)!] : []));
          return [pid, { value: Math.round(mean(team.map((f) => groupValue(f, row.keys, isScaled(s))))) }];
        }),
      ),
    }));
  return d.slots[d.order[0]].map((slot, i) => ({
    key: slot.role,
    label: slot.label,
    winners: [],
    cells: Object.fromEntries(
      d.order.map((pid) => {
        const p = d.teams[pid][i];
        return [pid, p ? { value: slotValue(p.itemId, slot, s), itemId: p.itemId } : { value: 0 }];
      }),
    ),
  }));
}

/** Settles every row and ranks the players. Level rows give everyone tied a point; level cards go to the other measure. */
export function settle(rows: FightRow[], order: string[], scoring: FightCard["scoring"], average: boolean) {
  const totals: Record<string, number> = {};
  const points: Record<string, number> = Object.fromEntries(order.map((p) => [p, 0]));
  const settled = rows.map((row) => {
    const top = Math.max(...order.map((p) => row.cells[p].value));
    // Nobody wins a category that nobody could fill (0 v 0).
    const winners = top > 0 ? order.filter((p) => row.cells[p].value === top) : [];
    for (const w of winners) points[w]++;
    return { ...row, winners };
  });
  for (const p of order) {
    const values = rows.map((r) => r.cells[p].value);
    totals[p] = Math.round(average ? mean(values) : values.reduce((a, b) => a + b, 0));
  }
  const [first, second] = scoring === "points" ? [points, totals] : [totals, points];
  const ranking = [...order].sort((a, b) => first[b] - first[a] || second[b] - second[a]);
  return { rows: settled, totals, points, ranking };
}

export function fightResult(
  room: Room,
  o: { by: "stats" | "ai"; rows: FightRow[]; headline?: string; summary?: string; note?: string },
): JudgeResult {
  const scoring = room.settings.fiction!.scoring;
  const { ranking, ...card } = settle(o.rows, room.draft!.order, scoring, room.settings.mode === "teams");
  const name = (id: string) => room.members.find((m) => m.id === id)?.name ?? "Someone";
  const [a, b] = ranking;
  const measure = scoring === "points" ? card.points : card.totals;
  const n = (id: string) => measure[id].toLocaleString("en-US");
  const unit = scoring === "points" ? "categories" : "points";
  return {
    source: o.by === "ai" ? "ai" : "offline",
    headline: o.headline || (b ? `${name(a)} takes it, ${measure[a] === measure[b] ? `${n(a)} each on the tiebreak` : `${n(a)} to ${n(b)}`}` : `${name(a)} posts ${n(a)} ${unit}`),
    verdicts: [],
    ranking,
    panel: [],
    crossCheck: o.summary ?? "",
    finishedAt: Date.now(),
    note: o.note,
    fight: { by: o.by, scoring, ...card },
  };
}
