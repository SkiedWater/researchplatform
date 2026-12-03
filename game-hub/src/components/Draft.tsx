"use client";
import { useMemo, useState } from "react";
import { Check, Lock, Search, SkipForward, Wallet } from "lucide-react";
import { useNow } from "@/lib/client";
import { FOOTBALLERS, matchFilters } from "@/lib/football";
import { getItem, slotFit, SNAKE_TURN } from "@/lib/items";
import type { Item, Member, Room } from "@/lib/types";
import { Pitch } from "./Pitch";
import { Avatar, Rating } from "./ui";

type Act = (action: string, extra?: Record<string, unknown>) => Promise<unknown>;

const GROUPS: Record<string, string[]> = {
  GK: ["GK"],
  DEF: ["CB", "LB", "RB", "LWB", "RWB"],
  MID: ["CDM", "CM", "CAM", "LM", "RM"],
  ATT: ["ST", "CF", "LW", "RW"],
};

function Timer({ deadline, total, now }: { deadline: number | null; total: number; now: () => number }) {
  useNow(250);
  if (!deadline || !total) return null;
  const left = Math.max(0, (deadline - now()) / 1000);
  return (
    <div className="col" style={{ gap: 4, minWidth: 90, alignItems: "flex-end" }}>
      <div className={`timer ${left < 10 ? "low" : ""}`}>{Math.ceil(left)}s</div>
      <div className="timerbar">
        <i style={{ width: `${Math.min(100, (left / total) * 100)}%` }} />
      </div>
    </div>
  );
}

