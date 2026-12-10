"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flood } from "./Motion";

export type Planet = { id: string; name: string; text: string; live?: boolean };

// Where each game sits on the orbit (percent of the stage) and how big it is.
const SPOTS: Record<string, { x: number; y: number; size: string; ring?: boolean }> = {
  draft: { x: 18, y: 50, size: "clamp(96px, 13vw, 168px)" },
  imposter: { x: 82, y: 50, size: "clamp(88px, 12vw, 152px)", ring: true },
  sketchy: { x: 39, y: 11, size: "clamp(40px, 4.4vw, 60px)" },
  trivia: { x: 61, y: 89, size: "clamp(36px, 4vw, 54px)" },
};
const LAUNCH_MS = 520;

/**
 * The game picker: a rocket parked in the middle, games orbiting as planets.
 * Aim with the mouse, Tab or arrow keys; pick and the rocket flies onto that planet.
 */
export function PlanetPicker({ games, onPick }: { games: Planet[]; onPick: (id: string) => void }) {
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [aim, setAim] = useState<string | null>(null);
  const [launch, setLaunch] = useState<string | null>(null);
  const live = games.filter((g) => g.live).map((g) => g.id);

  useLayoutEffect(() => {
    const el = stage.current!;
    setSize({ w: el.clientWidth, h: el.clientHeight }); // measure before the first paint so the rocket lands in place
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Rocket swooshes in heading right, then turns to the first game.
  useEffect(() => {
    const id = setTimeout(() => setAim((a) => a ?? live[0]), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function pick(id: string) {
    if (launch) return;
    setAim(id);
    setLaunch(id);
    setTimeout(() => {
      const body = stage.current?.querySelector<HTMLElement>(`[data-planet="${id}"] .planet-body`);
      if (body) flood(body, "flood-planet");
      onPick(id);
    }, LAUNCH_MS);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        const i = aim ? live.indexOf(aim) : -1;
        const next = live[(i + (e.key === "ArrowRight" ? 1 : live.length - 1) + live.length) % live.length];
        setAim(next);
        stage.current?.querySelector<HTMLElement>(`[data-planet="${next}"]`)?.focus();
      } else if (e.key === "Enter" && document.activeElement === document.body && aim) {
        pick(aim);
      }
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  });

  // geometry in pixels: rocket at the centre, angle measured clockwise from straight up
  const cx = size.w / 2;
  const cy = size.h / 2;
  const target = aim ? SPOTS[aim] : null;
  const tx = target ? (target.x / 100) * size.w : cx + 100;
  const ty = target ? (target.y / 100) * size.h : cy;
  const angle = (Math.atan2(tx - cx, -(ty - cy)) * 180) / Math.PI;
  const dist = Math.hypot(tx - cx, ty - cy);
  const flying = launch === aim && !!launch;
  const shown = games.find((g) => g.id === aim);

  return (
    <div className="orbit-stage" ref={stage}>
      <div className="orbit" aria-hidden />
      {target && (
        <i
          className="route"
          data-game={aim ?? undefined}
          aria-hidden
          style={{ transform: `translate(${cx}px, ${cy}px) rotate(${angle - 90}deg) scaleX(${Math.max(0, dist - 90)})` }}
        />
      )}

      {games.map((g) => {
        const s = SPOTS[g.id];
        if (!s) return null;
        return (
          <button
            key={g.id}
            type="button"
            data-planet={g.id}
            data-game={g.id}
            className={`planet ${g.live ? "live" : "soon"} ${aim === g.id ? "aimed" : ""} ${aim && aim !== g.id ? "dim" : ""}`}
            style={{ left: `${s.x}%`, top: `${s.y}%`, ["--s" as string]: s.size, ["--d" as string]: `${300 + games.indexOf(g) * 90}ms` }}
            disabled={!g.live || !!launch}
            onMouseEnter={() => g.live && !launch && setAim(g.id)}
            onFocus={() => g.live && !launch && setAim(g.id)}
            onClick={() => pick(g.id)}
          >
            <span className="planet-body">{s.ring && <span className="planet-ring" />}</span>
            <span className="planet-name">{g.name}</span>
            {!g.live && <span className="planet-soon">Soon</span>}
          </button>
        );
      })}

      <div
        className={`rocket ${flying ? "flying" : ""}`}
        aria-hidden
        style={{
          transform: `translate(${flying ? tx : cx}px, ${flying ? ty : cy}px)`,
          viewTransitionName: "rocket",
        }}
      >
        <svg viewBox="-16 -26 32 52" width="44" height="72" style={{ transform: `rotate(${size.w ? angle : 90}deg)` }}>
          <path className="flame" d="M-4 16 L0 25 L4 16 Z" />
          <path className="fin" d="M-6 6 L-12 16 L-6 14 Z M6 6 L12 16 L6 14 Z" />
          <path className="hull" d="M0 -24 C8 -14 8 2 6 14 L-6 14 C-8 2 -8 -14 0 -24 Z" />
          <circle className="port" cx="0" cy="-6" r="3.2" />
        </svg>
      </div>

      <div className="orbit-caption" aria-live="polite">
        {shown && (
          <p key={shown.id}>
            <b>{shown.name}</b> {shown.text}
          </p>
        )}
        <span className="mono tiny dim keys-hint">← → to aim · Enter to launch</span>
        <span className="mono tiny dim touch-hint">Tap a planet to launch</span>
      </div>
    </div>
  );
}
