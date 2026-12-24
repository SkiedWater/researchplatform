import "server-only";
import { z } from "zod";
import { FOOTBALLER_BY_ID } from "./football";
import { NATIONS } from "./data/clubs";
import { allCategories, fightResult, MAX_SCORE, statRows, VERSE_BY_ID } from "./fiction";
import { getItem, slotFit } from "./items";
import type { Item, JudgeResult, PanelReport, Room, TeamVerdict } from "./types";

// Google AI Studio (Gemini API). Free tier friendly: one call per pool, one call per judging.
// Pinned to Gemini 3.5 Flash-Lite: free tier, fast, and "minimal" thinking by default.
// (The "-latest" aliases can silently move to a slower model that thinks before answering.)
const MODEL = () => process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
/** Tried in order when the main model is overloaded or out of quota. Override with GEMINI_FALLBACK_MODELS (comma list). */
const FALLBACKS = () =>
  (process.env.GEMINI_FALLBACK_MODELS || "gemini-3.6-flash,gemini-flash-lite-latest")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
const KEY = () => process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "";

export const aiAvailable = () => !!KEY();

/** Gemini 3.0–3.7 Flash / Flash-Lite accept thinkingLevel "minimal" (3.8+ and aliases may not). */
const supportsMinimalThinking = (model: string) => /^gemini-3(\.[0-7])?-flash/.test(model);

/** Per-request cap, and the total time ask() may spend across retries and fallbacks. */
const REQUEST_TIMEOUT_MS = 80_000;
const TOTAL_BUDGET_MS = 160_000;

/** Converts a zod schema into the OpenAPI-subset schema Gemini's structured output takes. */
function toGemini(s: z.ZodType): Record<string, unknown> {
  if (s instanceof z.ZodObject) {
    const shape = s.shape as Record<string, z.ZodType>;
    return {
      type: "OBJECT",
      properties: Object.fromEntries(Object.entries(shape).map(([k, v]) => [k, toGemini(v)])),
      required: Object.keys(shape),
      propertyOrdering: Object.keys(shape),
    };
  }
  if (s instanceof z.ZodArray) return { type: "ARRAY", items: toGemini(s.element as z.ZodType) };
  if (s instanceof z.ZodNumber) return { type: "NUMBER" };
  if (s instanceof z.ZodBoolean) return { type: "BOOLEAN" };
  return { type: "STRING" };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One structured-output request, with timeouts, overload retry and model fallback. */
async function ask<T extends z.ZodType>(opts: { system: string; prompt: string; schema: T; maxTokens: number }): Promise<z.infer<T>> {
  const makeBody = (thinking: boolean) =>
    JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: [{ role: "user", parts: [{ text: opts.prompt }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: toGemini(opts.schema),
        maxOutputTokens: opts.maxTokens,
        ...(thinking ? { thinkingConfig: { thinkingLevel: "minimal" } } : {}),
      },
    });
  // Free-tier models get "high demand" 503s and per-model quotas, so: retry the main model once,
  // then fall through to other models (each has its own quota). Extra requests only happen on failure.
  const models = [...new Set([MODEL(), ...FALLBACKS()])];
  const deadline = Date.now() + TOTAL_BUDGET_MS;
  const seen = new Set<number>(); // 0 = timeout / network error
  let res: Response | null = null;
  let badKey = false;
  outer: for (const model of models) {
    let thinking = supportsMinimalThinking(model);
    const tries = model === models[0] ? 2 : 1;
    for (let attempt = 0; attempt < tries; attempt++) {
      const left = deadline - Date.now();
      if (left < 5000) break outer;
      try {
        res = await fetch(`${process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com"}/v1beta/models/${model}:generateContent`, {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": KEY() },
          body: makeBody(thinking),
          signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, left)),
        });
      } catch {
        res = null;
        seen.add(0);
        break; // timed out: a slow model won't get faster, try the next one
      }
      if (res.ok) break outer;
      seen.add(res.status);
      if (res.status === 400 && thinking) {
        // This model may not take thinkingLevel: retry it once without.
        thinking = false;
        attempt--;
        continue;
      }
      if (res.status === 401 || res.status === 403 || res.status === 400) {
        const t = await res.text().catch(() => "");
        if (/api.?key/i.test(t)) {
          badKey = true;
          break outer;
        }
        break; // this model rejected the request: try the next one
      }
      if (res.status === 429 || res.status === 404) break; // quota or unknown model: next model
      if (attempt + 1 < tries) await sleep(1500);
    }
  }
  if (!res?.ok) {
    console.error("gemini failed", [...seen]);
    if (badKey) throw new Error("the Gemini API key isn't valid — check GEMINI_API_KEY");
    if (seen.has(0) || seen.has(500) || seen.has(503))
      throw new Error("Google's AI is slow or overloaded right now — give it a few seconds and hit Generate again");
    if (seen.has(429)) throw new Error("the free AI quota is used up for now — try again in a minute");
    throw new Error(`the AI request failed (${[...seen].join(", ")}) — try again`);
  }
  const json = (await res!.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
    promptFeedback?: { blockReason?: string };
  };
  if (json.promptFeedback?.blockReason) throw new Error("the AI declined this topic");
  const c = json.candidates?.[0];
  const text = c?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new Error(`AI returned nothing (${c?.finishReason ?? "no candidate"})`);
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`AI output was cut off (${c?.finishReason ?? "bad JSON"})`);
  }
  const ok = opts.schema.safeParse(parsed);
  if (!ok.success) throw new Error("AI output didn't match the expected shape");
  return ok.data as z.infer<T>;
}

