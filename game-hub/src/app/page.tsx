"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Plus, Trophy } from "lucide-react";
import { api, useSession } from "@/lib/client";
import type { Profile } from "@/lib/types";
import { ProfileSetup } from "@/components/ProfileSetup";
import { Avatar, TopBar } from "@/components/ui";

const GAMES = [
  { glyph: "🧠", name: "Draft Night", live: true, text: "Draft dream XIs from 500+ real footballers — or AI-generate a pool for any topic. Snake draft or $50 budget mode. AI judges crown the winner." },
  { glyph: "🎨", name: "Sketchy", text: "Draw it, guess it, roast it." },
  { glyph: "⚡", name: "Trivia Race", text: "Fastest correct answer wins." },
  { glyph: "🕵️", name: "Imposter", text: "One of you doesn't know the word." },
];

export default function Home() {
  const session = useSession();
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [leaders, setLeaders] = useState<Profile[]>([]);

  useEffect(() => {
    api<{ leaders: Profile[] }>("/api/leaderboard").then((r) => setLeaders(r.leaders)).catch(() => {});
  }, []);

  async function create() {
    setBusy(true);
    setErr(null);
    try {
      const { code } = await api<{ code: string }>("/api/rooms", { body: {} });
      router.push(`/room/${code}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length >= 4) router.push(`/room/${c}`);
  }

  if (session === undefined) return <div className="wrap" />;

  return (
    <div className="wrap">
      <TopBar profile={session?.profile} onEdit={() => setEditing(true)} />
      <div className="hero">
        <div className="col" style={{ gap: 18 }}>
          <h1>
            Draft the <span className="grad">greatest team</span> ever. Prove it.
          </h1>
          <p className="muted" style={{ fontSize: 17, maxWidth: 560, margin: 0 }}>
            Make a room, send the code to the group chat, and draft against your friends in real time. Pick any era, club, league
            or nation — or type any topic and the AI builds the pool. A panel of AI judges cross-checks every team and crowns a winner.
          </p>
          <div className="games-grid">
            {GAMES.map((g) => (
              <div key={g.name} className={`game-tile ${g.live ? "live" : "soon"}`}>
                <div className="glyph">{g.glyph}</div>
                <div className="row">
                  <h3 style={{ fontSize: 18 }}>{g.name}</h3>
                  {g.live ? <span className="badge lime">PLAY</span> : <span className="badge">SOON</span>}
                </div>
                <div className="small muted">{g.text}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="col" style={{ gap: 16 }}>
          <div className="card">
            {!session ? (
              <>
                <h2 style={{ fontSize: 22, marginBottom: 4 }}>Pick a username</h2>
                <p className="small muted" style={{ marginTop: 0 }}>This is how your friends will see you.</p>
                <ProfileSetup />
              </>
            ) : (
              <div className="col" style={{ gap: 14 }}>
                <div className="row">
                  <Avatar who={session.profile} size="lg" />
                  <div>
                    <div className="small muted">Welcome back</div>
                    <div className="display" style={{ fontSize: 24, fontWeight: 800 }}>{session.profile.username}</div>
                  </div>
                </div>
                <button className="btn lime lg block" onClick={create} disabled={busy}>
                  {busy ? <span className="spinner" /> : <Plus size={18} />} Create a room
                </button>
                <form onSubmit={join} className="col" style={{ gap: 8 }}>
                  <div className="label">Or join with a code</div>
                  <div className="row">
                    <input className="input code" placeholder="ABCD" value={code} maxLength={6} onChange={(e) => setCode(e.target.value)} />
                    <button className="btn primary" disabled={code.trim().length < 4} aria-label="Join">
                      <ArrowRight size={18} />
                    </button>
                  </div>
                </form>
                {err && <div className="err">{err}</div>}
              </div>
            )}
          </div>

          <div className="card">
            <div className="row" style={{ marginBottom: 8 }}>
              <Trophy size={16} color="var(--gold)" />
              <h3 style={{ fontSize: 16 }}>Leaderboard</h3>
            </div>
            {leaders.length === 0 ? (
              <div className="small dim">No games finished yet. Be the first champion.</div>
            ) : (
              leaders.map((p, i) => (
                <div className="leader" key={p.id}>
                  <span className="dim" style={{ width: 18, fontWeight: 700 }}>{i + 1}</span>
                  <Avatar who={p} size="sm" />
                  <span className="grow" style={{ fontWeight: 600 }}>{p.username}</span>
                  <span className="badge gold">{p.wins} W</span>
                  <span className="tiny dim">{p.games} played</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {editing && session && (
        <div className="modal-back" onClick={() => setEditing(false)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: 20, marginBottom: 12 }}>Your profile</h2>
            <ProfileSetup existing={session} onDone={() => setEditing(false)} />
          </div>
        </div>
      )}
    </div>
  );
}
