import "server-only";
import { randomUUID } from "crypto";
import { HttpError } from "./auth";
import { getStore } from "./store";
import { FOOTBALLERS, filteredFootballers, matchFilters } from "./football";
import { FORMATIONS, canPlay, customSlots, simplePos } from "./formations";
import { bestOpenSlot, fictionSlots, fighterPool, sanitizeFiction, slotValue } from "./fiction";
import { auctionSections, fitsSlot, getItem, isAuction, slotFit, slotSection, SNAKE_TURN } from "./items";
import { PRESET_BY_ID } from "./presets";
import type { DraftState, Item, Member, PickTag, Profile, Room, Settings, Slot } from "./types";

export const MAX_PLAYERS = 8;

export const DEFAULT_SETTINGS: Settings = {
  topic: "football",
  customTopic: "",
  mode: "snake",
  customSlots: 6,
  preset: "",
  maxPlayers: 8,
  filters: { scope: "alltime", eras: [], leagues: [], clubs: [], nations: [], legendsOnly: false },
  budget: 50,
  pickTimer: 60,
  bidTimer: 12,
};

/** Rerolls each player gets for the auction lots they open. */
export const AUCTION_SKIPS = 3;
/** A bid tops the lot clock back up to at least this many seconds. */
const BID_EXTEND = 7;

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

export async function createRoom(host: Profile, initial?: Partial<Settings>): Promise<Room> {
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
      settings: sanitizeSettings(initial ?? {}, structuredClone(DEFAULT_SETTINGS)),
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
    // Imposter rooms share the table; this API only handles draft rooms.
    if (!room || "game" in room) throw new HttpError(404, "Room not found. Check the code?");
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
  const preset = s.topic === "custom" ? PRESET_BY_ID.get(String(s.preset ?? "")) : undefined;
  const strArr = (v: unknown, max = 40) =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max) : [];
  const topic = s.topic === "custom" || s.topic === "fiction" ? s.topic : "football";
  return {
    topic,
    fiction: topic === "fiction" ? sanitizeFiction(s.fiction) : undefined,
    customTopic: preset ? preset.prompt : String(s.customTopic ?? "").slice(0, 120),
    preset: preset?.id ?? "",
    maxPlayers: Math.min(MAX_PLAYERS, Math.max(2, Math.round(Number(s.maxPlayers) || MAX_PLAYERS))),
    mode: s.mode === "teams" && topic === "fiction" ? "teams" : s.mode === "auction" ? "auction" : "snake",
    customSlots: Math.min(11, Math.max(3, Math.round(Number(s.customSlots) || 6))),
    filters: {
      scope: s.filters?.scope === "era" || s.filters?.scope === "current" ? s.filters.scope : "alltime",
      eras: strArr(s.filters?.eras),
      leagues: strArr(s.filters?.leagues),
      clubs: strArr(s.filters?.clubs),
      nations: strArr(s.filters?.nations),
      legendsOnly: !!s.filters?.legendsOnly,
    },
    budget: Math.min(500, Math.max(10, Math.round(Number(s.budget) || 50))),
    pickTimer: [0, 30, 45, 60, 90, 120].includes(Number(s.pickTimer)) ? Number(s.pickTimer) : 60,
    bidTimer: [8, 12, 15, 20, 30].includes(Number(s.bidTimer)) ? Number(s.bidTimer) : 12,
  };
}

export function setFormation(room: Room, playerId: string, formation: string) {
  if (room.phase !== "lobby") throw new HttpError(400, "Formations lock once the draft starts.");
  const m = room.members.find((x) => x.id === playerId);
  if (!m) throw new HttpError(403, "Join the room first.");
  if (!FORMATIONS[formation]) throw new HttpError(400, "Unknown formation.");
  m.formation = formation;
}

// ---------------------------------------------------------------- draft setup
const formationOf = (m: Member | undefined) => (m?.formation && FORMATIONS[m.formation] ? m.formation : "4-3-3");