// ------------------------------------------------------------------ pool generation
const PoolSchema = z.object({
  title: z.string(),
  blurb: z.string(),
  slotLabels: z.array(z.string()),
  items: z.array(
    z.object({
      name: z.string(),
      emoji: z.string(),
      description: z.string(),
      slot: z.string(),
      tags: z.array(z.string()),
      rating: z.number(),
    }),
  ),
});

export async function generatePool(topic: string, slotCount: number, players: number) {
  // Smallish pools keep each call well inside free-tier token limits.
  const count = Math.min(64, Math.max(40, Math.ceil(players * slotCount * 3)));
  const out = await ask({
    maxTokens: 10000,
    schema: PoolSchema,
    system:
      "You design draft-game pools for a party game where friends take turns drafting the best collection on a theme. " +
      "Pools must be varied, real (no made-up entries unless the theme is fictional), and fun to argue about.",
    prompt: `Theme: "${topic}"

Build a draft pool for ${players} players who each draft ${slotCount} picks.

1. slotLabels: exactly ${slotCount} short role names that a complete collection on this theme needs (e.g. for "fast food meal": Burger, Side, Drink, Dessert...; for "video game party": Shooter, RPG, Platformer...). Distinct, 1–3 words each.
2. items: exactly ${count} real, well-known entries. Spread them across all slots (at least ${Math.ceil(count / slotCount) - 2} per slot). "slot" must exactly match one slotLabel.
   - rating: 50–99, your honest quality/greatness rating. Use the full range: a few elite 93+, many in the 75–90 band, a real tail of decent-but-flawed picks under 72.
   - tags: 1–3 short sub-category tags shared by several items (era, region, brand, genre, style…) so random categories can be rolled from them.
   - emoji: one emoji that fits. description: one punchy line (max 10 words).
3. title: a catchy name for this draft. blurb: one sentence hyping it up.`,
  });

  const labels = out.slotLabels.slice(0, slotCount).map((s) => s.trim().slice(0, 24));
  while (labels.length < slotCount) labels.push(`Pick ${labels.length + 1}`);
  const seen = new Set<string>();
  const items: Item[] = [];
  for (const it of out.items) {
    const key = it.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const rating = Math.round(Math.min(99, Math.max(40, it.rating)));
    const slot = labels.find((l) => l.toLowerCase() === it.slot.trim().toLowerCase()) ?? labels[items.length % labels.length];
    items.push({
      id: `c${items.length}`,
      name: it.name.trim().slice(0, 60),
      emoji: it.emoji.slice(0, 8),
      sub: it.description.slice(0, 120),
      tags: it.tags.map((t) => t.trim().slice(0, 30)).filter(Boolean).slice(0, 3),
      slotHint: slot,
      rating,
      price: priceForRating(rating),
    });
  }
  return { title: out.title.slice(0, 60), blurb: out.blurb.slice(0, 200), slotLabels: labels, items };
}

function priceForRating(r: number) {
  if (r >= 95) return 14;
  if (r >= 92) return 11;
  if (r >= 89) return 8;
  if (r >= 85) return 6;
  if (r >= 80) return 4;
  if (r >= 72) return 2;
  return 1;
}

