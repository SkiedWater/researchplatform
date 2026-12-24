import "server-only";
import { aiAvailable, aiFight, aiJudge, generatePool, offlineJudge, pickComment } from "./ai";
import { mutateRoom } from "./engine";
import { slotValue } from "./fiction";
import { getItem, isAuction } from "./items";
import { poolKey } from "./presets";
import { getStore } from "./store";
import type { JudgeResult } from "./types";

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 200);

export async function runJudge(code: string) {
  const store = getStore();
  const room = await store.getRoom(code);
  if (!room || room.phase !== "judging" || !room.draft) return;
  let result: JudgeResult;
  const fiction = room.settings.fiction;
  try {
    result = fiction?.judge === "stats"
      ? offlineJudge(room)
      : aiAvailable()
      ? await (fiction ? aiFight(room) : aiJudge(room))
      : offlineJudge(room, "AI judges are off (no GEMINI_API_KEY) — scored by the built-in calculator.");
  } catch (e) {
    console.error("judge failed", e);
    result = offlineJudge(room, `AI judges hit an error (${errMsg(e)}) — scored by the built-in calculator.`);
  }
  await applyJudge(code, result);
}

async function applyJudge(code: string, result: JudgeResult) {
  const store = getStore();
  let applied = false;
  const room = await mutateRoom(code, (r) => {
    if (r.phase !== "judging") return false;
    r.results = result;
    r.phase = "results";
    r.jobAt = null;
    applied = true;
    const w = r.members.find((m) => m.id === result.ranking[0]);
    r.chat.push({ id: crypto.randomUUID(), by: "system", text: `🏆 ${w?.name ?? "?"} wins!`, at: Date.now(), system: true });
  });
  if (!applied) return room;
  // Update win/game counts.
  await Promise.all(
    result.ranking.map(async (pid, i) => {
      const p = await store.getProfile(pid);
      if (p) await store.updateProfile(pid, { games: p.games + 1, wins: p.wins + (i === 0 ? 1 : 0) });
    }),
  ).catch((e) => console.error("stats update failed", e));
  return room;
}

/** Jobs give up after ~2.7 min on their own; anything older was killed by the platform. */
export const JOB_STALE_MS = 200_000;

export async function rescueStuckJob(code: string) {
  const room = await getStore().getRoom(code);
  if (!room) return null;
  if (room.phase === "judging" && room.draft) {
    return applyJudge(code, offlineJudge(room, "The AI judges took too long — scored by the built-in calculator."));
  }
  if (room.phase === "generating") {
    return mutateRoom(code, (r) => {
      if (r.phase !== "generating") return false;
      r.phase = "lobby";
      r.jobAt = null;
      r.error = "Building the pool took too long. Hit Generate to try again.";
    });
  }
  return room;
}

export async function runGenerate(code: string) {
  const room = await getStore().getRoom(code);
  if (!room || room.phase !== "generating") return;
  const { customTopic, customSlots } = room.settings;
  try {
    // Room for who's here plus a couple of late joiners, not the full max: smaller pool = faster.
    const players = Math.max(room.members.length, Math.min(room.settings.maxPlayers || 2, room.members.length + 2));
    const pool = await generatePool(customTopic, customSlots, players);
    await mutateRoom(code, (r) => {
      if (r.phase !== "generating") return false;
      r.pool = pool.items;
      r.poolMeta = { title: pool.title, blurb: pool.blurb, slotLabels: pool.slotLabels, key: poolKey(customTopic, customSlots) };
      r.phase = "lobby";
      r.jobAt = null;
      r.chat.push({ id: crypto.randomUUID(), by: "system", text: `✨ Pool ready: ${pool.title} (${pool.items.length} picks)`, at: Date.now(), system: true });
    });
  } catch (e) {
    console.error("generate failed", e);
    await mutateRoom(code, (r) => {
      if (r.phase !== "generating") return false;
      r.phase = "lobby";
      r.jobAt = null;
      r.error = `Couldn't build that pool: ${errMsg(e)}`;
    });
  }
}

/** Rewrites the latest pick's template line with an AI one. Safe to call often: one caller claims each pick. */
export async function runCommentary(code: string) {
  if (!aiAvailable()) return;
  let at = 0;
  const claimed = await mutateRoom(code, (r) => {
    const f = r.draft?.feed.at(-1);
    if (!f || f.ai) return false;
    f.ai = "pending";
    at = f.at;
  });
  if (!at || !claimed.draft) return;
  const d = claimed.draft;
  const i = d.feed.findIndex((f) => f.at === at);
  const f = d.feed[i];
  const item = getItem(claimed, f.itemId);
  const fiction = claimed.settings.fiction;
  const name = (id: string) => claimed.members.find((m) => m.id === id)?.name ?? "Someone";
  let line: string | null = null;
  try {
    line = await pickComment({
      topic: claimed.settings.topic === "football" ? "football players" : fiction ? "fictional characters, each placed in one category to win it" : claimed.settings.customTopic,
      item: item?.name ?? "unknown",
      detail: [item?.sub, fiction ? `worth ${slotValue(f.itemId, d.slots[f.by][f.slot], fiction)} of 9999 in this slot` : `rated ${item?.rating}`].filter(Boolean).join(", "),
      tag: f.tag ?? "Solid",
      pickNo: d.pickNo,
      player: name(f.by),
      slot: d.slots[f.by]?.[f.slot]?.label ?? "open",
      price: isAuction(claimed.settings.mode) ? f.price : undefined,
      earlier: d.feed.slice(Math.max(0, i - 3), i).map((e) => `${name(e.by)}: ${getItem(claimed, e.itemId)?.name}`),
    });
  } catch (e) {
    console.error("commentary failed", errMsg(e));
  }
  await mutateRoom(code, (r) => {
    const e = r.draft?.feed.find((x) => x.at === at && x.itemId === f.itemId);
    if (!e) return false;
    e.ai = line ? "done" : "failed";
    if (line) e.note = line;
  });
}