function slotsFor(room: Room, playerId: string): Slot[] {
  if (room.settings.topic === "football") return FORMATIONS[formationOf(room.members.find((m) => m.id === playerId))];
  if (room.settings.topic === "fiction") return fictionSlots(room.settings.fiction!, room.settings.mode === "teams");
  return customSlots(room.poolMeta?.slotLabels ?? []);
}

/** Checks the pool is big enough; throws a friendly error if not. */
export function validateFootballPool(room: Room) {
  const { settings, members } = room;
  if (settings.filters.scope === "era" && !settings.filters.eras.length)
    throw new HttpError(400, "Era mode: pick at least one era.");
  const pool = filteredFootballers(settings.filters);
  const slots = members.flatMap((m) => FORMATIONS[formationOf(m)]);
  const need = slots.length + members.length * 2;
  if (pool.length < need)
    throw new HttpError(
      400,
      `Only ${pool.length} players match those filters — ${members.length} drafters need at least ${need}. Loosen the filters.`,
    );
  // Every simplified position needs enough natural options.
  const needBy = new Map<string, number>();
  for (const sl of slots) needBy.set(simplePos(sl.role), (needBy.get(simplePos(sl.role)) ?? 0) + 1);
  for (const [pos, n] of needBy) {
    const have = pool.filter((f) => canPlay(f.positions, pos)).length;
    if (have < n)
      throw new HttpError(400, `Only ${have} ${pos}s match those filters but your formations need ${n} — loosen the filters.`);
  }
}

export function beginDraft(room: Room) {
  const order = shuffle(room.members.map((m) => m.id));
  const slots = Object.fromEntries(order.map((id) => [id, slotsFor(room, id)]));
  const draft: DraftState = {
    slots,
    order,
    pickNo: 0,
    totalPicks: order.reduce((n, id) => n + slots[id].length, 0),
    deadline: null,
    teams: Object.fromEntries(order.map((id) => [id, slots[id].map(() => null)])),
    budgets: Object.fromEntries(order.map((id) => [id, room.settings.budget])),
    auction: null,
    feed: [],
  };
  room.draft = draft;
  room.phase = "drafting";
  room.results = null;
  room.error = null;
  const skips = room.settings.fiction?.rerolls ?? AUCTION_SKIPS;
  if (isAuction(room.settings.mode)) {
    draft.auction = {
      section: 0,
      sections: auctionSections(room),
      lot: null,
      lotNo: 0,
      seen: [],
      turn: 0,
      skips: Object.fromEntries(order.map((id) => [id, skips])),
      last: null,
    };
    sys(room, `Auction started — $${room.settings.budget} each. Take turns opening the bidding; ${skips} skips each`);
    nextLot(room);
  } else {
    if (room.settings.topic === "fiction") {
      draft.roll = { itemId: "", seen: [], rerolls: Object.fromEntries(order.map((id) => [id, skips])) };
      rollFighter(room);
    }
    setDeadline(room);
    sys(room, `Snake draft started — ${Math.round(draft.totalPicks / order.length)} picks each`);
  }
}

function setDeadline(room: Room) {
  const t = room.settings.pickTimer;
  room.draft!.deadline = t ? Date.now() + t * 1000 : null;
}

function finishDraft(room: Room) {
  const d = room.draft!;
  room.phase = "judging";
  room.jobAt = Date.now();
  d.deadline = null;
  if (d.auction) d.auction.lot = null;
  sys(room, "Draft complete — the judges are deliberating…");
}

function record(room: Room, playerId: string, itemId: string, slot: number, auto = false, price?: number) {
  const d = room.draft!;
  const round = Math.floor(d.pickNo / d.order.length);
  d.teams[playerId][slot] = { itemId, round, auto };
  const { tag, note } = commentary(room, playerId, itemId, slot, auto, price);
  d.feed.push({ by: playerId, itemId, slot, round, auto, price, at: Date.now(), tag, note });
  if (d.feed.length > 200) d.feed = d.feed.slice(-200);
  d.pickNo++;
}