// ------------------------------------------------------------------ judging
function describeTeams(room: Room) {
  const d = room.draft!;
  const football = room.settings.topic === "football";
  return d.order
    .map((pid) => {
      const m = room.members.find((x) => x.id === pid);
      const lines = d.slots[pid].map((slot, i) => {
        const p = d.teams[pid][i];
        const it = p ? getItem(room, p.itemId) : null;
        if (!it) return `  - ${slot.label}: (empty)`;
        const fit = slotFit(it, slot, room.settings.topic);
        let extra = "";
        if (football) {
          const f = FOOTBALLER_BY_ID.get(it.id);
          if (f)
            extra = ` | natural ${f.positions.join("/")} | ${NATIONS[f.nation]?.name ?? f.nation} | ${f.career
              .map((c) => `${c.club} ${c.from}-${c.to}`)
              .join(", ")}${f.legend ? " | LEGEND" : ""}`;
        } else extra = ` | ${it.sub} | tags: ${it.tags.join(", ")} | natural slot: ${it.slotHint}`;
        const pos = fit < 0.85 ? " [OUT OF POSITION]" : "";
        return `  - ${slot.label}: ${it.name} (id ${it.id}, rating ${it.rating}, cost $${it.price})${pos}${extra}`;
      });
      const spent =
        room.settings.mode === "auction" ? ` — spent $${room.settings.budget - d.budgets[pid]} of $${room.settings.budget} at auction` : "";
      const shape = football ? `, formation ${m?.formation ?? "4-3-3"}` : "";
      return `TEAM of ${m?.name ?? "?"} (playerId: ${pid}${shape})${spent}\n${lines.join("\n")}`;
    })
    .join("\n\n");
}

function context(room: Room) {
  const s = room.settings;
  if (s.topic === "football") {
    const f = s.filters;
    const scope = [
      f.legendsOnly && "legends only",
      f.leagues.length && `leagues: ${f.leagues.join(", ")}`,
      f.clubs.length && `clubs: ${f.clubs.join(", ")}`,
      f.nations.length && `nations: ${f.nations.join(", ")}`,
    ]
      .filter(Boolean)
      .join("; ");
    const lens =
      f.scope === "current"
        ? "CURRENT mode: judge every player ONLY on their 2020–2026 level (e.g. Messi = PSG/Inter Miami Messi, Ronaldo = Juventus/Al Nassr Ronaldo), never their earlier prime. The listed ratings are already their 2020s level."
        : f.scope === "era"
          ? `ERA mode (${f.eras.join(", ")}): judge every player as they were during those decades, not their whole career.`
          : "ALL-TIME mode: judge every player at their absolute prime.";
    return `Football draft, each manager chose their own formation, ${s.mode === "auction" ? `turn-based live auction ($${s.budget} each; players were auctioned position by position)` : "snake draft"}. Pool: ${scope || "anyone"}. ${lens} Do not reward or punish money spent — judge the XI.`;
  }
  return `Custom draft on the theme "${s.customTopic}" (${room.poolMeta?.title ?? ""}), slots: ${room.poolMeta?.slotLabels.join(", ")}. ${s.mode === "auction" ? `Live auction, $${s.budget} each.` : "Snake draft."}`;
}

const LENSES = {
  football: [
    { judge: "The Tactician", lens: "Formation fit and balance: does every player suit their slot, is there defensive solidity AND attacking threat, would this XI actually function on a pitch? Out-of-position picks hurt." },
    { judge: "The Scout", lens: "Raw individual quality at peak: ratings, honours, big-game record, Ballon d'Or level talent; punish weak links, reward depth of world-class players." },
    { judge: "The Pundit", lens: "Chemistry and intangibles: shared clubs/eras/nations, leadership, mentality, partnerships that existed in real life, and pure entertainment value." },
  ],
  custom: [
    { judge: "The Critic", lens: "Objective quality of each pick within the theme — the best-in-class choices win, weak links are punished." },
    { judge: "The Curator", lens: "Coherence and synergy: does the collection work together as a whole, does each pick suit its slot, is it balanced?" },
    { judge: "The Crowd", lens: "Popularity, hype and fun: which collection would most people actually want, cultural impact, iconic status." },
  ],
};

const JudgeSchema = z.object({
  panel: z.array(
    z.object({
      judge: z.string(),
      scores: z.array(z.object({ playerId: z.string(), score: z.number(), note: z.string() })),
    }),
  ),
  headline: z.string(),
  crossCheck: z.string(),
  verdicts: z.array(
    z.object({
      playerId: z.string(),
      teamName: z.string(),
      overall: z.number(),
      subscores: z.array(z.object({ label: z.string(), score: z.number() })),
      strengths: z.array(z.string()),
      weaknesses: z.array(z.string()),
      mvpItemId: z.string(),
      summary: z.string(),
      roast: z.string(),
    }),
  ),
  ranking: z.array(z.string()),
});

