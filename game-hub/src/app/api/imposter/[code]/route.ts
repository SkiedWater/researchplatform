import { aiAvailable, imposterClue } from "@/lib/ai";
import { errorResponse, HttpError, requirePlayer } from "@/lib/auth";
import { pickWord } from "@/lib/imposter-words";
import {
  backToLobby,
  canStart,
  castVote,
  getImpRoom,
  hostSkip,
  impSettings,
  joinImp,
  leaveImp,
  mutateImp,
  react,
  sendChat,
  startImp,
  submitClue,
  tickImp,
  viewImp,
  type ImpRoom,
} from "@/lib/imposter-engine";
import { getStore } from "@/lib/store";

const norm = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

const respond = (room: ImpRoom, viewer: string | null) =>
  Response.json({ room: viewImp(room, viewer), serverNow: Date.now(), ai: aiAvailable(), store: getStore().kind });

export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const code = norm((await ctx.params).code);
    let viewer: string | null = null;
    try {
      viewer = (await requirePlayer(req)).id;
    } catch {}
    let room = await getImpRoom(code);
    if (!room) throw new HttpError(404, "Room not found. Check the code?");
    if (room.deadline && Date.now() >= room.deadline) room = await mutateImp(code, (r) => tickImp(r));
    return respond(room, viewer);
  } catch (e) {
    return errorResponse(e);
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  try {
    const code = norm((await ctx.params).code);
    const me = await requirePlayer(req);
    const body = await req.json();
    const action = String(body.action ?? "");
    const host = (r: ImpRoom) => {
      if (r.hostId !== me.id) throw new HttpError(403, "Only the host can do that.");
    };
    const member = (r: ImpRoom) => {
      if (!r.members.some((m) => m.id === me.id)) throw new HttpError(403, "Join the room first.");
    };

    // Starting picks the word (and maybe asks the AI for a clue) before touching the room.
    let secret: { word: string; category: string; clue: string } | null = null;
    if (action === "start") {
      const cur = await getImpRoom(code);
      if (!cur) throw new HttpError(404, "Room not found.");
      host(cur);
      canStart(cur);
      const w = pickWord(cur.settings.categories);
      secret = { word: w.word, category: w.category, clue: w.clue };
      if (cur.settings.aiClue && aiAvailable()) secret.clue = await imposterClue(w.word, w.category).catch(() => w.clue);
    }

    const room = await mutateImp(code, (r) => {
      const ticked = tickImp(r);
      switch (action) {
        case "join":
          return joinImp(r, me) ?? true;
        case "leave":
          return leaveImp(r, me.id) ?? true;
        case "kick":
          host(r);
          if (r.phase !== "lobby" && r.phase !== "over") throw new HttpError(400, "Can only kick between games.");
          return leaveImp(r, String(body.targetId)) ?? true;
        case "settings":
          host(r);
          impSettings(r, body.settings ?? {});
          return;
        case "start":
          host(r);
          startImp(r, secret!);
          return;
        case "typing":
          member(r);
          if (r.phase !== "clue" || r.typing || r.showing) return ticked;
          r.typing = true;
          return;
        case "clue":
          member(r);
          submitClue(r, me.id, String(body.text ?? ""));
          return;
        case "vote":
          member(r);
          castVote(r, me.id, String(body.target ?? ""));
          return;
        case "chat":
          member(r);
          return sendChat(r, me.id, String(body.text ?? "")) ?? true;
        case "react":
          member(r);
          react(r, me.id, String(body.e ?? ""));
          return;
        case "skip":
          host(r);
          return hostSkip(r) ?? true;
        case "lobby":
          host(r);
          backToLobby(r);
          return;
        default:
          throw new HttpError(400, "Unknown action.");
      }
    });
    return respond(room, me.id);
  } catch (e) {
    return errorResponse(e);
  }
}