// ---------------------------------------------------------------- pick commentary
/**
 * Tags a pick by comparing where it went with how it's rated.
 * Snake: its rating rank in the whole pool vs the pick number. Auction: price paid vs its listed value.
 */
export function pickTag(o: { pickNo: number; players: number; rank: number; auto: boolean; price?: number; value?: number }): PickTag {
  if (o.auto) return "Autopick";
  if (o.pickNo === 0) return "Opener";
  if (o.price !== undefined && o.value) {
    const ratio = o.price / o.value;
    if (ratio <= 0.5) return "Steal";
    if (ratio <= 0.85) return "Value";
    if (ratio >= 1.6) return "Reach";
    return "Solid";
  }
  const expected = o.pickNo + 1;
  // a steal needs time to slip, so never in the first round
  if (o.pickNo >= o.players && o.rank * 2 <= expected) return "Steal";
  if (o.rank <= expected * 0.8) return "Value";
  if (o.rank > expected * 2 + o.players * 2) return "Reach";
  return "Solid";
}

/** Fiction snake: tags a placement by the score it puts on the board, out of 9999. */
const placementTag = (worth: number, pickNo: number, auto: boolean): PickTag =>
  auto ? "Autopick" : pickNo === 0 ? "Opener" : worth >= 8000 ? "Steal" : worth >= 5000 ? "Value" : worth >= 2000 ? "Solid" : "Reach";

function commentary(room: Room, playerId: string, itemId: string, slot: number, auto: boolean, price?: number) {
  const d = room.draft!;
  const it = getItem(room, itemId);
  const rank = it ? poolItems(room).filter((x) => x.rating > it.rating).length + 1 : 1;
  const auction = isAuction(room.settings.mode);
  const worth = room.settings.topic === "fiction" && !auction ? slotValue(itemId, d.slots[playerId][slot], room.settings.fiction!) : null;
  const tag =
    worth !== null
      ? placementTag(worth, d.pickNo, auto)
      : pickTag({ pickNo: d.pickNo, players: d.order.length, rank, auto, price: auction ? price : undefined, value: auction ? it?.price : undefined });
  const who = room.members.find((m) => m.id === playerId)?.name ?? "Someone";
  const name = it?.name ?? "that pick";
  const n = d.pickNo + 1;
  const spot = d.slots[playerId]?.[slot]?.label ?? "the team";
  const paid = auction && price !== undefined ? ` for $${price}` : "";
  const note: Record<PickTag, string> = {
    Opener: `${who} opens with ${name}. The first pick sets the tone for everyone else.`,
    Steal: auction ? `${name}${paid} is a steal. Nobody pushed the price.` : `${name} still on the board at pick ${n}. That should have gone a round earlier.`,
    Value: auction ? `${name}${paid}, under what it's worth. Good business.` : `Good value. ${name} is rated above where it went.`,
    Solid: `${name} fills ${spot}. Sensible, no fuss.`,
    Reach: auction ? `${name}${paid} is an overpay. That budget could have bought more.` : `${name} at pick ${n} is early. Higher-rated options were still there.`,
    Autopick: `The clock ran out, so ${name} went to ${who} automatically.`,
  };
  // Characters are dealt at random, so the call is about where they were put, not how early they went.
  if (worth !== null) {
    note.Opener = `${who} opens with ${name} at ${spot}, worth ${worth}.`;
    note.Steal = `${name} at ${spot} for ${worth}. Good luck beating that.`;
    note.Value = `${name} brings ${worth} to ${spot}. Smart spot.`;
    note.Solid = `${name} fills ${spot} with ${worth}. Beatable, but it holds.`;
    note.Reach = `${name} at ${spot} is only worth ${worth}. That one could cost the category.`;
  }
  return { tag, note: note[tag] };
}