export async function aiJudge(room: Room): Promise<JudgeResult> {
  const teams = describeTeams(room);
  const ctx = context(room);
  const lenses = LENSES[room.settings.topic === "football" ? "football" : "custom"];

  // Single call: the model plays all three panel judges, then the head judge cross-checks them.
  const head = await ask({
    maxTokens: 8000,
    schema: JudgeSchema,
    system:
      "You run the judging of a draft game between friends. First act as three independent panel judges, each scoring ONLY through their own lens. " +
      "Then act as the Head Judge: cross-check the panel, re-examine the actual picks where they disagree, and deliver the final verdict. " +
      "Be decisive, specific (name the picks) and entertaining — friends will screenshot this. Never let a team win just for being listed first.",
    prompt: `${ctx}

${teams}

PANEL JUDGES
${lenses.map((l) => `- ${l.judge}: ${l.lens}`).join("\n")}

Deliver:
- panel: one entry per judge above (exact judge name), with a score for every team (exact playerId), 0–100 with one decimal, teams clearly separated; note: max 2 sentences.
- verdicts: one per team (exact playerId). overall 0–100 with one decimal (informed by, not just an average of, the panel). subscores: 4 labelled scores (football: Attack, Midfield, Defence, Chemistry; custom: Quality, Synergy, Iconic, Balance). strengths/weaknesses: 2–3 short bullets each. mvpItemId: the id of the team's best pick. teamName: a funny nickname. summary: 2–3 sentences. roast: one savage-but-friendly line.
- ranking: playerIds best to worst (must agree with overall).
- crossCheck: 2–4 sentences on where the panel disagreed and how you settled it.
- headline: one dramatic line announcing the winner.`,
  });

  const ids = new Set(room.draft!.order);
  const panel: PanelReport[] = lenses.map((l, i) => {
    const p = head.panel.find((x) => x.judge.toLowerCase() === l.judge.toLowerCase()) ?? head.panel[i];
    return { judge: l.judge, lens: l.lens, scores: (p?.scores ?? []).filter((s) => ids.has(s.playerId)) };
  });
  const verdicts = head.verdicts
    .filter((v) => ids.has(v.playerId))
    .map((v) => ({ ...v, overall: Math.round(Math.min(100, Math.max(0, v.overall)) * 10) / 10 }));
  for (const pid of ids) if (!verdicts.some((v) => v.playerId === pid)) verdicts.push(offlineVerdict(room, pid));
  verdicts.sort((a, b) => b.overall - a.overall);
  return {
    source: "ai",
    headline: head.headline,
    verdicts,
    ranking: verdicts.map((v) => v.playerId),
    panel,
    crossCheck: head.crossCheck,
    finishedAt: Date.now(),
  };
}

