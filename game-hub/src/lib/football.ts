import { CLUB_LEAGUE, NATIONS, leagueOf } from "./data/clubs";
import { ENGLAND } from "./data/players-england";
import { SPAIN } from "./data/players-spain";
import { ITALY } from "./data/players-italy";
import { GERMANY } from "./data/players-germany";
import { WORLD } from "./data/players-world";
import { MODERN } from "./data/players-modern";
import { NOW_RATINGS } from "./data/current-ratings";
import type { Item } from "./types";

export interface Footballer {
  id: string;
  name: string;
  positions: string[];
  rating: number;
  nation: string;
  career: { club: string; from: number; to: number }[];
  clubs: string[];
  leagues: string[];
  eras: string[];
  legend: boolean;
  /** 2020–2026 level for anyone who played in 2020+, otherwise null. */
  current: number | null;
}

const MAX_YEAR = 2026;

function slug(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function decade(y: number) {
  return `${Math.floor(y / 10) * 10}s`;
}

const NOW = new Map(
  NOW_RATINGS.split("\n")
    .map((l) => l.trim().split("|"))
    .filter((p) => p.length === 2)
    .map(([n, r]) => [slug(n), +r] as const),
);

function parse(): Footballer[] {
  const seen = new Set<string>();
  const out: Footballer[] = [];
  for (const block of [ENGLAND, SPAIN, ITALY, GERMANY, WORLD, MODERN]) {
    for (const raw of block.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      const [name, pos, rating, nation, careerStr, flag] = line.split("|");
      if (!name || !careerStr) continue;
      const id = slug(name);
      if (seen.has(id)) continue;
      const career = careerStr
        .split(";")
        .map((c) => {
          const m = c.trim().match(/^(.*)\s(\d{4})-(\d{4})$/);
          if (!m) return null;
          return { club: m[1].trim(), from: +m[2], to: +m[3] };
        })
        .filter((c): c is { club: string; from: number; to: number } => !!c);
      if (!career.length || career.some((c) => c.from > MAX_YEAR)) continue;
      seen.add(id);
      const eras = new Set<string>();
      for (const c of career) {
        // Count an era if the player spent at least ~2 seasons in it (or it's their only one)
        for (let d = Math.floor(c.from / 10) * 10; d <= c.to; d += 10) {
          const yrs = Math.min(c.to, d + 9) - Math.max(c.from, d) + 1;
          if (yrs >= 2 || c.to - c.from < 2) eras.add(decade(d));
        }
      }
      out.push({
        id,
        name,
        positions: pos.split(",").map((p) => p.trim()),
        rating: +rating,
        nation,
        career,
        clubs: [...new Set(career.map((c) => c.club))],
        leagues: [...new Set(career.map((c) => leagueOf(c.club)))],
        eras: [...eras].sort(),
        legend: flag?.trim() === "L" || +rating >= 93,
        current: career.some((c) => c.to >= 2020) ? Math.min(+rating, NOW.get(id) ?? +rating) : null,
      });
    }
  }
  return out;
}

export const FOOTBALLERS: Footballer[] = parse();
export const FOOTBALLER_BY_ID = new Map(FOOTBALLERS.map((f) => [f.id, f]));

export function priceFor(rating: number) {
  // The database is mostly stars (avg ~87), so prices are spread across that band.
  if (rating >= 95) return 12;
  if (rating >= 93) return 10;
  if (rating >= 91) return 8;
  if (rating >= 89) return 6;
  if (rating >= 87) return 5;
  if (rating >= 85) return 4;
  if (rating >= 83) return 3;
  if (rating >= 80) return 2;
  return 1;
}

/** Which rating a pool uses: peak (all-time / older eras) or the 2020s level. */
export type RatingMode = "peak" | "current";
export function ratingMode(flt: FootballFilters): RatingMode {
  if (flt.scope === "current") return "current";
  if (flt.scope === "era" && flt.eras.length && flt.eras.every((e) => e === "2020s")) return "current";
  return "peak";
}

export function footballerToItem(f: Footballer, mode: RatingMode = "peak"): Item {
  const rating = mode === "current" && f.current !== null ? f.current : f.rating;
  const nat = NATIONS[f.nation];
  const mainClubs = [...f.career]
    .sort((a, b) => b.to - b.from - (a.to - a.from))
    .slice(0, 2)
    .map((c) => c.club);
  return {
    id: f.id,
    name: f.name,
    emoji: nat?.flag ?? "⚽",
    sub: `${f.positions.join("/")} · ${mainClubs.join(", ")}`,
    detail: `${nat?.name ?? f.nation} · ${f.eras.join(", ")} · ${f.career
      .map((c) => `${c.club} (${c.from}–${c.to})`)
      .join(", ")}`,
    tags: [
      ...f.positions,
      f.nation,
      ...f.clubs,
      ...f.leagues,
      ...f.eras,
      ...(f.legend ? ["Legend"] : []),
    ],
    positions: f.positions,
    rating,
    price: priceFor(rating),
  };
}

/** Options shown in the setup screen, sorted by how many players they'd include. */
export function filterOptions() {
  const count = (fn: (f: Footballer) => string[]) => {
    const m = new Map<string, number>();
    for (const f of FOOTBALLERS) for (const k of fn(f)) m.set(k, (m.get(k) ?? 0) + 1);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  return {
    eras: count((f) => f.eras).sort((a, b) => a[0].localeCompare(b[0])),
    leagues: count((f) => f.leagues).filter(([k]) => k !== "Other"),
    clubs: count((f) => f.clubs).filter(([c, n]) => n >= 4 && CLUB_LEAGUE[c]),
    nations: count((f) => [f.nation])
      .filter(([, n]) => n >= 3)
      .map(([k, n]) => [k, n, NATIONS[k]?.name ?? k, NATIONS[k]?.flag ?? ""] as const),
    total: FOOTBALLERS.length,
  };
}

export type PoolScope = "alltime" | "era" | "current";

export interface FootballFilters {
  /** alltime = everyone at their prime; era = chosen decades only; current = 2020–2026 players at their 2020s level. */
  scope: PoolScope;
  eras: string[];
  leagues: string[];
  clubs: string[];
  nations: string[];
  legendsOnly: boolean;
}

/** Union within a filter type, intersection across types. */
export function matchFilters(f: Footballer, flt: FootballFilters) {
  if (flt.legendsOnly && !f.legend) return false;
  if (flt.scope === "current" && f.current === null) return false;
  if (flt.scope === "era" && flt.eras.length && !f.eras.some((e) => flt.eras.includes(e))) return false;
  if (flt.leagues.length && !f.leagues.some((l) => flt.leagues.includes(l))) return false;
  if (flt.clubs.length && !f.clubs.some((c) => flt.clubs.includes(c))) return false;
  if (flt.nations.length && !flt.nations.includes(f.nation)) return false;
  return true;
}

export function filteredFootballers(flt: FootballFilters) {
  return FOOTBALLERS.filter((f) => matchFilters(f, flt));
}

export interface Category {
  kind: "era" | "league" | "club" | "nation" | "legend" | "all";
  value: string;
  label: string;
}

/** Categories a budget round can roll. If the host picked filters, rounds roll from those. */
export function rollableCategories(flt: FootballFilters): Category[] {
  const picked: Category[] = [
    ...flt.eras.map((v) => ({ kind: "era" as const, value: v, label: `The ${v}` })),
    ...flt.leagues.map((v) => ({ kind: "league" as const, value: v, label: v })),
    ...flt.clubs.map((v) => ({ kind: "club" as const, value: v, label: v })),
    ...flt.nations.map((v) => ({
      kind: "nation" as const,
      value: v,
      label: `${NATIONS[v]?.flag ?? ""} ${NATIONS[v]?.name ?? v}`,
    })),
  ];
  if (flt.legendsOnly) picked.push({ kind: "legend", value: "Legend", label: "All-time Legends" });
  if (picked.length) return picked;
  const opts = filterOptions();
  return [
    ...opts.eras.filter(([, n]) => n >= 20).map(([v]) => ({ kind: "era" as const, value: v, label: `The ${v}` })),
    ...opts.leagues.filter(([, n]) => n >= 20).map(([v]) => ({ kind: "league" as const, value: v, label: v })),
    ...opts.clubs.filter(([, n]) => n >= 10).map(([v]) => ({ kind: "club" as const, value: v, label: v })),
    ...opts.nations
      .filter(([, n]) => n >= 15)
      .map(([v, , name, flag]) => ({ kind: "nation" as const, value: v, label: `${flag} ${name}` })),
    { kind: "legend", value: "Legend", label: "All-time Legends" },
  ];
}

export function inCategory(f: Footballer, c: Category) {
  switch (c.kind) {
    case "era":
      return f.eras.includes(c.value);
    case "league":
      return f.leagues.includes(c.value);
    case "club":
      return f.clubs.includes(c.value);
    case "nation":
      return f.nation === c.value;
    case "legend":
      return f.legend;
    default:
      return true;
  }
}
