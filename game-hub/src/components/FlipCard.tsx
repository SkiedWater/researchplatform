"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Hold to turn the card over slowly; let go and it falls back face-down.
 * Front is red (the name), back is black (the secret). `auto` flips it once by itself.
 */
export function FlipCard({
  front,
  back,
  onSeen,
  auto = false,
  holdMs = 900,
  small = false,
}: {
  front: React.ReactNode;
  back: React.ReactNode;
  onSeen?: () => void;
  auto?: boolean;
  holdMs?: number;
  small?: boolean;
}) {
  const [p, setP] = useState(auto ? 1 : 0);
  const pRef = useRef(auto ? 1 : 0);
  const holding = useRef(false);
  const seen = useRef(false);
  const raf = useRef(0);
  const last = useRef(0);

  useEffect(() => {
    if (auto) return;
    const step = (t: number) => {
      const dt = last.current ? t - last.current : 16;
      last.current = t;
      const v = pRef.current;
      const n = holding.current ? Math.min(1, v + dt / holdMs) : Math.max(0, v - dt / 260);
      if (n !== v) {
        pRef.current = n;
        setP(n); // only re-render while the card is moving
      }
      if (n >= 1 && !seen.current) {
        seen.current = true;
        onSeen?.();
      }
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [auto, holdMs, onSeen]);

  const hold = (on: boolean) => (e: React.PointerEvent | React.KeyboardEvent) => {
    if ("key" in e && e.key !== " " && e.key !== "Enter") return;
    e.preventDefault();
    holding.current = on;
  };
  // ease the rotation so it starts slow and settles, like lifting a real card
  const eased = 1 - Math.pow(1 - p, 3);

  return (
    <button
      type="button"
      className={`flip ${small ? "small" : ""} ${auto ? "auto" : ""}`}
      onPointerDown={auto ? undefined : hold(true)}
      onPointerUp={auto ? undefined : hold(false)}
      onPointerLeave={auto ? undefined : hold(false)}
      onPointerCancel={auto ? undefined : hold(false)}
      onKeyDown={auto ? undefined : hold(true)}
      onKeyUp={auto ? undefined : hold(false)}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Hold to reveal"
    >
      <div className="flip-inner" style={auto ? undefined : { transform: `rotateY(${eased * 180}deg)` }}>
        <div className="flip-face face-front">{front}</div>
        <div className="flip-face face-back">{back}</div>
      </div>
    </button>
  );
}

/** The back of a role card. */
export function RoleFace({ role, word, category, clue }: { role: string; word: string | null; category: string | null; clue: string | null }) {
  return (
    <>
      <div className="flip-kicker">{role === "imposter" ? "Your role" : role === "jester" ? "Jester · get voted out" : "The word"}</div>
      <div className="flip-main">{role === "imposter" ? "Imposter" : word}</div>
      <div className="flip-sub">
        {category && <span>{category}</span>}
        {role === "imposter" && clue && <span>Hint: {clue}</span>}
        {role === "imposter" && !category && !clue && <span>Blend in</span>}
      </div>
    </>
  );
}
