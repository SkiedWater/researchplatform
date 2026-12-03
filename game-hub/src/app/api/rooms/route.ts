import { errorResponse, requirePlayer } from "@/lib/auth";
import { createRoom } from "@/lib/engine";

export async function POST(req: Request) {
  try {
    const me = await requirePlayer(req);
    const room = await createRoom(me);
    return Response.json({ code: room.code });
  } catch (e) {
    return errorResponse(e);
  }
}
