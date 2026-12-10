"use client";
import { addTransitionType, startTransition, useEffect, useRef, useState, ViewTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowDown, ArrowLeft, ArrowRight, Gavel, LogIn, PenTool, Plus, Smartphone, Timer, VenetianMask } from "lucide-react";
import { api, saveSession, useSession } from "@/lib/client";
import type { Profile, Settings } from "@/lib/types";
import { PRESETS } from "@/lib/presets";
import { ProfileSetup } from "@/components/ProfileSetup";
import { Setup } from "@/components/Setup";
import { AVATARS, Avatar, COLORS, TopBar } from "@/components/ui";
import { Globe } from "@/components/Globe";

const LIVE = ["draft", "imposter"];

const GAMES = [
  { id: "draft", Icon: Gavel, name: "Draft Night", live: true, text: "Draft the best team from any topic, in turns or at auction. The judges pick the winner" },
  { id: "imposter", Icon: VenetianMask, name: "Imposter", live: true, text: "One of you doesn't know the word. Pass one phone around, or play online" },
  { id: "sketchy", Icon: PenTool, name: "Sketchy", text: "Draw it, guess it, roast it" },
  { id: "trivia", Icon: Timer, name: "Trivia Race", text: "Fastest correct answer wins" },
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

type Step = "intro" | "name" | "game" | "pfp" | "play" | "create" | "join";
const ORDER: Step[] = ["intro", "name", "game", "pfp", "play", "create", "join"];
// Each step slides in from the side it was reached from; anything else (route changes) gets the curtain.
const STEP_VT = { fwd: "step-fwd", back: "step-back", default: "curtain" };

function Steps({ at, of }: { at: number; of: number }) {
  return (
    <div className="steps" aria-label={`Step ${at} of ${of}`}>
      <span>{String(at).padStart(2, "0")}</span>
      {Array.from({ length: of }, (_, i) => (
        <i key={i} className={i < at ? "on" : ""} />
      ))}
      <span>{String(of).padStart(2, "0")}</span>
    </div>
  );
}

export default function Home() {
  const session = useSession();
  const router = useRouter();
  const [step, setStep] = useState<Step>("intro");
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
  const [game, setGame] = useState<"draft" | "imposter">("draft");
  const [aim, setAim] = useState("draft");
  const grid = useRef<HTMLDivElement>(null);

  // Picker keys: arrows roll the globe between games, Enter picks the one it's on.
  useEffect(() => {
    if (step !== "game") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const next = LIVE[(LIVE.indexOf(aim) + (e.key === "ArrowRight" ? 1 : LIVE.length - 1)) % LIVE.length];
        grid.current?.querySelector<HTMLElement>(`[data-game="${next}"]`)?.focus();
        setAim(next);
      } else if (e.key === "Enter" && document.activeElement === document.body) {
        grid.current?.querySelector<HTMLElement>(`[data-game="${aim}"]`)?.click();
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [step, aim]);

  useEffect(() => {
    api<{ leaders: Profile[] }>("/api/leaderboard").then((r) => setLeaders(r.leaders)).catch(() => {});
    api<{ ai: boolean }>("/api/status").then((r) => setAi(r.ai)).catch(() => {});
    // Random starting look, picked after mount so server and client HTML match.
    setAvatar(AVATARS[Math.floor(Math.random() * 8)]);
    setColor(COLORS[Math.floor(Math.random() * COLORS.length)]);
  }, []);

  // Returning players skip the sign-up steps.
  useEffect(() => {
    if (session && (step === "name" || step === "pfp")) setStep("game");
  }, [session, step]);

  const go = (s: Step) => {
    setErr(null);
    const back = ORDER.indexOf(s) < ORDER.indexOf(step) || (step === "join" && s === "create") || (s === "play" && step !== "pfp" && step !== "game");
    startTransition(() => {
      addTransitionType(back ? "back" : "fwd");
      setStep(s);
    });
    window.scrollTo({ top: 0 });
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
      if (/taken|username/i.test(msg)) go("name");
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

  async function createImposter() {
    setBusy(true);
    setErr(null);
    try {
      const { code } = await api<{ code: string }>("/api/imposter", { body: {} });
      router.push(`/imposter/${code}`);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  async function join(e: React.FormEvent) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c.length < 4) return;
    // One code space for both games: ask the imposter API first.
    const imp = await api(`/api/imposter/${c}`).then(() => true, () => false);
    router.push(imp ? `/imposter/${c}` : `/room/${c}`);
  }

  if (session === undefined) return <div className="wrap" />;
  const newbie = !session;
  const me = session?.profile;

  return (
    <div className="wrap" data-step={step} data-game={["play", "create", "join"].includes(step) ? game : undefined}>
      <TopBar profile={me} onEdit={() => setEditing(true)} />
      <ViewTransition key={step} enter={STEP_VT} exit={STEP_VT} default="none">
      <div>
      {step === "intro" && <Opening onEnter={() => go(newbie ? "name" : "game")} returning={!newbie} />}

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
          <div className="games-grid" ref={grid}>
            <Globe aim={aim} />
            {GAMES.map((g) => (
              <button
                key={g.id}
                style={{ animation: `fade-in 640ms var(--ease) ${120 + GAMES.indexOf(g) * 70}ms both` }}
                className={`game-tile ${g.live ? "live" : "soon"} ${g.live && aim === g.id ? "aimed" : ""}`}
                onMouseEnter={() => g.live && setAim(g.id)}
                onFocus={() => g.live && setAim(g.id)}
                data-game={g.id}
                data-flood={g.live ? "" : undefined}
                disabled={!g.live}
                onClick={() => {
                  setGame(g.id === "imposter" ? "imposter" : "draft");
                  go(newbie ? "pfp" : "play");
                }}
              >
                <g.Icon className="glyph" size={g.live ? 28 : 20} strokeWidth={1.5} />
                {!g.live && <span className="badge violet">Soon</span>}
                <h3>{g.name}</h3>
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
          <div className="row" style={{ gap: 12 }}>
            <Avatar who={me} size="lg" />
            <div className="small muted" style={{ textAlign: "left" }}>
              Playing as<br />
              <b className="display" style={{ fontSize: 22, color: "var(--text)" }}>{me.username}</b>
            </div>
          </div>
          <h1 className="stage-title">
            {game === "imposter" ? <><span className="hl">Imposter</span></> : <>Draft <span className="hl">Night</span></>}
          </h1>
          {game === "imposter" ? (
            <div className="choice-grid three">
              <Link className="choice" href="/imposter/local" data-flood>
                <Smartphone size={34} strokeWidth={1.5} />
                <b>One screen</b>
                <span className="small muted">Type everyone&apos;s names, pass the phone, hold to see your card</span>
              </Link>
              <button className="choice" onClick={createImposter} disabled={busy} data-flood>
                <Plus size={34} strokeWidth={1.5} />
                <b>Online room</b>
                <span className="small muted">Everyone on their own phone, clues and votes in the app</span>
              </button>
              <button className="choice" onClick={() => go("join")}>
                <LogIn size={34} strokeWidth={1.5} />
                <b>Join room</b>
                <span className="small muted">Got a code? Jump in</span>
              </button>
            </div>
          ) : (
          <div className="choice-grid">
            <button className="choice" onClick={() => go("create")} data-flood>
              <Plus size={34} />
              <b>Create room</b>
              <span className="small muted">Pick a topic, set the rules, send the code</span>
            </button>
            <button className="choice" onClick={() => go("join")}>
              <LogIn size={34} />
              <b>Join room</b>
              <span className="small muted">Got a code from a friend? Jump in</span>
            </button>
          </div>
          )}
          {err && step === "play" && <div className="err">{err}</div>}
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
                You generate the pool in the lobby while your friends join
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
            <p className="tiny dim" style={{ margin: 0, textAlign: "center" }}>Or open the invite link your friend sent</p>
          </form>
        </section>
      )}

      </div>
      </ViewTransition>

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
      <div className="row" style={{ height: 40 }}>
        <div className="label grow">Leaderboard</div>
        <span className="tiny dim mono">Wins</span>
      </div>
      {leaders.slice(0, 5).map((p, i) => (
        <div className="leader" key={p.id}>
          <span className="dim mono tiny" style={{ width: 20 }}>{String(i + 1).padStart(2, "0")}</span>
          <Avatar who={p} size="sm" />
          <span className="grow">{p.username}</span>
          <span className="mono">{p.wins}</span>
        </div>
      ))}
    </div>
  );
}

const ACTS = [
  {
    title: "Choose the topic",
    text: "Football legends from the built-in player database, one of eight ready-made topics, or anything you type. AI topics get a fresh pool every night.",
  },
  {
    title: "Draft, or bid",
    text: "Snake: take turns picking from the whole pool. Auction: open the bidding on one lot at a time, outbid your friends, and live with what is left in your budget.",
  },
  {
    title: "The verdict",
    text: "Three judges score every team on their own terms, a head judge settles the disagreements, and the winner goes on the leaderboard.",
  },
];

/** The hero's one rich object: a lot mid-auction, as it looks in the game. */
function HeroLot() {
  return (
    <div className="hero-lot" aria-hidden>
      <div className="lot-card">
        <div className="row" style={{ marginBottom: 16 }}>
          <span className="lot-no grow">Lot 014 · Attack</span>
          <span className="timer low" style={{ fontSize: 16, minWidth: 0 }}>4.2</span>
        </div>
        <div className="row" style={{ alignItems: "flex-start", gap: 16, marginBottom: 32 }}>
          <span className="lot-glyph">🇫🇷</span>
          <div className="grow">
            <div className="lot-name">Thierry Henry</div>
            <div className="small muted">ST · Arsenal, Barcelona</div>
          </div>
          <span className="rating r-elite">94</span>
        </div>
        <div className="bid-label">High bid</div>
        <div className="bid-figure" style={{ marginBottom: 24 }}>$38</div>
        <div className="bidders">
          <span className="bidder lead">You <span className="mono dim">leading</span></span>
          <span className="bidder">Marcus <span className="mono dim">$41 left</span></span>
          <span className="bidder out">Priya <span className="mono dim">passed</span></span>
        </div>
      </div>
    </div>
  );
}

function Opening({ onEnter, returning }: { onEnter: () => void; returning: boolean }) {
  return (
    <>
      <section className="opening">
        <div className="opening-copy">
        <div className="eyebrow fade-late">Lot 01 · A game for 2 to 8 friends</div>
        <h1>
          <span className="reveal-line"><span>Pick anything.</span></span>
          <span className="reveal-line"><span>Draft the <span className="r">best</span> of it.</span></span>
        </h1>
        <p className="lede fade-late">
          Choose a topic, take turns or bid at auction, then let the judges decide who built the best team.
        </p>
        <div className="actions fade-late">
          <button className="btn primary lg" onClick={onEnter} data-globe>
            {returning ? "Enter" : "Get started"} <ArrowRight size={18} strokeWidth={1.5} />
          </button>
          <a className="btn ghost lg" href="#acts">How it works</a>
        </div>
        </div>
        <HeroLot />
        <div className="rule" />
        <span className="scroll-cue fade-late">
          Scroll <ArrowDown size={12} style={{ verticalAlign: -2 }} />
        </span>
      </section>
      <section className="acts" id="acts">
        {ACTS.map((a, i) => (
          <div className="act" key={a.title}>
            <span className="no">{String(i + 1).padStart(2, "0")}</span>
            <h2>{a.title}</h2>
            <p>{a.text}</p>
          </div>
        ))}
      </section>
      <section className="closing">
        <h2>The room is yours</h2>
        <button className="btn primary lg" onClick={onEnter} data-globe>
          {returning ? "Enter" : "Get started"} <ArrowRight size={18} strokeWidth={1.5} />
        </button>
      </section>
    </>
  );
}
