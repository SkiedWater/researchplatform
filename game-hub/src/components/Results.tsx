"use client";
import { PRESET_BY_ID } from "@/lib/presets";
import { useState } from "react";
import { RotateCcw, Scale } from "lucide-react";
import { getItem } from "@/lib/items";
import type { Room } from "@/lib/types";
import { Avatar, Rating } from "./ui";

export function Judging({ room, ai }: { room: Room; ai: boolean }) {
  const football = room.settings.topic === "football";
  const judges = football
    ? [["🧠", "The Tactician"], ["🔭", "The Scout"], ["🎙️", "The Pundit"], ["⚖️", "Head Judge"]]
    : [["🧐", "The Critic"], ["🎨", "The Curator"], ["📣", "The Crowd"], ["⚖️", "Head Judge"]];
  return (
    <div className="card judging">
      <h2 style={{ fontSize: 30 }}>The judges are deliberating…</h2>
      <p className="muted">
        {ai
          ? "Three AI judges are scoring every team independently, then the Head Judge cross-checks them and settles disagreements."
          : "Crunching the numbers…"}
      </p>
      <div className="judges">
        {judges.map(([e, n]) => (
          <div className="judge-bot" key={n}>
            <div className="face">{e}</div>
            <div className="small" style={{ fontWeight: 700 }}>{n}</div>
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
      <div style={{ fontSize: 54, animation: "float 2s ease-in-out infinite" }}>✨</div>
      <h2 style={{ fontSize: 28 }}>Building the pool…</h2>
      <p className="muted">
        The AI is putting together a draft pool for <b style={{ color: "var(--text)" }}>“{PRESET_BY_ID.get(room.settings.preset)?.title ?? room.settings.customTopic}”</b> — slots, ratings, prices, the lot.
      </p>
      <div className="loading-bar" />
    </div>
  );
}

export function Results({ room, me, isHost, act }: { room: Room; me: string; isHost: boolean; act: (a: string) => Promise<unknown> }) {
  const r = room.results!;
  const d = room.draft!;
  const [showPanel, setShowPanel] = useState(false);
  const member = (id: string) => room.members.find((m) => m.id === id);
  const winner = member(r.ranking[0]);

  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="podium-head">
        <div style={{ fontSize: 50 }}>🏆</div>
        <h1>{r.headline}</h1>
        {winner && (
          <div className="row" style={{ justifyContent: "center", marginTop: 10 }}>
            <Avatar who={winner} />
            <span className="display" style={{ fontSize: 20, fontWeight: 800 }}>{winner.id === me ? "You win!" : `${winner.name} wins`}</span>
          </div>
        )}
        {r.note && <div className="note" style={{ marginTop: 14, display: "inline-block" }}>{r.note}</div>}
      </div>

      <div className="verdicts">
        {r.verdicts.map((v, i) => {
          const m = member(v.playerId);
          const mvp = v.mvpItemId ? getItem(room, v.mvpItemId) : null;
          return (
            <div key={v.playerId} className={`verdict ${i === 0 ? "first" : ""}`} style={{ animationDelay: `${i * 90}ms` }}>
              <div className="place">#{i + 1}</div>
              <div className="row" style={{ marginBottom: 12 }}>
                {m && <Avatar who={m} />}
                <div>
                  <div style={{ fontWeight: 800 }}>{m?.name}{v.playerId === me && " (you)"}</div>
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
                  <span className="badge gold">MVP</span> {mvp.emoji} <b>{mvp.name}</b>
                </div>
              )}
              <div className="row" style={{ alignItems: "flex-start", gap: 14, marginBottom: 10 }}>
                <div className="grow">
                  <div className="tiny" style={{ color: "var(--ok)", fontWeight: 700 }}>STRENGTHS</div>
                  <ul className="bullets">{v.strengths.map((s, k) => <li key={k}>{s}</li>)}</ul>
                </div>
                <div className="grow">
                  <div className="tiny" style={{ color: "var(--hot)", fontWeight: 700 }}>WEAKNESSES</div>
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
                        <span className="tiny dim" style={{ fontWeight: 800 }}>{s.label}</span>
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
      </div>

      {(r.panel.length > 0 || r.crossCheck) && (
        <div className="card">
          <div className="row" style={{ marginBottom: 10 }}>
            <Scale size={16} />
            <h3 style={{ fontSize: 17 }} className="grow">How the judges scored it</h3>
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
                      <td style={{ fontWeight: 700 }}>{member(v.playerId)?.name}</td>
                      {r.panel.map((p) => {
                        const sc = p.scores.find((s) => s.playerId === v.playerId);
                        return (
                          <td key={p.judge}>
                            <b>{sc ? sc.score.toFixed(1) : "–"}</b>
                            {showPanel && sc && <div className="tiny muted">{sc.note}</div>}
                          </td>
                        );
                      })}
                      <td><b style={{ color: "var(--accent-2)" }}>{v.overall.toFixed(1)}</b></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {isHost && (
        <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
          <button className="btn lime lg" onClick={() => act("lobby")}>
            <RotateCcw size={16} /> Play again
          </button>
          <button className="btn" onClick={() => act("rejudge")}>
            <Scale size={16} /> Re-judge
          </button>
        </div>
      )}
    </div>
  );
}
