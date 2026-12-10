"use client";
import { useLayoutEffect, useRef, useState } from "react";

/**
 * The picker's cursor: a small globe that rolls to whichever game you're aiming at.
 * It carries view-transition-name "globe", so the Enter button's arrow morphs into it.
 * Lives inside the games grid and measures from it.
 */
export function Globe({ aim }: { aim: string }) {
  const self = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number; turn: number; moved: boolean } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const t = self.current?.parentElement?.querySelector<HTMLElement>(`[data-game="${aim}"]`);
      if (!t) return;
      const x = t.offsetLeft + t.offsetWidth - 80;
      const y = t.offsetTop + 24;
      // roll: turn by the distance travelled over the radius, like a ball on a table
      setPos((p) => ({ x, y, moved: !!p, turn: (p?.turn ?? 0) + (p ? ((x - p.x + (y - p.y)) / 28) * 57.3 : 0) }));
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [aim]);

  return (
    <div
      ref={self}
      className="globe"
      data-game={aim}
      aria-hidden
      style={{ transform: pos ? `translate(${pos.x}px, ${pos.y}px)` : undefined, visibility: pos ? "visible" : "hidden",
        // first placement snaps; after that it rolls
        transition: pos?.moved ? undefined : "none", viewTransitionName: "globe" }}
    >
      <svg viewBox="0 0 56 56" width="56" height="56" style={{ transform: `rotate(${pos?.turn ?? 0}deg)` }}>
        <circle cx="28" cy="28" r="26" className="globe-body" />
        <ellipse cx="28" cy="28" rx="11" ry="26" />
        <ellipse cx="28" cy="28" rx="20" ry="26" />
        <line x1="28" y1="2" x2="28" y2="54" />
        <line x1="2" y1="28" x2="54" y2="28" />
        <path d="M6 16 Q28 22 50 16 M6 40 Q28 34 50 40" />
      </svg>
    </div>
  );
}
