import type { FictionSettings, FightCard } from "./fiction";
import type { FootballFilters } from "./football";

export interface Item {
  id: string;
  name: string;
  emoji?: string;
  sub: string;
  detail?: string;
  tags: string[];
  positions?: string[];
  /** For custom topics: which slot this item naturally fills. */
  slotHint?: string;
  rating: number;
  price: number;
}

export interface Slot {
  role: string;
  label: string;
  x: number;
  y: number;
}

export interface Member {
  id: string;
  name: string;
  avatar: string;
  color: string;
  joinedAt: number;
  lastSeen: number;
  /** Football: this player's own formation (defaults to 4-3-3). */
  formation?: string;
}

export type Phase = "lobby" | "generating" | "drafting" | "judging" | "results";
/** "teams" is Fiction Fight only: an auction for a squad judged on overall ratings. */
export type Mode = "snake" | "auction" | "teams";

export interface Settings {
  topic: "football" | "custom" | "fiction";
  customTopic: string;
  mode: Mode;
  customSlots: number;
  /** "Hot right now" preset id ("" when the topic was typed in or it's football). */
  preset: string;
  /** Room size cap, 2–8. */
  maxPlayers: number;
  filters: FootballFilters;
  /** Only set when topic is "fiction". */
  fiction?: FictionSettings;
  budget: number;
  /** Snake: seconds per pick (0 = off). */
  pickTimer: number;
  /** Auction: seconds on the clock for each lot; bids top it back up. */
  bidTimer: number;
}

export interface Pick {
  itemId: string;
  round: number;
  auto?: boolean;
}

export interface Lot {
  no: number;
  itemId: string;
  /** Whose turn it is: they open the bidding (any amount, $0 up) or use a skip. */
  opener: string;
  opened: boolean;
  /** Current high bid. */
  bid: number;
  leader: string | null;
  /** Players who still need this position (the only ones who can bid). */
  eligible: string[];
  passed: string[];
  endsAt: number;
  bids: { by: string; amount: number; at: number }[];
}

export interface AuctionState {
  /** Index into the section list (football: GK → DEF → MID → ATT; custom: one per slot label). */
  section: number;
  sections: { key: string; label: string }[];
  lot: Lot | null;
  lotNo: number;
  /** Everything already put up for auction (sold or skipped). */
  seen: string[];
  /** Rotating turn pointer into draft.order. */
  turn: number;
  /** Skips (rerolls) each player has left. */
  skips: Record<string, number>;
  last: { itemId: string; by: string | null; price: number; at: number; skipped?: boolean } | null;
}

/** The same six verdicts in every draft. */
export const PICK_TAGS = ["Opener", "Steal", "Value", "Solid", "Reach", "Autopick"] as const;
export type PickTag = (typeof PICK_TAGS)[number];

export interface FeedEntry {
  by: string;
  itemId: string;
  slot: number;
  round: number;
  auto?: boolean;
  price?: number;
  at: number;
  /** Commentary: the tag is decided by rules at pick time, the line is a template until the AI rewrites it. */
  tag?: PickTag;
  note?: string;
  ai?: "pending" | "done" | "failed";
}

export interface DraftState {
  /** Each player's own slots (formations can differ). */
  slots: Record<string, Slot[]>;
  order: string[];
  pickNo: number;
  totalPicks: number;
  deadline: number | null;
  teams: Record<string, (Pick | null)[]>;
  budgets: Record<string, number>;
  auction: AuctionState | null;
  /** Fiction snake: the character on the table for whoever is on the clock. */
  roll?: { itemId: string; seen: string[]; rerolls: Record<string, number> };
  feed: FeedEntry[];
}

export interface TeamVerdict {
  playerId: string;
  teamName: string;
  overall: number;
  subscores: { label: string; score: number }[];
  strengths: string[];
  weaknesses: string[];
  mvpItemId: string;
  summary: string;
  roast: string;
}

export interface PanelReport {
  judge: string;
  lens: string;
  scores: { playerId: string; score: number; note: string }[];
}

export interface JudgeResult {
  source: "ai" | "offline";
  headline: string;
  verdicts: TeamVerdict[];
  ranking: string[];
  panel: PanelReport[];
  crossCheck: string;
  finishedAt: number;
  note?: string;
  /** Fiction Fight: the category-by-category scorecard. */
  fight?: FightCard;
}

export interface ChatMsg {
  id: string;
  by: string;
  text: string;
  at: number;
  system?: boolean;
}

export interface Room {
  code: string;
  hostId: string;
  createdAt: number;
  updatedAt: number;
  version: number;
  members: Member[];
  phase: Phase;
  settings: Settings;
  pool: Item[];
  /** key = poolKey(topic, slots) the pool was generated for. */
  poolMeta: { title: string; blurb: string; slotLabels: string[]; key: string } | null;
  draft: DraftState | null;
  results: JudgeResult | null;
  error: string | null;
  chat: ChatMsg[];
  /** When the current generate/judge job started (watchdog for jobs the host platform killed). */
  jobAt?: number | null;
}

export interface Profile {
  id: string;
  username: string;
  avatar: string;
  color: string;
  wins: number;
  games: number;
  createdAt: number;
}