export function Draft({ room, me, act, now, isHost }: { room: Room; me: string; act: Act; now: () => number; isHost: boolean }) {
  const d = room.draft!;
  const [viewing, setViewing] = useState<string>(d.order.includes(me) ? me : d.order[0]);
  const [err, setErr] = useState<string | null>(null);
  const memberById = (id: string) => room.members.find((m) => m.id === id);
  const lastFeed = d.feed[d.feed.length - 1];

  const run = async (a: string, extra?: Record<string, unknown>) => {
    setErr(null);
    try {
      await act(a, extra);
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };

  return (
    <div className="col" style={{ gap: 0 }}>
      {room.settings.mode === "snake" ? (
        <SnakeBanner room={room} me={me} now={now} memberById={memberById} isHost={isHost} run={run} />
      ) : (
        <BudgetBanner room={room} me={me} now={now} memberById={memberById} isHost={isHost} run={run} />
      )}
      {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="draft-grid">
        <div className="col">
          <div className="seg" style={{ alignSelf: "flex-start" }}>
            {d.order.map((pid) => {
              const m = memberById(pid);
              return (
                <button key={pid} className={viewing === pid ? "on" : ""} onClick={() => setViewing(pid)}>
                  {m?.avatar} {pid === me ? "You" : m?.name}
                </button>
              );
            })}
          </div>
          <Pitch room={room} slots={d.slots} picks={d.teams[viewing] ?? []} fresh={lastFeed?.by === viewing ? lastFeed.itemId : null} />
          {room.settings.mode === "budget" && (
            <div className="row small">
              <Wallet size={14} />
              <span className="muted">{viewing === me ? "Your" : `${memberById(viewing)?.name}'s`} budget left:</span>
              <span className="price">${d.budgets[viewing]}</span>
            </div>
          )}
          <Feed room={room} memberById={memberById} />
        </div>
        <div className="col">
          {room.settings.mode === "snake" ? (
            <SnakePool room={room} me={me} run={run} />
          ) : (
            <BudgetMarket room={room} me={me} run={run} />
          )}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ banners
function SnakeBanner({ room, me, now, memberById, isHost, run }: BannerProps) {
  const d = room.draft!;
  const turn = SNAKE_TURN(d.order, d.pickNo);
  const tm = memberById(turn);
  const mine = turn === me;
  const round = Math.floor(d.pickNo / d.order.length) + 1;
  const upcoming = Array.from({ length: Math.min(8, d.totalPicks - d.pickNo) }, (_, i) => SNAKE_TURN(d.order, d.pickNo + i));
  return (
    <>
      <div className={`turn-banner ${mine ? "mine" : ""}`}>
        {tm && <Avatar who={tm} />}
        <div className="grow">
          <div className="display" style={{ fontSize: 20, fontWeight: 800 }}>
            {mine ? "You're on the clock!" : `${tm?.name ?? "?"} is picking…`}
          </div>
          <div className="small muted">
            Round {round} of {d.slots.length} · pick {d.pickNo + 1} of {d.totalPicks}
            {mine && " · choose a player, then a slot"}
          </div>
        </div>
        {isHost && !mine && (
          <button className="btn sm" onClick={() => run("skip")} title="Autopick for them">
            <SkipForward size={14} /> Autopick
          </button>
        )}
        <Timer deadline={d.deadline} total={room.settings.pickTimer} now={now} />
      </div>
      <div className="order-strip" style={{ marginBottom: 14 }}>
        {upcoming.map((pid, i) => {
          const m = memberById(pid);
          return (
            <div key={i} className={`o ${i === 0 ? "now" : ""}`}>
              {m && <Avatar who={m} size="sm" />}
              {pid === me ? "You" : m?.name}
            </div>
          );
        })}
      </div>
    </>
  );
}

type BannerProps = {
  room: Room;
  me: string;
  now: () => number;
  memberById: (id: string) => Member | undefined;
  isHost: boolean;
  run: (a: string, extra?: Record<string, unknown>) => Promise<boolean>;
};

function BudgetBanner({ room, me, now, memberById, isHost, run }: BannerProps) {
  const d = room.draft!;
  const slot = d.slots[d.round];
  const lockedCount = Object.values(d.locked).filter(Boolean).length;
  return (
    <div className="turn-banner">
      <div className="col grow" style={{ gap: 6 }}>
        <div className="small muted">
          Round {d.round + 1} of {d.slots.length} · buying a <b style={{ color: "var(--text)" }}>{slot.label}</b>
        </div>
        <div className="category-roll">🎲 {d.market?.category}</div>
      </div>
      <div className="row">
        {d.order.map((pid) => {
          const m = memberById(pid);
          return m ? (
            <div key={pid} title={`${m.name}: ${d.locked[pid] ? "locked in" : "thinking"}`} style={{ position: "relative", opacity: d.locked[pid] ? 1 : 0.45 }}>
              <Avatar who={m} size="sm" />
              {d.locked[pid] && <Check size={12} style={{ position: "absolute", bottom: -4, right: -4, background: "var(--ok)", color: "#000", borderRadius: 6 }} />}
            </div>
          ) : null;
        })}
        <span className="tiny dim">{lockedCount}/{d.order.length}</span>
      </div>
      {isHost && (
        <button className="btn sm" onClick={() => run("skip")} title="Reveal now — anyone not locked gets an autopick">
          <SkipForward size={14} /> Reveal
        </button>
      )}
      <Timer deadline={d.deadline} total={room.settings.pickTimer} now={now} />
      {d.locked[me] && <span className="badge lime"><Lock size={11} /> Locked — {d.order.length - lockedCount} to go</span>}
    </div>
  );
}

// ------------------------------------------------------------------ snake pool
function SnakePool({ room, me, run }: { room: Room; me: string; run: BannerProps["run"] }) {
  const d = room.draft!;
  const football = room.settings.topic === "football";
  const myTurn = SNAKE_TURN(d.order, d.pickNo) === me;
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<string>("ALL");
  const [hideTaken, setHideTaken] = useState(true);
  const [sel, setSelRaw] = useState<Item | null>(null);
  const [showAll, setShowAll] = useState(false);
  const setSel = (it: Item | null) => {
    setSelRaw(it);
    setShowAll(false);
  };
  const [busy, setBusy] = useState(false);

  const pool = useMemo<Item[]>(() => {
    if (football)
      return FOOTBALLERS.filter((f) => matchFilters(f, room.settings.filters))
        .map((f) => getItem(room, f.id)!)
        .sort((a, b) => b.rating - a.rating);
    return [...room.pool].sort((a, b) => b.rating - a.rating);
  }, [room, football]);

  const taken = useMemo(() => {
    const m = new Map<string, string>();
    for (const [pid, picks] of Object.entries(d.teams)) for (const p of picks) if (p) m.set(p.itemId, pid);
    return m;
  }, [d.teams]);

  const groups = football ? ["ALL", ...Object.keys(GROUPS)] : ["ALL", ...(room.poolMeta?.slotLabels ?? [])];
  const qq = q.trim().toLowerCase();
  const shown = pool.filter((it) => {
    if (hideTaken && taken.has(it.id)) return false;
    if (group !== "ALL") {
      if (football ? !it.positions?.some((p) => GROUPS[group].includes(p)) : it.slotHint !== group) return false;
    }
    if (qq && !(`${it.name} ${it.sub} ${it.tags.join(" ")}`.toLowerCase().includes(qq))) return false;
    return true;
  });

  const myTeam = d.teams[me] ?? [];
  const slotChoices = sel
    ? d.slots
        .map((s, i) => ({ s, i, fit: slotFit(sel, s, room.settings.topic) }))
        .filter(({ i }) => !myTeam[i])
        .sort((a, b) => b.fit - a.fit)
    : [];

  async function draft(slot: number) {
    if (!sel) return;
    setBusy(true);
    if (await run("pick", { itemId: sel.id, slot })) setSel(null);
    setBusy(false);
  }

  return (
    <div className="card tight">
      <div className="pool-tools">
        <div className="row grow" style={{ minWidth: 180, position: "relative" }}>
          <Search size={15} style={{ position: "absolute", left: 11, color: "var(--dim)" }} />
          <input className="input" style={{ paddingLeft: 32 }} placeholder={football ? "Search name, club, nation, era…" : "Search…"} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="seg">
          {groups.map((g) => (
            <button key={g} className={group === g ? "on" : ""} onClick={() => setGroup(g)}>
              {g === "ALL" ? "All" : g}
            </button>
          ))}
        </div>
        <button className={`chip ${hideTaken ? "on" : ""}`} onClick={() => setHideTaken(!hideTaken)}>
          Hide taken
        </button>
      </div>

      {sel && (
        <div className="card tight" style={{ marginBottom: 10, borderColor: "var(--accent-2)", background: "rgba(198,255,74,0.07)" }}>
          <div className="row" style={{ marginBottom: 8 }}>
            <span style={{ fontSize: 22 }}>{sel.emoji}</span>
            <div className="grow">
              <div style={{ fontWeight: 800 }}>{sel.name}</div>
              <div className="tiny muted">{sel.detail ?? sel.sub}</div>
            </div>
            <Rating value={sel.rating} />
          </div>
          {myTurn ? (
            <>
              <div className="tiny dim" style={{ marginBottom: 6 }}>Put them in:</div>
              <div className="wrap-row">
                {(showAll || !slotChoices.some((c) => c.fit >= 0.85) ? slotChoices : slotChoices.filter((c) => c.fit >= 0.85)).map(({ s, i, fit }) => (
                  <button key={i} className={`btn sm ${fit >= 0.95 ? "lime" : fit >= 0.85 ? "" : "ghost"}`} disabled={busy} onClick={() => draft(i)}>
                    {s.label}
                    {fit < 0.85 && <span className="tiny" style={{ color: "var(--hot)" }}> out of pos.</span>}
                  </button>
                ))}
                {!showAll && slotChoices.some((c) => c.fit < 0.85) && slotChoices.some((c) => c.fit >= 0.85) && (
                  <button className="btn sm ghost" onClick={() => setShowAll(true)}>Other slots…</button>
                )}
                <button className="btn sm ghost" onClick={() => setSel(null)}>Cancel</button>
              </div>
            </>
          ) : (
            <div className="tiny dim">Wait for your turn to draft. <button className="btn sm ghost" onClick={() => setSel(null)}>Close</button></div>
          )}
        </div>
      )}

      <div className="tiny dim" style={{ marginBottom: 6 }}>
        {shown.length} {football ? "players" : "picks"} · {taken.size} taken
      </div>
      <div className="pool-list">
        {shown.slice(0, 250).map((it) => {
          const by = taken.get(it.id);
          return (
            <button key={it.id} className={`pool-item ${sel?.id === it.id ? "sel" : ""} ${by ? "taken" : ""}`} disabled={!!by} onClick={() => setSel(it)}>
              <span style={{ fontSize: 22, textAlign: "center" }}>{it.emoji}</span>
              <span style={{ minWidth: 0 }}>
                <div className="nm">{it.name}</div>
                <div className="sb">{by ? `taken by ${room.members.find((m) => m.id === by)?.name}` : it.sub}</div>
              </span>
              <Rating value={it.rating} />
            </button>
          );
        })}
        {shown.length > 250 && <div className="tiny dim" style={{ padding: 8 }}>Showing top 250 — search to find more.</div>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ budget market
function BudgetMarket({ room, me, run }: { room: Room; me: string; run: BannerProps["run"] }) {
  const d = room.draft!;
  const [busy, setBusy] = useState<string | null>(null);
  if (!d.market) return null;
  const slot = d.slots[d.round];
  const items = d.market.itemIds.map((id) => getItem(room, id)).filter((x): x is Item => !!x);
  const remainingAfter = d.slots.length - d.round - 1;
  const cap = (d.budgets[me] ?? 0) - remainingAfter;
  const mine = d.locked[me];
  const playing = me in d.locked;

  async function lock(id: string | null) {
    setBusy(id ?? "none");
    await run("lock", { itemId: id });
    setBusy(null);
  }

  return (
    <div className="card tight">
      <div className="row" style={{ marginBottom: 10, flexWrap: "wrap" }}>
        <div className="grow">
          <div style={{ fontWeight: 800 }}>Market · {slot.label}</div>
          <div className="tiny muted">
            You can spend up to <span className="price">${Math.max(0, cap)}</span> this round (keep $1 per remaining slot).
          </div>
        </div>
        {mine && (
          <button className="btn sm ghost" onClick={() => lock(null)} disabled={!!busy}>
            Change pick
          </button>
        )}
      </div>
      <div className="market">
        {items.map((it, i) => {
          const cheapest = Math.min(...items.map((x) => x.price));
          const poor = it.price > cap && it.price > cheapest;
          const fit = slotFit(it, slot, room.settings.topic);
          return (
            <button
              key={it.id}
              className={`mcard ${mine === it.id ? "sel" : ""} ${poor ? "poor" : ""}`}
              style={{ animationDelay: `${i * 40}ms` }}
              disabled={poor || !playing || !!busy}
              onClick={() => lock(it.id)}
            >
              <span className="tag-price price">${it.price}</span>
              <span className="em">{it.emoji}</span>
              <span className="nm">{it.name}</span>
              <span className="tiny muted">{it.sub}</span>
              <span className="row" style={{ marginTop: "auto" }}>
                <Rating value={it.rating} />
                {fit < 0.95 && room.settings.topic === "football" && <span className="tiny dim">{it.positions?.join("/")}</span>}
                {mine === it.id && <span className="badge lime" style={{ marginLeft: "auto" }}><Lock size={11} /> Locked</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ feed
function Feed({ room, memberById }: { room: Room; memberById: (id: string) => Member | undefined }) {
  const feed = [...room.draft!.feed].reverse().slice(0, 20);
  if (!feed.length) return <div className="small dim">No picks yet.</div>;
  return (
    <div className="card tight">
      <div className="label" style={{ marginBottom: 8 }}>Latest picks</div>
      <div className="feed">
        {feed.map((f, i) => {
          const m = memberById(f.by);
          const it = getItem(room, f.itemId);
          return (
            <div className="f" key={`${f.at}-${i}`}>
              {m && <Avatar who={m} size="sm" />}
              <span className="grow">
                <b>{m?.name}</b> <span className="muted">took</span> {it?.emoji} <b>{it?.name}</b>
                <span className="tiny dim"> · {room.draft!.slots[f.slot]?.label}{f.auto ? " · auto" : ""}</span>
              </span>
              {room.settings.mode === "budget" && it && <span className="price small">${it.price}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
