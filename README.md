# Gacha Signal

Official videos (special programs, trailers, character demos) and official Reddit posts from the gacha games I play, in one feed. EN and JP uploads of the same video become one card with an EN | JP switch.

Plan: [docs/tech-plan.md](docs/tech-plan.md). Design: the Claude Design canvas linked there.

## How it works

A GitHub Actions job (every ~30 min) reads each channel's YouTube RSS feed, enriches new videos through the YouTube Data API, reads Reddit, classifies and pairs the videos, merges them into the live `feed.json`, and deploys the site plus `data/feed.json` to GitHub Pages. The app is a static React PWA that reads that file. There is no database: the live `feed.json` is the job's memory.

## Commands

| | |
|---|---|
| `npm run dev` | App on localhost. Uses `public/data/feed.json` if present, else sample data |
| `npm run dev:sample` | App with the hand-made sample feed (countdowns, pairs, posts) |
| `npm run fetch` | Run the data job locally → `public/data/feed.json` |
| `npm test` | Classifier, pairing, merge and parser tests |
| `npm run build` | Typecheck + production build into `dist/` |

`npm run fetch` works without any keys (RSS + Shorts detection only). Add keys as environment variables for the full feed: `YOUTUBE_API_KEY`, `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`.

## Setup (only I can do these)

1. Push this folder to a **public** GitHub repo (unlimited Actions minutes) and set Settings → Pages → Source to **GitHub Actions**.
2. Google Cloud: enable **YouTube Data API v3**, create an API key, and add it as the repo secret `YOUTUBE_API_KEY`. Without it there are no durations, no live/upcoming status and no EN/JP pairing.
3. Reddit (off for now): Reddit stopped self-service app creation ("Max clients have been reached"), so no subreddits are configured. To turn it on, get API access approved by Reddit, add `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET`, and re-add subreddits in Settings (previous guesses: HonkaiStarRail, Genshin_Impact, ZZZ_Official, WutheringWaves, arknights, each with flairs Official and News).
4. Create a fine-grained token (this repo only; Contents and Actions: read and write) and paste it into Settings → Sync and connection on each device that should edit games and links.
5. Run the workflow once by hand (Actions → Update feed and deploy → Run workflow).

## Config

- `config/games.json`: games, channels (UC id and/or @handle), subreddits with flair allowlists, per-game title rules, and links (`game` absent = all games). Settings edits this file by committing it.
- `config/overrides.json`: manual fixes. `types` maps a video id to a type, `pairs` forces `[enId, jpId]` together, and `unpair` keeps a video on its own.
- `config/classify.ts`: the default title rules. Add real titles to `tests/classify.test.ts` when you change them.
- `config/codes.json`: redeem codes added by hand, e.g. `{ "codes": [{ "game": "WW", "code": "WUTHERINGGIFT", "rewards": "Astrite ×50", "expires": "2027-01-31" }] }` (`rewards` and `expires` are optional). Delete an entry to remove it.

## Redeem codes

Each run also collects codes for the Codes page. A game's `codes` block in `games.json` says where they come from and how to redeem them:

- `hoyo`: a [hoyo-codes](https://github.com/seriaati/hoyo-codes) game key (`genshin`, `hkrpg`, `nap`, `hyg`). It tests every code by redeeming it on an Asia-server account, so these are marked "Tested". A tested code that hoyo-codes stops listing is moved to Expired.
- `gachafeed`: the game's slug in [Gachafeed](https://gachafeed.moe)'s RSS feed (`codes.xml`), such as `wuwa` or `gfl2`. These come from official posts and are not tested. The feed only holds about a week of codes, so long-running codes from before the first run need adding to `config/codes.json`.
- `redeemUrl` (official web redemption page, `{code}` is filled in), `steps` and `notes`: shown under "How to redeem".
- `kinds`: codes redeemed somewhere else, matched on their first letters, with one link per server. Example: GFL2 codes starting with `VT` are Birthday Gala codes for the Darkwinter or Haoplay Gala website.

Codes expire after their end date (valid through that whole day). Untested codes without an end date are assumed expired after 30 days. Expired codes stay listed for 30 days. If a source fails, nothing expires because of it, and Settings shows a warning.

The YouTube channel ids were checked against each channel's RSS feed on 12 Dec 2026. Reddit is off; if you turn it on, the first run lists in Settings → warnings the flairs each subreddit actually uses, so you can fix the allowlists.
