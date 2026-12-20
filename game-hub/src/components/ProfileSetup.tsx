"use client";
import { useState } from "react";
import { api, saveSession } from "@/lib/client";
import type { Profile } from "@/lib/types";
import { AVATARS, Avatar, COLORS } from "./ui";

/** Claim a username (new) or edit avatar/colour (existing). */
export function ProfileSetup({ existing, onDone }: { existing?: { profile: Profile; token: string } | null; onDone?: () => void }) {
  const [username, setUsername] = useState(existing?.profile.username ?? "");
  const [avatar, setAvatar] = useState(() => existing?.profile.avatar ?? AVATARS[Math.floor(Math.random() * 6)]);
  const [color, setColor] = useState(() => existing?.profile.color ?? COLORS[Math.floor(Math.random() * COLORS.length)]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      if (existing) {
        const { profile } = await api<{ profile: Profile }>("/api/profile", { method: "PATCH", body: { avatar, color } });
        saveSession({ profile, token: existing.token });
      } else {
        const r = await api<{ profile: Profile; token: string }>("/api/profile", { body: { username, avatar, color } });
        saveSession(r);
      }
      onDone?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="col" onSubmit={submit} style={{ gap: 14 }}>
      <div className="row" style={{ gap: 14 }}>
        <Avatar who={{ avatar, color }} size="lg" />
        <div className="grow">
          <div className="label">Username</div>
          {existing ? (
            <div className="display" style={{ fontSize: 22, fontWeight: 500 }}>{existing.profile.username}</div>
          ) : (
            <input
              className="input"
              name="username" aria-label="Username" autoComplete="username" spellCheck={false} autoCapitalize="none"
              autoFocus
              placeholder="e.g. goat_slayer…"
              value={username}
              maxLength={16}
              onChange={(e) => setUsername(e.target.value.replace(/\s/g, "_"))}
            />
          )}
        </div>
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
      <button className="btn primary lg block" disabled={busy || (!existing && username.length < 3)}>
        {busy ? <span className="spinner" /> : existing ? "Save" : "Let's go"}
      </button>
      {!existing && (
        <p className="tiny dim" style={{ margin: 0 }}>
          No password — your username is saved in this browser. Same name on another device? Pick a new one.
        </p>
      )}
    </form>
  );
}
