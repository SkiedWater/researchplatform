import { errorResponse } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function GET() {
  try {
    return Response.json({ leaders: await getStore().leaderboard(10) });
  } catch (e) {
    return errorResponse(e);
  }
}
