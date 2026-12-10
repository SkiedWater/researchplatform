import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from "crypto";
import { HttpError } from "./auth";
import { getStore } from "./store";
import { CATEGORY_NAMES, REACTIONS } from "./imposter-words";
import {
  cardFor,
  dealRoles,
  IMP_DEFAULTS,
  MAX_TIEBREAKS,
  maxImposters,
  sanitizeImpSettings,
  shuffle,
  winnerAfter,
  type ImpRole,
  type ImpSettings,
} from "./imposter";
import type { Profile, Room } from "./types";

export type ImpPhase = "lobby" | "reveal" | "clue" | "discuss" | "vote" | "result" | "over";
export interface ImpMember { id: string; name: string; avatar: string; color: string }
type Secret = { word: string; category: string; clue: string; roles: Record<string, ImpRole> };

export interface ImpRoom {
  game: "imposter";
  code: string;
  hostId: string;
  createdAt: number;
  updatedAt: number;
  version: number;
  members: ImpMember[];
  settings: ImpSettings;
  phase: ImpPhase;
  deadline: number | null;
  /** Roles and the word, encrypted: room rows are readable by browsers for realtime. */
  sealed: string | null;
  order: string[];
  alive: string[];
  round: number;
  turn: number;
  typing: boolean;
  showing: { by: string; text: string } | null;
  clues: { round: number; by: string; text: string }[];
  votes: Record<string, string>;
  tiebreaks: number;
  outcome: { out: string | null; role: ImpRole | null; again: boolean; tie: boolean; tally: Record<string, number> } | null;
  winner: "crew" | "imposter" | "jester" | null;
  /** Filled in when the game ends. */
  reveal: Secret | null;
  chat: { id: string; by: string; text: string; at: number; system?: boolean }[];
  reactions: { id: string; by: string; e: string; at: number }[];
  error: string | null;
}

// ------------------------------------------------------------ sealing
const KEY = () =>
  createHash("sha256").update(process.env.GAME_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "draft-night-local").digest();

function seal(s: Secret) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", KEY(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(s), "utf8"), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString("base64")).join(".");
}

function unseal(sealed: string | null): Secret | null {
  if (!sealed) return null;
  const [iv, tag, body] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
  const d = createDecipheriv("aes-256-gcm", KEY(), iv);
  d.setAuthTag(tag);
  return JSON.parse(Buffer.concat([d.update(body), d.final()]).toString("utf8"));
}

// ------------------------------------------------------------ storage
const store = () => getStore() as unknown as {
  getRoom(code: string): Promise<ImpRoom | Room | null>;
  insertRoom(r: ImpRoom): Promise<boolean>;
  replaceRoom(r: ImpRoom, v: number): Promise<boolean>;
};
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export async function getImpRoom(code: string) {
  const r = await store().getRoom(code);
  return r && (r as ImpRoom).game === "imposter" ? (r as ImpRoom) : null;
}

export async function createImpRoom(host: Profile): Promise<ImpRoom> {
  for (let i = 0; i < 20; i++) {
    const now = Date.now();
    const room: ImpRoom = {
      game: "imposter",
      code: Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(""),
      hostId: host.id,
      createdAt: now,
      updatedAt: now,
      version: 1,
      members: [{ id: host.id, name: host.username, avatar: host.avatar, color: host.color }],
      settings: structuredClone(IMP_DEFAULTS),
      phase: "lobby",
      deadline: null,
      sealed: null,
      order: [],
      alive: [],
      round: 0,
      turn: 0,
      typing: false,
      showing: null,
      clues: [],
      votes: {},
      tiebreaks: 0,
      outcome: null,
      winner: null,
      reveal: null,
      chat: [],
      reactions: [],
      error: null,
    };
    sys(room, `${host.username} opened the room`);
    if (await store().insertRoom(room)) return room;
  }
  throw new HttpError(503, "Couldn't allocate a room code, try again.");
}

export async function mutateImp(code: string, fn: (r: ImpRoom) => boolean | void): Promise<ImpRoom> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const room = await getImpRoom(code);
    if (!room) throw new HttpError(404, "Room not found. Check the code?");
    const before = room.version;
    if (fn(room) === false) return room;
    room.version = before + 1;
    room.updatedAt = Date.now();
    if (await store().replaceRoom(room, before)) return room;
    await new Promise((r) => setTimeout(r, 30 + Math.random() * 120));
  }
  throw new HttpError(409, "Too many people clicking at once, try again.");
}

function sys(room: ImpRoom, text: string) {
  room.chat.push({ id: randomUUID(), by: "system", text, at: Date.now(), system: true });
  if (room.chat.length > 80) room.chat = room.chat.slice(-80);
}