// ---------------------------------------------------------------- snake mode
export function takenIds(room: Room) {
  const s = new Set<string>();
  for (const picks of Object.values(room.draft?.teams ?? {})) for (const p of picks) if (p) s.add(p.itemId);
  return s;
}

function poolItems(room: Room): Item[] {
  if (room.settings.topic === "football")
    return filteredFootballers(room.settings.filters)
      .map((f) => getItem(room, f.id))
      .filter((x): x is Item => !!x);
  if (room.settings.topic === "fiction") return fighterPool(room.settings.fiction!).map((f) => getItem(room, f.id)!);
  return room.pool;
}

function bestAutoPick(room: Room, playerId: string, candidates: Item[]) {
  const d = room.draft!;
  const team = d.teams[playerId];
  const slots = d.slots[playerId];
  const empty = team.map((p, i) => (p ? -1 : i)).filter((i) => i >= 0);
  let best: { item: Item; slot: number; score: number } | null = null;
  for (const it of candidates) {
    for (const i of empty) {
      const score = it.rating * slotFit(it, slots[i], room.settings.topic) + Math.random() * 0.5;
      if (!best || score > best.score) best = { item: it, slot: i, score };
    }
  }
  return best;
}

function commitSnakePick(room: Room, playerId: string, itemId: string, slot: number, auto = false) {
  record(room, playerId, itemId, slot, auto);
  if (room.draft!.pickNo >= room.draft!.totalPicks) finishDraft(room);
  else {
    if (room.draft!.roll) rollFighter(room);
    setDeadline(room);
  }
}

// ---- fiction snake: characters are dealt, not chosen
const owns = (room: Room, playerId: string, itemId: string) => room.draft!.teams[playerId].some((p) => p?.itemId === itemId);

/** Deals a random unused character to whoever is on the clock. Small pools recycle: first the passed ones, then ones on other teams. */
function rollFighter(room: Room) {
  const d = room.draft!;
  const roll = d.roll!;
  const pid = SNAKE_TURN(d.order, d.pickNo);
  const taken = takenIds(room);
  const mine = fighterPool(room.settings.fiction!).filter((f) => !owns(room, pid, f.id) && f.id !== roll.itemId);
  const free = mine.filter((f) => !taken.has(f.id));
  const fresh = free.filter((f) => !roll.seen.includes(f.id));
  roll.itemId = randomOf(fresh.length ? fresh : free.length ? free : mine).id;
  roll.seen.push(roll.itemId);
}

export function reroll(room: Room, playerId: string) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d?.roll) throw new HttpError(400, "Nothing to reroll.");
  if (SNAKE_TURN(d.order, d.pickNo) !== playerId) throw new HttpError(403, "Not your turn.");
  if (!d.roll.rerolls[playerId]) throw new HttpError(400, "No rerolls left. Place this one.");
  d.roll.rerolls[playerId]--;
  rollFighter(room);
}

export function snakePick(room: Room, playerId: string, itemId: string, slot: number) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d || room.settings.mode !== "snake") throw new HttpError(400, "Not drafting.");
  if (SNAKE_TURN(d.order, d.pickNo) !== playerId) throw new HttpError(403, "Not your turn.");
  if (d.roll) {
    if (d.roll.itemId !== itemId) throw new HttpError(409, "That character is no longer on the table.");
  } else if (takenIds(room).has(itemId)) throw new HttpError(409, "Already taken — pick someone else.");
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
  if (d.roll) return commitSnakePick(room, pid, d.roll.itemId, bestOpenSlot(d, pid, d.roll.itemId, room.settings.fiction!), true);
  const taken = takenIds(room);
  const best = bestAutoPick(room, pid, poolItems(room).filter((i) => !taken.has(i.id)));
  if (best) commitSnakePick(room, pid, best.item.id, best.slot, true);
}

