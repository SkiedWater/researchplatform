import { errorResponse, requirePlayer } from "@/lib/auth";
import { createRoom } from "@/lib/engine";

export async function POST(req: Request) {
  try {
    const me = await requirePlayer(req);
    const body = await req.json().catch(() => ({}));
    const room = await createRoom(me, body?.settings);
    return Response.json({ code: room.code });
  } catch (e) {
    return errorResponse(e);
  }
}
