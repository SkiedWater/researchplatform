import "server-only";
import { randomUUID } from "crypto";
import { HttpError } from "./auth";
import { getStore } from "./store";
import {
  FOOTBALLERS,
  filteredFootballers,
  inCategory,
  matchFilters,
  rollableCategories,
  priceFor,
} from "./football";
import { FORMATIONS, customSlots, fitsRole } from "./formations";
import { getItem, slotFit, SNAKE_TURN } from "./items";
import type { DraftState, Item, Member, Profile, Room, Settings } from "./types";

export const MAX_PLAYERS = 8;

export const DEFAULT_SETTINGS: Settings = {
  topic: "football",
  customTopic: "",
  mode: "snake",
  formation: "4-3-3",
  customSlots: 6,
  filters: { eras: [], leagues: [], clubs: [], nations: [], legendsOnly: false },
  budget: 50,
  pickTimer: 60,
  marketSize: 8,
};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function member(p: Profile): Member {
  const now = Date.now();
  return { id: p.id, name: p.username, avatar: p.avatar, color: p.color, joinedAt: now, lastSeen: now };
}

function sys(room: Room, text: string) {
  room.chat.push({ id: randomUUID(), by: "system", text, at: Date.now(), system: true });
  if (room.chat.length > 60) room.chat = room.chat.slice(-60);
}

export async function createRoom(host: Profile): Promise<Room> {
  const store = getStore();
  for (let i = 0; i < 20; i++) {
    const code = Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
    const now = Date.now();
    const room: Room = {
      code,
      hostId: host.id,
      createdAt: now,
      updatedAt: now,
      version: 1,
      members: [member(host)],
      phase: "lobby",
      settings: structuredClone(DEFAULT_SETTINGS),
      pool: [],
      poolMeta: null,
      draft: null,
      results: null,
      error: null,
      chat: [],
    };
    sys(room, `${host.username} opened the room`);
    if (await store.insertRoom(room)) return room;
  }
  throw new HttpError(503, "Couldn't allocate a room code, try again.");
}

/** Load → mutate → compare-and-swap, retrying on conflicts. Mutator returns false for "no change". */
export async function mutateRoom(code: string, fn: (room: Room) => boolean | void): Promise<Room> {
  const store = getStore();
  for (let attempt = 0; attempt < 10; attempt++) {
    const room = await store.getRoom(code);
    if (!room) throw new HttpError(404, "Room not found. Check the code?");
    const before = room.version;
    if (fn(room) === false) return room;
    room.version = before + 1;
    room.updatedAt = Date.now();
    if (await store.replaceRoom(room, before)) return room;
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 120));
  }
  throw new HttpError(409, "Too many people clicking at once — try again.");
}

// ---------------------------------------------------------------- settings
export function sanitizeSettings(input: Partial<Settings>, cur: Settings): Settings {
  const s = { ...cur, ...input };
  const strArr = (v: unknown, max = 40) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max) : [];
  return {
    topic: s.topic === "custom" ? "custom" : "football",
    customTopic: String(s.customTopic ?? "").slice(0, 120),
    mode: s.mode === "budget" ? "budget" : "snake",
    formation: FORMATIONS[s.formation] ? s.formation : "4-3-3",
    customSlots: Math.min(11, Math.max(3, Math.round(Number(s.customSlots) || 6))),
    filters: {
      eras: strArr(s.filters?.eras),
      leagues: strArr(s.filters?.leagues),
      clubs: strArr(s.filters?.clubs),
      nations: strArr(s.filters?.nations),
      legendsOnly: !!s.filters?.legendsOnly,
    },
    budget: Math.min(500, Math.max(10, Math.round(Number(s.budget) || 50))),
    pickTimer: [0, 30, 45, 60, 90, 120].includes(Number(s.pickTimer)) ? Number(s.pickTimer) : 60,
    marketSize: Math.min(12, Math.max(4, Math.round(Number(s.marketSize) || 8))),
  };
}

// ---------------------------------------------------------------- draft setup
function slotsFor(room: Room) {
  if (room.settings.topic === "football") return FORMATIONS[room.settings.formation];
  return customSlots(room.poolMeta?.slotLabels ?? []);
}

