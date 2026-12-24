"use client";
import { useState } from "react";
import { Dices, Gavel, Swords, Users } from "lucide-react";
import {
  allCategories,
  categories,
  fighterPool,
  FICTION_DEFAULTS,
  MIN_CATEGORIES,
  outOf100,
  POOLS,
  REROLL_OPTIONS,
  slotValue,
  TEAM_SIZES,
  VERSE_BY_ID,
  VERSES,
  type FictionSettings,
} from "@/lib/fiction";
import { getItem, SNAKE_TURN } from "@/lib/items";
import type { Member, Mode, Room, Settings } from "@/lib/types";
import { Seg } from "./ImposterSetup";
import { Avatar, Rating } from "./ui";

type Run = (a: string, extra?: Record<string, unknown>) => Promise<boolean>;

const MODES: { id: Mode; Icon: typeof Swords; name: string; text: string }[] = [
  { id: "snake", Icon: Swords, name: "Snake draft", text: "You're dealt a character. Place them in a category, or spend a reroll." },
  { id: "auction", Icon: Gavel, name: "Auction", text: "Bid on one character at a time, then fit them into your categories." },
  { id: "teams", Icon: Users, name: "Teams", text: "Bid for a whole squad. Every fighter counts with their overall rating." },
];

const GROUPS = [
  { kind: "anime", label: "Anime" },
  { kind: "comics", label: "Comics" },
  { kind: "football", label: "Football special" },
] as const;
const COUNTS = Object.fromEntries(VERSES.map((v) => [v.id, fighterPool({ ...FICTION_DEFAULTS, verses: [v.id] }).length]));

const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

