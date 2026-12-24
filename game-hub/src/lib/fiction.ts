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
  /** Teams mode: fighters per team. */
  teamSize: number;
}

interface Verse {
  id: string;
  name: string;
  kind: "anime" | "comics" | "football";
  /** The verse's own categories as [name, what it means], only used when it's the only verse in the draft. */
  powers: [string, string][];
  /** Merged drafts: how far this verse's physical stats and hax reach next to the others (1 = top). */
  body: number;
  hax: number;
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
    ], body: 0.91, hax: 0.94, raw: anime.NARUTO },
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
    ], body: 0.92, hax: 0.96, raw: anime.BLEACH },
  { id: "dragonball", name: "Dragon Ball Super", kind: "anime", powers: [
      ["Power level", "Raw output at full power"],
      ["Ki control", "Precision, sensing and efficiency"],
      ["Transformation", "Best form they reach"],
      ["Signature move", "Kamehameha, Final Flash, Hakai and the rest"],
      ["Martial arts", "Technique without the ki"],
      ["Potential", "How far they can still climb"],
      ["Regeneration", "Coming back from pieces"],
      ["Sensei", "Training others"],
    ], body: 1, hax: 0.92, raw: anime.DRAGONBALL },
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
    ], body: 0.9, hax: 0.88, raw: anime.ONEPIECE },
  { id: "jojo", name: "JoJo's Bizarre Adventure", kind: "anime", powers: [
      ["Stand power", "How hard the Stand hits"],
      ["Stand speed", "How fast it acts, time stop included"],
      ["Stand range", "How far it reaches"],
      ["Stand precision", "Fine control under pressure"],
      ["Potential", "New Acts, Requiem and evolution"],
      ["Golden heart", "Resolve and doing what's right"],
      ["Hamon & Spin", "Hamon, the Spin and Pillar Man powers"],
      ["Healing", "Closing wounds, their own or a friend's"],
    ], body: 0.74, hax: 0.98, haxLabel: "Stand ability / hax", raw: anime.JOJO },
  { id: "tokyorev", name: "Tokyo Revengers", kind: "anime", powers: [
      ["Brawling", "One on one, fists only"],
      ["Charisma", "Who follows them, and why"],
      ["Gang", "Strength of the crew behind them"],
      ["Loyalty", "Would they ever switch sides"],
      ["Vice captain", "Holding the gang together as number two"],
      ["Dirty fighting", "Weapons, ambushes and numbers"],
      ["Willpower", "Staying on their feet"],
      ["Dark impulse", "What happens when they snap"],
    ], body: 0.42, hax: 0.4, raw: anime.TOKYOREV },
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
    ], body: 0.7, hax: 0.7, raw: anime.DEMONSLAYER },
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
    ], body: 0.83, hax: 0.96, raw: anime.JJK },
  { id: "opm", name: "One Punch Man", kind: "anime", powers: [
      ["Hero rank", "Standing in the Hero Association"],
      ["Disaster level", "The threat they'd be rated as"],
      ["Martial arts", "Trained technique"],
      ["Psychic power", "Espers and energy"],
      ["Tech", "Cyborg parts, robots and gadgets"],
      ["Limit break", "Growing past their limiter"],
      ["Regeneration", "Recovering from anything"],
      ["Willpower", "Standing up when it's hopeless"],
    ], body: 0.97, hax: 0.86, raw: anime.OPM },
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
    ], body: 0.8, hax: 0.85, raw: anime.MHA },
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
    ], body: 0.79, hax: 0.9, raw: anime.HXH },
  { id: "marvel", name: "Marvel", kind: "comics", powers: [
      ["Fighting skill", "Hand-to-hand technique"],
      ["Magic", "Sorcery and mystic power"],
      ["Mutant gift", "The X-gene. Mutants only"],
      ["Cosmic power", "Energy on a cosmic scale"],
      ["Tech & gear", "Suits, weapons and artifacts"],
      ["Healing factor", "Recovering mid-fight"],
      ["Willpower", "Refusing to stay down"],
      ["Worthiness", "Would the hammer move"],
    ], body: 0.99, hax: 1, raw: comics.MARVEL },
  { id: "dc", name: "DC", kind: "comics", powers: [
      ["Fighting skill", "Hand-to-hand technique"],
      ["Detective work", "Solving it before the fight"],
      ["Prep time", "Give them a week"],
      ["Gadgets", "Gear, rings and artifacts"],
      ["Magic", "Sorcery and divine power"],
      ["Energy projection", "Heat vision, constructs and blasts"],
      ["Willpower", "What a power ring looks for"],
      ["Fear factor", "Who villains and heroes dread"],
    ], body: 1, hax: 1, raw: comics.DC },
  { id: "comics", name: "Other comics", kind: "comics", powers: [
      ["Fighting skill", "Hand-to-hand technique"],
      ["Weapons", "Blades, guns and gear"],
      ["Healing factor", "Recovering mid-fight"],
      ["Flight", "Speed and control in the air"],
      ["Brutality", "How far they'll go"],
      ["Willpower", "Refusing to stay down"],
    ], body: 0.95, hax: 0.97, raw: comics.COMICS },
  { id: "bluelock", name: "Blue Lock", kind: "football", powers: [], body: 1, hax: 1, raw: anime.BLUELOCK },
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
export const REROLL_OPTIONS = [0, 1, 2, 3, 5, 8];
export const TEAM_SIZES = [3, 4, 5, 6, 8];
export const FICTION_DEFAULTS: FictionSettings = {
  verses: ["naruto"],
  off: [],
  rerolls: 3,
  judge: "stats",
  scoring: "total",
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
    teamSize: TEAM_SIZES.includes(Number(s.teamSize)) ? Number(s.teamSize) : FICTION_DEFAULTS.teamSize,
  };
}

