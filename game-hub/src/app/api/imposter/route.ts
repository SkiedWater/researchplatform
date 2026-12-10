import { errorResponse, requirePlayer } from "@/lib/auth";
import { createImpRoom } from "@/lib/imposter-engine";

export async function POST(req: Request) {
  try {
    const me = await requirePlayer(req);
    const room = await createImpRoom(me);
    return Response.json({ code: room.code });
  } catch (e) {
    return errorResponse(e);
  }
}