// ------------------------------------------------------------------ setup
export function FictionSetup({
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
  const f = s.fiction ?? FICTION_DEFAULTS;
  const set = (patch: Partial<Settings>) => isHost && onChange({ ...s, ...patch });
  const setF = (patch: Partial<FictionSettings>) => set({ fiction: { ...f, ...patch } });
  // Verse powers and football skills belong to one pool, so switching them off doesn't carry over.
  const setVerses = (verses: string[]) => setF({ verses, off: f.off.filter((k) => !/^(p|fb)\d/.test(k)) });
  const toggleVerse = (id: string) => {
    const cur = f.verses.filter((v) => v !== "bluelock");
    const next = cur.includes(id) ? cur.filter((v) => v !== id) : [...cur, id];
    if (next.length) setVerses(next);
  };

  const [mixOpen, setMixOpen] = useState(false);
  const mixing = mixOpen || f.verses.length > 1;
  const cats = allCategories(f.verses);
  const on = categories(f);
  const teams = s.mode === "teams";
  const picks = teams ? f.teamSize : on.length;
  const pool = fighterPool(f).length;
  const only = f.verses.length === 1 ? VERSE_BY_ID.get(f.verses[0]) : undefined;

  const catChip = (c: (typeof cats)[number]) => {
    const active = !f.off.includes(c.key);
    return (
      <button
        type="button"
        key={c.key}
        aria-pressed={active}
        className={`${c.hint ? "power-card" : "chip"} ${active ? "on" : ""}`}
        disabled={active && on.length <= MIN_CATEGORIES}
        onClick={() => setF({ off: active ? [...f.off, c.key] : f.off.filter((k) => k !== c.key) })}
      >
        {c.hint ? (
          <>
            <b>{c.label}</b>
            <span className="tiny">{c.hint}</span>
          </>
        ) : (
          c.label
        )}
      </button>
    );
  };

  return (
    <fieldset disabled={!isHost} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="setup-section">
        <div className="row">
          <div className="opt-label grow">Who&apos;s fighting</div>
          <span className="tiny dim mono">{pool} characters</span>
        </div>
        <div><Seg
          value={mixing ? "mix" : "one"}
          options={["one", "mix"] as const}
          fmt={(v) => (v === "one" ? "One verse" : "Mix verses")}
          onPick={(v) => {
            setMixOpen(v === "mix");
            if (v === "mix" && !mixing) setVerses(POOLS[0].verses);
            if (v === "one" && f.verses.length > 1) setVerses([f.verses[0]]);
          }}
        /></div>
        {mixing && (
          <div className="wrap-row">
            {POOLS.filter((p) => p.verses.length > 1).map((p) => (
              <button type="button" key={p.label} aria-pressed={same(p.verses, f.verses)} className={`chip ${same(p.verses, f.verses) ? "on" : ""}`} onClick={() => setVerses(p.verses)}>
                {p.label}
              </button>
            ))}
          </div>
        )}
        {GROUPS.filter((g) => !mixing || g.kind !== "football").map((g) => (
          <div key={g.kind}>
            <div className="label" style={{ marginBottom: 8 }}>{g.label}</div>
            <div className="tile-grid">
              {VERSES.filter((v) => v.kind === g.kind).map((v) => (
                <button
                  type="button"
                  key={v.id}
                  aria-pressed={f.verses.includes(v.id)}
                  className={`verse-tile ${f.verses.includes(v.id) ? "on" : ""}`}
                  onClick={() => (mixing ? toggleVerse(v.id) : setVerses([v.id]))}
                >
                  <b>{v.name}</b>
                  <span className="tiny mono">{COUNTS[v.id]}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        <p className="tiny dim" style={{ margin: 0 }}>
          {mixing ? "Tap verses to add or remove them." : "Tap one to draft from it. Each verse brings its own categories."}
        </p>
        {f.verses.length > 1 && (
          <>
            <div className="opt-row">
              <div className="opt-label">Scores in a mix</div>
              <Seg value={f.mix} options={["scaled", "own"] as const} onPick={(mix) => setF({ mix })} fmt={(v) => (v === "scaled" ? "Scaled together" : "Own verse")} />
            </div>
            <p className="tiny dim" style={{ margin: 0 }}>
              {f.mix === "scaled"
                ? "Strength, speed, durability and hax are scaled across verses, so a Hunter x Hunter king loses to a Dragon Ball side character."
                : "Everyone keeps the score they have in their own verse, so the best of a small verse can match the best of a big one."}
            </p>
          </>
        )}
      </div>

      <div className="setup-section">
        <div className="row">
          <div className="opt-label grow">{teams ? "What counts toward the rating" : "Categories"}</div>
          <span className="tiny dim mono">{on.length} of {cats.length}</span>
        </div>
        <div className="wrap-row">{cats.filter((c) => !c.power).map(catChip)}</div>
        {only && only.powers.length > 0 && (
          <div>
            <div className="label" style={{ marginBottom: 8 }}>{only.name} categories</div>
            <div className="tile-grid powers">{cats.filter((c) => c.power).map(catChip)}</div>
          </div>
        )}
        <p className="tiny dim" style={{ margin: 0 }}>
          {f.verses.length > 1
            ? "Mixed verses share one power / hax category. Pick a single verse to use its own powers."
            : teams && only?.powers.length
              ? "The verse's powers are averaged into power / hax first, so they count as one part of the rating."
              : "Tap a category to take it out."}
        </p>
      </div>

      <div className="setup-section">
        <div className="opt-label">Game mode</div>
        <div className="mode-cards three">
          {MODES.map((m) => (
            <button type="button" key={m.id} aria-pressed={s.mode === m.id} className={`mode-card ${s.mode === m.id ? "on" : ""}`} onClick={() => set({ mode: m.id })}>
              <b><m.Icon size={16} strokeWidth={1.5} /> {m.name}</b>
              <span className="small muted">{m.text}</span>
            </button>
          ))}
        </div>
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
        {teams && (
          <div className="opt-row">
            <div className="opt-label">Team size</div>
            <Seg value={f.teamSize} options={TEAM_SIZES} onPick={(teamSize) => setF({ teamSize })} />
          </div>
        )}
        <div className="opt-row">
          <div className="opt-label">{s.mode === "snake" ? "Rerolls each" : "Skips each"}</div>
          <Seg value={f.rerolls} options={REROLL_OPTIONS} onPick={(rerolls) => setF({ rerolls })} />
        </div>
        {s.mode === "snake" ? (
          <div className="opt-row">
            <div className="opt-label">Pick timer</div>
            <Seg value={s.pickTimer} options={[0, 30, 45, 60, 90, 120]} onPick={(pickTimer) => set({ pickTimer })} fmt={(n) => (n ? `${n}s` : "Off")} />
          </div>
        ) : (
          <>
            <div className="opt-row">
              <div className="opt-label">Budget</div>
              <Seg value={s.budget} options={[30, 50, 75, 100, 200]} onPick={(budget) => set({ budget })} fmt={(n) => `$${n}`} />
            </div>
            <div className="opt-row">
              <div className="opt-label">Bid clock</div>
              <Seg value={s.bidTimer} options={[8, 12, 15, 20, 30]} onPick={(bidTimer) => set({ bidTimer })} fmt={(n) => `${n}s`} />
            </div>
          </>
        )}
        <p className="tiny dim" style={{ margin: 0 }}>
          {picks} characters each.
          {picks * Math.max(members, 2) > pool && " That's more than this pool holds, so some characters will appear on two sides."}
        </p>
      </div>

      <div className="setup-section">
        <div className="opt-label">How you win</div>
        <div className="opt-row">
          <div className="opt-label">Scored by</div>
          <div className="seg">
            <button type="button" className={f.judge === "stats" ? "on" : ""} onClick={() => setF({ judge: "stats" })}>Character stats</button>
            <button type="button" disabled={!ai} className={f.judge === "ai" ? "on" : ""} onClick={() => setF({ judge: "ai" })}>AI judge</button>
          </div>
        </div>
        <div className="opt-row">
          <div className="opt-label">Winner</div>
          <Seg value={f.scoring} options={["total", "points"] as const} onPick={(scoring) => setF({ scoring })} fmt={(v) => (v === "total" ? "Highest total" : "Most categories")} />
        </div>
        <p className="tiny dim" style={{ margin: 0 }}>
          {f.scoring === "points"
            ? "Every category is a fight worth one point. Most points wins, and total power breaks a tie."
            : teams
              ? "The team with the best average rating wins."
              : "Every category's score is added up. The biggest total wins."}
        </p>
      </div>
    </fieldset>
  );
}

// ------------------------------------------------------------------ drafting
/** One player's line-up. Numbers only show once a character is placed. */
export function FictionLineup({
  room,
  playerId,
  fresh,
  moving,
  onSlot,
}: {
  room: Room;
  playerId: string;
  fresh?: string | null;
  moving?: number | null;
  /** Set when these rows can be tapped to rearrange (auction). */
  onSlot?: (i: number) => void;
}) {
  const d = room.draft!;
  const f = room.settings.fiction!;
  return (
    <ul className="fight-list">
      {(d.slots[playerId] ?? []).map((slot, i) => {
        const p = d.teams[playerId]?.[i];
        const it = p ? getItem(room, p.itemId) : null;
        const body = (
          <>
            <span className="cat">{slot.label}</span>
            <span className={`who ${it ? "" : "dim"}`}>{it?.name ?? "Open"}</span>
            {it && <Rating value={slotValue(it.id, slot, f)} grade={outOf100(slotValue(it.id, slot, f))} />}
          </>
        );
        const cls = `fight-row ${moving === i ? "moving" : ""} ${it && fresh === it.id ? "fresh" : ""}`;
        // With nothing picked up, only filled rows can be tapped.
        const tappable = onSlot && (it || (moving !== null && moving !== undefined));
        return (
          <li key={i}>
            {tappable ? (
              <button type="button" className={cls} aria-pressed={moving === i} onClick={() => onSlot(i)}>{body}</button>
            ) : (
              <div className={cls}>{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Snake: the character on the table and the open categories to put them in. */
export function RollCard({ room, me, run }: { room: Room; me: string; run: Run }) {
  const [busy, setBusy] = useState(false);
  const d = room.draft!;
  const roll = d.roll!;
  const turn = SNAKE_TURN(d.order, d.pickNo);
  const mine = turn === me;
  const item = getItem(room, roll.itemId);
  const left = roll.rerolls[turn] ?? 0;
  if (!item) return null;

  async function go(action: "pick" | "reroll", slot?: number) {
    setBusy(true);
    await run(action, { itemId: roll.itemId, slot });
    setBusy(false);
  }

  return (
    <div className="lot-card" key={`${d.pickNo}-${roll.itemId}`}>
      <div className="lot-no" style={{ marginBottom: 24 }}>Pick {String(d.pickNo + 1).padStart(2, "0")}</div>
      <div className="lot-name">{item.name}</div>
      <div className="small muted" style={{ marginTop: 8, marginBottom: 32 }}>{item.sub}</div>
      {mine ? (
        <>
          <div className="row" style={{ marginBottom: 12 }}>
            <span className="label grow">Place them in</span>
            <button type="button" className="btn sm" disabled={busy || left <= 0} onClick={() => go("reroll")}>
              <Dices size={16} strokeWidth={1.5} /> Reroll ({left} left)
            </button>
          </div>
          <div className="place-grid">
            {(d.slots[me] ?? []).map((s, i) =>
              d.teams[me][i] ? null : (
                <button type="button" key={i} className="btn" disabled={busy} onClick={() => go("pick", i)}>{s.label}</button>
              ),
            )}
          </div>
          <p className="tiny dim" style={{ margin: "16px 0 0" }}>Placements are final. Their score shows once they&apos;re in</p>
        </>
      ) : (
        <div className="small dim">
          {room.members.find((m) => m.id === turn)?.name ?? "Someone"} is choosing a category. {left} {left === 1 ? "reroll" : "rerolls"} left
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ results
export function FightResults({ room, me }: { room: Room; me: string }) {
  const r = room.results!;
  const card = r.fight!;
  const d = room.draft!;
  const member = (id: string): Member | undefined => room.members.find((m) => m.id === id);
  const teams = room.settings.mode === "teams";
  const points = card.scoring === "points";
  return (
    <>
      <div className="card fight-card">
        <div className="fight-scroll">
          <table>
            <caption className="small muted">
              {card.by === "ai" ? "Scored by the AI judge" : "Scored on character stats"}. {points ? "Most categories wins" : teams ? "Best average wins" : "Highest total wins"}
            </caption>
            <thead>
              <tr>
                <th scope="col"><span className="sr-only">Category</span></th>
                {r.ranking.map((pid, i) => {
                  const m = member(pid);
                  return (
                    <th scope="col" key={pid} className={i === 0 ? "champ" : ""}>
                      <span className="row" style={{ gap: 8 }}>
                        {m && <Avatar who={m} size="sm" />}
                        <span className="nm">{pid === me ? "You" : m?.name ?? "Left"}</span>
                      </span>
                      <span className="score">{(points ? card.points[pid] : card.totals[pid]).toLocaleString("en-US")}</span>
                      <span className="tiny dim">
                        {points ? `${card.totals[pid].toLocaleString("en-US")} ${teams ? "average" : "total"}` : `${card.points[pid]} of ${card.rows.length} categories`}
                      </span>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {card.rows.map((row, i) => (
                <tr key={row.key} style={{ animationDelay: `${i * 60}ms` }}>
                  <th scope="row">
                    {row.label}
                    {row.note && <span className="tiny dim note-line">{row.note}</span>}
                  </th>
                  {r.ranking.map((pid) => {
                    const cell = row.cells[pid];
                    const won = row.winners.includes(pid);
                    return (
                      <td key={pid} className={won ? "won" : ""}>
                        <b>{cell.value.toLocaleString("en-US")}</b>
                        {won && <span className="sr-only"> wins</span>}
                        {!teams && <span className="tiny who">{cell.itemId ? getItem(room, cell.itemId)?.name : "Empty"}</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {r.crossCheck && <p className="small muted" style={{ margin: "16px 0 0" }}>{r.crossCheck}</p>}
      </div>
      {teams && (
        <div className="verdicts">
          {r.ranking.map((pid) => (
            <div className="card" key={pid}>
              <h3 style={{ marginBottom: 12 }}>{pid === me ? "Your team" : member(pid)?.name}</h3>
              <FictionLineup room={room} playerId={pid} />
              <div className="tiny dim" style={{ marginTop: 12 }}>Spent ${room.settings.budget - (d.budgets[pid] ?? 0)}</div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
