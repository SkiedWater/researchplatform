import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Profile, Room } from "./types";

interface ProfileRow extends Profile {
  tokenHash: string;
}

export interface Store {
  kind: "memory" | "supabase";
  getRoom(code: string): Promise<Room | null>;
  insertRoom(room: Room): Promise<boolean>;
  /** Compare-and-swap on room.version. Returns false if someone else wrote first. */
  replaceRoom(room: Room, expectedVersion: number): Promise<boolean>;
  getProfile(id: string): Promise<ProfileRow | null>;
  getProfileByName(username: string): Promise<ProfileRow | null>;
  insertProfile(p: ProfileRow): Promise<boolean>;
  updateProfile(id: string, patch: Partial<ProfileRow>): Promise<void>;
  leaderboard(limit: number): Promise<Profile[]>;
}

// ---------- in-memory (local dev, single process) ----------
const g = globalThis as unknown as {
  __dn?: { rooms: Map<string, Room>; profiles: Map<string, ProfileRow> };
};
g.__dn ??= { rooms: new Map(), profiles: new Map() };
const mem = g.__dn;
const clone = <T,>(v: T): T => structuredClone(v);

const memoryStore: Store = {
  kind: "memory",
  async getRoom(code) {
    const r = mem.rooms.get(code);
    return r ? clone(r) : null;
  },
  async insertRoom(room) {
    if (mem.rooms.has(room.code)) return false;
    mem.rooms.set(room.code, clone(room));
    return true;
  },
  async replaceRoom(room, expected) {
    const cur = mem.rooms.get(room.code);
    if (!cur || cur.version !== expected) return false;
    mem.rooms.set(room.code, clone(room));
    return true;
  },
  async getProfile(id) {
    const p = mem.profiles.get(id);
    return p ? clone(p) : null;
  },
  async getProfileByName(username) {
    const u = username.toLowerCase();
    for (const p of mem.profiles.values()) if (p.username.toLowerCase() === u) return clone(p);
    return null;
  },
  async insertProfile(p) {
    if (await this.getProfileByName(p.username)) return false;
    mem.profiles.set(p.id, clone(p));
    return true;
  },
  async updateProfile(id, patch) {
    const p = mem.profiles.get(id);
    if (p) mem.profiles.set(id, { ...p, ...patch });
  },
  async leaderboard(limit) {
    return [...mem.profiles.values()]
      .filter((p) => p.games > 0)
      .sort((a, b) => b.wins - a.wins || b.games - a.games)
      .slice(0, limit)
      .map(({ tokenHash: _t, ...p }) => p);
  },
};

// ---------- Supabase (production) ----------
function supabaseStore(db: SupabaseClient): Store {
  const toProfile = (r: Record<string, unknown>): ProfileRow => ({
    id: r.id as string,
    username: r.username as string,
    avatar: r.avatar as string,
    color: r.color as string,
    wins: r.wins as number,
    games: r.games as number,
    createdAt: new Date(r.created_at as string).getTime(),
    tokenHash: r.token_hash as string,
  });
  return {
    kind: "supabase",
    async getRoom(code) {
      const { data, error } = await db.from("game_rooms").select("state").eq("code", code).maybeSingle();
      if (error) throw error;
      return (data?.state as Room) ?? null;
    },
    async insertRoom(room) {
      const { error } = await db
        .from("game_rooms")
        .insert({ code: room.code, version: room.version, state: room });
      if (error?.code === "23505") return false;
      if (error) throw error;
      return true;
    },
    async replaceRoom(room, expected) {
      const { data, error } = await db
        .from("game_rooms")
        .update({ version: room.version, state: room, updated_at: new Date().toISOString() })
        .eq("code", room.code)
        .eq("version", expected)
        .select("code");
      if (error) throw error;
      return (data?.length ?? 0) > 0;
    },
    async getProfile(id) {
      const { data, error } = await db.from("game_profiles").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data ? toProfile(data) : null;
    },
    async getProfileByName(username) {
      const { data, error } = await db
        .from("game_profiles")
        .select("*")
        .ilike("username", username.replace(/[%_\\]/g, "\\$&"))
        .maybeSingle();
      if (error) throw error;
      return data ? toProfile(data) : null;
    },
    async insertProfile(p) {
      const { error } = await db.from("game_profiles").insert({
        id: p.id,
        username: p.username,
        avatar: p.avatar,
        color: p.color,
        wins: p.wins,
        games: p.games,
        token_hash: p.tokenHash,
      });
      if (error?.code === "23505") return false;
      if (error) throw error;
      return true;
    },
    async updateProfile(id, patch) {
      const row: Record<string, unknown> = {};
      if (patch.avatar !== undefined) row.avatar = patch.avatar;
      if (patch.color !== undefined) row.color = patch.color;
      if (patch.wins !== undefined) row.wins = patch.wins;
      if (patch.games !== undefined) row.games = patch.games;
      if (patch.username !== undefined) row.username = patch.username;
      const { error } = await db.from("game_profiles").update(row).eq("id", id);
      if (error) throw error;
    },
    async leaderboard(limit) {
      const { data, error } = await db
        .from("game_profiles")
        .select("*")
        .gt("games", 0)
        .order("wins", { ascending: false })
        .order("games", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []).map((r) => {
        const { tokenHash: _t, ...p } = toProfile(r);
        return p;
      });
    },
  };
}

let cached: Store | null = null;
export function getStore(): Store {
  if (cached) return cached;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key && process.env.GAME_STORE !== "memory") {
    cached = supabaseStore(createClient(url, key, { auth: { persistSession: false } }));
  } else {
    cached = memoryStore;
  }
  return cached;
}
