"use client";
import { startTransition, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Profile, Room } from "./types";

// ------------------------------------------------------------ session
const KEY = "draftnight.session";
type Session = { profile: Profile; token: string };

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSession: Session | null = null;

function readSession(): Session | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {}
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cachedSession = raw ? JSON.parse(raw) : null;
    } catch {
      cachedSession = null;
    }
  }
  return cachedSession;
}

export function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s));
    else localStorage.removeItem(KEY);
  } catch {}
  listeners.forEach((l) => l());
}

export function useSession() {
  const session = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      window.addEventListener("storage", cb);
      return () => {
        listeners.delete(cb);
        window.removeEventListener("storage", cb);
      };
    },
    readSession,
    () => undefined,
  );
  return session; // undefined while hydrating, null when signed out
}

export async function api<T = unknown>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const s = readSession();
  const res = await fetch(path, {
    method: init?.method ?? (init?.body ? "POST" : "GET"),
    headers: {
      "content-type": "application/json",
      ...(s ? { authorization: `Player ${s.profile.id}.${s.token}` } : {}),
    },
    body: init?.body ? JSON.stringify(init.body) : undefined,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && s) saveSession(null);
    throw new Error(data.error ?? `Request failed (${res.status})`);
  }
  return data as T;
}

// ------------------------------------------------------------ realtime room
let sb: SupabaseClient | null | undefined;
function supabase() {
  if (sb !== undefined) return sb;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  sb = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;
  return sb;
}

type RoomResponse<R = Room> = { room: R; serverNow: number; ai: boolean; store: "memory" | "supabase" };

/** Live room state. `base` picks the game API (draft rooms by default). */
export function useRoom<R extends { version: number; phase: string } = Room>(code: string, base = "/api/rooms") {
  const [data, setData] = useState<RoomResponse<R> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offset, setOffset] = useState(0);
  const versionRef = useRef(0);
  const phaseRef = useRef<string | null>(null);
  const inflight = useRef(false);

  const accept = useCallback((d: RoomResponse<R>) => {
    if (d.room.version < versionRef.current) return;
    versionRef.current = d.room.version;
    setOffset(d.serverNow - Date.now());
    setError(null);
    // A phase change (lobby → draft → judging → results) animates as a view transition; ordinary updates stay instant.
    if (phaseRef.current && phaseRef.current !== d.room.phase) startTransition(() => setData(d));
    else setData(d);
    phaseRef.current = d.room.phase;
  }, []);

  const refresh = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    try {
      accept(await api<RoomResponse<R>>(`${base}/${code}`));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      inflight.current = false;
    }
  }, [code, base, accept]);

  const act = useCallback(
    async (action: string, extra: Record<string, unknown> = {}) => {
      const d = await api<RoomResponse<R>>(`${base}/${code}`, { body: { action, ...extra } });
      accept(d);
      return d;
    },
    [code, base, accept],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
    const client = supabase();
    const fast = !client;
    // Realtime pushes changes; polling is the safety net. During the draft it runs fast so bids never feel stale.
    let slowTick = 0;
    const id = setInterval(() => {
      const live = phaseRef.current !== null && !["lobby", "results", "over"].includes(phaseRef.current);
      if (fast || live || ++slowTick % 3 === 0) if (document.visibilityState === "visible" || fast) refresh();
    }, fast ? 1000 : 1200);
    let channel: ReturnType<SupabaseClient["channel"]> | null = null;
    if (client) {
      channel = client
        .channel(`room-${code}`)
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "game_rooms", filter: `code=eq.${code}` },
          () => refresh(),
        )
        .subscribe();
    }
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
      if (channel) client?.removeChannel(channel);
    };
  }, [code, refresh]);

  return { data, error, act, refresh, now: () => Date.now() + offset };
}

export function useNow(ms = 250) {
  const [, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((t) => t + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