/** Checks the pool is big enough; throws a friendly error if not. */
export function validateFootballPool(room: Room) {
  const { settings, members } = room;
  const slots = FORMATIONS[settings.formation];
  if (settings.mode === "budget") return;
  const pool = filteredFootballers(settings.filters);
  const need = members.length * slots.length + members.length * 2;
  if (pool.length < need)
    throw new HttpError(
      400,
      `Only ${pool.length} players match those filters — ${members.length} drafters need at least ${need}. Loosen the filters.`,
    );
  const gks = pool.filter((f) => f.positions.includes("GK")).length;
  if (gks < members.length)
    throw new HttpError(400, `Only ${gks} goalkeepers match those filters — add another era/league/club.`);
}

export function beginDraft(room: Room) {
  const slots = slotsFor(room);
  const order = shuffle(room.members.map((m) => m.id));
  const n = order.length;
  const draft: DraftState = {
    slots,
    order,
    pickNo: 0,
    totalPicks: n * slots.length,
    deadline: null,
    teams: Object.fromEntries(order.map((id) => [id, slots.map(() => null)])),
    budgets: Object.fromEntries(order.map((id) => [id, room.settings.budget])),
    round: 0,
    market: null,
    locked: {},
    feed: [],
  };
  room.draft = draft;
  room.phase = "drafting";
  room.results = null;
  room.error = null;
  if (room.settings.mode === "budget") startBudgetRound(room);
  else setDeadline(room);
  sys(room, `Draft started — ${room.settings.mode === "budget" ? "budget mode" : "snake draft"}, ${slots.length} picks each`);
}

function setDeadline(room: Room) {
  const t = room.settings.pickTimer;
  room.draft!.deadline = t ? Date.now() + t * 1000 : null;
}

// ---------------------------------------------------------------- snake mode
export function takenIds(room: Room) {
  const s = new Set<string>();
  for (const picks of Object.values(room.draft?.teams ?? {})) for (const p of picks) if (p) s.add(p.itemId);
  return s;
}

function snakePool(room: Room): Item[] {
  if (room.settings.topic === "football")
    return filteredFootballers(room.settings.filters)
      .map((f) => getItem(room, f.id))
      .filter((x): x is Item => !!x);
  return room.pool;
}

function bestAutoPick(room: Room, playerId: string, candidates: Item[], maxPrice = Infinity) {
  const d = room.draft!;
  const team = d.teams[playerId];
  const empty = team.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
  let best: { item: Item; slot: number; score: number } | null = null;
  for (const it of candidates) {
    if (it.price > maxPrice) continue;
    for (const i of empty) {
      const score = it.rating * slotFit(it, d.slots[i], room.settings.topic) + Math.random() * 0.5;
      if (!best || score > best.score) best = { item: it, slot: i, score };
    }
  }
  return best;
}

function commitSnakePick(room: Room, playerId: string, itemId: string, slot: number, auto = false) {
  const d = room.draft!;
  d.teams[playerId][slot] = { itemId, round: Math.floor(d.pickNo / d.order.length), auto };
  d.feed.push({ by: playerId, itemId, slot, round: Math.floor(d.pickNo / d.order.length), auto, at: Date.now() });
  if (d.feed.length > 200) d.feed = d.feed.slice(-200);
  d.pickNo++;
  if (d.pickNo >= d.totalPicks) {
    room.phase = "judging";
    d.deadline = null;
    sys(room, "Draft complete — the judges are deliberating…");
  } else setDeadline(room);
}

export function snakePick(room: Room, playerId: string, itemId: string, slot: number) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d || room.settings.mode !== "snake") throw new HttpError(400, "Not drafting.");
  if (SNAKE_TURN(d.order, d.pickNo) !== playerId) throw new HttpError(403, "Not your turn.");
  if (takenIds(room).has(itemId)) throw new HttpError(409, "Already taken — pick someone else.");
  const item = getItem(room, itemId);
  if (!item) throw new HttpError(400, "Unknown pick.");
  if (room.settings.topic === "football") {
    const f = FOOTBALLERS.find((x) => x.id === itemId);
    if (!f || !matchFilters(f, room.settings.filters)) throw new HttpError(400, "That player isn't in this draft pool.");
  }
  const team = d.teams[playerId];
  if (!Number.isInteger(slot) || slot < 0 || slot >= team.length || team[slot])
    throw new HttpError(400, "That slot is already filled.");
  commitSnakePick(room, playerId, itemId, slot);
}

function autoSnake(room: Room) {
  const d = room.draft!;
  const pid = SNAKE_TURN(d.order, d.pickNo);
  const taken = takenIds(room);
  const best = bestAutoPick(room, pid, snakePool(room).filter((i) => !taken.has(i.id)));
  if (best) commitSnakePick(room, pid, best.item.id, best.slot, true);
}