// ------------------------------------------------------------------ offline fallback
function offlineVerdict(room: Room, pid: string): TeamVerdict {
  const d = room.draft!;
  const m = room.members.find((x) => x.id === pid);
  const picks = d.slots[pid].map((slot, i) => {
    const p = d.teams[pid][i];
    const it = p ? getItem(room, p.itemId) : null;
    return { slot, it, fit: it ? slotFit(it, slot, room.settings.topic) : 0 };
  });
  const valid = picks.filter((p) => p.it);
  const eff = valid.map((p) => p.it!.rating * p.fit);
  const avg = eff.length ? eff.reduce((a, b) => a + b, 0) / eff.length : 0;
  const best = [...valid].sort((a, b) => b.it!.rating - a.it!.rating)[0];
  const weakest = valid
    .filter((p) => p !== best)
    .sort((a, b) => a.it!.rating * a.fit - b.it!.rating * b.fit)[0];
  // Chemistry: real teammates (same club, overlapping years) or compatriots for football;
  // shared tags for custom topics.
  let links = 0;
  for (let i = 0; i < valid.length; i++)
    for (let j = i + 1; j < valid.length; j++) {
      const a = valid[i].it!, b = valid[j].it!;
      if (room.settings.topic === "football") {
        const fa = FOOTBALLER_BY_ID.get(a.id), fb = FOOTBALLER_BY_ID.get(b.id);
        if (!fa || !fb) continue;
        const teammates = fa.career.some((x) => fb.career.some((y) => x.club === y.club && x.from <= y.to && y.from <= x.to));
        if (teammates) links += 1;
        else if (fa.nation === fb.nation) links += 0.4;
      } else if (a.tags.some((t) => b.tags.includes(t))) links++;
    }
  links = Math.round(links);
  const chem = Math.min(100, 45 + links * 5);
  const oop = valid.filter((p) => p.fit < 0.85).length;
  const overall = Math.round((avg * 0.85 + chem * 0.15 - oop * 1.5) * 10) / 10;
  const group = (roles: string[]) => {
    const g = valid.filter((p) => roles.includes(p.slot.role));
    return g.length ? Math.round(g.reduce((a, p) => a + p.it!.rating * p.fit, 0) / g.length) : Math.round(avg);
  };
  const football = room.settings.topic === "football";
  return {
    playerId: pid,
    teamName: `${m?.name ?? "?"} FC`,
    overall,
    subscores: football
      ? [
          { label: "Attack", score: group(["ST", "CF", "LW", "RW", "CAM"]) },
          { label: "Midfield", score: group(["CM", "CDM", "CAM", "LM", "RM"]) },
          { label: "Defence", score: group(["CB", "LB", "RB", "LWB", "RWB", "GK"]) },
          { label: "Chemistry", score: chem },
        ]
      : [
          { label: "Quality", score: Math.round(avg) },
          { label: "Synergy", score: chem },
          { label: "Iconic", score: best ? best.it!.rating : 0 },
          { label: "Balance", score: Math.round(100 - oop * 10) },
        ],
    strengths: best ? [`${best.it!.name} (${best.it!.rating}) carries the team`] : [],
    weaknesses: [
      ...(weakest ? [`${weakest.it!.name} is the weak link`] : []),
      ...(oop ? [`${oop} pick${oop > 1 ? "s" : ""} out of position`] : []),
    ],
    mvpItemId: best?.it?.id ?? "",
    summary: `Average effective rating ${avg.toFixed(1)} with ${links} ${room.settings.topic === "football" ? "real-life teammate links" : "shared-category links"}.`,
    roast: weakest ? `Picking ${weakest.it!.name} was a choice.` : "No notes.",
  };
}

// ------------------------------------------------------------------ Fiction Fight
const FightSchema = z.object({
  categories: z.array(
    z.object({
      category: z.string(),
      scores: z.array(z.object({ team: z.string(), score: z.number() })),
      note: z.string(),
    }),
  ),
  headline: z.string(),
  summary: z.string(),
});

/** The AI scores the same card the stats would; the host's scoring rule then picks the winner either way. */
export async function aiFight(room: Room): Promise<JudgeResult> {
  const d = room.draft!;
  const s = room.settings.fiction!;
  const teams = room.settings.mode === "teams";
  const rows = statRows(room);
  // Letters instead of ids keep the answer short.
  const letter = (pid: string) => String.fromCharCode(65 + d.order.indexOf(pid));
  const nameOf = (id?: string) => (id ? getItem(room, id) : null);
  const who = (id?: string) => {
    const it = nameOf(id);
    return it ? `${it.name} (${it.sub})` : "nobody";
  };
  const lines = teams
    ? d.order.map((pid) => `Team ${letter(pid)}: ${d.teams[pid].map((p) => who(p?.itemId)).join("; ")}`)
    : rows.map((r) => `${r.label}: ${d.order.map((pid) => `${letter(pid)} = ${who(r.cells[pid].itemId)}`).join(" | ")}`);
  const football = s.verses[0] === "bluelock";
  const meaning = new Map(allCategories(s.verses).map((c) => [c.key, c.hint]));
  const out = await ask({
    maxTokens: 6000,
    schema: FightSchema,
    system:
      "You judge a draft game where friends assign fictional characters to categories. Score from what the characters actually show in their stories, at their strongest canon form. " +
      "Be decisive and specific. Never favour a team for being listed first. No exclamation marks, no emojis.",
    prompt: `${football ? "Blue Lock football draft: categories are football skills." : `Verses: ${s.verses.map((v) => VERSE_BY_ID.get(v)!.name).join(", ")}. ${s.mix === "own" ? "Score every character against their own verse only: the strongest in a small verse can match the strongest in a big one." : "Compare characters across verses on their real feats. The top of a street-level verse scores far below the bottom of a cosmic one in strength, speed, durability and hax."}`}
Teams: ${d.order.map((pid) => `${letter(pid)} = ${room.members.find((m) => m.id === pid)?.name ?? "?"}`).join(", ")}

${lines.join("\n")}

Categories, in order: ${rows.map((r) => r.label).join(", ")}
${rows.flatMap((r) => (meaning.get(r.key) ? [`${r.label} means: ${meaning.get(r.key)}`] : [])).join("\n")}
A character who doesn't have what a category asks for (no bankai, no Devil Fruit, not a demon) scores near 0 in it.
Deliver:
- categories: one entry per category above, exact name, same order. scores: whole numbers from 0 to 9999 for every team letter, where 9999 is the most anyone could have and an ordinary fighter sits near 1000, judging ${teams ? "the whole team in that category" : "only the character placed there, only in that category"}. Avoid ties. note: one short sentence on why the best one wins it.
- headline: one line on how the fight went. Do not name an overall winner.
- summary: 2 sentences on the deciding match-ups. Do not name an overall winner.`,
  });
  const scored = rows.map((r, i) => {
    const got = out.categories.find((c) => c.category.trim().toLowerCase() === r.label.toLowerCase()) ?? out.categories[i];
    return {
      ...r,
      note: got?.note.slice(0, 200),
      cells: Object.fromEntries(
        d.order.map((pid) => {
          const cell = r.cells[pid];
          const v = got?.scores.find((x) => x.team.trim().toUpperCase().endsWith(letter(pid)))?.score;
          // An empty slot stays at zero, and a score the AI left out falls back to the stat.
          const value = v === undefined || (!teams && !cell.itemId) ? cell.value : Math.round(Math.min(MAX_SCORE, Math.max(0, v)));
          return [pid, { ...cell, value }];
        }),
      ),
    };
  });
  return fightResult(room, { by: "ai", rows: scored, headline: out.headline.slice(0, 140), summary: out.summary.slice(0, 500) });
}

