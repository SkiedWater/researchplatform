import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "crypto";
import { getStore } from "./store";
import type { Profile } from "./types";

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export const USERNAME_RE = /^[A-Za-z0-9_]{3,16}$/;

export async function createProfile(username: string, avatar: string, color: string) {
  username = username.trim();
  if (!USERNAME_RE.test(username))
    throw new HttpError(400, "Usernames are 3–16 letters, numbers or underscores.");
  const token = randomBytes(24).toString("base64url");
  const p = {
    id: randomUUID(),
    username,
    avatar: avatar.slice(0, 8) || "⚽",
    color: /^#[0-9a-f]{6}$/i.test(color) ? color : "#7c5cff",
    wins: 0,
    games: 0,
    createdAt: Date.now(),
    tokenHash: hash(token),
  };
  const ok = await getStore().insertProfile(p);
  if (!ok) throw new HttpError(409, "That username is taken.");
  const { tokenHash: _t, ...profile } = p;
  return { profile, token };
}

/** Reads `Authorization: Player <id>.<token>` and returns the verified profile. */
export async function requirePlayer(req: Request): Promise<Profile> {
  const h = req.headers.get("authorization") ?? "";
  const m = h.match(/^Player ([0-9a-f-]{36})\.([A-Za-z0-9_-]+)$/);
  if (!m) throw new HttpError(401, "Pick a username first.");
  const p = await getStore().getProfile(m[1]);
  if (!p) throw new HttpError(401, "Profile not found — pick a username again.");
  const a = Buffer.from(p.tokenHash, "hex");
  const b = Buffer.from(hash(m[2]), "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(401, "Bad session.");
  const { tokenHash: _t, ...profile } = p;
  return profile;
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  console.error(e);
  return Response.json({ error: "Something went wrong on the server." }, { status: 500 });
}
