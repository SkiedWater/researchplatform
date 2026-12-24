"use client";
import { useEffect, useRef, useState, ViewTransition } from "react";
import { useParams, useRouter } from "next/navigation";
import { Copy, LogOut, Play, RefreshCw, UserX } from "lucide-react";
import { useRoom, useSession } from "@/lib/client";
import type { Room, Settings } from "@/lib/types";
import { PRESET_BY_ID, poolKey } from "@/lib/presets";
import { ProfileSetup } from "@/components/ProfileSetup";
import { FictionSetup } from "@/components/Fiction";
import { FormationPicker, Setup } from "@/components/Setup";
import { poolLabel } from "@/lib/fiction";
import { Draft } from "@/components/Draft";
import { Generating, Judging, Results } from "@/components/Results";
import { Chat } from "@/components/Chat";
import { Avatar, TopBar } from "@/components/ui";

export default function RoomPage() {
  const { code: raw } = useParams<{ code: string }>();
  const code = raw.toUpperCase();
  const router = useRouter();
  const session = useSession();
  const { data, error, act, now, refresh } = useRoom(code);
  const [actionErr, setActionErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const joinTried = useRef(false);

  const room = data?.room;
  const me = session?.profile.id ?? "";
  const isMember = !!room?.members.some((m) => m.id === me);
  const isHost = room?.hostId === me;

  // Auto-join while the room is in the lobby.
  useEffect(() => {
    if (!session || !room || isMember || joinTried.current || room.phase !== "lobby") return;
    joinTried.current = true;
    act("join").catch((e) => setActionErr((e as Error).message));
  }, [session, room, isMember, act]);

  // Re-fetch right as a pick timer / auction lot expires so it resolves on time.
  const deadline = room?.phase === "drafting" ? room.draft?.deadline ?? null : null;
  useEffect(() => {
    if (!deadline) return;
    const wait = Math.max(0, deadline - now()) + 250;
    const id = setTimeout(() => refresh(), wait);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadline, refresh]);

  const run = async (a: string, extra?: Record<string, unknown>) => {
    setActionErr(null);
    try {
      return await act(a, extra);
    } catch (e) {
      setActionErr((e as Error).message);
    }
  };

  function copy() {
    const url = `${location.origin}/room/${code}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  // Optimistic settings so the host's clicks feel instant.
  const [pending, setPending] = useState<Settings | null>(null);
  const shownRoom = room && pending ? { ...room, settings: pending } : room;
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  function changeSettings(s: Settings) {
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
      <div className="wrap">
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
      <div className="wrap">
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

  const sr = shownRoom!;
  const preset = PRESET_BY_ID.get(sr.settings.preset);
  const aiTopic = sr.settings.topic === "custom";
  const fiction = sr.settings.fiction;
  const poolReady = !aiTopic || (sr.pool.length > 0 && sr.poolMeta?.key === poolKey(sr.settings.customTopic, sr.settings.customSlots));

  return (
    <ViewTransition enter="curtain" exit="curtain" default="none">
    <div className="wrap" data-game={fiction ? "fiction" : undefined}>
      <TopBar profile={session.profile} onEdit={() => setEditing(true)} />
      <div className="room-head">
        <button className="code-pill" onClick={copy} title="Copy invite link">
          {code}
        </button>
        <button className="btn sm" onClick={copy}>
          <Copy size={14} /> {copied ? "Link copied" : "Copy invite link"}
        </button>
        <span className="badge violet">
          {fiction ? poolLabel(fiction.verses) : sr.settings.topic === "football" ? "Football" : preset ? preset.title : sr.poolMeta?.title || sr.settings.customTopic || "Custom topic"}
        </span>
        <span className="badge">{sr.settings.mode === "snake" ? "Snake draft" : `${sr.settings.mode === "teams" ? "Teams" : "Auction"} · $${sr.settings.budget}`}</span>
        <div className="grow" />
        {data?.store === "memory" && <span className="tiny dim" title="Rooms live in server memory — fine locally, use Supabase online">local mode</span>}
        {isMember && (sr.phase === "lobby" || sr.phase === "results") && (
          <button
            className="btn sm ghost"
            onClick={async () => {
              await run("leave");
              router.push("/");
            }}
          >
            <LogOut size={14} /> Leave
          </button>
        )}
      </div>

      {(actionErr || sr.error) && <div className="err" style={{ marginBottom: 14 }}>{actionErr || sr.error}</div>}
      {!isMember && sr.phase !== "lobby" && (
        <div className="note" style={{ marginBottom: 14 }}>This game is already running — you&apos;re spectating. You can join the next one.</div>
      )}

      <div className="room-grid">
        <ViewTransition key={sr.phase} enter="phase" exit="phase" default="none">
        <main>
          {sr.phase === "lobby" && aiTopic && (
            <PoolCard room={sr} ready={poolReady} isHost={isHost} busy={!!pending} ai={!!data?.ai} onGenerate={() => run("generate")} />
          )}
          {sr.phase === "lobby" && (
            <div className="card">
              <div className="row" style={{ marginBottom: 14, flexWrap: "wrap" }}>
                <div className="grow">
                  <h2 style={{ fontSize: 32 }}>Game setup</h2>
                  <div className="small muted">
                    {!isHost
                      ? "The host is setting things up…"
                      : poolReady
                        ? "You're the host. Start when everyone is in"
                        : "You're the host. Generate the pool, then start"}
                  </div>
                </div>
                {isHost && (
                  <button className="btn lime lg" onClick={() => run("start")} disabled={!!pending || !poolReady} title={poolReady ? "" : "Generate the pool first"}>
                    <Play size={17} /> Start draft
                  </button>
                )}
              </div>
              {fiction ? (
                <FictionSetup settings={sr.settings} members={sr.members.length} isHost={isHost} onChange={changeSettings} ai={!!data?.ai} />
              ) : (
                <Setup settings={sr.settings} members={sr.members.length} isHost={isHost} onChange={changeSettings} ai={!!data?.ai} />
              )}
            </div>
          )}
          {sr.phase === "lobby" && isMember && sr.settings.topic === "football" && (
            <div className="card" style={{ marginTop: 14 }}>
              <h2 style={{ fontSize: 20, marginBottom: 2 }}>Your formation</h2>
              <div className="small muted" style={{ marginBottom: 12 }}>Everyone picks their own. Locks when the draft starts.</div>
              <FormationPicker
                value={sr.members.find((m) => m.id === me)?.formation ?? "4-3-3"}
                onPick={(f) => run("formation", { formation: f })}
              />
            </div>
          )}
          {sr.phase === "generating" && (
            <>
              <Generating room={sr} />
              {isHost && (
                <div style={{ textAlign: "center", marginTop: 12 }}>
                  <button className="btn sm ghost" onClick={() => run("lobby")}>Taking forever? Cancel</button>
                </div>
              )}
            </>
          )}
          {sr.phase === "drafting" && sr.draft && <Draft room={sr} me={me} act={run} now={now} isHost={isHost} />}
          {sr.phase === "judging" && (
            <>
              <Judging room={sr} ai={!!data?.ai} />
              {isHost && (
                <div style={{ textAlign: "center", marginTop: 12 }}>
                  <button className="btn sm ghost" onClick={() => run("rejudge")}>Stuck? Restart judging</button>
                </div>
              )}
            </>
          )}
          {sr.phase === "results" && sr.results && sr.draft && <Results room={sr} me={me} isHost={isHost} act={(a) => run(a)} />}
        </main>
        </ViewTransition>

        <aside className="side">
          <div className="card tight members">
            <div className="label" style={{ marginBottom: 6 }}>
              Players · {sr.members.length}/{sr.settings.maxPlayers || 8}
            </div>
            {sr.members.map((m) => (
              <div className="m" key={m.id}>
                <Avatar who={m} host={m.id === sr.hostId} />
                <span className="grow">
                  {m.name}
                  {m.id === me && <span className="dim"> (you)</span>}
                </span>
                {sr.settings.topic === "football" && <span className="tiny dim">{m.formation ?? "4-3-3"}</span>}
                {isHost && m.id !== me && (sr.phase === "lobby" || sr.phase === "results") && (
                  <button className="btn sm ghost" title="Kick" onClick={() => run("kick", { targetId: m.id })}>
                    <UserX size={14} />
                  </button>
                )}
              </div>
            ))}
            {sr.phase === "lobby" && sr.members.length < 2 && (
              <div className="tiny dim" style={{ marginTop: 6 }}>Send the code <b>{code}</b> to your friends. You can also start solo to try it out.</div>
            )}
          </div>
          <Chat room={sr} act={run} canChat={isMember} />
        </aside>
      </div>

      {editing && (
        <div className="modal-back" onClick={() => setEditing(false)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>Your profile</h2>
            <ProfileSetup existing={session} onDone={() => setEditing(false)} />
          </div>
        </div>
      )}
    </div>
    </ViewTransition>
  );
}

/** Lobby card for AI topics: generate (or regenerate) the pool and preview it before starting. */
function PoolCard({
  room,
  ready,
  isHost,
  busy,
  ai,
  onGenerate,
}: {
  room: Room;
  ready: boolean;
  isHost: boolean;
  busy: boolean;
  ai: boolean;
  onGenerate: () => void;
}) {
  const meta = room.poolMeta;
  const stale = !ready && room.pool.length > 0;
  const sample = [...room.pool].sort((a, b) => b.rating - a.rating).slice(0, 12);
  return (
    <div className="card pool-card" style={{ marginBottom: 14 }}>
      <div className="row" style={{ flexWrap: "wrap", gap: 10 }}>
        <div className="grow">
          <div className="label">The pool</div>
          <h2 style={{ fontSize: 32, marginTop: 4 }}>{ready && meta ? meta.title : stale ? "Settings changed, regenerate" : "Not generated yet"}</h2>
          {ready && meta && <div className="small muted">{meta.blurb}</div>}
        </div>
        {isHost && (
          <button className={`btn ${ready ? "" : "primary"} lg`} disabled={busy || !ai || room.settings.customTopic.trim().length < 2} onClick={onGenerate}>
            <RefreshCw size={16} strokeWidth={1.5} /> {ready ? "Regenerate" : "Generate pool"}
          </button>
        )}
      </div>
      {!ai && <div className="note" style={{ marginTop: 10 }}>AI pools need a GEMINI_API_KEY on the server.</div>}
      {ready && meta && (
        <>
          <div className="wrap-row" style={{ marginTop: 12 }}>
            {meta.slotLabels.map((l, i) => (
              <span key={i} className="badge">{l}</span>
            ))}
            <span className="badge mono">{room.pool.length} picks</span>
          </div>
          <div className="pool-preview">
            {sample.map((it) => (
              <div key={it.id} className="pool-item">
                <span className="e">{it.emoji}</span>
                <span className="grow">{it.name}</span>
                <span className="r">{it.rating}</span>
              </div>
            ))}
          </div>
        </>
      )}
      {!ready && !isHost && <div className="small muted" style={{ marginTop: 8 }}>Waiting for the host to generate it…</div>}
    </div>
  );
}
