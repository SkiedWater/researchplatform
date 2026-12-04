"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, LogIn, Plus, Trophy } from "lucide-react";
import { api, saveSession, useSession } from "@/lib/client";
import type { Profile, Settings } from "@/lib/types";
import { PRESETS } from "@/lib/presets";
import { ProfileSetup } from "@/components/ProfileSetup";
import { Setup } from "@/components/Setup";
import { AVATARS, Avatar, COLORS, TopBar } from "@/components/ui";

const GAMES = [
  { id: "draft", glyph: "🧠", name: "Draft Night", live: true, text: "Draft the best team from any topic. Snake or live auction. AI judges crown the winner." },
  { id: "sketchy", glyph: "🎨", name: "Sketchy", text: "Draw it, guess it, roast it." },
  { id: "trivia", glyph: "⚡", name: "Trivia Race", text: "Fastest correct answer wins." },
  { id: "imposter", glyph: "🕵️", name: "Imposter", text: "One of you doesn't know the word." },
];

const START_SETTINGS: Settings = {
  topic: "custom",
  customTopic: "",
  mode: "snake",
  customSlots: 6,
  preset: "",
  maxPlayers: 8,
  filters: { scope: "alltime", eras: [], leagues: [], clubs: [], nations: [], legendsOnly: false },
  budget: 50,
  pickTimer: 60,
  bidTimer: 12,
};

type Step = "name" | "game" | "pfp" | "play" | "create" | "join";

function Steps({ at, of }: { at: number; of: number }) {
  return (
    <div className="steps" aria-label={`Step ${at} of ${of}`}>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < at ? "on" : ""} />
      ))}
    </div>
  );
}