/** Move one of your own picks to another slot (swapping with whatever is there). */
export function swapSlots(room: Room, playerId: string, from: number, to: number) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d) throw new HttpError(400, "Not drafting.");
  if (d.roll) throw new HttpError(400, "Placements are final in this mode.");
  const team = d.teams[playerId];
  const slots = d.slots[playerId];
  if (!team) throw new HttpError(403, "You're not in this draft.");
  const ok = (i: number) => Number.isInteger(i) && i >= 0 && i < team.length;
  if (!ok(from) || !ok(to) || from === to || !team[from]) throw new HttpError(400, "Pick a player to move.");
  // Auction fills one section at a time, so an empty slot must stay in its section.
  if (isAuction(room.settings.mode) && !team[to] && slotSection(room, slots[from]) !== slotSection(room, slots[to]))
    throw new HttpError(400, "In auction you can only swap with another player, or move within the same line.");
  [team[from], team[to]] = [team[to], team[from]];
}

// ---------------------------------------------------------------- auction mode
/** Open slot indexes of a player inside one auction section. */
function openIn(room: Room, playerId: string, section: string) {
  const d = room.draft!;
  return d.slots[playerId]
    .map((sl, i) => ({ sl, i }))
    .filter(({ sl, i }) => !d.teams[playerId][i] && slotSection(room, sl) === section);
}

/** Best open slot in the current section for this item: natural position first. */
function slotForItem(room: Room, playerId: string, item: Item, section: string) {
  if (room.settings.topic === "fiction") return owns(room, playerId, item.id) ? -1 : bestOpenSlot(room.draft!, playerId, item.id, room.settings.fiction!);
  const open = openIn(room, playerId, section).filter(({ sl }) => fitsSlot(room, item, sl));
  if (!open.length) return -1;
  const natural = open.find(({ sl }) => item.positions?.[0] && simplePos(item.positions[0]) === simplePos(sl.role));
  return (natural ?? open[0]).i;
}

function randomOf<T>(a: T[]) {
  return a[Math.floor(Math.random() * a.length)];
}

/** Next player in turn order who still has an open slot in this section; advances the pointer. */
function nextOpener(room: Room, section: string) {
  const d = room.draft!;
  const a = d.auction!;
  for (let k = 0; k < d.order.length; k++) {
    const pid = d.order[(a.turn + k) % d.order.length];
    if (openIn(room, pid, section).length) {
      a.turn = (a.turn + k + 1) % d.order.length;
      return pid;
    }
  }
  return null;
}

/** Players the opener could put in one of their open slots in this section, best first. */
function candidatesFor(room: Room, opener: string, section: string) {
  const d = room.draft!;
  const taken = takenIds(room);
  const seen = new Set(d.auction!.seen);
  const open = openIn(room, opener, section).map((x) => x.sl);
  const fits = (it: Item) => !taken.has(it.id) && open.some((sl) => fitsSlot(room, it, sl));
  const pool = poolItems(room);
  let c = pool.filter((it) => fits(it) && !seen.has(it.id));
  if (!c.length) c = pool.filter(fits); // pool is thin: skipped players can come back
  if (!c.length && room.settings.topic === "football")
    c = FOOTBALLERS.filter((f) => room.settings.filters.scope !== "current" || f.current !== null)
      .map((f) => getItem(room, f.id)!)
      .filter(fits);
  if (!c.length) c = pool.filter((it) => !taken.has(it.id));
  // Small fiction pools: the same character can fight for two different teams.
  if (!c.length && room.settings.topic === "fiction") c = pool.filter((it) => !owns(room, opener, it.id));
  return c.sort((x, y) => y.rating - x.rating);
}

