"use client";
import { addTransitionType, startTransition, useMemo, useState, ViewTransition } from "react";

const TEAM_VT = { fwd: "step-fwd", back: "step-back", default: "none" };
import { Check, Gavel, Hand, Search, SkipForward, Wallet } from "lucide-react";
import { useNow } from "@/lib/client";
import { FOOTBALLERS, matchFilters } from "@/lib/football";
import { SECTIONS, simplePos } from "@/lib/formations";
import { bestOpenSlot, outOf100 } from "@/lib/fiction";
import { fitsSlot, getItem, isAuction, slotFit, slotSection, SNAKE_TURN } from "@/lib/items";
import type { Item, Member, Room } from "@/lib/types";
import { FictionLineup, RollCard } from "./Fiction";
import { Pitch } from "./Pitch";
import { Avatar, Rating } from "./ui";

type Act = (action: string, extra?: Record<string, unknown>) => Promise<unknown>;
type Run = (a: string, extra?: Record<string, unknown>) => Promise<boolean>;

export function Timer({ deadline, total, now, lowAt = 10 }: { deadline: number | null; total: number; now: () => number; lowAt?: number }) {
  useNow(100);
  if (!deadline || !total) return null;
  const left = Math.max(0, (deadline - now()) / 1000);
  const elapsed = Math.max(0, total - left);
  return (
    <div className="col" style={{ gap: 8, minWidth: 96, alignItems: "flex-end" }}>
      <div className={`timer ${left < lowAt ? "low" : ""}`}>{left < lowAt ? left.toFixed(1) : Math.ceil(left)}</div>
      <div className="timerbar">
        {/* keyed on the deadline so a raise restarts the drain; negative delay lines it up with the server clock */}
        <i key={deadline} style={{ animationDuration: `${total}s`, animationDelay: `-${elapsed}s` }} />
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
  const auction = isAuction(room.settings.mode);
  const fiction = room.settings.topic === "fiction";

  // Moving your own players between slots: tap a player, then tap the destination.
  const [moving, setMoving] = useState<number | null>(null);
  const mine = viewing === me && !!d.teams[me];
  const myTeam = d.teams[me] ?? [];
  const mySlots = d.slots[me] ?? [];
  const moveTargets =
    moving === null
      ? new Set(myTeam.map((p, i) => (p ? i : -1)).filter((i) => i >= 0))
      : new Set(
          mySlots
            .map((sl, i) => i)
            .filter(
              (i) =>
                i !== moving &&
                (!auction || !!myTeam[i] || slotSection(room, mySlots[i]) === slotSection(room, mySlots[moving])),
            ),
        );
  const onMySlot = async (i: number) => {
    if (moving === null) return setMoving(i);
    const from = moving;
    setMoving(null);
    if (from === i) return;
    await run("swap", { from, to: i });
  };

  const run: Run = async (a, extra) => {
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
      {auction ? (
        <AuctionBanner room={room} me={me} now={now} isHost={isHost} run={run} memberById={memberById} />
      ) : (
        <SnakeBanner room={room} me={me} now={now} memberById={memberById} isHost={isHost} run={run} />
      )}
      {err && <div className="err" style={{ marginBottom: 12 }}>{err}</div>}
      <div className="draft-grid">
        <div className="col">
          <div className="seg" style={{ alignSelf: "flex-start" }}>
            {d.order.map((pid) => {
              const m = memberById(pid);
              return (
                <button
                  key={pid}
                  className={viewing === pid ? "on" : ""}
                  onClick={() =>
                    startTransition(() => {
                      addTransitionType(d.order.indexOf(pid) > d.order.indexOf(viewing) ? "fwd" : "back");
                      setViewing(pid);
                    })
                  }
                >
                  {m?.avatar} {pid === me ? "You" : m?.name}
                </button>
              );
            })}
          </div>
          <ViewTransition key={viewing} enter={TEAM_VT} exit={TEAM_VT} default="none">
          <div>
          {fiction ? (
            <FictionLineup
              room={room}
              playerId={viewing}
              fresh={lastFeed?.by === viewing ? lastFeed.itemId : null}
              moving={mine ? moving : null}
              onSlot={mine && room.settings.mode === "auction" ? onMySlot : undefined}
            />
          ) : (
          <Pitch
            room={room}
            slots={d.slots[viewing] ?? []}
            picks={d.teams[viewing] ?? []}
            fresh={lastFeed?.by === viewing ? lastFeed.itemId : null}
            targets={mine ? moveTargets : undefined}
            onSlot={mine ? onMySlot : undefined}
          />
          )}
          </div>
          </ViewTransition>
          {mine && (!fiction || room.settings.mode === "auction") && (
            <div className="tiny dim" style={{ marginTop: 6 }}>
              {moving === null ? fiction ? "Tap a character, then a category, to move them. Your card locks when the last one sells" : "Tap one of your players to move them to another spot." : (
                <>
                  Now tap where {getItem(room, d.teams[me][moving]!.itemId)?.name} should go.{" "}
                  <button className="btn ghost sm" onClick={() => setMoving(null)}>Cancel</button>
                </>
              )}
            </div>
          )}
          {auction && <Wallets room={room} me={me} memberById={memberById} />}
          <Feed room={room} memberById={memberById} />
        </div>
        <div className="col">
          {auction ? <AuctionLot room={room} me={me} now={now} run={run} memberById={memberById} /> : d.roll ? <RollCard room={room} me={me} run={run} /> : <SnakePool room={room} me={me} run={run} />}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ snake
function SnakeBanner({
  room,
  me,
  now,
  memberById,
  isHost,
  run,
}: {
  room: Room;
  me: string;
  now: () => number;
  memberById: (id: string) => Member | undefined;
  isHost: boolean;
  run: Run;
}) {
  const d = room.draft!;
  const turn = SNAKE_TURN(d.order, d.pickNo);
  const tm = memberById(turn);
  const mine = turn === me;
  const round = Math.floor(d.pickNo / d.order.length) + 1;
  const rounds = Math.ceil(d.totalPicks / d.order.length);
  const upcoming = Array.from({ length: Math.min(8, d.totalPicks - d.pickNo) }, (_, i) => SNAKE_TURN(d.order, d.pickNo + i));
  return (
    <>
      <div className={`turn-banner ${mine ? "mine" : ""}`}>
        {tm && <Avatar who={tm} />}
        <div className="grow">
          <div className="display" style={{ fontSize: 28 }}>
            {mine ? "You're on the clock" : `${tm?.name ?? "?"} is picking`}
          </div>
          <div className="small muted">
            Round {round} of {rounds} · pick {d.pickNo + 1} of {d.totalPicks}
            {mine && (d.roll ? " · place this character" : " · choose a player, then a slot")}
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

function SnakePool({ room, me, run }: { room: Room; me: string; run: Run }) {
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

  const groups = football ? ["ALL", ...SECTIONS.map((s) => s.key)] : ["ALL", ...(room.poolMeta?.slotLabels ?? [])];
  const qq = q.trim().toLowerCase();
  const shown = pool.filter((it) => {
    if (hideTaken && taken.has(it.id)) return false;
    if (group !== "ALL") {
      const roles = SECTIONS.find((s) => s.key === group)?.roles as readonly string[] | undefined;
      if (football ? !it.positions?.some((p) => roles?.includes(simplePos(p))) : it.slotHint !== group) return false;
    }
    if (qq && !`${it.name} ${it.sub} ${it.tags.join(" ")}`.toLowerCase().includes(qq)) return false;
    return true;
  });

  const myTeam = d.teams[me] ?? [];
  const slotChoices = sel
    ? (d.slots[me] ?? [])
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
          <input className="input" type="search" name="pool-search" aria-label="Search the pool" autoComplete="off" spellCheck={false} style={{ paddingLeft: 32 }} placeholder={football ? "Search name, club, nation, era…" : "Search…"} value={q} onChange={(e) => setQ(e.target.value)} />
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
              <div style={{ fontWeight: 500 }}>{sel.name}</div>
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

// ------------------------------------------------------------------ auction
function AuctionBanner({
  room,
  me,
  now,
  isHost,
  run,
  memberById,
}: {
  room: Room;
  me: string;
  now: () => number;
  isHost: boolean;
  run: Run;
  memberById: (id: string) => Member | undefined;
}) {
  const a = room.draft!.auction!;
  const lot = a.lot;
  const opener = lot ? memberById(lot.opener) : undefined;
  const mine = lot?.opener === me && !lot.opened;
  return (
    <div className={`turn-banner ${mine ? "mine" : ""}`} style={{ flexWrap: "wrap" }}>
      {opener && <Avatar who={opener} />}
      <div className="col grow" style={{ gap: 8 }}>
        <div className="display" style={{ fontSize: 28 }}>
          {!lot
            ? "…"
            : lot.opened
              ? "Bidding is open"
              : mine
                ? "Your lot. Open the bidding or skip"
                : `${opener?.name ?? "?"} is opening the bidding`}
        </div>
        {a.sections.length > 1 && <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
          {a.sections.map((s, i) => (
            <span key={s.key} className={`badge ${i === a.section ? "lime" : i < a.section ? "" : "violet"}`} style={{ opacity: i < a.section ? 0.55 : 1 }}>
              {i < a.section && <Check size={11} />} {s.label}
            </span>
          ))}
        </div>}
        <div className="small muted">
          <span className="mono">Lot {String(a.lotNo).padStart(3, "0")}</span>{a.sections.length > 1 && ` · ${a.sections[a.section]?.label ?? "Done"}`}
        </div>
      </div>
      {isHost && lot && (
        <button className="btn sm" onClick={() => run("skip")} title="Close this lot now: the high bidder (or the opener at $0) takes the player">
          <Gavel size={14} strokeWidth={1.5} /> Hammer down
        </button>
      )}
      <Timer deadline={lot?.endsAt ?? null} total={room.settings.bidTimer} now={now} lowAt={4} />
    </div>
  );
}

function AuctionLot({
  room,
  me,
  now,
  run,
  memberById,
}: {
  room: Room;
  me: string;
  now: () => number;
  run: Run;
  memberById: (id: string) => Member | undefined;
}) {
  useNow(500);
  const d = room.draft!;
  const a = d.auction!;
  const lot = a.lot;
  const [custom, setCustom] = useState("");
  const [busy, setBusy] = useState(false);
  // Bids show the instant you click; the server round trip confirms (or corrects) them a moment later.
  const [optimistic, setOptimistic] = useState<{ amount: number; lotNo: number } | null>(null);
  const item = lot ? getItem(room, lot.itemId) : null;
  const last = a.last && now() - a.last.at < 6000 ? a.last : null;
  const lastItem = last ? getItem(room, last.itemId) : null;

  if (!lot || !item) return <div className="card"><span className="spinner" /></div>;

  const budget = d.budgets[me] ?? 0;
  const eligible = lot.eligible.includes(me);
  const opt = optimistic && optimistic.lotNo === lot.no && (optimistic.amount > lot.bid || !lot.opened) ? optimistic : null;
  const shownBid = opt ? opt.amount : lot.bid;
  const leading = opt ? true : lot.leader === me;
  const passed = lot.passed.includes(me);
  const min = lot.opened || opt ? shownBid + 1 : 0;
  const leader = opt ? memberById(me) : lot.leader ? memberById(lot.leader) : null;
  const opener = memberById(lot.opener);
  const myTurn = !lot.opened && lot.opener === me;
  const skipsLeft = a.skips[me] ?? 0;
  const sec = a.sections[a.section]?.key;
  const fiction = room.settings.fiction;
  const teams = room.settings.mode === "teams";
  const mySlot = fiction
    ? teams || !d.teams[me] ? undefined : d.slots[me][bestOpenSlot(d, me, item.id, fiction)]
    : (d.slots[me] ?? []).find((sl, i) => !d.teams[me]?.[i] && slotSection(room, sl) === sec && fitsSlot(room, item, sl));
  const quick = [...new Set([min, min + 1, min + 3, min + 5, min + 10])].filter((x) => x <= budget).slice(0, 4);

  async function go(action: "bid" | "pass" | "skipLot", amount?: number) {
    if (action === "bid" && amount !== undefined) setOptimistic({ amount, lotNo: lot!.no });
    setBusy(true);
    setCustom("");
    await run(action, { amount, lotNo: lot!.no });
    setOptimistic(null);
    setBusy(false);
  }

  return (
    <div className="col" style={{ gap: 12 }}>
      {last && lastItem && (
        <div className={`sold ${last.skipped ? "skip" : ""}`} key={last.at}>
          {last.skipped ? (
            <>
              <SkipForward size={16} strokeWidth={1.5} /> <span><b>{lastItem.name}</b> was passed over</span>
            </>
          ) : (
            <>
              <Gavel size={16} strokeWidth={1.5} />
              <span className="grow">
                <b>{lastItem.name}</b> sold to <b>{last.by === me ? "you" : memberById(last.by ?? "")?.name}</b>
              </span>
              <span className="price">${last.price}</span>
            </>
          )}
        </div>
      )}

      <div className={`lot-card ${leading ? "leading" : ""}`} key={lot.no}>
        <div className="row" style={{ marginBottom: 16 }}>
          <span className="lot-no grow">Lot {String(a.lotNo).padStart(3, "0")}</span>
          {busy && <span className="tiny dim">Sending…</span>}
        </div>
        <div className="row" style={{ alignItems: "flex-start", marginBottom: 24, gap: 16 }}>
          {item.emoji && <span className="lot-glyph">{item.emoji}</span>}
          <div className="grow" style={{ minWidth: 0 }}>
            <div className="lot-name">{item.name}</div>
            <div className="small muted">{item.sub}</div>
            {item.detail && (
              <div
                className="tiny dim"
                title={item.detail}
                style={{ marginTop: 4, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}
              >
                {item.detail}
              </div>
            )}
          </div>
          {(!fiction || teams) && <Rating value={item.rating} grade={fiction ? outOf100(item.rating) : undefined} />}
        </div>

        <div className="row" style={{ alignItems: "flex-end", marginBottom: 12 }}>
          <div className="col" style={{ gap: 4 }}>
            <div className="bid-label">{lot.opened || opt ? "High bid" : "Opening bid"}</div>
            <div key={shownBid} className={`bid-figure hit ${opt ? "pending" : ""}`}>${shownBid}</div>
          </div>
          <div className="grow small" style={{ paddingBottom: 8 }}>
            {leader ? (
              <span className="row" style={{ gap: 8 }}>
                <Avatar who={leader} size="sm" /> <b>{leading ? "You" : leader.name}</b>
              </span>
            ) : (
              <span className="muted">
                {lot.opener === me ? "You" : opener?.name} open{lot.opener === me ? "" : "s"} the bidding, any amount from $0
              </span>
            )}
          </div>
        </div>

        <div className="bidders" style={{ marginBottom: 20 }}>
          {d.order.map((pid) => {
            const m = memberById(pid);
            if (!m) return null;
            const inLot = lot.eligible.includes(pid);
            const out = lot.passed.includes(pid);
            const state = !inLot ? "doesn't need one" : pid === lot.leader ? "leading" : !lot.opened && pid === lot.opener ? "opening" : out ? "passed" : "in";
            return (
              <span key={pid} className={`bidder ${state === "leading" ? "lead" : ""} ${!inLot || out ? "out" : ""}`} title={`${m.name}: ${state}`}>
                {m.avatar} {pid === me ? "You" : m.name} <span className="mono dim">{state === "in" ? `$${d.budgets[pid]}` : state}</span>
              </span>
            );
          })}
        </div>

        {!d.order.includes(me) ? (
          <div className="small dim">Spectating.</div>
        ) : myTurn ? (
          <div className="col" style={{ gap: 8 }}>
            <div className="small">
              {mySlot ? <>Goes in your <b>{mySlot.label}</b> slot. </> : null}Open at any price. If nobody outbids you, the lot is yours. You have <span className="price">${budget}</span>
            </div>
            <div className="wrap-row">
              {quick.map((amt, i) => (
                <button key={amt} className={`btn ${i === 0 ? "lime" : ""}`} disabled={busy} onClick={() => go("bid", amt)}>
                  <span className="bid-btn">Open ${amt}</span>
                </button>
              ))}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input"
                style={{ maxWidth: 120 }}
                name="bid" aria-label="Custom bid in dollars" autoComplete="off"
                inputMode="numeric"
                placeholder="$0+"
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && custom && go("bid", Number(custom))}
              />
              <button className="btn sm" disabled={busy || !custom} onClick={() => go("bid", Number(custom))}>Open</button>
              <div className="grow" />
              <button className="btn sm ghost" disabled={busy || skipsLeft <= 0} onClick={() => go("skipLot")} title="Get a different player">
                <SkipForward size={14} /> Skip ({skipsLeft} left)
              </button>
            </div>
            {skipsLeft <= 0 && <div className="tiny dim">No skips left, so this one is yours to open. If the clock runs out you open at $0</div>}
          </div>
        ) : !lot.opened ? (
          <div className="col" style={{ gap: 8 }}>
            <div className="small dim">
              Waiting for {opener?.name} to open the bidding{eligible ? ", then you can raise" : ""}
            </div>
            {eligible && !passed && (
              <button className="btn sm ghost" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => go("pass")}>
                <Hand size={14} /> Not interested
              </button>
            )}
          </div>
        ) : !eligible ? (
          <div className="small dim">{fiction ? "Your line-up is full, so you sit this one out" : <>You don&apos;t have an open {simplePos(item.positions?.[0] ?? "")} slot in this line, so you sit this one out</>}</div>
        ) : leading ? (
          <div className="badge lime" style={{ fontSize: 13, height: 32, padding: "0 12px" }}>You lead at ${shownBid}. Hold your nerve</div>
        ) : (
          <div className="col" style={{ gap: 8 }}>
            {mySlot && <div className="tiny dim">Would go in your <b>{mySlot.label}</b> slot · you have <span className="price">${budget}</span></div>}
            <div className="wrap-row">
              {quick.map((amt, i) => (
                <button key={amt} className={`btn ${i === 0 ? "lime" : ""}`} disabled={busy} onClick={() => go("bid", amt)}>
                  <span className="bid-btn">${amt}</span>
                </button>
              ))}
              {!quick.length && <span className="small dim">You can&apos;t afford the next bid (${min}).</span>}
            </div>
            <div className="row" style={{ gap: 8 }}>
              <input
                className="input"
                style={{ maxWidth: 120 }}
                name="bid" aria-label="Custom bid in dollars" autoComplete="off"
                inputMode="numeric"
                placeholder={`$${min}+`}
                value={custom}
                onChange={(e) => setCustom(e.target.value.replace(/[^0-9]/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && custom && go("bid", Number(custom))}
              />
              <button className="btn sm" disabled={busy || !custom} onClick={() => go("bid", Number(custom))}>Bid</button>
              <div className="grow" />
              {!passed ? (
                <button className="btn sm ghost" disabled={busy} onClick={() => go("pass")}>
                  <Hand size={14} /> Pass
                </button>
              ) : (
                <span className="tiny dim">You passed. Bid to jump back in</span>
              )}
            </div>
          </div>
        )}

        {lot.bids.length > 0 && (
          <div className="tiny dim" style={{ marginTop: 12 }}>
            {[...lot.bids].reverse().slice(0, 5).map((b, i) => (
              <span key={i}>{i > 0 && " · "}{b.by === me ? "You" : memberById(b.by)?.name} ${b.amount}</span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Wallets({ room, me, memberById }: { room: Room; me: string; memberById: (id: string) => Member | undefined }) {
  const d = room.draft!;
  return (
    <div className="row small" style={{ flexWrap: "wrap", gap: 8 }}>
      <Wallet size={14} />
      {d.order.map((pid) => {
        const m = memberById(pid);
        const open = (d.teams[pid] ?? []).filter((p) => !p).length;
        return (
          <span key={pid} className="badge">
            {m?.avatar} {pid === me ? "You" : m?.name} <span className="price">${d.budgets[pid]}</span>
            <span className="dim"> · {open} open{d.auction ? ` · ${d.auction.skips[pid] ?? 0} skips` : ""}</span>
          </span>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ feed
function Feed({ room, memberById }: { room: Room; memberById: (id: string) => Member | undefined }) {
  const d = room.draft!;
  const feed = [...d.feed].reverse().slice(0, 20);
  if (!feed.length) return <div className="small dim">No picks yet.</div>;
  return (
    <div className="card tight">
      <div className="label" style={{ marginBottom: 8 }}>Commentary</div>
      <div className="commentary" aria-live="polite">
        {feed.map((f, i) => {
          const m = memberById(f.by);
          const it = getItem(room, f.itemId);
          const n = d.feed.length - i;
          return (
            <article className="call" key={`${f.at}-${f.itemId}`}>
              <div className="call-head">
                <span className="mono tiny dim">Pick {String(n).padStart(2, "0")}</span>
                {f.tag && <span className={`call-tag ${f.tag.toLowerCase()}`}>{f.tag}</span>}
                {isAuction(room.settings.mode) && f.price !== undefined && <span className="price small">${f.price}</span>}
              </div>
              <div className="call-pick">
                {m && <Avatar who={m} size="sm" />}
                <span>
                  <b style={{ color: m?.color }}>{m?.name}</b> <span className="dim">→</span> {it?.name}
                  <span className="tiny dim"> · {d.slots[f.by]?.[f.slot]?.label}</span>
                </span>
              </div>
              {/* keyed on the text so the AI rewrite fades in over the template line */}
              <p key={f.note} className={`call-note ${f.ai === "pending" ? "pending" : ""}`}>{f.note}</p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
