"use client";
import { useEffect, useRef, useState, ViewTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { Copy, LogOut, Play, RotateCcw, ScrollText, UserX } from "lucide-react";
import { useRoom, useSession } from "@/lib/client";
import type { ImpView } from "@/lib/imposter-engine";
import type { ImpSettings } from "@/lib/imposter";
import { REACTIONS } from "@/lib/imposter-words";
import { ProfileSetup } from "@/components/ProfileSetup";
import { ImposterSetup } from "@/components/ImposterSetup";
import { FlipCard, RoleFace } from "@/components/FlipCard";
import { Chat } from "@/components/Chat";
import { Timer } from "@/components/Draft";
import { Avatar, TopBar } from "@/components/ui";

type Act = (a: string, x?: Record<string, unknown>) => Promise<unknown>;

export default function ImposterRoom() {
  const { code: raw } = useParams<{ code: string }>();
  const code = raw.toUpperCase();
  const router = useRouter();
  const session = useSession();
  const { data, error, act, now, refresh } = useRoom<ImpView>(code, "/api/imposter");
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, setPending] = useState<ImpSettings | null>(null);
  const [logOpen, setLogOpen] = useState(true);
  const joinTried = useRef(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const room = data?.room;
  const me = session?.profile.id ?? "";
  const isMember = !!room?.members.some((m) => m.id === me);
  const isHost = room?.hostId === me;

  useEffect(() => {
    if (!session || !room || isMember || joinTried.current || room.phase !== "lobby") return;
    joinTried.current = true;
    act("join").catch((e) => setErr((e as Error).message));
  }, [session, room, isMember, act]);

  // Ask the server to move on right when a timer runs out.
  const deadline = room?.deadline ?? null;
  useEffect(() => {
    if (!deadline) return;
    const id = setTimeout(() => refresh(), Math.max(0, deadline - now()) + 200);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, refresh]);

  const run: Act = async (a, x) => {
    setErr(null);
    try {
      return await act(a, x);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  function changeSettings(s: ImpSettings) {
    setPending(s);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      await run("settings", { settings: s });
      setPending(null);
    }, 250);
  }

  if (session === undefined) return <div className="wrap" />;
  if (!session)
    return (
      <div className="wrap" data-game="imposter">
        <TopBar />
        <div className="card" style={{ maxWidth: 460, margin: "40px auto" }}>
          <h2 style={{ fontSize: 22, marginBottom: 4 }}>Joining room {code}</h2>
          <p className="small muted" style={{ marginTop: 0 }}>Pick a username first.</p>
          <ProfileSetup />
        </div>
      </div>
    );
  if (!room)
    return (
      <div className="wrap" data-game="imposter">
        <TopBar profile={session.profile} />
        <div className="card" style={{ maxWidth: 460, margin: "40px auto", textAlign: "center" }}>
          {error ? (
            <>
              <h2 style={{ fontSize: 22 }}>Hmm.</h2>
              <p className="muted">{error}</p>
              <button className="btn primary" onClick={() => router.push("/")}>Back home</button>
            </>
          ) : (
            <span className="spinner" />
          )}
        </div>
      </div>
    );

  const s = pending ?? room.settings;
  const nameOf = (id: string) => room.members.find((m) => m.id === id)?.name ?? "Someone";
  const playing = room.phase !== "lobby" && room.phase !== "over";
  const chatOpen = s.chat || !playing || (room.phase === "discuss" && s.discussion === "chat");
  const showLog = s.log && room.clues.length > 0;

  return (
    <ViewTransition enter="curtain" exit="curtain" default="none">
    <div className="wrap" data-game="imposter">
      <TopBar profile={session.profile} />
      <div className="room-head">
        <div className="row" style={{ gap: 12 }}>
          <span className="mono tiny dim">Imposter</span>
          <button className="code-pill" onClick={() => {
            navigator.clipboard?.writeText(`${location.origin}/imposter/${code}`).then(() => {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            });
          }}>
            {code} <Copy size={13} /> {copied && <span className="tiny">Copied</span>}
          </button>
          {playing && <span className="badge">Round {room.round || 1}</span>}
        </div>
        <button className="btn ghost sm" onClick={async () => { await run("leave"); router.push("/"); }}>
          <LogOut size={14} /> Leave
        </button>
      </div>

      {err && <div className="err">{err}</div>}

      <div className={`imp-layout ${showLog && logOpen ? "with-log" : ""}`}>
        <ViewTransition key={room.phase + (room.phase === "clue" ? room.turn : "")} enter="phase" exit="phase" default="none">
          <main className="imp-main">
            {room.phase === "lobby" && (
              <Lobby room={room} s={s} me={me} isHost={isHost} ai={!!data?.ai} onChange={changeSettings} run={run} />
            )}
            {room.phase === "reveal" && room.me && <Reveal card={room.me} deadline={room.deadline} total={s.revealSecs} now={now} isHost={isHost} run={run} />}
            {room.phase === "clue" && <Turn room={room} me={me} now={now} run={run} />}
            {(room.phase === "discuss" || room.phase === "vote" || room.phase === "result") && (
              <Debate room={room} me={me} now={now} isHost={isHost} run={run} />
            )}
            {room.phase === "over" && <Over room={room} me={me} isHost={isHost} run={run} />}
          </main>
        </ViewTransition>

        {showLog && (
          <aside className={`imp-log card tight ${logOpen ? "" : "closed"}`}>
            <button className="label row" style={{ width: "100%", justifyContent: "space-between" }} onClick={() => setLogOpen(!logOpen)}>
              <span className="row" style={{ gap: 6 }}><ScrollText size={14} /> What everyone said</span>
              <span className="tiny dim">{logOpen ? "Hide" : "Show"}</span>
            </button>
            {logOpen &&
              [...new Set(room.clues.map((c) => c.round))].map((r) => (
                <div key={r} className="log-round">
                  <div className="mono tiny dim">Round {r}</div>
                  {room.clues.filter((c) => c.round === r).map((c, k) => (
                    <div key={k} className="log-line">
                      <b style={{ color: room.members.find((m) => m.id === c.by)?.color }}>{nameOf(c.by)}</b>
                      <span className={c.text === "…" ? "dim" : ""}>{c.text === "…" ? "ran out of time" : c.text}</span>
                    </div>
                  ))}
                </div>
              ))}
          </aside>
        )}
      </div>

      {playing && room.me && <MyCard card={room.me} />}
      {s.emojis && isMember && <Reactions room={room} run={run} now={now} />}
      {chatOpen && (
        <div className="imp-chat">
          <Chat room={room} act={act} canChat={isMember} />
        </div>
      )}
    </div>
    </ViewTransition>
  );
}

// ------------------------------------------------------------ lobby
function Lobby({ room, s, me, isHost, ai, onChange, run }: { room: ImpView; s: ImpSettings; me: string; isHost: boolean; ai: boolean; onChange: (s: ImpSettings) => void; run: Act }) {
  return (
    <section className="stage wider">
      <h1 className="stage-title sm">
        Find the <span className="hl">imposter</span>
      </h1>
      <div className="card tight">
        <div className="label" style={{ marginBottom: 8 }}>
          At the table <span className="mono dim">{room.members.length}/{s.maxPlayers}</span>
        </div>
        <div className="wrap-row">
          {room.members.map((m) => (
            <span key={m.id} className="badge">
              <Avatar who={m} size="sm" host={m.id === room.hostId} /> {m.name}
              {isHost && m.id !== me && (
                <button className="btn ghost sm" aria-label={`Remove ${m.name}`} style={{ padding: 2 }} onClick={() => run("kick", { targetId: m.id })}>
                  <UserX size={12} />
                </button>
              )}
            </span>
          ))}
        </div>
      </div>
      <div className="card">
        <ImposterSetup s={s} onChange={onChange} players={room.members.length} online ai={ai} disabled={!isHost} />
      </div>
      {isHost ? (
        <button className="btn primary lg block" disabled={room.members.length < 3} onClick={() => run("start")}>
          <Play size={18} strokeWidth={1.5} /> {room.members.length < 3 ? "Waiting for 3 players" : "Deal the roles"}
        </button>
      ) : (
        <p className="muted center">Waiting for the host to deal</p>
      )}
    </section>
  );
}

// ------------------------------------------------------------ the dramatic reveal
type Card = NonNullable<ImpView["me"]>;
function Reveal({ card, deadline, total, now, isHost, run }: { card: Card; deadline: number | null; total: number; now: () => number; isHost: boolean; run: Act }) {
  return (
    <section className={`stage imp-stage reveal-${card.role}`}>
      <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
        <span className="mono tiny" style={{ color: "var(--red)" }}>Your card</span>
        <Timer deadline={deadline} total={total} now={now} lowAt={4} />
      </div>
      <FlipCard
        auto
        front={<div className="flip-main">?</div>}
        back={<RoleFace {...card} />}
      />
      <p className="muted center" style={{ margin: 0 }}>
        {card.role === "imposter"
          ? "You don't know the word. Listen, then blend in"
          : card.role === "jester"
            ? "You know the word. Act suspicious enough to get voted out"
            : "Give clues that prove you know it, without handing it to the imposter"}
      </p>
      {isHost && <button className="btn ghost sm" onClick={() => run("skip")}>Everyone&apos;s ready</button>}
    </section>
  );
}

/** Your card stays one long-press away for the rest of the game. */
function MyCard({ card }: { card: Card }) {
  return (
    <div className="my-card">
      <FlipCard small holdMs={350} front={<div className="flip-kicker">Hold · your card</div>} back={<RoleFace {...card} />} />
    </div>
  );
}

// ------------------------------------------------------------ clue turns
function Turn({ room, me, now, run }: { room: ImpView; me: string; now: () => number; run: Act }) {
  const speakers = room.order.filter((id) => room.alive.includes(id));
  const who = speakers[room.turn];
  const mine = who === me;
  const m = room.members.find((x) => x.id === who);
  const [text, setText] = useState("");
  const typed = useRef(false);

  return (
    <section className="stage imp-stage">
      <div className="turn-dots">
        {speakers.map((id, k) => <i key={id} className={k < room.turn ? "done" : k === room.turn ? "on" : ""} title={room.members.find((x) => x.id === id)?.name} />)}
      </div>
      <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
        <span className="mono tiny dim">Round {room.round} · {room.turn + 1} of {speakers.length}</span>
        <Timer deadline={room.deadline} total={room.showing ? room.settings.showSecs : room.settings.clueSecs} now={now} lowAt={5} />
      </div>
      <div className="speaker">
        {m && <Avatar who={m} size="lg" />}
        <div className="speaker-name">{mine ? "Your turn" : m?.name}</div>
      </div>
      {room.showing ? (
        <div key={room.showing.text} className="said">&ldquo;{room.showing.text}&rdquo;</div>
      ) : mine ? (
        <form
          className="row clue-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) run("clue", { text });
          }}
        >
          <input
            className="input lg"
            name="clue" aria-label="Your clue" autoComplete="off"
            autoFocus
            maxLength={60}
            placeholder="One word or a short phrase…"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (!typed.current) {
                typed.current = true;
                run("typing");
              }
            }}
          />
          <button className="btn primary lg" disabled={!text.trim()}>Say it</button>
        </form>
      ) : (
        <div className="thinking">
          {room.typing ? "typing" : "thinking"}
          <span className="dots"><i /><i /><i /></span>
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------------------ discuss, vote, result
function Debate({ room, me, now, isHost, run }: { room: ImpView; me: string; now: () => number; isHost: boolean; run: Act }) {
  const alive = room.members.filter((m) => room.alive.includes(m.id));
  const myVote = room.votes[me];
  const canVote = room.alive.includes(me);
  const o = room.outcome;
  const total = room.phase === "vote" ? room.settings.voteSecs : room.phase === "discuss" ? (room.tiebreaks ? Math.min(60, room.settings.discussSecs) : room.settings.discussSecs) : 0;

  if (room.phase === "result" && o)
    return (
      <section className="stage imp-stage">
        {o.tie ? (
          <>
            <div className="mono tiny" style={{ color: "var(--red)" }}>Tie</div>
            <h1 className="stage-title">Nobody goes</h1>
            <p className="muted">{room.tiebreaks <= 3 ? `Tiebreak ${room.tiebreaks} of 3. Argue it out again` : "Three ties. Straight into another round"}</p>
          </>
        ) : o.again ? (
          <>
            <div className="mono tiny dim">The table decided</div>
            <h1 className="stage-title">Another round</h1>
          </>
        ) : (
          <>
            <div className="mono tiny dim">Voted out</div>
            <h1 className="stage-title">{room.members.find((m) => m.id === o.out)?.name}</h1>
            <div className={`verdict ${o.role}`}>{o.role === "imposter" ? "was an imposter" : o.role === "jester" ? "was the jester" : "was innocent"}</div>
          </>
        )}
        <Tally room={room} />
      </section>
    );

  return (
    <section className="stage imp-stage">
      <div className="row" style={{ justifyContent: "space-between", width: "100%" }}>
        <div>
          <div className="mono tiny" style={{ color: "var(--red)" }}>
            {room.phase === "vote" ? "Vote" : room.tiebreaks ? `Tiebreak ${room.tiebreaks}` : "Discussion"}
          </div>
          <h1 className="stage-title sm" style={{ margin: 0 }}>
            {room.phase === "vote" ? "Who's the imposter?" : room.settings.discussion === "live" ? "Talk it out loud" : "Talk it out in chat"}
          </h1>
        </div>
        <Timer deadline={room.deadline} total={total} now={now} />
      </div>

      {room.phase === "discuss" ? (
        <>
          <p className="muted" style={{ margin: 0 }}>Go back through what everyone said. Who sounded like they were guessing?</p>
          {isHost && <button className="btn" onClick={() => run("skip")}>Skip to the vote</button>}
        </>
      ) : (
        <>
          <div className="vote-grid">
            {alive.map((m) => {
              const n = Object.values(room.votes).filter((v) => v === m.id).length;
              return (
                <button key={m.id} className={`vote ${myVote === m.id ? "on" : ""}`} disabled={!canVote || m.id === me} onClick={() => run("vote", { target: m.id })}>
                  <Avatar who={m} />
                  <span>{m.id === me ? "You" : m.name}</span>
                  {n > 0 && <span className="mono tiny">{n}</span>}
                </button>
              );
            })}
          </div>
          <button className={`btn block ${myVote === "again" ? "primary" : ""}`} disabled={!canVote} onClick={() => run("vote", { target: "again" })}>
            <RotateCcw size={15} /> Not sure yet, another round
          </button>
          <div className="tiny dim center mono">
            {Object.keys(room.votes).length} of {room.alive.length} voted{!canVote && " · you're out, watching"}
          </div>
        </>
      )}
    </section>
  );
}

function Tally({ room }: { room: ImpView }) {
  const t = room.outcome?.tally ?? {};
  const rows = Object.entries(t).sort((a, b) => b[1] - a[1]);
  if (!rows.length) return <p className="muted tiny">Nobody voted</p>;
  return (
    <div className="tally">
      {rows.map(([id, n]) => (
        <div key={id} className="row">
          <span className="grow">{id === "again" ? "Another round" : room.members.find((m) => m.id === id)?.name}</span>
          <span className="mono">{n}</span>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------ game over
function Over({ room, me, isHost, run }: { room: ImpView; me: string; isHost: boolean; run: Act }) {
  const r = room.reveal;
  const myRole = r?.roles[me];
  const won = room.winner && myRole && (room.winner === "crew" ? myRole === "crew" : room.winner === myRole);
  return (
    <section className="stage imp-stage">
      <div className="mono tiny" style={{ color: "var(--red)" }}>{won ? "You win" : "Game over"}</div>
      <h1 className="stage-title">{room.winner === "crew" ? "Crew wins" : room.winner === "jester" ? "The jester wins" : "Imposters win"}</h1>
      {r && (
        <>
          <div className="card tight center">
            <div className="tiny dim">The word was</div>
            <div className="said" style={{ fontSize: "clamp(32px,6vw,56px)" }}>{r.word}</div>
            <div className="tiny dim mono">{r.category} · hint was “{r.clue}”</div>
          </div>
          <div className="reveal-roles">
            {Object.entries(r.roles)
              .filter(([, role]) => role !== "crew")
              .map(([id, role]) => (
                <div className={`reveal-role ${role}`} key={id}>
                  <span className="tiny">{role === "imposter" ? "Imposter" : "Jester"}</span>
                  <b>{room.members.find((m) => m.id === id)?.name ?? "Left the room"}</b>
                </div>
              ))}
          </div>
        </>
      )}
      {isHost ? (
        <div className="row" style={{ width: "100%" }}>
          <button className="btn primary lg grow" onClick={() => run("start")}>Play again</button>
          <button className="btn lg" onClick={() => run("lobby")}>Change settings</button>
        </div>
      ) : (
        <p className="muted">Waiting for the host</p>
      )}
    </section>
  );
}

// ------------------------------------------------------------ reactions
function Reactions({ room, run, now }: { room: ImpView; run: Act; now: () => number }) {
  const live = room.reactions.filter((r) => now() - r.at < 3500);
  return (
    <>
      <div className="react-float" aria-hidden>
        {live.map((r) => {
          const x = parseInt(r.id.slice(0, 4), 16) % 80;
          return <span key={r.id} style={{ left: `${10 + x}%` }}>{r.e}</span>;
        })}
      </div>
      <div className="react-bar">
        {REACTIONS.map((e) => (
          <button key={e} onClick={() => run("react", { e })} aria-label={`React ${e}`}>{e}</button>
        ))}
      </div>
    </>
  );
}