/** A fighter's number in one category. Merged drafts scale the physical stats and hax to the verse's reach. */
export function statOf(f: Fighter, key: string, merged: boolean): number {
  if (key.startsWith("fb")) return f.base[Number(key.slice(2))];
  if (/^p\d$/.test(key)) return f.powers[Number(key.slice(1))];
  const stat = key.replace(/\d$/, "") as (typeof FIGHT)[number];
  const raw = f.base[FIGHT.indexOf(stat)];
  if (!merged) return raw;
  const v = VERSE_BY_ID.get(f.verse)!;
  if (stat === "hax") return Math.round(raw * v.hax);
  return stat === "strength" || stat === "speed" || stat === "durability" ? Math.round(raw * v.body) : raw;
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

const groupValue = (f: Fighter, keys: string[], merged: boolean) => mean(keys.map((k) => statOf(f, k, merged)));

export function overall(f: Fighter, s: FictionSettings) {
  return mean(teamStats(s).map((r) => groupValue(f, r.keys, s.verses.length > 1)));
}

export const fighterById = (id: string) => FIGHTER_BY_ID.get(id);
export const fighterPool = (s: FictionSettings) => FIGHTERS.filter((f) => s.verses.includes(f.verse));

export function fighterItem(id: string, s: FictionSettings): Item | null {
  const f = FIGHTER_BY_ID.get(id);
  if (!f) return null;
  const rating = Math.round(overall(f, s));
  return {
    id: f.id,
    name: f.name,
    sub: `${f.title} · ${VERSE_BY_ID.get(f.verse)!.name}`,
    tags: [f.verse],
    rating,
    price: Math.max(1, Math.round((Math.max(0, rating - 45) / 50) ** 2 * 16)),
  };
}

export function fictionSlots(s: FictionSettings, teams: boolean): Slot[] {
  if (teams) return Array.from({ length: s.teamSize }, (_, i) => ({ role: "ovr", label: `Fighter ${i + 1}`, x: 0, y: 0 }));
  return categories(s).map((c) => ({ role: c.key, label: c.label, x: 0, y: 0 }));
}

/** What a fighter is worth in a slot: that category's number, or the overall rating on a team. */
export function slotValue(id: string, slot: Slot, s: FictionSettings): number {
  const f = FIGHTER_BY_ID.get(id);
  if (!f) return 0;
  return slot.role === "ovr" ? Math.round(overall(f, s)) : statOf(f, slot.role, s.verses.length > 1);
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

const r1 = (n: number) => Math.round(n * 10) / 10;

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
          return [pid, { value: r1(mean(team.map((f) => groupValue(f, row.keys, s.verses.length > 1)))) }];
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
    totals[p] = r1(average ? mean(values) : values.reduce((a, b) => a + b, 0));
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
  const unit = scoring === "points" ? "categories" : "points";
  return {
    source: o.by === "ai" ? "ai" : "offline",
    headline: o.headline || (b ? `${name(a)} takes it, ${measure[a] === measure[b] ? `${measure[a]} each on the tiebreak` : `${measure[a]} to ${measure[b]}`}` : `${name(a)} posts ${measure[a]} ${unit}`),
    verdicts: [],
    ranking,
    panel: [],
    crossCheck: o.summary ?? "",
    finishedAt: Date.now(),
    note: o.note,
    fight: { by: o.by, scoring, ...card },
  };
}
