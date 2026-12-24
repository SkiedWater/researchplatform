"use client";
import { PRESET_BY_ID } from "@/lib/presets";
import { useState } from "react";
import { Brain, Mic, Palette, Play, RotateCcw, Scale, Telescope, Users } from "lucide-react";
import { getItem } from "@/lib/items";
import type { Room } from "@/lib/types";
import { FightResults } from "./Fiction";
import { Finale } from "./Finale";
import { Avatar, Rating } from "./ui";

export function Judging({ room, ai }: { room: Room; ai: boolean }) {
  if (room.settings.fiction)
    return (
      <div className="card judging">
        <h2 style={{ fontSize: 44 }}>Comparing cards</h2>
        <p className="muted">{ai && room.settings.fiction.judge === "ai" ? "The AI judge is scoring every category" : "Adding up every category"}</p>
        <div className="loading-bar" />
      </div>
    );
  const football = room.settings.topic === "football";
  const judges = football
    ? ([[Brain, "The Tactician"], [Telescope, "The Scout"], [Mic, "The Pundit"], [Scale, "Head Judge"]] as const)
    : ([[Brain, "The Critic"], [Palette, "The Curator"], [Users, "The Crowd"], [Scale, "Head Judge"]] as const);
  return (
    <div className="card judging">
      <h2 style={{ fontSize: 44 }}>The judges are out</h2>
      <p className="muted">
        {ai
          ? "Three judges score every team on their own, then the head judge cross-checks them and settles disagreements"
          : "Scoring every team"}
      </p>
      <div className="judges">
        {judges.map(([Icon, n]) => (
          <div className="judge-bot" key={n}>
            <div className="face"><Icon size={22} strokeWidth={1.5} /></div>
            <div className="small muted">{n}</div>
          </div>
        ))}
      </div>
      <div className="loading-bar" />
    </div>
  );
}

export function Generating({ room }: { room: Room }) {
  return (
    <div className="card judging">
      <div className="lot-no mono" style={{ color: "var(--red)", fontSize: 12, marginBottom: 12 }}>Preparing the catalogue</div>
      <h2 style={{ fontSize: 44, marginBottom: 12 }}>Building the pool</h2>
      <p className="muted">
        The AI is putting together a draft pool for <b style={{ color: "var(--text)" }}>“{PRESET_BY_ID.get(room.settings.preset)?.title ?? room.settings.customTopic}”</b> with slots, ratings and prices
      </p>
      <div className="loading-bar" />
    </div>
  );
}

// The finale plays once per fight, so a refresh goes straight to the scorecard.
const SEEN = "draftnight.fight-seen";
const seen = (at: number) => {
  try {
    return sessionStorage.getItem(SEEN) === String(at);
  } catch {
    return false;
  }
};