/** Puts a new player up for the given opener. */
function putUp(room: Room, opener: string, section: string) {
  const d = room.draft!;
  const a = d.auction!;
  const cands = candidatesFor(room, opener, section);
  if (!cands.length) return finishDraft(room);
  // Favour the better half so lots are worth fighting over.
  // (Fiction deals from everyone: a weak fighter can still own one category.)
  const share = room.settings.topic === "fiction" ? 1 : 0.5;
  const item = randomOf(cands.slice(0, Math.max(1, Math.ceil(cands.length * share))));
  const eligible = d.order.filter((pid) => pid === opener || slotForItem(room, pid, item, section) >= 0);
  a.seen.push(item.id);
  a.lotNo++;
  const endsAt = Date.now() + room.settings.bidTimer * 1000;
  a.lot = { no: a.lotNo, itemId: item.id, opener, opened: false, bid: 0, leader: null, eligible, passed: [], endsAt, bids: [] };
  d.deadline = endsAt;
}

/** Moves to the next turn (and section); finishes the draft when every team is full. */
function nextLot(room: Room) {
  const d = room.draft!;
  const a = d.auction!;
  a.lot = null;
  while (a.section < a.sections.length) {
    const sec = a.sections[a.section].key;
    const opener = nextOpener(room, sec);
    if (!opener) {
      a.section++;
      continue;
    }
    putUp(room, opener, sec);
    return;
  }
  finishDraft(room);
}

/** Players who could still outbid the leader. */
function stillIn(room: Room) {
  const d = room.draft!;
  const lot = d.auction!.lot!;
  return lot.eligible.filter((p) => p !== lot.leader && !lot.passed.includes(p) && d.budgets[p] >= lot.bid + 1);
}

function openAt(room: Room, amount: number) {
  const d = room.draft!;
  const lot = d.auction!.lot!;
  lot.opened = true;
  lot.leader = lot.opener;
  lot.bid = amount;
  lot.bids.push({ by: lot.opener, amount, at: Date.now() });
}

/** Closes the lot: the leader (or the opener at $0 if it was never opened) takes the player. */
function sell(room: Room) {
  const d = room.draft!;
  const a = d.auction!;
  const lot = a.lot;
  if (!lot) return nextLot(room);
  if (!lot.opened) openAt(room, 0);
  const winner = lot.leader!;
  const item = getItem(room, lot.itemId)!;
  const sec = a.sections[a.section].key;
  let slot = slotForItem(room, winner, item, sec);
  if (slot < 0) slot = openIn(room, winner, sec)[0]?.i ?? -1;
  if (slot >= 0) {
    d.budgets[winner] = Math.max(0, d.budgets[winner] - lot.bid);
    record(room, winner, item.id, slot, false, lot.bid);
  }
  a.last = { itemId: item.id, by: winner, price: lot.bid, at: Date.now() };
  nextLot(room);
}

function checkLot(room: Room) {
  const lot = room.draft!.auction!.lot!;
  if (lot.opened && !stillIn(room).length) sell(room);
}

/** Clock ran out: an unopened lot is forced open at $0 for the opener (they have to take it). */
function expireLot(room: Room) {
  const d = room.draft!;
  const lot = d.auction!.lot;
  if (!lot) return nextLot(room);
  if (lot.opened) return sell(room);
  openAt(room, 0);
  if (!stillIn(room).length) return sell(room);
  lot.endsAt = Date.now() + BID_EXTEND * 1000;
  d.deadline = lot.endsAt;
}

function liveLot(room: Room, lotNo: unknown) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d?.auction?.lot) throw new HttpError(400, "No lot open.");
  // Stale click from a previous lot — ignore instead of bidding on the wrong player.
  if (lotNo !== undefined && Number(lotNo) !== d.auction.lot.no) throw new HttpError(409, "That lot just closed.");
  return d.auction.lot;
}

const nameOf = (room: Room, id: string) => room.members.find((m) => m.id === id)?.name ?? "the opener";