// ---------------------------------------------------------------- budget mode
function sampleMarket(cands: Item[], size: number): Item[] {
  const byRating = shuffle(cands).sort((a, b) => b.rating - a.rating);
  const top = shuffle(byRating.slice(0, Math.ceil(byRating.length / 3)));
  const mid = shuffle(byRating.slice(Math.ceil(byRating.length / 3), Math.ceil((byRating.length * 2) / 3)));
  const low = shuffle(byRating.slice(Math.ceil((byRating.length * 2) / 3)));
  const out: Item[] = [];
  const take = (arr: Item[], k: number) => {
    for (const it of arr) {
      if (out.length >= size || k <= 0) break;
      if (!out.includes(it)) {
        out.push(it);
        k--;
      }
    }
  };
  take(top, Math.ceil(size * 0.35));
  take(mid, Math.ceil(size * 0.35));
  take(low, size);
  take(byRating, size);
  return out.sort((a, b) => b.price - a.price || b.rating - a.rating);
}

function startBudgetRound(room: Room) {
  const d = room.draft!;
  const slot = d.slots[d.round];
  const size = room.settings.marketSize;
  let category = "Anything goes";
  let market: Item[] = [];

  if (room.settings.topic === "football") {
    const cats = shuffle(rollableCategories(room.settings.filters));
    const all = FOOTBALLERS.map((f) => ({ f, it: getItem(room, f.id)! }));
    for (const c of cats) {
      const cands = all.filter(({ f }) => inCategory(f, c) && fitsRole(f.positions, slot.role)).map((x) => x.it);
      if (cands.length >= Math.min(4, size)) {
        category = c.label;
        market = sampleMarket(cands, size);
        break;
      }
    }
    if (!market.length) {
      market = sampleMarket(all.filter(({ f }) => fitsRole(f.positions, slot.role)).map((x) => x.it), size);
    }
    // Always leave a bargain (≤ $3) on the table so nobody gets stuck.
    if (!market.some((m) => m.price <= 3)) {
      const cheap = shuffle(
        all.filter(({ f }) => priceFor(f.rating) <= 3 && fitsRole(f.positions, slot.role)).map((x) => x.it),
      ).find((c) => !market.includes(c));
      if (cheap) {
        if (market.length < size) market.push(cheap);
        else market[market.length - 1] = cheap;
      }
    }
  } else {
    const forSlot = room.pool.filter((p) => (p.slotHint ?? "").toLowerCase() === slot.label.toLowerCase());
    const base = forSlot.length >= 4 ? forSlot : room.pool;
    const tags = shuffle([...new Set(base.flatMap((p) => p.tags))]);
    for (const t of tags) {
      const c = base.filter((p) => p.tags.includes(t));
      if (c.length >= Math.min(4, size)) {
        category = t;
        market = sampleMarket(c, size);
        break;
      }
    }
    if (!market.length) market = sampleMarket(base, size);
    if (!market.some((m) => m.price <= 2)) {
      const cheap = [...base].sort((a, b) => a.price - b.price)[0];
      if (cheap && !market.includes(cheap)) {
        if (market.length < size) market.push(cheap);
        else market[market.length - 1] = cheap;
      }
    }
  }

  d.market = { category, itemIds: market.map((m) => m.id) };
  d.locked = Object.fromEntries(d.order.map((id) => [id, null]));
  setDeadline(room);
}

function maxSpend(room: Room, playerId: string) {
  const d = room.draft!;
  const remainingAfter = d.slots.length - d.round - 1;
  const minPrice = 1;
  return d.budgets[playerId] - remainingAfter * minPrice;
}

export function budgetLock(room: Room, playerId: string, itemId: string | null) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d || room.settings.mode !== "budget" || !d.market)
    throw new HttpError(400, "Not drafting.");
  if (!(playerId in d.locked)) throw new HttpError(403, "You're not in this draft.");
  if (itemId === null) {
    d.locked[playerId] = null;
    return;
  }
  if (!d.market.itemIds.includes(itemId)) throw new HttpError(400, "That pick isn't in this round's market.");
  const item = getItem(room, itemId)!;
  const cheapest = Math.min(...d.market.itemIds.map((id) => getItem(room, id)?.price ?? 99));
  // The cheapest option is always allowed so a broke player is never stuck.
  if (item.price > maxSpend(room, playerId) && item.price > cheapest)
    throw new HttpError(400, `Too expensive — you need at least $1 for each remaining slot.`);
  d.locked[playerId] = itemId;
  if (Object.values(d.locked).every((v) => v)) resolveBudgetRound(room);
}

