"use client";
import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import type { Room } from "@/lib/types";

export function Chat({ room, act, canChat }: { room: { chat: Room["chat"]; members: { id: string; name: string; color: string }[] }; act: (a: string, x?: Record<string, unknown>) => Promise<unknown>; canChat: boolean }) {
  const [text, setText] = useState("");
  const log = useRef<HTMLDivElement>(null);
  const last = room.chat[room.chat.length - 1]?.id;

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [last]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    setText("");
    try {
      await act("chat", { text: t });
    } catch {
      setText(t);
    }
  }

  return (
    <div className="card tight">
      <div className="label" style={{ marginBottom: 8 }}>Chat</div>
      <div className="chat-log" ref={log} aria-live="polite">
        {room.chat.map((c) => {
          if (c.system) return <div key={c.id} className="sys">{c.text}</div>;
          const m = room.members.find((x) => x.id === c.by);
          return (
            <div key={c.id}>
              <b style={{ color: m?.color ?? "var(--text)" }}>{m?.name ?? "?"}</b> <span>{c.text}</span>
            </div>
          );
        })}
      </div>
      {canChat && (
        <form onSubmit={send} className="row">
          <input className="input" name="chat" aria-label="Chat message" autoComplete="off" style={{ padding: "8px 12px" }} placeholder="Talk your trash…" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} />
          <button className="btn sm primary" aria-label="Send" style={{ padding: "9px 11px" }}>
            <Send size={15} />
          </button>
        </form>
      )}
    </div>
  );
}
