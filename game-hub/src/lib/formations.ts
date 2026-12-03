import type { Slot } from "./types";

// y: 8 = striker line, 90 = goalkeeper. x: 0 left .. 100 right.
const s = (role: string, x: number, y: number, label = role): Slot => ({ role, label, x, y });

const BACK4 = [s("LB", 14, 70), s("CB", 38, 74), s("CB", 62, 74), s("RB", 86, 70)];
const BACK3 = [s("CB", 25, 74), s("CB", 50, 76), s("CB", 75, 74)];
const BACK5 = [s("LWB", 10, 64), s("CB", 30, 74), s("CB", 50, 76), s("CB", 70, 74), s("RWB", 90, 64)];
const GK = s("GK", 50, 91);

export const FORMATIONS: Record<string, Slot[]> = {
  "4-3-3": [
    GK, ...BACK4,
    s("CM", 28, 48), s("CDM", 50, 54), s("CM", 72, 48),
    s("LW", 18, 20), s("ST", 50, 12), s("RW", 82, 20),
  ],
  "4-4-2": [
    GK, ...BACK4,
    s("LM", 12, 44), s("CM", 37, 50), s("CM", 63, 50), s("RM", 88, 44),
    s("ST", 37, 14), s("ST", 63, 14),
  ],
  "4-2-3-1": [
    GK, ...BACK4,
    s("CDM", 36, 56), s("CDM", 64, 56),
    s("LW", 16, 32), s("CAM", 50, 34), s("RW", 84, 32),
    s("ST", 50, 11),
  ],
  "3-5-2": [
    GK, ...BACK3,
    s("LWB", 10, 46), s("CM", 32, 50), s("CDM", 50, 58), s("CM", 68, 50), s("RWB", 90, 46),
    s("ST", 37, 14), s("ST", 63, 14),
  ],
  "3-4-3": [
    GK, ...BACK3,
    s("LM", 12, 46), s("CM", 38, 52), s("CM", 62, 52), s("RM", 88, 46),
    s("LW", 20, 18), s("ST", 50, 12), s("RW", 80, 18),
  ],
  "5-3-2": [
    GK, ...BACK5,
    s("CM", 28, 46), s("CM", 50, 50), s("CM", 72, 46),
    s("ST", 37, 14), s("ST", 63, 14),
  ],
  "4-1-2-1-2": [
    GK, ...BACK4,
    s("CDM", 50, 58), s("CM", 28, 46), s("CM", 72, 46), s("CAM", 50, 32),
    s("ST", 37, 12), s("ST", 63, 12),
  ],
  "4-3-1-2": [
    GK, ...BACK4,
    s("CM", 26, 50), s("CDM", 50, 56), s("CM", 74, 50), s("CAM", 50, 32),
    s("ST", 37, 12), s("ST", 63, 12),
  ],
};

const FIT: Record<string, string[]> = {
  GK: ["GK"],
  CB: ["CB"],
  LB: ["LB", "LWB"],
  RB: ["RB", "RWB"],
  LWB: ["LWB", "LB", "LM"],
  RWB: ["RWB", "RB", "RM"],
  CDM: ["CDM", "CM", "CB"],
  CM: ["CM", "CDM", "CAM"],
  CAM: ["CAM", "CM", "CF"],
  LM: ["LM", "LW", "LWB", "CM"],
  RM: ["RM", "RW", "RWB", "CM"],
  LW: ["LW", "LM", "ST", "CF", "RW"],
  RW: ["RW", "RM", "ST", "CF", "LW"],
  ST: ["ST", "CF"],
  CF: ["CF", "ST", "CAM"],
};

/** 1 = natural position, ~0.9 = comfortable, 0.6 = out of position. */
export function positionFit(positions: string[] | undefined, role: string): number {
  if (!positions?.length) return 1;
  if (positions[0] === role) return 1;
  if (positions.includes(role)) return 0.96;
  const ok = FIT[role] ?? [role];
  if (positions.some((p) => ok.includes(p))) return 0.88;
  return 0.6;
}

export function fitsRole(positions: string[] | undefined, role: string) {
  return positionFit(positions, role) >= 0.88;
}

// ---------------------------------------------------------------- auction positions
// Simplified so the auction stays playable: wing-backs = full-backs, wide mids =
// wingers (and live in the attacker section), CF = ST.
const SIMPLE: Record<string, string> = { LWB: "LB", RWB: "RB", LM: "LW", RM: "RW", CF: "ST" };
export const simplePos = (p: string) => SIMPLE[p] ?? p;

export const SECTIONS = [
  { key: "GK", label: "Goalkeepers", roles: ["GK"] },
  { key: "DEF", label: "Defenders", roles: ["CB", "LB", "RB"] },
  { key: "MID", label: "Midfielders", roles: ["CDM", "CM", "CAM"] },
  { key: "ATT", label: "Attackers", roles: ["ST", "LW", "RW"] },
] as const;

/** Which auction section a formation slot (or a player position) belongs to. */
export function sectionOf(role: string) {
  const r = simplePos(role);
  return SECTIONS.find((s) => (s.roles as readonly string[]).includes(r))?.key ?? "ATT";
}

/** Strict auction fit: the player lists this slot's (simplified) position. */
export function canPlay(positions: string[] | undefined, role: string) {
  if (!positions?.length) return true;
  const r = simplePos(role);
  return positions.some((p) => simplePos(p) === r);
}

/** Simple vertical layout for custom (non-football) topics. */
export function customSlots(labels: string[]): Slot[] {
  const n = labels.length;
  const cols = n <= 4 ? n : Math.ceil(n / 2);
  return labels.map((label, i) => {
    const row = Math.floor(i / cols);
    const rowCount = row === 0 ? Math.min(cols, n) : n - cols;
    const col = i - row * cols;
    return {
      role: label,
      label,
      x: ((col + 0.5) / rowCount) * 100,
      y: n <= 4 ? 50 : row === 0 ? 30 : 70,
    };
  });
}