export function auctionBid(room: Room, playerId: string, amount: number, lotNo?: unknown) {
  const lot = liveLot(room, lotNo);
  const d = room.draft!;
  if (!Number.isInteger(amount) || amount < 0) throw new HttpError(400, "Bids are whole dollars.");
  if (amount > d.budgets[playerId]) throw new HttpError(400, `You only have $${d.budgets[playerId]}.`);
  if (!lot.opened) {
    if (playerId !== lot.opener) throw new HttpError(403, `Wait for ${nameOf(room, lot.opener)} to open the bidding.`);
    openAt(room, amount);
    // Fresh clock for everyone else to respond.
    lot.endsAt = Date.now() + room.settings.bidTimer * 1000;
    d.deadline = lot.endsAt;
    return checkLot(room);
  }
  if (!lot.eligible.includes(playerId)) throw new HttpError(403, "You don't need this position.");
  if (lot.leader === playerId) throw new HttpError(400, "You're already the highest bidder.");
  if (amount < lot.bid + 1) throw new HttpError(400, `Bid at least $${lot.bid + 1}.`);
  lot.bid = amount;
  lot.leader = playerId;
  lot.passed = lot.passed.filter((p) => p !== playerId);
  lot.bids.push({ by: playerId, amount, at: Date.now() });
  if (lot.bids.length > 30) lot.bids = lot.bids.slice(-30);
  lot.endsAt = Math.max(lot.endsAt, Date.now() + BID_EXTEND * 1000);
  d.deadline = lot.endsAt;
  checkLot(room);
}

export function auctionPass(room: Room, playerId: string, lotNo?: unknown) {
  const lot = liveLot(room, lotNo);
  if (!lot.eligible.includes(playerId)) throw new HttpError(403, "You're not in on this one.");
  if (!lot.opened && playerId === lot.opener) throw new HttpError(400, "It's your turn — open the bidding or use a skip.");
  if (lot.leader === playerId) throw new HttpError(400, "You're the highest bidder — you can't pass now.");
  if (!lot.passed.includes(playerId)) lot.passed.push(playerId);
  checkLot(room);
}

/** The opener rerolls the player they were offered (limited skips). */
export function auctionSkip(room: Room, playerId: string, lotNo?: unknown) {
  const lot = liveLot(room, lotNo);
  const d = room.draft!;
  const a = d.auction!;
  if (lot.opener !== playerId) throw new HttpError(403, "Only the player whose turn it is can skip.");
  if (lot.opened) throw new HttpError(400, "Bidding already started — too late to skip.");
  if ((a.skips[playerId] ?? 0) <= 0) throw new HttpError(400, "No skips left — you have to open the bidding on this one.");
  a.skips[playerId]--;
  a.last = { itemId: lot.itemId, by: null, price: 0, at: Date.now(), skipped: true };
  putUp(room, playerId, a.sections[a.section].key);
}

// ---------------------------------------------------------------- timers
/** Applies any expired deadlines. Returns true if the room changed. */
export function tick(room: Room, now = Date.now()) {
  const d = room.draft;
  if (room.phase !== "drafting" || !d?.deadline || now < d.deadline) return false;
  if (room.settings.mode === "snake") autoSnake(room);
  else expireLot(room);
  return true;
}

export function forceAdvance(room: Room) {
  if (room.phase !== "drafting" || !room.draft) throw new HttpError(400, "Not drafting.");
  if (room.settings.mode === "snake") autoSnake(room);
  else sell(room);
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
  const cap = room.settings.maxPlayers || MAX_PLAYERS;
  if (room.members.length >= cap) throw new HttpError(409, `Room is full (${cap} max).`);
  room.members.push(member(p));
  sys(room, `${p.username} joined`);
}

export function leave(room: Room, playerId: string) {
  const m = room.members.find((x) => x.id === playerId);
  if (!m) return false;
  if (room.phase !== "lobby" && room.phase !== "results") {
    sys(room, `${m.name} left — the timer will autopick (or pass) for them`);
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

/** Per-viewer view of a room. Auctions are fully public, so nothing is hidden. */
export function viewFor(room: Room, viewerId: string | null): Room {
  void viewerId;
  return room;
}
