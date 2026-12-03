"use client";
import { useMemo, useState } from "react";
import { Crown, Gavel, Sparkles, Swords } from "lucide-react";
import { FORMATIONS } from "@/lib/formations";
import { filterOptions, filteredFootballers } from "@/lib/football";
import type { Room, Settings } from "@/lib/types";

const OPTS = filterOptions();
const TOPIC_IDEAS = ["Fast food menu items", "Video games", "NBA players (all-time)", "Rappers", "Pokémon", "Movies", "Anime characters", "Snacks & sweets", "Superheroes", "F1 drivers"];

export function Setup({
  room,
  isHost,
  onChange,
  ai,
}: {
  room: Room;
  isHost: boolean;
  onChange: (s: Settings) => void;
  ai: boolean;
}) {
  const s = room.settings;
  const [clubQuery, setClubQuery] = useState("");
  const set = (patch: Partial<Settings>) => isHost && onChange({ ...s, ...patch });
  const setF = (patch: Partial<Settings["filters"]>) => set({ filters: { ...s.filters, ...patch } });
  const toggle = (key: "eras" | "leagues" | "clubs" | "nations", v: string) => {
    const cur = s.filters[key];
    setF({ [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };
  const poolSize = useMemo(() => filteredFootballers(s.filters).length, [s.filters]);
  const clubs = OPTS.clubs.filter(([c]) => !clubQuery || c.toLowerCase().includes(clubQuery.toLowerCase()));
  const dis = !isHost;

  return (
    <fieldset disabled={dis} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="setup-section">
        <div className="label" style={{ marginBottom: 8 }}>What are we drafting?</div>
        <div className="seg">
          <button type="button" className={s.topic === "football" ? "on" : ""} onClick={() => set({ topic: "football" })}>
            ⚽ Football players
          </button>
          <button type="button" className={s.topic === "custom" ? "on" : ""} onClick={() => set({ topic: "custom" })}>
            ✨ Any topic (AI)
          </button>
        </div>
      </div>

      <div className="setup-section">
        <div className="label" style={{ marginBottom: 8 }}>Game mode</div>
        <div className="mode-cards">
          <button type="button" className={`mode-card ${s.mode === "snake" ? "on" : ""}`} onClick={() => set({ mode: "snake" })}>
            <b><Swords size={15} style={{ verticalAlign: -2 }} /> Snake draft</b>
            <span className="small muted">Take turns picking from the whole pool. Once someone&apos;s taken, they&apos;re gone. Order reverses every round.</span>
          </button>
          <button type="button" className={`mode-card ${s.mode === "auction" ? "on" : ""}`} onClick={() => set({ mode: "auction" })}>
            <b><Gavel size={15} style={{ verticalAlign: -2 }} /> Live auction</b>
            <span className="small muted">
              Everyone gets ${s.budget}. Take turns opening the bidding on one {s.topic === "football" ? "player" : "pick"} at a time (from $0), or use one of 3 skips. Highest bid wins.
              {s.topic === "football" && " Goes GK → defenders → midfielders → attackers."}
            </span>
          </button>
        </div>
      </div>

      {s.topic === "football" ? (
        <>
          <div className="setup-section">
            <div className="label" style={{ marginBottom: 8 }}>Ratings</div>
            <div className="seg" style={{ marginBottom: 8 }}>
              {(
                [
                  ["alltime", "🏆 All-time"],
                  ["era", "📼 Era"],
                  ["current", "⚡ Current"],
                ] as const
              ).map(([v, label]) => (
                <button type="button" key={v} className={s.filters.scope === v ? "on" : ""} onClick={() => setF({ scope: v })}>
                  {label}
                </button>
              ))}
            </div>
            <p className="tiny dim" style={{ margin: "0 0 16px" }}>
              {s.filters.scope === "current"
                ? "Anyone who played 2020–2026, rated on their 2020s level — so Messi is Inter Miami Messi, not Barça Messi."
                : s.filters.scope === "era"
                  ? "Pick the decades below. Only players from those eras, judged on how they were back then."
                  : "Everyone ever, each at their prime."}
            </p>
            <div className="row" style={{ marginBottom: 8, justifyContent: "space-between" }}>
              <div className="label">Player pool</div>
              <span className={`badge ${poolSize < room.members.length * 13 ? "hot" : "lime"}`}>
                {poolSize} players
              </span>
            </div>
            <p className="tiny dim" style={{ margin: "0 0 10px" }}>
              Optional filters. Within a group it&apos;s OR, across groups it&apos;s AND (e.g. Premier League + England).
              {s.mode === "auction" && " Auction lots are drawn from this pool."}
            </p>
            <div className="col" style={{ gap: 12 }}>
              <div className="wrap-row">
                <button type="button" className={`chip ${s.filters.legendsOnly ? "on" : ""}`} onClick={() => setF({ legendsOnly: !s.filters.legendsOnly })}>
                  <Crown size={13} /> Legends only
                </button>
              </div>
              {s.filters.scope === "era" && (
              <div>
                <div className="tiny dim" style={{ marginBottom: 5 }}>Era{!s.filters.eras.length && <span style={{ color: "var(--hot)" }}> — pick at least one</span>}</div>
                <div className="wrap-row">
                  {OPTS.eras.map(([v, n]) => (
                    <button type="button" key={v} className={`chip ${s.filters.eras.includes(v) ? "on" : ""}`} onClick={() => toggle("eras", v)}>
                      {v} <span className="n">{n}</span>
                    </button>
                  ))}
                </div>
              </div>
              )}
              <div>
                <div className="tiny dim" style={{ marginBottom: 5 }}>League</div>
                <div className="wrap-row">
                  {OPTS.leagues.map(([v, n]) => (
                    <button type="button" key={v} className={`chip ${s.filters.leagues.includes(v) ? "on" : ""}`} onClick={() => toggle("leagues", v)}>
                      {v} <span className="n">{n}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="row" style={{ marginBottom: 5 }}>
                  <div className="tiny dim grow">Club</div>
                  <input className="input" style={{ maxWidth: 180, padding: "5px 10px", fontSize: 13 }} placeholder="Search clubs…" value={clubQuery} onChange={(e) => setClubQuery(e.target.value)} />
                </div>
                <div className="wrap-row chips-scroll">
                  {clubs.map(([v, n]) => (
                    <button type="button" key={v} className={`chip ${s.filters.clubs.includes(v) ? "on" : ""}`} onClick={() => toggle("clubs", v)}>
                      {v} <span className="n">{n}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="tiny dim" style={{ marginBottom: 5 }}>Nation</div>
                <div className="wrap-row chips-scroll">
                  {OPTS.nations.map(([v, n, name, flag]) => (
                    <button type="button" key={v} className={`chip ${s.filters.nations.includes(v) ? "on" : ""}`} onClick={() => toggle("nations", v)}>
                      {flag} {name} <span className="n">{n}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

        </>
      ) : (
        <div className="setup-section">
          <div className="label" style={{ marginBottom: 8 }}>Topic</div>
          {!ai && (
            <div className="note" style={{ marginBottom: 10 }}>
              Custom topics need an <b>ANTHROPIC_API_KEY</b> on the server. Football works without it.
            </div>
          )}
          <input
            className="input"
            placeholder="e.g. Fast food items, Video games, Rappers…"
            value={s.customTopic}
            maxLength={120}
            onChange={(e) => set({ customTopic: e.target.value })}
          />
          <div className="wrap-row" style={{ marginTop: 8 }}>
            {TOPIC_IDEAS.map((t) => (
              <button type="button" key={t} className="chip" onClick={() => set({ customTopic: t })}>
                <Sparkles size={12} /> {t}
              </button>
            ))}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <div className="label grow">Picks per player</div>
            <div className="seg">
              {[4, 5, 6, 8, 11].map((n) => (
                <button type="button" key={n} className={s.customSlots === n ? "on" : ""} onClick={() => set({ customSlots: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <p className="tiny dim" style={{ marginBottom: 0 }}>
            The AI invents the slots (e.g. Burger / Side / Drink…) and a pool of real entries with ratings and prices.
          </p>
        </div>
      )}

      <div className="setup-section">
        <div className="col" style={{ gap: 12 }}>
          {s.mode === "auction" && (
            <>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <div className="label grow">Budget</div>
                <div className="seg">
                  {[30, 50, 75, 100].map((n) => (
                    <button type="button" key={n} className={s.budget === n ? "on" : ""} onClick={() => set({ budget: n })}>
                      ${n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <div className="label grow">Bid clock</div>
                <div className="seg">
                  {[8, 12, 15, 20, 30].map((n) => (
                    <button type="button" key={n} className={s.bidTimer === n ? "on" : ""} onClick={() => set({ bidTimer: n })}>
                      {n}s
                    </button>
                  ))}
                </div>
              </div>
              <p className="tiny dim" style={{ margin: 0 }}>
                Each lot closes when the clock runs out or everyone else passes; a new bid tops the clock back up. If a few lots in a
                row go unsold, everyone&apos;s empty slots in that section are filled with leftover players, so every team ends up complete.
              </p>
            </>
          )}
          {s.mode === "snake" && (
          <div className="row" style={{ flexWrap: "wrap" }}>
            <div className="label grow">Pick timer</div>
            <div className="seg">
              {[0, 30, 45, 60, 90, 120].map((n) => (
                <button type="button" key={n} className={s.pickTimer === n ? "on" : ""} onClick={() => set({ pickTimer: n })}>
                  {n ? `${n}s` : "Off"}
                </button>
              ))}
            </div>
          </div>
          )}
        </div>
      </div>
    </fieldset>
  );
}

/** Every player picks their own formation in the lobby (football only). */
export function FormationPicker({ value, onPick }: { value: string; onPick: (f: string) => void }) {
  return (
    <div className="formation-grid">
      {Object.entries(FORMATIONS).map(([name, slots]) => (
        <button type="button" key={name} className={`formation-btn ${value === name ? "on" : ""}`} onClick={() => onPick(name)}>
          <div className="mini-pitch">
            {slots.map((sl, i) => (
              <i key={i} style={{ left: `${sl.x}%`, top: `${sl.y}%` }} />
            ))}
          </div>
          {name}
        </button>
      ))}
    </div>
  );
}
