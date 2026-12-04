import { createProfile, errorResponse, requirePlayer } from "@/lib/auth";
import { getStore } from "@/lib/store";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { profile, token } = await createProfile(String(body.username ?? ""), String(body.avatar ?? ""), String(body.color ?? ""));
    return Response.json({ profile, token });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function GET(req: Request) {
  try {
    // ?check=name → is this username free? (lets the signup wizard fail fast on step 1)
    const check = new URL(req.url).searchParams.get("check");
    if (check !== null) {
      const name = check.trim();
      const valid = /^[A-Za-z0-9_]{3,16}$/.test(name);
      return Response.json({ valid, available: valid && !(await getStore().getProfileByName(name)) });
    }
    return Response.json({ profile: await requirePlayer(req) });
  } catch (e) {
    return errorResponse(e);
  }
}

export async function PATCH(req: Request) {
  try {
    const me = await requirePlayer(req);
    const body = await req.json();
    const patch: { avatar?: string; color?: string } = {};
    if (typeof body.avatar === "string" && body.avatar) patch.avatar = body.avatar.slice(0, 8);
    if (typeof body.color === "string" && /^#[0-9a-f]{6}$/i.test(body.color)) patch.color = body.color;
    await getStore().updateProfile(me.id, patch);
    return Response.json({ profile: { ...me, ...patch } });
  } catch (e) {
    return errorResponse(e);
  }
}
