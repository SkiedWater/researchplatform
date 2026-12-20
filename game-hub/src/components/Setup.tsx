"use client";
import { addTransitionType, startTransition, useMemo, useState, ViewTransition } from "react";
import { CircleDot, Crown, Flame, Gavel, PenLine, Swords } from "lucide-react";
import { FORMATIONS } from "@/lib/formations";
import { filterOptions, filteredFootballers } from "@/lib/football";
import { PRESETS, PRESET_BY_ID } from "@/lib/presets";
import type { Settings } from "@/lib/types";

const OPTS = filterOptions();
const TOPIC_IDEAS = ["Pokémon", "Snacks & sweets", "Sneakers", "YouTubers", "Cartoon characters", "Cereal brands", "TV shows", "Soccer kits"];

export type Tab = "hot" | "soccer" | "custom";
const TABS: Tab[] = ["hot", "soccer", "custom"];
const TAB_VT = { fwd: "step-fwd", back: "step-back", default: "none" };
export const tabOf = (s: Settings): Tab => (s.topic === "football" ? "soccer" : s.preset ? "hot" : "custom");

/** Create-room and lobby setup: topic tabs on top, game options underneath. */
export function Setup({
  settings: s,
  members,
  isHost,
  onChange,
  ai,
}: {
  settings: Settings;
  members: number;
  isHost: boolean;
  onChange: (s: Settings) => void;
  ai: boolean;
}) {
  const [clubQuery, setClubQuery] = useState("");
  const set = (patch: Partial<Settings>) => isHost && onChange({ ...s, ...patch });
  const setF = (patch: Partial<Settings["filters"]>) => set({ filters: { ...s.filters, ...patch } });
  const toggle = (key: "eras" | "leagues" | "clubs" | "nations", v: string) => {
    const cur = s.filters[key];
    setF({ [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };
  const poolSize = useMemo(() => filteredFootballers(s.filters).length, [s.filters]);
  const clubs = OPTS.clubs.filter(([c]) => !clubQuery || c.toLowerCase().includes(clubQuery.toLowerCase()));
  const tab = tabOf(s);
  const thing = s.topic === "football" ? "player" : "pick";

  function pickTab(t: Tab) {
    if (t === tab) return;
    // slide the panel the way the tabs read
    startTransition(() => {
      addTransitionType(TABS.indexOf(t) > TABS.indexOf(tab) ? "fwd" : "back");
      applyTab(t);
    });
  }

  function applyTab(t: Tab) {
    if (t === "soccer") set({ topic: "football", preset: "" });
    else if (t === "custom") set({ topic: "custom", preset: "", customTopic: s.preset ? "" : s.customTopic });
    else {
      const p = PRESET_BY_ID.get(s.preset) ?? PRESETS[0];
      set({ topic: "custom", preset: p.id, customTopic: p.prompt, customSlots: p.slots });
    }
  }

  return (
    <fieldset disabled={!isHost} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="tabs" role="tablist">
        <button type="button" role="tab" className={tab === "hot" ? "on" : ""} onClick={() => pickTab("hot")}>
          <Flame size={16} strokeWidth={1.5} /> Hot right now
        </button>
        <button type="button" role="tab" className={tab === "soccer" ? "on" : ""} onClick={() => pickTab("soccer")}>
          <CircleDot size={16} strokeWidth={1.5} /> Football
        </button>
        <button type="button" role="tab" className={tab === "custom" ? "on" : ""} onClick={() => pickTab("custom")}>
          <PenLine size={16} strokeWidth={1.5} /> Custom
        </button>
      </div>

      {tab !== "soccer" && !ai && (
        <div className="note" style={{ marginTop: 14 }}>
          AI pools need a GEMINI_API_KEY on the server. Football works without it.
        </div>
      )}

      <ViewTransition key={tab} enter={TAB_VT} exit={TAB_VT} default="none"><div>
      {tab === "hot" && (
        <div className="setup-section">
          <div className="preset-grid">
            {PRESETS.map((p) => (
              <button
                type="button"
                key={p.id}
                className={`preset ${s.preset === p.id ? "on" : ""}`}
                onClick={() => set({ topic: "custom", preset: p.id, customTopic: p.prompt, customSlots: p.slots })}
              >
                <span className="preset-emoji">Lot {String(PRESETS.indexOf(p) + 1).padStart(2, "0")}</span>
                <b>{p.title}</b>
                <span className="tiny muted">{p.blurb}</span>
              </button>
            ))}
          </div>
          <p className="tiny dim" style={{ margin: "10px 0 0" }}>Each pool is generated fresh for your room</p>
        </div>
      )}

      {tab === "soccer" && (
        <>
          <div className="setup-section">
            <div className="label" style={{ marginBottom: 8 }}>Ratings</div>
            <div className="seg" style={{ marginBottom: 8 }}>
              {(
                [
                  ["alltime", "All-time"],
                  ["era", "By era"],
                  ["current", "Current"],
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
              <span className={`badge ${poolSize < members * 13 ? "hot" : "lime"}`}>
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
                  <input className="input" type="search" name="club-search" aria-label="Search clubs" autoComplete="off" spellCheck={false} style={{ maxWidth: 180, padding: "5px 10px", fontSize: 13 }} placeholder="Search clubs…" value={clubQuery} onChange={(e) => setClubQuery(e.target.value)} />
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
      )}

      {tab === "custom" && (
        <div className="setup-section">
          <div className="label" style={{ marginBottom: 8 }}>Your topic</div>
          <input
            className="input"
            name="topic" aria-label="Your topic" autoComplete="off"
            placeholder="Anything — e.g. Fast food items, Pokémon, Sneakers…"
            value={s.customTopic}
            maxLength={120}
            onChange={(e) => set({ customTopic: e.target.value })}
          />
          <div className="wrap-row" style={{ marginTop: 8 }}>
            {TOPIC_IDEAS.map((t) => (
              <button type="button" key={t} className="chip" onClick={() => set({ customTopic: t })}>
                {t}
              </button>
            ))}
          </div>
          <p className="tiny dim" style={{ margin: "10px 0 0" }}>
            The AI invents the slots (e.g. Burger / Side / Drink…) and a pool of real entries with ratings.
          </p>
        </div>
      )}
      </div></ViewTransition>

      <div className="setup-section options">
        <div className="label" style={{ marginBottom: 10 }}>Options</div>
        <div className="col" style={{ gap: 12 }}>
          <div className="opt-row">
            <div className="opt-label">Players</div>
            <div className="seg">
              {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button type="button" key={n} disabled={n < members} className={s.maxPlayers === n ? "on" : ""} onClick={() => set({ maxPlayers: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="opt-row">
            <div className="opt-label">Game mode</div>
            <div className="mode-cards">
              <button type="button" className={`mode-card ${s.mode === "snake" ? "on" : ""}`} onClick={() => set({ mode: "snake" })}>
                <b><Swords size={15} style={{ verticalAlign: -2 }} /> Snake draft</b>
                <span className="small muted">Take turns picking from the whole pool. Order reverses every round.</span>
              </button>
              <button type="button" className={`mode-card ${s.mode === "auction" ? "on" : ""}`} onClick={() => set({ mode: "auction" })}>
                <b><Gavel size={15} style={{ verticalAlign: -2 }} /> Live auction</b>
                <span className="small muted">
                  Take turns opening the bidding on one {thing} at a time (from $0), or use one of 3 skips. Highest bid wins.
                  {s.topic === "football" && " GK → defenders → midfielders → attackers."}
                </span>
              </button>
            </div>
          </div>
          {s.topic === "custom" && (
            <div className="opt-row">
              <div className="opt-label">Picks each</div>
              <div className="seg">
                {[4, 5, 6, 8, 11].map((n) => (
                  <button type="button" key={n} className={s.customSlots === n ? "on" : ""} onClick={() => set({ customSlots: n })}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          )}
          {s.mode === "auction" ? (
            <>
              <div className="opt-row">
                <div className="opt-label">Budget</div>
                <div className="seg">
                  {[30, 50, 75, 100].map((n) => (
                    <button type="button" key={n} className={s.budget === n ? "on" : ""} onClick={() => set({ budget: n })}>
                      ${n}
                    </button>
                  ))}
                </div>
              </div>
              <div className="opt-row">
                <div className="opt-label">Bid clock</div>
                <div className="seg">
                  {[8, 12, 15, 20, 30].map((n) => (
                    <button type="button" key={n} className={s.bidTimer === n ? "on" : ""} onClick={() => set({ bidTimer: n })}>
                      {n}s
                    </button>
                  ))}
                </div>
              </div>
              <p className="tiny dim" style={{ margin: 0 }}>
                A bid tops the clock back up. No autofill — if nobody outbids the opener, it&apos;s theirs. If the opener runs out the clock, they get it for $0.
              </p>
            </>
          ) : (
            <div className="opt-row">
              <div className="opt-label">Pick timer</div>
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
