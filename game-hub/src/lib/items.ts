// Shared (client + server) helpers for resolving item ids and computing team stats.
import { FOOTBALLER_BY_ID, footballerToItem, ratingMode, type RatingMode } from "./football";
import { SECTIONS, canPlay, positionFit, sectionOf } from "./formations";
import { fighterItem } from "./fiction";
import type { Item, Mode, Room, Slot } from "./types";

/** Live bidding: the auction and the teams mode. */
export const isAuction = (mode: Mode) => mode !== "snake";

const fbCache = new Map<string, Item>();

export function footballItem(id: string, mode: RatingMode = "peak"): Item | null {
  const key = `${mode}|${id}`;
  let it = fbCache.get(key);
  if (!it) {
    const f = FOOTBALLER_BY_ID.get(id);
    if (!f) return null;
    it = footballerToItem(f, mode);
    fbCache.set(key, it);
  }
  return it;
}

export function getItem(room: Pick<Room, "settings" | "pool">, id: string): Item | null {
  if (room.settings.topic === "football") return footballItem(id, ratingMode(room.settings.filters));
  if (room.settings.topic === "fiction") return fighterItem(id, room.settings.fiction!);
  return room.pool.find((p) => p.id === id) ?? null;
}

export function slotFit(item: Item, slot: Slot, topic: Room["settings"]["topic"]) {
  if (topic === "football") return positionFit(item.positions, slot.role);
  if (!item.slotHint) return 1;
  return item.slotHint.toLowerCase() === slot.label.toLowerCase() ? 1 : 0.8;
}

export function teamStats(room: Room, playerId: string) {
  const draft = room.draft;
  if (!draft) return { avg: 0, filled: 0, spent: 0, chem: 0 };
  const picks = draft.teams[playerId] ?? [];
  let sum = 0;
  let filled = 0;
  let spent = 0;
  picks.forEach((p, i) => {
    if (!p) return;
    const it = getItem(room, p.itemId);
    if (!it) return;
    filled++;
    spent += it.price;
    sum += it.rating * slotFit(it, draft.slots[playerId][i], room.settings.topic);
  });
  return { avg: filled ? sum / filled : 0, filled, spent, chem: 0 };
}

// ---------------------------------------------------------------- auction helpers
type RoomLike = Pick<Room, "settings" | "poolMeta">;

/** Auction sections in order. Football: GK → DEF → MID → ATT. Custom: one per slot label. */
export function auctionSections(room: RoomLike) {
  if (room.settings.topic === "fiction") return [{ key: "all", label: "Fighters" }];
  if (room.settings.topic === "football") return SECTIONS.map((s) => ({ key: s.key as string, label: s.label as string }));
  return [...new Set(room.poolMeta?.slotLabels ?? [])].map((l) => ({ key: l.toLowerCase(), label: l }));
}

export function slotSection(room: RoomLike, slot: Slot) {
  if (room.settings.topic === "fiction") return "all";
  return room.settings.topic === "football" ? sectionOf(slot.role) : slot.label.toLowerCase();
}

/** Strict fit used by the auction: only correctly positioned picks. */
export function fitsSlot(room: RoomLike, item: Item, slot: Slot) {
  if (room.settings.topic === "football") return canPlay(item.positions, slot.role);
  return !item.slotHint || item.slotHint.toLowerCase() === slot.label.toLowerCase();
}

export const SNAKE_TURN = (order: string[], pickNo: number) => {
  const n = order.length;
  const round = Math.floor(pickNo / n);
  const idx = pickNo % n;
  return round % 2 === 0 ? order[idx] : order[n - 1 - idx];
};
