import { after } from "next/server";
import { HttpError, errorResponse, requirePlayer } from "@/lib/auth";
import { aiAvailable } from "@/lib/ai";
import {
  auctionBid,
  auctionPass,
  auctionSkip,
  beginDraft,
  chat,
  forceAdvance,
  join,
  leave,
  mutateRoom,
  reroll,
  resetToLobby,
  sanitizeSettings,
  setFormation,
  snakePick,
  swapSlots,
  tick,
  validateFootballPool,
  viewFor,
} from "@/lib/engine";
import { JOB_STALE_MS, rescueStuckJob, runCommentary, runGenerate, runJudge } from "@/lib/jobs";
import { poolKey } from "@/lib/presets";
import { getStore } from "@/lib/store";
import type { Room } from "@/lib/types";

export const maxDuration = 300;

const isJudging = (r: Room) => r.phase === "judging";
/** The newest pick still has its template line and nobody has asked the AI yet. */
const needsCommentary = (r: Room) => aiAvailable() && !!r.draft?.feed.length && !r.draft.feed.at(-1)!.ai;
const norm = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

function respond(room: Room, viewerId: string | null) {
  return Response.json({
    room: viewFor(room, viewerId),
    serverNow: Date.now(),
    ai: aiAvailable(),
    store: getStore().kind,
  });
}

export async function GET(req: Request, ctx: RouteContext<"/api/rooms/[code]">) {
  try {
    const code = norm((await ctx.params).code);
    let viewer: string | null = null;
    try {
      viewer = (await requirePlayer(req)).id;
    } catch {}
    let room = await getStore().getRoom(code);
    if (!room || "game" in room) throw new HttpError(404, "Room not found. Check the code?");
    // Lazily apply expired pick timers.
    if (room.phase === "drafting" && room.draft?.deadline && Date.now() >= room.draft.deadline) {
      room = await mutateRoom(code, (r) => tick(r));
      if (room.phase === "judging") after(() => runJudge(code));
      if (needsCommentary(room)) after(() => runCommentary(code));
    }
    // A generate/judge job that never reported back (killed or hung): unstick the room.
    if ((room.phase === "generating" || room.phase === "judging") && Date.now() - (room.jobAt ?? room.updatedAt) > JOB_STALE_MS) {
      room = (await rescueStuckJob(code)) ?? room;
    }
    return respond(room, viewer);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request, ctx: RouteContext<"/api/rooms/[code]">) {
  try {
    const code = norm((await ctx.params).code);
    const me = await requirePlayer(req);
    const body = await req.json();
    const action = String(body.action ?? "");
    const isHost = (r: Room) => {
      if (r.hostId !== me.id) throw new HttpError(403, "Only the host can do that.");
    };
    const isMember = (r: Room) => {
      if (!r.members.some((m) => m.id === me.id)) throw new HttpError(403, "Join the room first.");
    };

    const job: { next: "judge" | "generate" | null } = { next: null };
    const room = await mutateRoom(code, (r) => {
      job.next = null;
      switch (action) {
        case "join":
          return join(r, me);
        case "leave":
          return leave(r, me.id);
        case "kick": {
          isHost(r);
          if (r.phase !== "lobby" && r.phase !== "results") throw new HttpError(400, "Can only kick between games.");
          const t = String(body.targetId);
          if (t === me.id) return false;
          r.members = r.members.filter((m) => m.id !== t);
          return;
        }
        case "settings":
          isHost(r);
          if (r.phase !== "lobby") throw new HttpError(400, "Settings are locked once the draft starts.");
          r.settings = sanitizeSettings(body.settings ?? {}, r.settings);
          r.settings.maxPlayers = Math.max(r.settings.maxPlayers, r.members.length);
          r.error = null;
          return;
        case "generate":
          isHost(r);
          if (r.phase !== "lobby") throw new HttpError(400, "Can only build a pool in the lobby.");
          if (r.settings.topic !== "custom") throw new HttpError(400, "Football uses the built-in player database.");
          if (!aiAvailable()) throw new HttpError(400, "AI pools need GEMINI_API_KEY on the server.");
          if (r.settings.customTopic.trim().length < 2) throw new HttpError(400, "Type a topic first.");
          r.error = null;
          r.phase = "generating";
          r.jobAt = Date.now();
          job.next = "generate";
          return;
        case "start": {
          isHost(r);
          if (r.phase !== "lobby") throw new HttpError(400, "Already started.");
          r.error = null;
          if (r.settings.topic === "custom") {
            if (!r.pool.length || r.poolMeta?.key !== poolKey(r.settings.customTopic, r.settings.customSlots))
              throw new HttpError(400, "Generate the pool first.");
            const need = r.members.length * r.settings.customSlots;
            if (r.pool.length < need)
              throw new HttpError(400, `This pool has ${r.pool.length} picks but ${r.members.length} players need ${need} — regenerate it.`);
            beginDraft(r);
            return;
          }
          if (r.settings.topic === "football") validateFootballPool(r);
          r.pool = [];
          r.poolMeta = null;
          beginDraft(r);
          return;
        }
        case "pick":
          isMember(r);
          tick(r);
          if (r.phase !== "drafting") return;
          snakePick(r, me.id, String(body.itemId), Number(body.slot));
          if (isJudging(r)) job.next = "judge";
          return;
        case "reroll":
          isMember(r);
          tick(r);
          if (isJudging(r)) job.next = "judge";
          if (r.phase !== "drafting") return;
          reroll(r, me.id);
          return;
        case "swap":
          isMember(r);
          swapSlots(r, me.id, Number(body.from), Number(body.to));
          return;
        case "bid":
        case "pass":
        case "skipLot":
          isMember(r);
          // A late click after the lot/draft closed: apply the timer, otherwise change nothing.
          if (r.phase !== "drafting") return false;
          tick(r);
          if (r.phase !== "drafting") {
            job.next = "judge";
            return;
          }
          if (action === "bid") auctionBid(r, me.id, Number(body.amount), body.lotNo);
          else if (action === "pass") auctionPass(r, me.id, body.lotNo);
          else auctionSkip(r, me.id, body.lotNo);
          if (isJudging(r)) job.next = "judge";
          return;
        case "formation":
          return setFormation(r, me.id, String(body.formation));
        case "skip":
          isHost(r);
          forceAdvance(r);
          if (isJudging(r)) job.next = "judge";
          return;
        case "rejudge":
          isHost(r);
          if (r.phase !== "judging" && r.phase !== "results") throw new HttpError(400, "Nothing to judge yet.");
          r.phase = "judging";
          r.jobAt = Date.now();
          r.results = null;
          job.next = "judge";
          return;
        case "chat":
          isMember(r);
          return chat(r, me, String(body.text ?? ""));
        case "lobby":
          isHost(r);
          resetToLobby(r);
          return;
        default:
          throw new HttpError(400, "Unknown action.");
      }
    });
    if (job.next === "judge") after(() => runJudge(code));
    if (job.next === "generate") after(() => runGenerate(code));
    if (needsCommentary(room)) after(() => runCommentary(code));
    return respond(room, me.id);
  } catch (e) {
    return errorResponse(e);
  }
}