export default function Home() {
  const session = useSession();
  const router = useRouter();
  const [step, setStep] = useState<Step>("name");
  const [username, setUsername] = useState("");
  const [avatar, setAvatar] = useState(AVATARS[0]);
  const [color, setColor] = useState(COLORS[0]);
  const [settings, setSettings] = useState<Settings>(() => ({
    ...structuredClone(START_SETTINGS),
    preset: PRESETS[0].id,
    customTopic: PRESETS[0].prompt,
    customSlots: PRESETS[0].slots,
  }));
  const [ai, setAi] = useState(true);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [leaders, setLeaders] = useState<Profile[]>([]);

  useEffect(() => {
    api<{ leaders: Profile[] }>("/api/leaderboard").then((r) => setLeaders(r.leaders)).catch(() => {});
    api<{ ai: boolean }>("/api/status").then((r) => setAi(r.ai)).catch(() => {});
    // Random starting look, picked after mount so server and client HTML match.
    setAvatar(AVATARS[Math.floor(Math.random() * 8)]);
    setColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
  }, []);

  // Returning players skip straight to the game picker.
  useEffect(() => {
    if (session && (step === "name" || step === "pfp")) setStep("game");
  }, [session, step]);

  const go = (s: Step) => {
    setErr(null);
    setStep(s);
  };

  async function checkName(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ valid: boolean; available: boolean }>(`/api/profile?check=${encodeURIComponent(username)}`);
      if (!r.valid) setErr("Usernames are 3–16 letters, numbers or underscores.");
      else if (!r.available) setErr("That username is taken.");
      else go("game");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function finishProfile() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ profile: Profile; token: string }>("/api/profile", { body: { username, avatar, color } });
      saveSession(r);
      go("play");
    } catch (e) {
      const msg = (e as Error).message;
      setErr(msg);
      if (/taken|username/i.test(msg)) setStep("name");
    } finally {
      setBusy(false);
    }
  }

  async function create() {
    setBusy(true);
    setErr(null);
    try {
      const { code } = await api<{ code: string }>("/api/rooms", { body: { settings } });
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
  const newbie = !session;
  const me = session?.profile;

  return (
    <div className="wrap">
      <TopBar profile={me} onEdit={() => setEditing(true)} />

      {step === "name" && (
        <section className="stage">
          <Steps at={1} of={3} />
          <h1 className="stage-title">
            Who&apos;s <span className="hl">playing?</span>
          </h1>
          <p className="muted stage-sub">Pick a username. It&apos;s how your friends see you — no password, it&apos;s saved in this browser.</p>
          <form className="stage-card" onSubmit={checkName}>
            <input
              className="input xl"
              autoFocus
              placeholder="goat_slayer"
              value={username}
              maxLength={16}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, "_"))}
            />
            {err && <div className="err">{err}</div>}
            <button className="btn primary lg block" disabled={busy || username.trim().length < 3}>
              {busy ? <span className="spinner" /> : <>Next <ArrowRight size={18} /></>}
            </button>
          </form>
        </section>
      )}

      {step === "game" && (
        <section className="stage wide">
          {newbie && <Steps at={2} of={3} />}
          <h1 className="stage-title">
            Pick a <span className="hl">game</span>
          </h1>
          <div className="games-grid">
            {GAMES.map((g) => (
              <button
                key={g.id}
                className={`game-tile ${g.live ? "live" : "soon"}`}
                disabled={!g.live}
                onClick={() => go(newbie ? "pfp" : "play")}
              >
                <div className="glyph">{g.glyph}</div>
                <div className="row">
                  <h3>{g.name}</h3>
                  {g.live ? <span className="badge lime">PLAY</span> : <span className="badge">SOON</span>}
                </div>
                <div className="small muted">{g.text}</div>
              </button>
            ))}
          </div>
          {newbie && (
            <button className="btn ghost sm back" onClick={() => go("name")}>
              <ArrowLeft size={14} /> Back
            </button>
          )}
        </section>
      )}

      {step === "pfp" && (
        <section className="stage">
          <Steps at={3} of={3} />
          <h1 className="stage-title">
            Your <span className="hl">look</span>
          </h1>
          <div className="stage-card">
            <div className="row" style={{ gap: 14 }}>
              <Avatar who={{ avatar, color }} size="lg" />
              <div className="display" style={{ fontSize: 26 }}>{username}</div>
            </div>
            <div>
              <div className="label" style={{ marginBottom: 6 }}>Avatar</div>
              <div className="emoji-grid">
                {AVATARS.map((a) => (
                  <button type="button" key={a} className={a === avatar ? "on" : ""} onClick={() => setAvatar(a)}>
                    {a}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="label" style={{ marginBottom: 6 }}>Colour</div>
              <div className="swatches">
                {COLORS.map((c) => (
                  <button type="button" key={c} className={c === color ? "on" : ""} style={{ background: c }} onClick={() => setColor(c)} aria-label={c} />
                ))}
              </div>
            </div>
            {err && <div className="err">{err}</div>}
            <button className="btn primary lg block" onClick={finishProfile} disabled={busy}>
              {busy ? <span className="spinner" /> : <>Next <ArrowRight size={18} /></>}
            </button>
          </div>
          <button className="btn ghost sm back" onClick={() => go("game")}>
            <ArrowLeft size={14} /> Back
          </button>
        </section>
      )}

      {step === "play" && me && (
        <section className="stage wide">
          <div className="row" style={{ gap: 12, justifyContent: "center" }}>
            <Avatar who={me} size="lg" />
            <div className="small muted" style={{ textAlign: "left" }}>
              Playing as<br />
              <b className="display" style={{ fontSize: 22, color: "var(--text)" }}>{me.username}</b>
            </div>
          </div>
          <h1 className="stage-title">
            Draft <span className="hl">Night</span>
          </h1>
          <div className="choice-grid">
            <button className="choice" onClick={() => go("create")}>
              <Plus size={34} />
              <b>Create room</b>
              <span className="small muted">Pick a topic, set the rules, send the code.</span>
            </button>
            <button className="choice" onClick={() => go("join")}>
              <LogIn size={34} />
              <b>Join room</b>
              <span className="small muted">Got a code from a friend? Jump in.</span>
            </button>
          </div>
          <Leaderboard leaders={leaders} />
          <button className="btn ghost sm back" onClick={() => go("game")}>
            <ArrowLeft size={14} /> Games
          </button>
        </section>
      )}

      {step === "create" && me && (
        <section className="stage wider">
          <div className="stage-head">
            <button className="btn ghost sm" onClick={() => go("play")}>
              <ArrowLeft size={14} /> Back
            </button>
            <h1 className="stage-title sm">
              Create <span className="hl">room</span>
            </h1>
            <div style={{ width: 70 }} />
          </div>
          <div className="card">
            <Setup settings={settings} members={1} isHost onChange={setSettings} ai={ai} />
            {err && <div className="err" style={{ marginTop: 12 }}>{err}</div>}
            <button
              className="btn primary lg block"
              style={{ marginTop: 18 }}
              onClick={create}
              disabled={busy || (settings.topic === "custom" && settings.customTopic.trim().length < 2)}
            >
              {busy ? <span className="spinner" /> : <>Create room <ArrowRight size={18} /></>}
            </button>
            {settings.topic === "custom" && (
              <p className="tiny dim" style={{ margin: "8px 0 0", textAlign: "center" }}>
                You&apos;ll generate the pool in the lobby while your friends join.
              </p>
            )}
          </div>
        </section>
      )}

      {step === "join" && me && (
        <section className="stage">
          <div className="stage-head">
            <button className="btn ghost sm" onClick={() => go("play")}>
              <ArrowLeft size={14} /> Back
            </button>
            <h1 className="stage-title sm">
              Join <span className="hl">room</span>
            </h1>
            <div style={{ width: 70 }} />
          </div>
          <form className="card stage-card" onSubmit={join}>
            <div className="label">Room code</div>
            <input
              className="input code xl"
              autoFocus
              placeholder="ABCD"
              value={code}
              maxLength={6}
              onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
            />
            <button className="btn primary lg block" disabled={code.trim().length < 4}>
              Join <ArrowRight size={18} />
            </button>
            <p className="tiny dim" style={{ margin: 0, textAlign: "center" }}>Or just open the invite link your friend sent.</p>
          </form>
        </section>
      )}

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

function Leaderboard({ leaders }: { leaders: Profile[] }) {
  if (!leaders.length) return null;
  return (
    <div className="card tight leaderboard">
      <div className="row" style={{ marginBottom: 6 }}>
        <Trophy size={15} color="var(--gold)" />
        <div className="label">Leaderboard</div>
      </div>
      {leaders.slice(0, 5).map((p, i) => (
        <div className="leader" key={p.id}>
          <span className="dim" style={{ width: 18, fontWeight: 700 }}>{i + 1}</span>
          <Avatar who={p} size="sm" />
          <span className="grow" style={{ fontWeight: 600 }}>{p.username}</span>
          <span className="badge gold">{p.wins} W</span>
        </div>
      ))}
    </div>
  );
}
