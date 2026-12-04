# Draft Night 🎲

Online party draft games for you and your friends. Pick a username, create a room, send the 4-letter code, and draft.

**Draft game**
- **Football**: ~500 real players tagged by era (1950s–2020s), club, league, nation and *Legend*. Filter any combo (e.g. "2000s + Premier League", "Barcelona", "Legends only", or nothing for all-time). Every player picks their own formation (8 to choose from).
- **Any topic (AI)**: type "fast food items", "rappers", "video games"… and the AI (Google Gemini) builds the slots and the pool with ratings and prices.
- **Snake draft**: take turns picking from the whole pool. Once a pick is taken it's gone.
- **Live auction**: everyone gets $50 (adjustable). Players take turns opening the bidding on one player at a time (any amount from $0) or using one of 3 skips to get a different player. Others can outbid; highest bid wins. If the opener lets the clock run out they take him at $0. Football goes GK → defenders (CB, LB, RB) → midfielders (CDM, CM, CAM) → attackers (ST, LW, RW); LB/LWB, RB/RWB, LM/LW and RM/RW count as the same position, and only correctly positioned players come up.
- **Ratings**: All-time (everyone at their prime), Era (pick decades) or Current (anyone who played 2020–2026, rated on their 2020s level).
- **AI judges**: three judges score every team independently (Tactician / Scout / Pundit), then a Head Judge cross-checks them, settles disagreements and gives final ratings, MVPs and roasts. Without an API key, a built-in calculator does the scoring instead.
- Room chat, pick timers, host autopick/kick, a win leaderboard.

## Run it locally

```powershell
cd game-hub
npm install
npm run dev
```

Open http://localhost:3100. Without a `.env.local` it uses an in-memory store, so it works on one machine only and resets on restart.
To test multiplayer locally, open a second browser (or a private window) and pick a different username.

## Put it online (free)

1. **Supabase**: create a new free project at supabase.com (keep it separate from your research-platform project).
   Open SQL Editor and run [`supabase/schema.sql`](supabase/schema.sql).
2. **Gemini API key** (for AI judges and AI topics): aistudio.google.com → Get API key. The free tier is enough — each game uses 2 requests (one to build the pool, one to judge). Without a key, Soccer still works and judging falls back to the built-in calculator.
3. **Vercel**: push this repo to GitHub, then Vercel → *Add New Project* → import the repo, and set **Root Directory = `game-hub`**.
   Add these environment variables (all from Supabase → Settings → API, plus your Gemini key):

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon / publishable key |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role / secret key (server only) |
   | `GEMINI_API_KEY` | your Google AI Studio key |
   | `GEMINI_MODEL` | optional, defaults to `gemini-flash-lite-latest` |
   | `GEMINI_FALLBACK_MODELS` | optional, models tried when the main one is overloaded (default `gemini-flash-latest,gemini-2.5-flash-lite`) |

4. Deploy, then send friends the `https://<your-project>.vercel.app` link.

## How it works

- `src/lib/data/` holds the football database, one line per player: `Name|Positions|Rating|Nation|Club 1999-2007;…|L`. Add players by adding lines.
- `src/lib/engine.ts` holds all game rules on the server: snake order, auction lots and bidding, timers and validation.
- `src/lib/ai.ts` holds pool generation and the judging panel (Gemini REST API with JSON-schema structured output; one call per pool, one per judging, offline fallback on errors or quota limits).
- Rooms are one JSON row with optimistic version locking. Browsers get live updates through Supabase Realtime, with polling as a fallback.
- Usernames have no password: a random token is stored in the browser and its hash on the server.