const name = (room: ImpRoom, id: string) => room.members.find((m) => m.id === id)?.name ?? "Someone";
const speakers = (room: ImpRoom) => room.order.filter((id) => room.alive.includes(id));

// ------------------------------------------------------------ lobby
export function joinImp(room: ImpRoom, p: Profile) {
  if (room.members.some((m) => m.id === p.id)) return false;
  if (room.phase !== "lobby") throw new HttpError(400, "This game is already running. You can join the next one.");
  if (room.members.length >= room.settings.maxPlayers) throw new HttpError(400, `Room is full (${room.settings.maxPlayers} max).`);
  room.members.push({ id: p.id, name: p.username, avatar: p.avatar, color: p.color });
  sys(room, `${p.username} joined`);
}

export function leaveImp(room: ImpRoom, id: string) {
  if (!room.members.some((m) => m.id === id)) return false;
  room.members = room.members.filter((m) => m.id !== id);
  if (room.hostId === id && room.members[0]) room.hostId = room.members[0].id;
  room.alive = room.alive.filter((x) => x !== id);
}

export function impSettings(room: ImpRoom, input: Partial<ImpSettings>) {
  if (room.phase !== "lobby") throw new HttpError(400, "Settings lock once the game starts.");
  room.settings = sanitizeImpSettings(input, room.settings, CATEGORY_NAMES);
  room.settings.maxPlayers = Math.max(room.settings.maxPlayers, room.members.length);
}

/** Checks the table size against the role setup. */
export function canStart(room: ImpRoom) {
  const n = room.members.length;
  if (n < 3) throw new HttpError(400, "You need at least 3 players.");
  if (room.settings.jester && n < 4) throw new HttpError(400, "A jester needs at least 4 players.");
  if (room.settings.imposters > maxImposters(n, room.settings.jester))
    throw new HttpError(400, `Too many imposters for ${n} players. Max is ${maxImposters(n, room.settings.jester)}.`);
}

export function startImp(room: ImpRoom, secret: { word: string; category: string; clue: string }) {
  if (room.phase !== "lobby" && room.phase !== "over") throw new HttpError(400, "Already playing.");
  canStart(room);
  const ids = room.members.map((m) => m.id);
  room.sealed = seal({ ...secret, roles: dealRoles(ids, room.settings.imposters, room.settings.jester) });
  room.order = shuffle(ids);
  room.alive = [...ids];
  room.round = 0;
  room.clues = [];
  room.votes = {};
  room.tiebreaks = 0;
  room.outcome = null;
  room.winner = null;
  room.reveal = null;
  room.error = null;
  room.reactions = [];
  room.phase = "reveal";
  room.deadline = Date.now() + room.settings.revealSecs * 1000;
  sys(room, "Roles are dealt. Keep your card to yourself");
}

// ------------------------------------------------------------ the loop
function startRound(room: ImpRoom) {
  room.round++;
  room.turn = 0;
  room.showing = null;
  room.typing = false;
  room.votes = {};
  room.phase = "clue";
  room.deadline = Date.now() + room.settings.clueSecs * 1000;
  sys(room, `Round ${room.round}. Order: ${speakers(room).map((id) => name(room, id)).join(", ")}`);
}

function nextTurn(room: ImpRoom) {
  room.turn++;
  room.showing = null;
  room.typing = false;
  if (room.turn >= speakers(room).length) {
    room.phase = "discuss";
    room.deadline = Date.now() + room.settings.discussSecs * 1000;
  } else room.deadline = Date.now() + room.settings.clueSecs * 1000;
}

function toVote(room: ImpRoom) {
  room.phase = "vote";
  room.votes = {};
  room.deadline = Date.now() + room.settings.voteSecs * 1000;
}

