// Imposter: shared types and rules used by both the one-screen and the online game.

export type ImpRole = "crew" | "imposter" | "jester";

export interface ImpSettings {
  categories: string[];
  imposters: number;
  jester: boolean;
  /** Imposter is told the category. */
  imposterSeesCategory: boolean;
  /** Every imposter gets the clue word. */
  imposterHint: boolean;
  /** An imposter who has to speak first gets the clue (only matters when imposterHint is off). */
  firstHint: boolean;
  /** Generate the clue with AI instead of the word bank's default. */
  aiClue: boolean;
  discussion: "chat" | "live";
  /** Chat panel open for the whole game, not just chat discussions. */
  chat: boolean;
  emojis: boolean;
  /** Keep the side log of what everyone said each round. */
  log: boolean;
  maxPlayers: number;
  revealSecs: number;
  clueSecs: number;
  showSecs: number;
  discussSecs: number;
  voteSecs: number;
}

export const IMP_DEFAULTS: ImpSettings = {
  categories: [],
  imposters: 1,
  jester: false,
  imposterSeesCategory: true,
  imposterHint: false,
  firstHint: true,
  aiClue: false,
  discussion: "chat",
  chat: true,
  emojis: true,
  log: true,
  maxPlayers: 10,
  revealSecs: 10,
  clueSecs: 30,
  showSecs: 6,
  discussSecs: 90,
  voteSecs: 30,
};

/** Allowed values for each timer, so the host picks from sensible steps. */
export const IMP_TIMES = {
  revealSecs: [5, 10, 15],
  clueSecs: [15, 30, 45, 60, 90],
  showSecs: [3, 4, 6, 8, 10],
  discussSecs: [30, 60, 90, 120, 180, 300],
  voteSecs: [15, 30, 45, 60, 90],
} as const;

export const MAX_TIEBREAKS = 3;

/** How many imposters (+ jester) a table of n can hold while keeping crew in the majority. */
export function maxImposters(n: number, jester: boolean) {
  return Math.max(1, Math.min(3, Math.floor((n - 1) / 2) - (jester ? 1 : 0)));
}

export function shuffle<T>(a: T[]) {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Secretly deals roles: `imposters` imposters, optionally one jester, everyone else crew. */
export function dealRoles(ids: string[], imposters: number, jester: boolean): Record<string, ImpRole> {
  const order = shuffle(ids);
  const roles: Record<string, ImpRole> = {};
  order.forEach((id, i) => (roles[id] = i < imposters ? "imposter" : jester && i === imposters ? "jester" : "crew"));
  return roles;
}

/** What one player is told. Imposters never see the word. */
export function cardFor(
  role: ImpRole,
  secret: { word: string; category: string; clue: string },
  s: Pick<ImpSettings, "imposterSeesCategory" | "imposterHint" | "firstHint">,
  speaksFirst: boolean,
) {
  if (role !== "imposter") return { role, word: secret.word, category: secret.category, clue: null as string | null };
  return {
    role,
    word: null as string | null,
    category: s.imposterSeesCategory ? secret.category : null,
    clue: s.imposterHint || (s.firstHint && speaksFirst) ? secret.clue : null,
  };
}

/** Who has won, if anyone, after someone is voted out. */
export function winnerAfter(roles: Record<string, ImpRole>, alive: string[], outRole: ImpRole | null) {
  if (outRole === "jester") return "jester" as const;
  const imps = alive.filter((id) => roles[id] === "imposter").length;
  if (imps === 0) return "crew" as const;
  if (imps >= alive.length - imps) return "imposter" as const;
  return null;
}

export function sanitizeImpSettings(input: Partial<ImpSettings>, cur: ImpSettings, categoryNames: string[]): ImpSettings {
  const s = { ...cur, ...input };
  const pick = <K extends keyof typeof IMP_TIMES>(k: K) => {
    const v = Number(s[k]);
    return (IMP_TIMES[k] as readonly number[]).includes(v) ? v : IMP_DEFAULTS[k];
  };
  return {
    categories: Array.isArray(s.categories) ? s.categories.filter((c) => categoryNames.includes(c)) : [],
    imposters: Math.min(3, Math.max(1, Math.round(Number(s.imposters) || 1))),
    jester: !!s.jester,
    imposterSeesCategory: !!s.imposterSeesCategory,
    imposterHint: !!s.imposterHint,
    firstHint: !!s.firstHint,
    aiClue: !!s.aiClue,
    discussion: s.discussion === "live" ? "live" : "chat",
    chat: !!s.chat,
    emojis: !!s.emojis,
    log: !!s.log,
    maxPlayers: Math.min(16, Math.max(3, Math.round(Number(s.maxPlayers) || 10))),
    revealSecs: pick("revealSecs"),
    clueSecs: pick("clueSecs"),
    showSecs: pick("showSecs"),
    discussSecs: pick("discussSecs"),
    voteSecs: pick("voteSecs"),
  };
}
