/** "Hot right now" draft categories. Each one is a prompt for the AI — pools are generated fresh every time. */
export interface Preset {
  id: string;
  emoji: string;
  title: string;
  blurb: string;
  /** The topic the AI builds the pool from. */
  prompt: string;
  /** Default picks per player. */
  slots: number;
}

export const PRESETS: Preset[] = [
  {
    id: "fastfood",
    emoji: "🍔",
    title: "Fast Food Feast",
    blurb: "Build the ultimate meal from real chains.",
    prompt: "Fast food menu items from real chains (McDonald's, Taco Bell, Chick-fil-A, Popeyes, KFC, Wendy's, Five Guys…)",
    slots: 6,
  },
  {
    id: "nba",
    emoji: "🏀",
    title: "NBA Starting Five",
    blurb: "PG to C plus a sixth man — any era.",
    prompt: "NBA players of all eras, slotted by position: point guard, shooting guard, small forward, power forward, center, sixth man",
    slots: 6,
  },
  {
    id: "rappers",
    emoji: "🎤",
    title: "Rap Label",
    blurb: "Sign the hardest roster in hip-hop.",
    prompt: "Rappers from every era and region (East Coast, West Coast, South, UK, modern) for a record label roster",
    slots: 6,
  },
  {
    id: "games",
    emoji: "🎮",
    title: "Game Shelf",
    blurb: "One game per genre. Choose wisely.",
    prompt: "Video games across genres (shooter, RPG, sports, platformer, open world, fighting, horror, battle royale)",
    slots: 6,
  },
  {
    id: "movies",
    emoji: "🎬",
    title: "Movie Marathon",
    blurb: "The perfect all-nighter lineup.",
    prompt: "Movies across genres (action, comedy, horror, animated, sci-fi, crime, romance) for a movie marathon",
    slots: 6,
  },
  {
    id: "heroes",
    emoji: "🦸",
    title: "Superhero Squad",
    blurb: "Heroes, villains, anti-heroes. Assemble.",
    prompt: "Superheroes and supervillains from Marvel, DC and beyond, as a squad (leader, powerhouse, speedster, tech, mystic, wildcard)",
    slots: 6,
  },
  {
    id: "anime",
    emoji: "🍥",
    title: "Anime Squad",
    blurb: "Protagonists, rivals, sensei — the full arc.",
    prompt: "Anime characters as a squad (protagonist, rival, mentor, villain, comic relief, support)",
    slots: 6,
  },
  {
    id: "f1",
    emoji: "🏎️",
    title: "F1 Dream Team",
    blurb: "Drivers from every era of Formula 1.",
    prompt: "Formula 1 drivers from every era, as a dream team (lead driver, second driver, rain master, qualifying king, reserve)",
    slots: 5,
  },
];

export const PRESET_BY_ID = new Map(PRESETS.map((p) => [p.id, p]));

/** Identifies which topic/size a generated pool was made for. */
export const poolKey = (topic: string, slots: number) => `${topic.trim().toLowerCase()}|${slots}`;
