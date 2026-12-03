"use client";
import Link from "next/link";
import type { Member, Profile } from "@/lib/types";

export const AVATARS = ["⚽", "🦁", "🐐", "🔥", "👑", "🐺", "🦅", "🐉", "🦈", "🐯", "🦊", "🐼", "👽", "🤖", "💀", "🥷", "🧙", "🍕", "🌶️", "💎", "🚀", "🎯", "🎮", "🏆"];
export const COLORS = ["#8b6cff", "#c6ff4a", "#ff5c8a", "#3ee69a", "#ffd25a", "#4ac8ff", "#ff8a3d", "#e86cff"];

export function Avatar({ who, size = "", host = false }: { who: Pick<Member, "avatar" | "color">; size?: "" | "sm" | "lg"; host?: boolean }) {
  return (
    <div className={`avatar ${size}`} style={{ background: `${who.color}33`, boxShadow: `inset 0 0 0 1.5px ${who.color}` }}>
      {who.avatar}
      {host && <span className="crown">👑</span>}
    </div>
  );
}

export function Rating({ value }: { value: number }) {
  const cls = value >= 90 ? "r-elite" : value >= 85 ? "r-great" : value >= 78 ? "r-good" : "r-ok";
  return <span className={`rating ${cls}`}>{Math.round(value)}</span>;
}

export function ratingClass(value: number) {
  return value >= 90 ? "r-elite" : value >= 85 ? "r-great" : value >= 78 ? "r-good" : "r-ok";
}

export function TopBar({ profile, onEdit }: { profile?: Profile | null; onEdit?: () => void }) {
  return (
    <div className="topbar">
      <Link href="/" className="brand">
        <div className="brand-mark">🎲</div>
        <span className="brand-name">Draft Night</span>
      </Link>
      {profile && (
        <button className="btn ghost sm" onClick={onEdit} title="Edit profile">
          <Avatar who={profile} size="sm" />
          <span>{profile.username}</span>
        </button>
      )}
    </div>
  );
}
