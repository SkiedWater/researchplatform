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
}

export type Phase = "lobby" | "generating" | "drafting" | "judging" | "results";
export type Mode = "snake" | "budget";

export interface Settings {
  topic: "football" | "custom";
  customTopic: string;
  mode: Mode;
  formation: string;
  customSlots: number;
  filters: FootballFilters;
  budget: number;
  pickTimer: number;
  marketSize: number;
}

export interface Pick {
  itemId: string;
  round: number;
  auto?: boolean;
}

export interface DraftState {
  slots: Slot[];
  order: string[];
  pickNo: number;
  totalPicks: number;
  deadline: number | null;
  teams: Record<string, (Pick | null)[]>;
  budgets: Record<string, number>;
  round: number;
  market: { category: string; itemIds: string[] } | null;
  locked: Record<string, string | null>;
  feed: { by: string; itemId: string; slot: number; round: number; auto?: boolean; at: number }[];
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
  poolMeta: { title: string; blurb: string; slotLabels: string[] } | null;
  draft: DraftState | null;
  results: JudgeResult | null;
  error: string | null;
  chat: ChatMsg[];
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