export function Results({ room, me, isHost, act }: { room: Room; me: string; isHost: boolean; act: (a: string) => Promise<unknown> }) {
  const r = room.results!;
  const d = room.draft!;
  const [showPanel, setShowPanel] = useState(false);
  const member = (id: string) => room.members.find((m) => m.id === id);
  const winner = member(r.ranking[0]);
  const playable = !!r.fight && d.order.length > 1;
  const [playing, setPlaying] = useState(() => playable && !seen(r.finishedAt));

  if (playing)
    return (
      <Finale
        room={room}
        me={me}
        onDone={() => {
          setPlaying(false);
          try {
            sessionStorage.setItem(SEEN, String(r.finishedAt));
          } catch {}
        }}
      />
    );

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="podium-head">
        <div className="mono" style={{ fontSize: 12, color: "var(--red)", marginBottom: 16 }}>The verdict</div>
        <h1>{r.headline}</h1>
        {winner && (
          <div className="row" style={{ justifyContent: "center", marginTop: 10 }}>
            <Avatar who={winner} />
            <span className="display" style={{ fontSize: 28 }}>{winner.id === me ? "You win" : `${winner.name} wins`}</span>
          </div>
        )}
        {r.note && <div className="note" style={{ marginTop: 14, display: "inline-block" }}>{r.note}</div>}
      </div>

      {r.fight && <FightResults room={room} me={me} />}

      {!r.fight && <div className="verdicts">
        {r.verdicts.map((v, i) => {
          const m = member(v.playerId);
          const mvp = v.mvpItemId ? getItem(room, v.mvpItemId) : null;
          return (
            <div key={v.playerId} className={`verdict ${i === 0 ? "first" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
              <div className="place">{String(i + 1).padStart(2, "0")}</div>
              <div className="row" style={{ marginBottom: 12 }}>
                {m && <Avatar who={m} />}
                <div>
                  <div style={{ fontWeight: 500 }}>{m?.name}{v.playerId === me && " (you)"}</div>
                  <div className="small muted">“{v.teamName}”</div>
                </div>
              </div>
              <div className="row" style={{ alignItems: "flex-end", marginBottom: 12 }}>
                <div className="big-score">{v.overall.toFixed(1)}</div>
                <div className="small dim" style={{ paddingBottom: 6 }}>/ 100</div>
                {room.settings.mode === "auction" && (
                  <span className="badge" style={{ marginLeft: "auto" }}>spent ${room.settings.budget - (d.budgets[v.playerId] ?? 0)}</span>
                )}
              </div>
              <div className="bars" style={{ marginBottom: 12 }}>
                {v.subscores.map((s) => (
                  <div className="bar" key={s.label}>
                    <span className="muted">{s.label}</span>
                    <span className="track"><i style={{ width: `${Math.max(0, Math.min(100, s.score))}%` }} /></span>
                    <b>{Math.round(s.score)}</b>
                  </div>
                ))}
              </div>
              <p className="small" style={{ margin: "0 0 10px" }}>{v.summary}</p>
              {mvp && (
                <div className="row small" style={{ marginBottom: 10 }}>
                  <span className="badge">MVP</span> {mvp.emoji} <b>{mvp.name}</b>
                </div>
              )}
              <div className="row" style={{ alignItems: "flex-start", gap: 14, marginBottom: 10 }}>
                <div className="grow">
                  <div className="label">Strengths</div>
                  <ul className="bullets">{v.strengths.map((s, k) => <li key={k}>{s}</li>)}</ul>
                </div>
                <div className="grow">
                  <div className="label">Weaknesses</div>
                  <ul className="bullets">{v.weaknesses.map((s, k) => <li key={k}>{s}</li>)}</ul>
                </div>
              </div>
              <div className="roast" style={{ marginBottom: 12 }}>{v.roast}</div>
              <details>
                <summary className="small muted" style={{ cursor: "pointer" }}>Line-up</summary>
                <div className="lineup" style={{ marginTop: 8 }}>
                  {(d.slots[v.playerId] ?? []).map((s, k) => {
                    const p = d.teams[v.playerId]?.[k];
                    const it = p ? getItem(room, p.itemId) : null;
                    return (
                      <div className="ln" key={k}>
                        <span className="tiny dim mono">{s.label}</span>
                        <span>{it?.emoji} {it?.name ?? "—"}</span>
                        {it && <Rating value={it.rating} />}
                      </div>
                    );
                  })}
                </div>
              </details>
            </div>
          );
        })}
      </div>}

      {!r.fight && (r.panel.length > 0 || r.crossCheck) && (
        <div className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <Scale size={16} />
            <h3 style={{ fontSize: 24 }} className="grow">How the judges scored it</h3>
            {r.panel.length > 0 && (
              <button className="btn sm ghost" onClick={() => setShowPanel(!showPanel)}>{showPanel ? "Hide" : "Show"} panel notes</button>
            )}
          </div>
          <p className="small muted" style={{ marginTop: 0 }}>{r.crossCheck}</p>
          {r.panel.length > 0 && (
            <div style={{ overflowX: "auto" }}>
              <table className="panel-table">
                <thead>
                  <tr>
                    <th>Team</th>
                    {r.panel.map((p) => <th key={p.judge}>{p.judge}</th>)}
                    <th>Final</th>
                  </tr>
                </thead>
                <tbody>
                  {r.verdicts.map((v) => (
                    <tr key={v.playerId}>
                      <td>{member(v.playerId)?.name}</td>
                      {r.panel.map((p) => {
                        const sc = p.scores.find((s) => s.playerId === v.playerId);
                        return (
                          <td key={p.judge}>
                            <b>{sc ? sc.score.toFixed(1) : "–"}</b>
                            {showPanel && sc && <div className="tiny muted">{sc.note}</div>}
                          </td>
                        );
                      })}
                      <td><b style={{ color: "var(--red)", fontWeight: 500 }}>{v.overall.toFixed(1)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {playable && (
        <div className="row" style={{ justifyContent: "center" }}>
          <button className="btn" onClick={() => setPlaying(true)}>
            <Play size={16} strokeWidth={1.5} /> Watch the fight again
          </button>
        </div>
      )}

      {isHost && (
        <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn lime lg" onClick={() => act("lobby")}>
            <RotateCcw size={16} /> Play again
          </button>
          {room.settings.fiction?.judge !== "stats" && (
            <button className="btn" onClick={() => act("rejudge")}>
              <Scale size={16} /> Re-judge
            </button>
          )}
        </div>
      )}
    </div>
  );
}
