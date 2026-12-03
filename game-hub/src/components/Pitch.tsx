"use client";
import { getItem, slotFit } from "@/lib/items";
import type { Pick, Room, Slot } from "@/lib/types";
import { ratingClass } from "./ui";

export function Pitch({
  room,
  slots,
  picks,
  targets,
  onSlot,
  fresh,
}: {
  room: Room;
  slots: Slot[];
  picks: (Pick | null)[];
  targets?: Set<number>;
  onSlot?: (i: number) => void;
  fresh?: string | null;
}) {
  const football = room.settings.topic === "football";
  return (
    <div className={`pitch ${football ? "" : "custom"}`} style={football ? undefined : { height: slots.length > 4 ? 340 : 220 }}>
      {football && (
        <>
          <div className="lines" />
          <div className="box-top" />
          <div className="box-bot" />
        </>
      )}
      {slots.map((s, i) => {
        const p = picks[i];
        const it = p ? getItem(room, p.itemId) : null;
        const fit = it ? slotFit(it, s, room.settings.topic) : 1;
        const isTarget = targets?.has(i);
        const clickable = !!onSlot && (isTarget || !targets);
        const short = it ? (football ? lastName(it.name) : it.name) : "";
        return (
          <button
            key={i}
            type="button"
            className={`slot ${it ? "filled" : ""} ${clickable ? "clickable" : ""} ${isTarget ? "target" : ""} ${
              it && fresh === it.id ? "fresh" : ""
            }`}
            style={{ left: `${s.x}%`, top: `${s.y}%` }}
            onClick={() => clickable && onSlot?.(i)}
            title={it ? `${it.name} — ${it.sub}` : s.label}
          >
            <div className="disc">{it ? it.emoji ?? "⭐" : ""}</div>
            {it && <span className={`rt ${ratingClass(it.rating)}`}>{it.rating}</span>}
            {it && <span className="nm">{short}</span>}
            <span className={`rl ${it && fit < 0.85 ? "oop" : ""}`}>{s.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function lastName(n: string) {
  const parts = n.split(" ");
  if (parts.length <= 1) return n;
  const particles = ["van", "de", "der", "di", "da", "dos", "del", "le", "ter", "mac", "al"];
  let i = parts.length - 1;
  while (i > 0 && particles.includes(parts[i - 1].toLowerCase())) i--;
  return parts.slice(i).join(" ");
}