function resolveVote(room: ImpRoom) {
  const tally: Record<string, number> = {};
  for (const [voter, target] of Object.entries(room.votes)) if (room.alive.includes(voter)) tally[target] = (tally[target] ?? 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((k) => tally[k] === max);
  room.phase = "result";
  if (!max || (top.length === 1 && top[0] === "again")) {
    room.tiebreaks = 0;
    room.outcome = { out: null, role: null, again: true, tie: false, tally };
    room.deadline = Date.now() + 4000;
  } else if (top.length > 1) {
    room.tiebreaks++;
    room.outcome = { out: null, role: null, again: false, tie: true, tally };
    room.deadline = Date.now() + 4000;
  } else {
    const out = top[0];
    const secret = unseal(room.sealed)!;
    const role = secret.roles[out] ?? "crew";
    room.alive = room.alive.filter((id) => id !== out);
    room.tiebreaks = 0;
    room.outcome = { out, role, again: false, tie: false, tally };
    room.winner = winnerAfter(secret.roles, room.alive, role);
    room.deadline = Date.now() + 7000;
    sys(room, `${name(room, out)} was voted out. They were ${role === "crew" ? "crew" : `the ${role}`}`);
  }
}

function endGame(room: ImpRoom) {
  room.phase = "over";
  room.deadline = null;
  room.reveal = unseal(room.sealed);
  sys(room, room.winner === "crew" ? "Crew wins" : room.winner === "jester" ? "The jester wins" : "The imposters win");
}

/** Applies every deadline that has passed. Called on every read and write. */
export function tickImp(room: ImpRoom) {
  let changed = false;
  for (let guard = 0; guard < 20 && room.deadline && Date.now() >= room.deadline; guard++) {
    changed = true;
    switch (room.phase) {
      case "reveal":
        startRound(room);
        break;
      case "clue":
        if (!room.showing) {
          const by = speakers(room)[room.turn];
          room.clues.push({ round: room.round, by, text: "…" });
        }
        nextTurn(room);
        break;
      case "discuss":
        toVote(room);
        break;
      case "vote":
        resolveVote(room);
        break;
      case "result":
        if (room.winner) endGame(room);
        else if (room.outcome?.tie && room.tiebreaks <= MAX_TIEBREAKS) {
          room.phase = "discuss";
          room.deadline = Date.now() + Math.min(60, room.settings.discussSecs) * 1000;
          sys(room, `Tie. Tiebreak discussion ${room.tiebreaks} of ${MAX_TIEBREAKS}`);
        } else {
          if (room.outcome?.tie) sys(room, "Still tied after three tiebreaks. Another round");
          room.tiebreaks = 0;
          startRound(room);
        }
        break;
      default:
        room.deadline = null;
    }
  }
  return changed;
}

// ------------------------------------------------------------ player actions
export function submitClue(room: ImpRoom, id: string, text: string) {
  if (room.phase !== "clue" || room.showing) throw new HttpError(400, "Not your turn.");
  if (speakers(room)[room.turn] !== id) throw new HttpError(403, "Not your turn.");
  const t = text.trim().slice(0, 60);
  if (!t) throw new HttpError(400, "Say something.");
  room.showing = { by: id, text: t };
  room.typing = false;
  room.clues.push({ round: room.round, by: id, text: t });
  room.deadline = Date.now() + room.settings.showSecs * 1000;
}

export function castVote(room: ImpRoom, id: string, target: string) {
  if (room.phase !== "vote") throw new HttpError(400, "Voting is closed.");
  if (!room.alive.includes(id)) throw new HttpError(403, "You're out. You can watch.");
  if (target !== "again" && (!room.alive.includes(target) || target === id)) throw new HttpError(400, "Pick someone still in the game.");
  room.votes[id] = target;
  if (room.alive.every((a) => room.votes[a])) resolveVote(room);
}

export function sendChat(room: ImpRoom, id: string, text: string) {
  const open = room.settings.chat || room.phase === "lobby" || room.phase === "over" || (room.phase === "discuss" && room.settings.discussion === "chat");
  if (!open) throw new HttpError(400, "Chat is closed right now.");
  const t = text.trim().slice(0, 240);
  if (!t) return false;
  room.chat.push({ id: randomUUID(), by: id, text: t, at: Date.now() });
  if (room.chat.length > 80) room.chat = room.chat.slice(-80);
}

export function react(room: ImpRoom, id: string, e: string) {
  if (!room.settings.emojis || !REACTIONS.includes(e)) throw new HttpError(400, "Reactions are off.");
  const now = Date.now();
  room.reactions = [...room.reactions.filter((r) => now - r.at < 6000), { id: randomUUID(), by: id, e, at: now }].slice(-24);
}

export function hostSkip(room: ImpRoom) {
  if (room.phase === "discuss") toVote(room);
  else if (room.phase === "reveal") startRound(room);
  else return false;
}

export function backToLobby(room: ImpRoom) {
  room.phase = "lobby";
  room.deadline = null;
  room.sealed = null;
  room.reveal = null;
  room.outcome = null;
  room.winner = null;
  room.alive = [];
  room.clues = [];
}

// ------------------------------------------------------------ what each player may see
export function viewImp(room: ImpRoom, viewer: string | null) {
  const { sealed, ...pub } = room;
  const secret = unseal(sealed);
  const role = viewer && secret ? secret.roles[viewer] : undefined;
  const me = role && secret ? cardFor(role, secret, room.settings, room.order[0] === viewer) : null;
  return { ...pub, me };
}
export type ImpView = ReturnType<typeof viewImp>;