export function offlineJudge(room: Room, note?: string): JudgeResult {
  if (room.settings.topic === "fiction") return fightResult(room, { by: "stats", rows: statRows(room), note });
  const verdicts = room.draft!.order.map((pid) => offlineVerdict(room, pid)).sort((a, b) => b.overall - a.overall);
  const winner = room.members.find((m) => m.id === verdicts[0]?.playerId);
  return {
    source: "offline",
    headline: `${winner?.name ?? "Someone"} takes it on the numbers!`,
    verdicts,
    ranking: verdicts.map((v) => v.playerId),
    panel: [],
    crossCheck: "Scored by the built-in calculator: average rating adjusted for position fit, plus chemistry links.",
    finishedAt: Date.now(),
    note,
  };
}

// ------------------------------------------------------------------ imposter clue
/** A one-to-three word nudge toward the secret word that doesn't give it away. One call per game. */
export async function imposterClue(word: string, category: string) {
  const out = await ask({
    maxTokens: 200,
    schema: z.object({ clue: z.string() }),
    system: "You write hints for the party game Imposter. The imposter gets your hint instead of the secret word.",
    prompt: `Secret word: "${word}" (category: ${category}).
Give one hint of 1 to 3 words that points loosely toward it, enough to bluff with, but must NOT contain the word, part of it, or an obvious synonym.`,
  });
  const clue = out.clue.trim().split(/\s+/).slice(0, 3).join(" ");
  if (!clue || clue.toLowerCase().includes(word.toLowerCase().split(" ")[0])) throw new Error("bad clue");
  return clue;
}

// ------------------------------------------------------------------ pick commentary
/** One broadcast-style line about a pick. The tag is already decided; the AI explains it. */
export async function pickComment(o: {
  topic: string;
  item: string;
  detail: string;
  tag: string;
  pickNo: number;
  player: string;
  slot: string;
  price?: number;
  earlier: string[];
}) {
  const out = await ask({
    maxTokens: 160,
    schema: z.object({ line: z.string() }),
    system:
      "You are the live commentator for a fantasy draft between friends. One or two short sentences, max 32 words, punchy and specific, like a sports desk. No exclamation marks, no emojis, no hashtags.",
    prompt: `Draft topic: ${o.topic}
Pick #${o.pickNo}: ${o.player} took "${o.item}" (${o.detail}) for the ${o.slot} slot${o.price !== undefined ? ` at auction for $${o.price}` : ""}.
Verdict tag (already decided, explain it, don't contradict it): ${o.tag}
Picks just before: ${o.earlier.join("; ") || "none"}
Write the commentary line.`,
  });
  return out.line.trim().replace(/!/g, ".").slice(0, 240);
}
