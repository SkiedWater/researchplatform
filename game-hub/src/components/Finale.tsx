"use client";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { RotateCcw } from "lucide-react";
import type { FightRow } from "@/lib/fiction";
import { getItem } from "@/lib/items";
import type { Member, Room } from "@/lib/types";
import { Avatar } from "./ui";

const fmt = (n: number) => n.toLocaleString("en-US");
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Faces = Map<string, string>;

/** A character's picture, their initials when there isn't one, or the player's avatar on team rows. */
function Face({ id, name, who, faces }: { id?: string; name?: string; who?: Member; faces: Faces | null }) {
  const [broken, setBroken] = useState(false);
  const src = id ? faces?.get(id) : undefined;
  return (
    <span className="face-frame">
      {src && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- hotlinked from three public hosts, not worth an image proxy
        <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
      ) : id ? (
        <b>{(name ?? "?").split(/\s+/).slice(0, 2).map((w) => w[0]).join("")}</b>
      ) : (
        who && <Avatar who={who} size="lg" />
      )}
    </span>
  );
}

/** The fight, played one category at a time before the scorecard shows. */
export function Finale({ room, me, onDone }: { room: Room; me: string; onDone: () => void }) {
  const { fight, ranking } = room.results!;
  const { rows, scoring, points, totals } = fight!;
  const order = room.draft!.order;
  const teams = room.settings.mode === "teams";
  const beams = scoring === "total";
  const n = rows.length;
  // -1 is the line-up card, n is the win screen.
  const [step, setStep] = useState(() => (reduced() ? n : -1));
  const [hit, setHit] = useState(false);
  const [faces, setFaces] = useState<Faces | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const over = step >= n;
  // Long line-ups go faster so nobody waits more than about half a minute.
  const beat = clamp((beams ? 26000 : 32000) / n, 1300, 2300);

  const member = (id: string) => room.members.find((m) => m.id === id);
  const nameOf = (id: string) => (id === me ? "You" : (member(id)?.name ?? "Left"));
  // The top two clash. Sides follow draft order, so the colour never gives the winner away.
  const sides = useMemo(() => order.filter((p) => ranking.slice(0, 2).includes(p)), [order, ranking]);

  useEffect(() => {
    let live = true;
    import("@/lib/data/fiction-faces").then((m) => live && setFaces(m.FACES), () => {});
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    if (step >= n) return;
    const a = setTimeout(() => step >= 0 && setHit(true), beat * 0.4);
    const b = setTimeout(() => {
      setHit(false);
      setStep(step + 1);
    }, step < 0 ? 1500 : beat);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [step, n, beat]);

  // Have the next faces ready before their turn.
  useEffect(() => {
    if (!faces) return;
    for (const cell of Object.values(rows[step + 1]?.cells ?? {})) {
      const src = cell.itemId && faces.get(cell.itemId);
      if (!src) continue;
      const img = new Image();
      img.referrerPolicy = "no-referrer";
      img.src = src;
    }
  }, [faces, rows, step]);

  const close = useEffectEvent(onDone);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    box.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  /** Everyone's score once `count` categories are in. */
  const running = (count: number, pid: string) => {
    const done = rows.slice(0, count);
    if (!beams) return done.filter((r) => r.winners.includes(pid)).length;
    const sum = done.reduce((t, r) => t + r.cells[pid].value, 0);
    return teams ? Math.round(sum / Math.max(1, count)) : sum;
  };
  const counted = over ? n : Math.max(0, step + (hit ? 1 : 0));
  const row = rows[clamp(step, 0, n - 1)];
  const lead = sides.length < 2 ? 0 : rows.slice(0, counted).reduce((t, r) => t + r.cells[sides[0]].value - r.cells[sides[1]].value, 0);
  const typical = Math.max(1, sides.reduce((t, p) => t + rows.reduce((u, r) => u + r.cells[p].value, 0), 0) / (2 * n));
  const [first, second] = ranking;
  const measure = beams ? totals : points;

  return createPortal(
    <div ref={box} className="finale" data-game="fiction" role="dialog" aria-modal="true" aria-label="The fight" tabIndex={-1}>
      {beams && <BeamCanvas push={over ? 0 : Math.tanh(lead / typical / 1.5)} power={counted / n} winner={over ? sides.indexOf(first) : -1} />}

      {!over && (
        <>
          <div className="finale-top" key={`title-${step}`}>
            <span className="tiny mono">{step < 0 ? "The fight" : `${step + 1} of ${n}`}</span>
            <h2>{step < 0 ? (beams ? "Highest total wins" : "Most categories wins") : row.label}</h2>
          </div>
          {step < 0 ? (
            <div className="finale-intro">
              {order.map((pid) => {
                const m = member(pid);
                return (
                  <div key={pid}>
                    {m && <Avatar who={m} size="lg" />}
                    <b>{nameOf(pid)}</b>
                  </div>
                );
              })}
            </div>
          ) : (
            <Cards key={`cards-${step}`} row={row} pids={beams ? sides : order} beams={beams} hit={hit} room={room} faces={faces} nameOf={nameOf} />
          )}
          <Scoreboard pids={order} sides={beams ? sides : []} value={(p) => running(counted, p)} nameOf={nameOf} />
          <button type="button" className="btn sm finale-skip" onClick={() => setStep(n)}>Skip to the end</button>
        </>
      )}

      {over && (
        <div className={`finale-win ${beams ? "after-blast" : ""}`}>
          {member(first) && <Avatar who={member(first)!} size="lg" />}
          <h1>{first === me ? "You win" : `${nameOf(first)} wins`}</h1>
          {second && measure[first] === measure[second] && (
            <p className="muted">{beams ? "Level on total, so categories won settles it" : "Level on categories, so the higher total settles it"}</p>
          )}
          <ol>
            {ranking.map((pid) => (
              <li key={pid} className={pid === first ? "champ" : ""}>
                <span>{nameOf(pid)}</span>
                <b>{fmt(measure[pid])}</b>
              </li>
            ))}
          </ol>
          <div className="row" style={{ justifyContent: "center", flexWrap: "wrap" }}>
            <button type="button" className="btn lime lg" onClick={onDone}>See the scorecard</button>
            {!reduced() && (
              <button type="button" className="btn lg" onClick={() => setStep(-1)}>
                <RotateCcw size={16} strokeWidth={1.5} /> Watch again
              </button>
            )}
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}

function Cards({ row, pids, beams, hit, room, faces, nameOf }: {
  row: FightRow;
  pids: string[];
  beams: boolean;
  hit: boolean;
  room: Room;
  faces: Faces | null;
  nameOf: (id: string) => string;
}) {
  const tied = row.winners.length !== 1;
  const top = Math.max(...pids.map((p) => row.cells[p].value));
  return (
    <div className={`finale-cards ${beams ? "beams" : ""} ${pids.length === 2 ? "duel" : ""} ${hit ? "hit" : ""}`}>
      {pids.map((pid, i) => {
        const cell = row.cells[pid];
        const it = cell.itemId ? getItem(room, cell.itemId) : null;
        const outcome = !hit ? "" : beams ? (top > 0 && cell.value === top ? "up" : "") : row.winners.includes(pid) ? (tied ? "tie" : "win") : top === 0 ? "tie" : "lose";
        return (
          <div key={pid} className={`fcard ${outcome}`} style={{ "--dir": i ? 1 : -1 } as CSSProperties}>
            <Face id={cell.itemId} name={it?.name} who={room.members.find((m) => m.id === pid)} faces={faces} />
            <span className="nm">{it?.name ?? (cell.itemId ? "Unknown" : room.settings.mode === "teams" ? nameOf(pid) : "Nobody")}</span>
            <span className="val mono">{hit ? fmt(cell.value) : "–"}</span>
            {!beams && <span className="tiny owner">{outcome === "win" ? `Point to ${nameOf(pid) === "You" ? "you" : nameOf(pid)}` : outcome === "tie" ? "Tie" : nameOf(pid)}</span>}
          </div>
        );
      })}
    </div>
  );
}

function Scoreboard({ pids, sides, value, nameOf }: { pids: string[]; sides: string[]; value: (pid: string) => number; nameOf: (id: string) => string }) {
  // The two clashing sides sit at the edges under their own beam, everyone else between them.
  const shown = sides.length === 2 ? [sides[0], ...pids.filter((p) => !sides.includes(p)), sides[1]] : pids;
  return (
    <div className="finale-score">
      {shown.map((pid) => (
        <div key={pid} className={pid === sides[0] ? "blue" : pid === sides[1] ? "red" : ""}>
          <span className="tiny">{nameOf(pid)}</span>
          <b className="mono" key={value(pid)}>{fmt(value(pid))}</b>
        </div>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ the beams
const BLUE = [64, 124, 255] as const;
const RED = [255, 52, 66] as const;
const rgba = (c: readonly number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

/** Two beams meeting at a point. `push` runs -1..1 (blue ahead is positive); `winner` 0/1 sets off the finish. */
function BeamCanvas({ push, power, winner }: { push: number; power: number; winner: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const live = useRef({ push, power, winner });
  useEffect(() => {
    live.current = { push, power, winner };
  }, [push, power, winner]);

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const still = reduced();
    let W = 0;
    let H = 0;
    const size = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      W = canvas.clientWidth;
      H = canvas.clientHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    size();
    window.addEventListener("resize", size);

    type Spark = { x: number; y: number; vx: number; vy: number; life: number; c: readonly number[]; r: number };
    let sparks: Spark[] = [];
    let at = 0;
    let boomAt = 0;
    let last = performance.now();
    let frame = 0;

    const beam = (x0: number, x1: number, y: number, w: number, c: readonly number[], t: number) => {
      const dir = Math.sign(x1 - x0) || 1;
      const len = Math.abs(x1 - x0);
      const edge = (d: number, k: number, up: number) => {
        const open = Math.min(1, 0.35 + d / 90, 0.3 + (len - d) / 60);
        const wave = 1 + 0.13 * Math.sin(d * 0.028 - t * 13 + up) + 0.07 * Math.sin(d * 0.071 - t * 23 + up * 2);
        return y + up * (w / 2) * k * open * wave;
      };
      for (const [k, fill] of [[3.4, rgba(c, 0.07)], [2.2, rgba(c, 0.16)], [1.3, rgba(c, 0.55)], [0.62, "rgba(255,255,255,0.92)"]] as const) {
        ctx.beginPath();
        for (let d = 0; d <= len; d += 12) ctx.lineTo(x0 + dir * d, edge(d, k, -1));
        for (let d = len; d >= 0; d -= 12) ctx.lineTo(x0 + dir * d, edge(d, k, 1));
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      }
      // Streaks racing toward the clash.
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = rgba(c, 0.8);
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const d = (((i * 0.37 + t * (1.1 + (i % 4) * 0.22)) % 1) + 1) % 1 * len;
        const sy = y + (((i * 71) % 100) / 50 - 1) * w * 1.15;
        ctx.moveTo(x0 + dir * d, sy);
        ctx.lineTo(x0 + dir * Math.min(len, d + 34), sy);
      }
      ctx.stroke();
    };
    const glow = (x: number, y: number, r: number, stops: [number, string][]) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      for (const [o, c] of stops) g.addColorStop(o, c);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const t = now / 1000;
      const s = live.current;
      const won = s.winner >= 0;
      if (won && !boomAt) boomAt = now;
      if (!won) boomAt = 0;
      const since = won ? (still ? 99 : (now - boomAt) / 1000) : 0;
      const colour = s.winner === 1 ? RED : BLUE;
      const y = H * 0.5;
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, W, H);

      // After the blast: the winner's colour settles behind the result.
      if (since > 2.6) {
        glow(W / 2, H * 0.42, Math.max(W, H) * 0.75, [[0, rgba(colour, 0.42)], [0.5, rgba(colour, 0.14)], [1, rgba(colour, 0)]]);
        return;
      }

      ctx.globalCompositeOperation = "lighter";
      const pad = Math.max(18, W * 0.05);
      const reach = (W - pad * 2) / 2;
      const rush = clamp(since / 0.55, 0, 1);
      const goal = won ? (s.winner === 0 ? 1 : -1) * (0.7 + rush * 0.5) : s.push * 0.68;
      at += (goal - at) * Math.min(1, dt * (won ? 9 : 3.6));
      const x = W / 2 + at * reach + (won ? 0 : Math.sin(t * 31) * 2 + Math.sin(t * 17) * 2);
      const base = (16 + 22 * s.power) * clamp(W / 900, 0.6, 1.25);
      const swell = Math.max(0, since - 0.5);
      const grow = 1 + (swell * 3.4) ** 3;
      const shake = won ? Math.max(0, 1 - Math.abs(since - 0.8)) * 12 : 1.2 * s.power;

      ctx.save();
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      const blueW = base * (1 + at * 0.35) * (s.winner === 0 ? grow : won ? 1 - rush : 1);
      const redW = base * (1 - at * 0.35) * (s.winner === 1 ? grow : won ? 1 - rush : 1);
      const meet = clamp(x, -60, W + 60);
      if (blueW > 0.5) beam(pad, Math.max(pad, meet), y, blueW, BLUE, t);
      if (redW > 0.5) beam(W - pad, Math.min(W - pad, meet), y, redW, RED, t);
      glow(pad, y, base * 2.4, [[0, "rgba(255,255,255,0.9)"], [0.3, rgba(BLUE, 0.6)], [1, rgba(BLUE, 0)]]);
      glow(W - pad, y, base * 2.4, [[0, "rgba(255,255,255,0.9)"], [0.3, rgba(RED, 0.6)], [1, rgba(RED, 0)]]);

      const burst = base * (4 + Math.sin(t * 19) * 0.3) * (1 + swell * 5);
      glow(meet, y, burst, [[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,240,235,0.75)"], [0.6, rgba(at > 0 ? BLUE : RED, 0.25)], [1, "rgba(0,0,0,0)"]]);

      const blast = won && since > 0.5 && since < 0.75;
      for (let i = 0; i < (blast ? 10 : s.power > 0 ? 2 : 1); i++) {
        const a = Math.random() * Math.PI * 2;
        const v = (blast ? 500 : 130) * (0.4 + Math.random());
        sparks.push({ x: meet, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c: won ? colour : Math.random() < 0.5 ? BLUE : RED, r: 1 + Math.random() * 2 });
      }
      sparks = sparks.filter((p) => (p.life -= dt * 1.5) > 0);
      for (const p of sparks) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        ctx.strokeStyle = rgba(p.c, p.life);
        ctx.lineWidth = p.r;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04);
        ctx.stroke();
      }
      ctx.restore();

      // One flash, no strobe: the beam fills the screen, then the winner's colour fades down.
      if (since > 0.5) {
        ctx.globalCompositeOperation = "source-over";
        const fill = clamp((since - 0.75) / 0.35, 0, 1);
        if (fill > 0) {
          const fade = clamp((since - 1.2) / 1.4, 0, 1);
          ctx.clearRect(0, 0, W, H);
          glow(W / 2, H * 0.42, Math.max(W, H) * 0.75, [[0, rgba(colour, 0.42)], [0.5, rgba(colour, 0.14)], [1, rgba(colour, 0)]]);
          ctx.fillStyle = rgba(colour.map((v) => Math.round(v + (255 - v) * 0.55 * (1 - fade))), (0.55 + fill * 0.45) * (1 - fade));
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
    const loop = (now: number) => {
      draw(now);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", size);
    };
  }, []);

  return <canvas ref={ref} className="beam-canvas" aria-hidden="true" />;
}