function resolveBudgetRound(room: Room) {
  const d = room.draft!;
  const market = d.market!.itemIds.map((id) => getItem(room, id)!).filter(Boolean);
  for (const pid of d.order) {
    let itemId = d.locked[pid];
    let auto = false;
    if (!itemId) {
      auto = true;
      const cap = maxSpend(room, pid);
      const affordable = market.filter((m) => m.price <= cap);
      // Autopick: best value (rating per dollar weighted toward quality)
      const pick =
        affordable.sort((a, b) => b.rating - a.rating)[0] ??
        [...market].sort((a, b) => a.price - b.price)[0];
      itemId = pick.id;
    }
    const item = getItem(room, itemId)!;
    d.teams[pid][d.round] = { itemId, round: d.round, auto };
    d.budgets[pid] = Math.max(0, d.budgets[pid] - item.price);
    d.feed.push({ by: pid, itemId, slot: d.round, round: d.round, auto, at: Date.now() });
  }
  d.pickNo += d.order.length;
  d.round++;
  if (d.round >= d.slots.length) {
    room.phase = "judging";
    d.market = null;
    d.deadline = null;
    sys(room, "Draft complete — the judges are deliberating…");
  } else startBudgetRound(room);
}

// ---------------------------------------------------------------- timers
/** Applies any expired deadlines. Returns true if the room changed. */
export function tick(room: Room, now = Date.now()) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d?.deadline || now < d.deadline) return false;
  if (room.settings.mode === "snake") autoSnake(room);
  else resolveBudgetRound(room);
  return true;
}

export function forceAdvance(room: Room) {
  if (room.phase !== "drafting" || !room.draft) throw new HttpError(400, "Not drafting.");
  if (room.settings.mode === "snake") autoSnake(room);
  else resolveBudgetRound(room);
}

// ---------------------------------------------------------------- membership & misc
export function join(room: Room, p: Profile) {
  const existing = room.members.find((m) => m.id === p.id);
  if (existing) {
    existing.name = p.username;
    existing.avatar = p.avatar;
    existing.color = p.color;
    existing.lastSeen = Date.now();
    return;
  }
  if (room.phase !== "lobby") throw new HttpError(409, "This game already started — you can watch, and join the next one.");
  if (room.members.length >= MAX_PLAYERS) throw new HttpError(409, `Room is full (${MAX_PLAYERS} max).`);
  room.members.push(member(p));
  sys(room, `${p.username} joined`);
}

export function leave(room: Room, playerId: string) {
  const m = room.members.find((x) => x.id === playerId);
  if (!m) return false;
  if (room.phase !== "lobby" && room.phase !== "results") {
    sys(room, `${m.name} left — the timer will autopick for them`);
    if (room.hostId === playerId) {
      const next = room.members.find((x) => x.id !== playerId);
      if (next) room.hostId = next.id;
    }
    return;
  }
  room.members = room.members.filter((x) => x.id !== playerId);
  sys(room, `${m.name} left`);
  if (room.hostId === playerId && room.members[0]) {
    room.hostId = room.members[0].id;
    sys(room, `${room.members[0].name} is now the host`);
  }
}

export function chat(room: Room, p: Profile, text: string) {
  const t = text.trim().slice(0, 200);
  if (!t) return false;
  room.chat.push({ id: randomUUID(), by: p.id, text: t, at: Date.now() });
  if (room.chat.length > 60) room.chat = room.chat.slice(-60);
}

export function resetToLobby(room: Room) {
  room.phase = "lobby";
  room.draft = null;
  room.results = null;
  room.error = null;
  // Drop members who left mid-game? Keep everyone; host can kick.
  sys(room, "Back to the lobby — set up the next one");
}

/** Hide other players' locked-but-unrevealed budget picks. */
export function viewFor(room: Room, viewerId: string | null): Room {
  if (!room.draft?.locked) return room;
  const v = structuredClone(room);
  for (const pid of Object.keys(v.draft!.locked)) {
    if (pid !== viewerId && v.draft!.locked[pid]) v.draft!.locked[pid] = "hidden";
  }
  return v;
}
