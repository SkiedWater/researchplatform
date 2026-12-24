"use client";
import { CATEGORY_NAMES, IMPOSTER_CATEGORIES } from "@/lib/imposter-words";
import { IMP_TIMES, maxImposters, type ImpSettings } from "@/lib/imposter";

export function Toggle({ on, label, hint, onClick }: { on: boolean; label: string; hint?: string; onClick: () => void }) {
  return (
    <button type="button" className={`toggle ${on ? "on" : ""}`} onClick={onClick} aria-pressed={on}>
      <span className="switch" />
      <span className="col" style={{ gap: 2 }}>
        <span>{label}</span>
        {hint && <span className="tiny dim">{hint}</span>}
      </span>
    </button>
  );
}

export function Seg<T extends number | string>({ value, options, onPick, fmt }: { value: T; options: readonly T[]; onPick: (v: T) => void; fmt?: (v: T) => string }) {
  return (
    <div className="seg">
      {options.map((o) => (
        <button type="button" key={String(o)} className={o === value ? "on" : ""} onClick={() => onPick(o)}>
          {fmt ? fmt(o) : String(o)}
        </button>
      ))}
    </div>
  );
}

const secs = (n: number) => (n >= 60 ? `${n / 60}${n % 60 ? `:${String(n % 60).padStart(2, "0")}` : ""}m` : `${n}s`);

/** Imposter settings. `online` adds the room-only options (chat, timers, log…). */
export function ImposterSetup({
  s,
  onChange,
  players,
  online,
  ai = false,
  disabled = false,
}: {
  s: ImpSettings;
  onChange: (s: ImpSettings) => void;
  players: number;
  online: boolean;
  ai?: boolean;
  disabled?: boolean;
}) {
  const set = (p: Partial<ImpSettings>) => onChange({ ...s, ...p });
  const maxImp = maxImposters(Math.max(players, 3), s.jester);
  const toggleCat = (c: string) => set({ categories: s.categories.includes(c) ? s.categories.filter((x) => x !== c) : [...s.categories, c] });

  return (
    <fieldset disabled={disabled} style={{ border: 0, padding: 0, margin: 0 }}>
      <div className="setup-section">
        <div className="row">
          <div className="opt-label grow">Categories</div>
          <span className="tiny dim">{s.categories.length ? `${s.categories.length} picked` : "All categories"}</span>
        </div>
        <div className="wrap-row">
          <button type="button" className={`chip ${s.categories.length === 0 ? "on" : ""}`} onClick={() => set({ categories: [] })}>
            Everything
          </button>
          {CATEGORY_NAMES.map((c) => (
            <button type="button" key={c} className={`chip ${s.categories.includes(c) ? "on" : ""}`} onClick={() => toggleCat(c)}>
              {c} <span className="n">{IMPOSTER_CATEGORIES[c].length}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="setup-section">
        <div className="opt-row">
          <span className="opt-label">Imposters</span>
          <Seg value={Math.min(s.imposters, maxImp)} options={[1, 2, 3].filter((n) => n <= maxImp)} onPick={(v) => set({ imposters: v })} />
        </div>
        {online && (
          <div className="opt-row">
            <span className="opt-label">Max players</span>
            <Seg value={s.maxPlayers} options={[4, 6, 8, 10, 12, 16]} onPick={(v) => set({ maxPlayers: v })} />
          </div>
        )}
        <div className="toggles">
          <Toggle on={s.jester} label="Add a jester" hint="Knows the word, wins by getting voted out" onClick={() => set({ jester: !s.jester })} />
          <Toggle on={s.imposterSeesCategory} label="Imposter sees the category" onClick={() => set({ imposterSeesCategory: !s.imposterSeesCategory })} />
          <Toggle on={s.imposterHint} label="Imposter gets a hint" hint="A clue word that points near the answer" onClick={() => set({ imposterHint: !s.imposterHint })} />
          <Toggle on={s.firstHint} label="Hint if the imposter goes first" hint="Only when the imposter has to speak first" onClick={() => set({ firstHint: !s.firstHint })} />
          {online && (
            <Toggle
              on={s.aiClue}
              label="AI-written hint"
              hint={ai ? "Fresh hint each game instead of the built-in one" : "Needs GEMINI_API_KEY on the server"}
              onClick={() => ai && set({ aiClue: !s.aiClue })}
            />
          )}
        </div>
      </div>

      {online && (
        <>
          <div className="setup-section">
            <div className="opt-row">
              <span className="opt-label">Discussion</span>
              <Seg value={s.discussion} options={["chat", "live"] as const} fmt={(v) => (v === "chat" ? "Online chat" : "Out loud")} onPick={(v) => set({ discussion: v })} />
            </div>
            <div className="toggles">
              <Toggle on={s.chat} label="Chat open all game" hint="Otherwise chat only opens for discussions" onClick={() => set({ chat: !s.chat })} />
              <Toggle on={s.log} label="Word log" hint="Side panel with what everyone said each round" onClick={() => set({ log: !s.log })} />
              <Toggle on={s.emojis} label="Reactions" hint="Six emoji anyone can throw on screen" onClick={() => set({ emojis: !s.emojis })} />
            </div>
          </div>
          <div className="setup-section">
            <div className="opt-label">Timers</div>
            {(
              [
                ["revealSecs", "Role reveal"],
                ["clueSecs", "Time to answer"],
                ["showSecs", "Answer on screen"],
                ["discussSecs", "Discussion"],
                ["voteSecs", "Voting"],
              ] as const
            ).map(([k, label]) => (
              <div className="opt-row" key={k}>
                <span className="opt-label">{label}</span>
                <Seg value={s[k]} options={IMP_TIMES[k]} fmt={secs} onPick={(v) => set({ [k]: v })} />
              </div>
            ))}
          </div>
        </>
      )}
    </fieldset>
  );
}
