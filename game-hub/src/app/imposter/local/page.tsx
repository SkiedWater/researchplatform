"use client";
import { addTransitionType, startTransition, useEffect, useState, ViewTransition } from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Plus, X } from "lucide-react";
import { pickWord } from "@/lib/imposter-words";
import { cardFor, dealRoles, IMP_DEFAULTS, maxImposters, shuffle, type ImpRole, type ImpSettings } from "@/lib/imposter";
import { ImposterSetup } from "@/components/ImposterSetup";
import { FlipCard, RoleFace } from "@/components/FlipCard";
import { TopBar } from "@/components/ui";

type Game = { word: string; category: string; clue: string; roles: Record<string, ImpRole>; order: string[] };
type Step = "setup" | "pass" | "play" | "reveal";
const NAMES_KEY = "draftnight.imposter.names";
const VT = { fwd: "step-fwd", back: "step-back", default: "none" };

/** One phone, passed around the table. Nothing leaves the device. */
export default function LocalImposter() {
  const [names, setNames] = useState<string[]>(["", "", ""]);
  const [s, setS] = useState<ImpSettings>(IMP_DEFAULTS);
  const [step, setStep] = useState<Step>("setup");
  const [game, setGame] = useState<Game | null>(null);
  const [i, setI] = useState(0);
  const [seen, setSeen] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(NAMES_KEY) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (Array.isArray(saved) && saved.length >= 3) setNames(saved);
    } catch {}
  }, []);

  const go = (to: Step, back = false) =>
    startTransition(() => {
      addTransitionType(back ? "back" : "fwd");
      setStep(to);
    });

  const players = names.map((n) => n.trim()).filter(Boolean);

  function deal() {
    const uniq = new Set(players.map((p) => p.toLowerCase()));
    if (players.length < 3) return setErr("Add at least 3 players.");
    if (uniq.size !== players.length) return setErr("Two players have the same name.");
    if (s.jester && players.length < 4) return setErr("A jester needs at least 4 players.");
    setErr(null);
    localStorage.setItem(NAMES_KEY, JSON.stringify(players));
    const w = pickWord(s.categories);
    const imps = Math.min(s.imposters, maxImposters(players.length, s.jester));
    setGame({ word: w.word, category: w.category, clue: w.clue, roles: dealRoles(players, imps, s.jester), order: shuffle(players) });
    setI(0);
    setSeen(false);
    go("pass");
  }

  function next() {
    setSeen(false);
    if (i + 1 < players.length) {
      startTransition(() => {
        addTransitionType("fwd");
        setI(i + 1);
      });
    } else go("play");
  }

  const who = players[i];
  const card = game && who ? cardFor(game.roles[who], game, s, game.order[0] === who) : null;

  return (
    <ViewTransition enter="curtain" exit="curtain" default="none">
    <div className="wrap" data-game="imposter">
      <TopBar />
      <ViewTransition key={step + (step === "pass" ? i : "")} enter={VT} exit={VT} default="none">
        <div>
          {step === "setup" && (
            <section className="stage wider">
              <div className="stage-head">
                <Link href="/" className="btn ghost sm">
                  <ArrowLeft size={14} /> Games
                </Link>
                <h1 className="stage-title sm">
                  Imposter, <span className="hl">one screen</span>
                </h1>
                <div style={{ width: 70 }} />
              </div>
              <div className="card">
                <div className="setup-section">
                  <div className="row">
                    <div className="opt-label grow">Players</div>
                    <span className="tiny dim mono">{players.length}</span>
                  </div>
                  <div className="name-list">
                    {names.map((n, k) => (
                      <div className="row" key={k} style={{ gap: 8 }}>
                        <span className="mono tiny dim" style={{ width: 20 }}>{String(k + 1).padStart(2, "0")}</span>
                        <input
                          className="input"
                          name={`player-${k + 1}`} aria-label={`Player ${k + 1} name`} autoComplete="off" spellCheck={false}
                          placeholder={`Player ${k + 1}`}
                          value={n}
                          maxLength={16}
                          onChange={(e) => setNames(names.map((x, j) => (j === k ? e.target.value : x)))}
                        />
                        {names.length > 3 && (
                          <button className="btn ghost sm" aria-label="Remove" onClick={() => setNames(names.filter((_, j) => j !== k))}>
                            <X size={14} />
                          </button>
                        )}
                      </div>
                    ))}
                    {names.length < 16 && (
                      <button className="btn sm" style={{ alignSelf: "flex-start" }} onClick={() => setNames([...names, ""])}>
                        <Plus size={14} /> Add player
                      </button>
                    )}
                  </div>
                </div>
                <ImposterSetup s={s} onChange={setS} players={players.length} online={false} />
                {err && <div className="err">{err}</div>}
                <button className="btn primary lg block" style={{ marginTop: 16 }} onClick={deal}>
                  Deal the cards <ArrowRight size={18} strokeWidth={1.5} />
                </button>
              </div>
            </section>
          )}

          {step === "pass" && game && card && (
            <section className={`stage imp-stage reveal-${card.role}`}>
              <div className="steps">
                <span>{String(i + 1).padStart(2, "0")}</span>
                {players.map((_, k) => <i key={k} className={k <= i ? "on" : ""} />)}
                <span>{String(players.length).padStart(2, "0")}</span>
              </div>
              <p className="muted" style={{ margin: 0 }}>Pass the phone to</p>
              <FlipCard
                onSeen={() => setSeen(true)}
                front={
                  <>
                    <div className="flip-kicker">Hold to reveal</div>
                    <div className="flip-main">{who}</div>
                    <div className="flip-sub"><span>Only you look</span></div>
                  </>
                }
                back={<RoleFace {...card} />}
              />
              <button className="btn primary lg block" disabled={!seen} onClick={next}>
                {seen ? (i + 1 < players.length ? <>Got it, pass it on <ArrowRight size={18} strokeWidth={1.5} /></> : "Everyone's seen theirs") : "Hold the card first"}
              </button>
            </section>
          )}

          {step === "play" && game && (
            <section className="stage imp-stage">
              <div className="mono tiny" style={{ color: "var(--red)" }}>Everyone knows their role</div>
              <h1 className="stage-title">Play it out</h1>
              <p className="muted" style={{ margin: 0 }}>
                Go round the table, one word each about the secret. Talk, accuse, vote out loud. When you&apos;re done, reveal.
              </p>
              <div className="card tight">
                <div className="label" style={{ marginBottom: 8 }}>Speaking order</div>
                <div className="wrap-row">
                  {game.order.map((n, k) => (
                    <span key={n} className="badge">
                      <span className="mono dim">{k + 1}</span> {n}
                    </span>
                  ))}
                </div>
              </div>
              <button className="btn lime lg block" onClick={() => go("reveal")}>
                Reveal the imposter
              </button>
            </section>
          )}

          {step === "reveal" && game && (
            <section className="stage imp-stage">
              <div className="mono tiny" style={{ color: "var(--red)" }}>{game.category}</div>
              <h1 className="stage-title">{game.word}</h1>
              <div className="reveal-roles">
                {players
                  .filter((p) => game.roles[p] !== "crew")
                  .map((p) => (
                    <div className={`reveal-role ${game.roles[p]}`} key={p}>
                      <span className="tiny">{game.roles[p] === "imposter" ? "Imposter" : "Jester"}</span>
                      <b>{p}</b>
                    </div>
                  ))}
              </div>
              <div className="row">
                <button className="btn primary lg grow" onClick={deal}>
                  Play again
                </button>
                <button className="btn lg" onClick={() => go("setup", true)}>
                  Change setup
                </button>
              </div>
            </section>
          )}
        </div>
      </ViewTransition>
    </div>
    </ViewTransition>
  );
}
