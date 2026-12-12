# Gacha Signal: Tech Plan (v1)

A personal web app that collects new official videos (trailers, character demos, special programs) and official Reddit posts from all the gacha games I play, in one Gacha HUD style feed.

Design mockup (Claude Design canvas): https://claude.ai/artifact/5HuoscjJDLUDv88SDGdDXQ
Boards to build from: **Desktop: feed**, **Phone: feed**, **Game page**, **Player view**, **Settings**. They are linked in Play mode (play button → Player, rail → Game page / Settings). The "Color scheme options" board is history only.

---

## 1. Goals and non-goals

**v1 goals**
- One feed of the newest videos from every game's official YouTube channels (EN plus JP where available).
- Videos tagged by game and type: Special Program / Trailer / Character Demo / Other.
- EN and JP uploads of the same video merged into **one card with an EN | JP switch**.
- Upcoming livestreams and premieres pinned at the top with a live countdown.
- Official Reddit posts (Official/News flair only) in a side column.
- Filters by game and by type. "New since last visit" highlighting, plus mark as seen.
- Play inside the app (embedded) or open on YouTube, with a user setting for the default.
- A links section (Irminsul banner calendar and others).
- A page per game (header, all its videos, its Reddit posts, its links).
- A settings page to manage games and channels (saved to the repo, see 7.4), links and preferences.
- Installable on phone and desktop (PWA). Single user, no accounts, preferences stored on the device.

**Not in v1**
- Banner calendar (Irminsul already does this, so we only link to it).
- X/Twitter and HoYoLAB (no free or stable API).
- Push notifications (see 7.3 for the v1 replacement).
- Multi-user and accounts.

---

## 2. Architecture

```
┌──────────────────────────────┐   every 30 min    ┌──────────────────────────┐
│ GitHub Actions (cron)        │ ───────────────▶  │ GitHub Pages             │
│  scripts/fetch-feed.ts       │   deploys site +  │  index.html (React PWA)  │
│  1. YouTube RSS per channel  │   data/feed.json  │  data/feed.json          │
│  2. YouTube Data API enrich  │                   └────────────┬─────────────┘
│  3. Reddit API               │                                │ fetch on load
│  4. classify + pair EN/JP    │                                ▼
│  5. merge with last feed     │                   ┌──────────────────────────┐
└──────────────────────────────┘                   │ Browser / installed PWA  │
                                                   │  localStorage: seen,     │
                                                   │  filters, settings       │
                                                   └──────────────────────────┘
```

**Why a build job instead of fetching in the browser:** browsers block reading YouTube RSS and Reddit from another site (CORS), and API keys must not ship to the client. The job runs on GitHub's servers, writes one static `feed.json`, and the app just reads it.

**No database.** History is kept by having each job run download the currently published `feed.json` first, merge in the new items, cap the result (for example the last 30 days or 600 items) and deploy it again. That way there are no data commits cluttering the repo.

---

## 3. Stack

| Part | Choice | Why |
|---|---|---|
| Frontend | **Vite + React + TypeScript** | Fast, simple, and well supported by Claude Code |
| Styling | **CSS variables (design tokens) + CSS Modules** | The HUD look (clip-path corners, hatching) is custom anyway; a utility framework adds little |
| Fonts | Chakra Petch (headings, labels, numbers), Inter (body) | From the mockup; self-host through `@fontsource` |
| Routing | `react-router` (hash routes) | Game page, player and settings without server rewrites on Pages |
| Validation | `zod` | One schema for `games.json` and `feed.json`, used by job and app |
| PWA | `vite-plugin-pwa` | Manifest, icons, offline cache of the last feed |
| Data job | Node 20 + TypeScript (`tsx`), `fast-xml-parser` | Runs in GitHub Actions |
| Hosting | GitHub Pages, deployed via `actions/deploy-pages` | Free |
| Tests | Vitest for the classifier and EN/JP pairing | These are the parts that can silently go wrong |

---

## 4. Data sources

### 4.1 YouTube: discovery (free, no key)
- RSS per channel: `https://www.youtube.com/feeds/videos.xml?channel_id=<UC…>`
- Returns the last ~15 uploads with id, title, published date, thumbnail and description.
- Costs no quota.

### 4.2 YouTube Data API v3: details (free key, minimal quota)
RSS has no **duration** and no **scheduled start time**, and both are needed (cards show the duration, the countdown needs the start time, and EN/JP pairing uses the duration).
- `videos.list?part=contentDetails,liveStreamingDetails,snippet,status&id=<up to 50 ids>` costs **1 unit per call**. The daily quota is 10,000 units, so we use well under 1%.
- Only call it for ids that are new or still `upcoming`/`live` (cache the rest in the merged feed).
- From the response: `contentDetails.duration` (ISO 8601), `liveStreamingDetails.scheduledStartTime` / `actualStartTime` / `actualEndTime`, `snippet.liveBroadcastContent` (`upcoming` | `live` | `none`).
- Secret: `YOUTUBE_API_KEY`.

### 4.3 Reddit
- Use the official API with a **script app** (reddit.com/prefs/apps) and the application-only OAuth flow (`client_credentials`), then `GET https://oauth.reddit.com/r/<sub>/new?limit=50`.
- Filter by `link_flair_text` against a per-subreddit allowlist (flair names differ per sub, so they go in the config).
- Send a descriptive `User-Agent` (Reddit requires one).
- Secrets: `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`.
- ⚠️ **Risk:** Reddit has been tightening API access. If creating an app requires approval or is blocked, fall back to `https://www.reddit.com/r/<sub>/new/.rss` (but GitHub's servers may get 403 from it). If both fail, Reddit becomes a v1.1 item and the UI hides the column.

---

## 5. Game and channel config

All sources live in one file, **`config/games.json`**, so adding Silver Palace or Ananta at launch is a one-line change. It's JSON (not TS) on purpose: the Settings page edits it and commits it through the GitHub API (7.4). It's validated with a `zod` schema in both the job and the app.

```ts
export type Game = {
  id: string;            // "HSR"
  name: string;          // "Honkai: Star Rail"
  color: string;         // game identity color (tag bar + thumbnail hatch)
  status: "playing" | "trying" | "upcoming";
  channels: { lang: "en" | "jp"; channelId: string; label?: string }[];
  subreddits: { name: string; flairs: string[] }[];
  links?: { label: string; url: string }[];
  classify?: Partial<Record<VideoType, string[]>>; // per-game regex overrides (strings, compiled at runtime)
  hidden?: boolean;      // keep config, hide from feed
};
```

**Games, colors and sources.** ⚠️ Channel IDs (`UC…`) and subreddit names and flairs must be **verified by Claude Code during setup**. Don't trust this table blindly.

| ID | Game | Color | Status | YouTube (EN / JP) | Subreddit |
|---|---|---|---|---|---|
| HSR | Honkai: Star Rail | `#9B8CFF` | playing | verify / verify | r/HonkaiStarRail (verify) |
| GI | Genshin Impact | `#4FB6D8` | playing | verify / verify | r/Genshin_Impact (verify) |
| ZZZ | Zenless Zone Zero | `#C8F03C` | playing | verify / verify | r/ZZZ_Official (verify) |
| WW | Wuthering Waves | `#A9C1D9` | playing | verify / verify | r/WutheringWaves (verify) |
| NTE | Neverness to Everness | `#F06FAE` | playing | verify / verify | verify |
| AK | Arknights | `#4A9BE8` | playing | verify / verify | r/arknights (verify) |
| AKE | Arknights: Endfield | `#F2D230` | playing | verify / verify | verify |
| GF2 | Girls' Frontline 2: Exilium | `#E86A55` | playing | verify / verify | verify |
| PP | Petit Planet | `#7BD389` | trying | verify / verify | verify |
| SP | Silver Palace | `#C9CFDB` | upcoming | verify / verify | verify |
| ANA | Ananta | `#FF9A4D` | upcoming | verify / verify | verify |

In the Settings page, a channel can be entered as a `@handle`. The app resolves it to a `UC…` id via the job (`channels.list?forHandle=`) on the next sync and reports "Not found" otherwise.

Tip for finding a channel ID: open the channel page, view the source and search for `"channelId"`, or use `channels.list?forHandle=@handle` (1 unit).

---

## 6. Data job: `scripts/fetch-feed.ts`

1. **Load the previous feed** from the live site (`https://<user>.github.io/<repo>/data/feed.json`). If it's missing, start empty.
2. **Fetch RSS** for every channel in parallel (limit to ~5 at a time). Collect new video ids.
3. **Enrich** new ids plus any still `upcoming` or `live` ones via `videos.list` in batches of 50.
4. **Classify** each video by title (section 6.1).
5. **Pair EN/JP** (section 6.2).
6. **Fetch Reddit** posts and filter by flair.
7. **Merge**, dedupe by id, drop items older than 30 days, sort by `publishedAt` descending.
8. **Write** `dist/data/feed.json` and deploy together with the built app.
9. **Fail softly:** one broken channel or subreddit logs a warning and keeps its old items. It must never fail the whole run.

### 6.1 Classifier (title rules, first match wins)

| Type | Example patterns (case-insensitive, EN + JP) |
|---|---|
| Special Program | `special program`, `livestream`, `version .* (preview\|special)`, `予告番組`, `生放送`, `特別番組` |
| Character Demo | `character demo`, `agent demo`, `operator showcase`, `resonator`, `character (trailer\|teaser)`, `キャラクター(紹介\|PV\|実戦)`, `エージェント紹介`, `オペレーター紹介` |
| Trailer | `trailer`, `\bPV\b`, `teaser`, `animated short`, `cinematic`, `ゲームプレイPV`, `アニメーション` |
| Other | everything else (music/OST, developer updates, event guides…) |

- Rules live in `config/classify.ts`, with optional per-game overrides in the game config.
- `config/overrides.json` maps `videoId → type` for manual fixes.
- Shorts: skip videos under 70 seconds by default (configurable).
- Write Vitest cases with real titles from each channel.

### 6.2 EN/JP pairing
Two videos are a pair when all of these hold:
- same game, one from an EN channel and one from a JP channel
- published within **±6 hours** of each other
- duration within **±3 seconds** (or both are upcoming streams scheduled within ±30 minutes)
- the same classified type

Pick the best match (closest duration, then closest time). An unmatched video gets a card of its own. The pair is stored as one item with `variants.en` and `variants.jp`.

### 6.3 `feed.json` schema

```ts
type Feed = {
  generatedAt: string;                 // ISO
  videos: VideoItem[];
  posts: RedditPost[];
  errors: { source: string; message: string; at: string }[]; // shown as warnings in Settings
  // the job also adds warnings like "no uploads in 30 days" and "channel not found"
};

type VideoItem = {
  id: string;                          // id of the primary variant
  game: string;                        // "HSR"
  type: "special_program" | "trailer" | "character_demo" | "other";
  publishedAt: string;
  live: "none" | "upcoming" | "live";
  scheduledStart?: string;             // for upcoming
  variants: Partial<Record<"en" | "jp", {
    videoId: string;
    title: string;
    channelTitle: string;
    durationSec?: number;
    thumbnail: string;                 // i.ytimg.com/vi/<id>/hqdefault.jpg (maxres when available)
    description?: string;              // first ~2,000 chars, for the player view
    chapters?: { t: number; label: string }[]; // parsed from "00:00 Title" lines in the description
    embeddable?: boolean;              // status.embeddable; false → player shows "Open on YouTube" only
  }>>;
};

type RedditPost = {
  id: string; game: string; subreddit: string;
  title: string; flair: string; url: string; createdAt: string;
};
```

### 6.4 GitHub Actions: `.github/workflows/update.yml`
- Triggers: `schedule: cron "*/30 * * * *"`, `workflow_dispatch` (used by "Sync now" in Settings), and `push` to `main` (so saving the config from Settings syncs right away).
- Steps: checkout, set up Node, `npm ci`, `npm run fetch` (uses secrets), `npm run build`, upload the Pages artifact, deploy.
- Secrets: `YOUTUBE_API_KEY`, `REDDIT_CLIENT_ID`, `REDDIT_CLIENT_SECRET`.
- ⚠️ **Minutes:** a **public repo** has unlimited Actions minutes. A private repo gets 2,000 min/month, and a 30-minute cron (~1,440 runs) gets close to that. Recommendation: a public repo (all keys are in Secrets, nothing sensitive is in the code). Note that GitHub can delay scheduled runs by a few minutes at busy times.

---

## 7. Frontend

### 7.1 Screens (all in the mockup)
- **Feed (desktop):** left rail (logo, sync time, game list with color diamond and unread count, links, settings), top bar (title, type tabs, default EN/JP), Incoming panel (next upcoming stream with countdown + the one yellow **Remind me**), a "New since last visit" grid of video cards, and an "Official posts" column.
- **Feed (phone):** header, type chips, compact Incoming panel, list cards (thumbnail on the left), bottom nav (Feed / Games / Reddit / Links).
- **Game page** (`/game/:id`): back link, header with a hatch pattern and a thin top bar in the game's color, giant faded game code, name, status, studio, chips for EN channel / JP channel / subreddit, and a "Next scheduled" box with countdown and **Remind me** (the CTA, only when something is scheduled). Below that: type tabs, the game's video grid, its official posts, and its links (with an EDIT shortcut to Settings).
- **Player view** (`/watch/:id`, full-screen overlay; Esc or ✕ closes and returns to where you were): the embedded video, game and type tags, channel, age and duration, title, an **EN | JP switch** (swaps the embedded video and title), Mark seen, Open on YouTube, the description with chapters (click → seek), and on the right "More from <game>" plus "Open game page". There's no yellow CTA here; the video is the focus.
- **Settings** (`/settings`, section nav on the left): one yellow **Save changes** at the top with an unsaved count.
  1. *General*: default audio EN/JP, play videos in the app / on YouTube, show Shorts, show Reddit posts.
  2. *Games and channels*: a table (game, status Playing/Trying/Upcoming, EN channel, JP channel, subreddit, show toggle, edit) plus "Add game". Channel cells show OK / Not set / Not found from the last sync.
  3. *Links*: a table (label, URL, shown on: all games or one game) plus "Add link".
  4. *Sync and connection*: last sync + "Sync now", GitHub token status, warnings from the last sync.

### 7.2 Components
`AppShell`, `GameRail`, `TypeTabs`, `LangToggle`, `IncomingPanel` (`Countdown`, `RemindButton`), `VideoCard` (`GameTag`, `TypeTag`, `NewBadge`, `Thumb`), `RedditList`, `LinkList`, `GameHeader`, `PlayerOverlay` (`Embed`, `Chapters`, `MoreFromGame`), `SettingsPage` (`GeneralSection`, `GamesTable`, `GameEditDialog`, `LinksTable`, `SyncSection`), `BottomNav` (phone).

Routing: `react-router` with hash routes (`#/game/WW`, `#/watch/<id>`, `#/settings`) so GitHub Pages needs no server rewrites.

### 7.3 Behavior
- **Data:** fetch `data/feed.json` on load and every 10 minutes while the tab is visible. The PWA caches the last copy for offline use.
- **New since last visit:** `lastVisit` in localStorage. An item is new if `publishedAt > lastVisit` and it isn't in `seen`. "Mark all seen" moves `lastVisit` to now.
- **Language:** a global default (`en`/`jp`) plus a per-card override (in-memory, reset on reload). If the chosen variant is missing, fall back to the other.
- **Play:** the setting `playMode: "inline" | "youtube"`. Inline means an overlay with `https://www.youtube-nocookie.com/embed/<id>`. If a video blocks embedding, show "Open on YouTube".
- **Remind me (v1):** download an `.ics` event (or open a Google Calendar link) for `scheduledStart`. Real push notifications would need a push server, so they move to v2.
- **Incoming panel:** the soonest `live === "upcoming"` item, or a `live` one with a LIVE badge. Hide the panel when there are none.
- **Filters:** selected game and type are kept in the URL (`?game=WW&type=trailer`) so views can be bookmarked.
- **Preferences (localStorage):** default language, play mode, show Shorts, show Reddit, custom links.
- **Player:** reading position isn't tracked. Opening the player marks the video as seen. If `embeddable === false`, show the thumbnail with "Open on YouTube".

### 7.4 Saving games and channels from Settings
The data job reads `config/games.json` from the repo, so changes to games and channels have to land in the repo:
- On first use, Settings asks for a **GitHub fine-grained personal access token**, limited to this one repo with *Contents: read & write* and *Actions: read & write*. It's stored in localStorage on that device only.
- **Save changes** → `GET /repos/{owner}/{repo}/contents/config/games.json` (for the `sha`), then `PUT` the new JSON with a commit message like `settings: add Ananta JP channel`. The push triggers the workflow, so the feed updates in ~2 minutes.
- **Sync now** → `POST /repos/{owner}/{repo}/actions/workflows/update.yml/dispatches`.
- Without a token, games and channels are read-only in the UI (with a hint to edit `config/games.json` directly). Preferences and links still work, since they're local.
- Validate with the same `zod` schema before committing. Show a clear error on a `409` conflict (reload and retry).

### 7.5 Design tokens (Terminal, calm version)

```css
:root {
  --bg: #101010;
  --rail: #161616;
  --panel: #1A1A1A;
  --panel-2: #232323;      /* tags, chips */
  --selected: #2A2A2A;     /* selected tab / rail item */
  --toggle-on: #3A3A3A;
  --line: #2A2A2A;
  --line-strong: #3A3A3A;
  --text: #EDEDED;
  --text-2: #BDBDBD;
  --muted: #9A9A9A;
  --dim: #6A6A6A;          /* section numbers, outlines */
  --cta: #FFE45C;          /* ONE primary action per view */
  --cta-ink: #101010;
  --status-live: #FF6B6B;
  --cut-lg: 28px; --cut-md: 16px; --cut-sm: 8px;   /* clip-path corner sizes */
  --font-display: "Chakra Petch", sans-serif;
  --font-body: "Inter", system-ui, sans-serif;
}
```

**Design rules**
- **Yellow (`--cta`) appears at most once per view**, on the single primary action. Everything else is neutral.
- Game identity color shows up only as a thin 3px bar on game tags, the diamond in the rail, the hatch pattern on placeholder thumbnails, and the game page header (hatch, 3px top bar, faded giant code).
- Secondary actions are outlined (`1px solid var(--line-strong)`), selected tabs use `--selected` + a 2px white underline, segmented toggles use `--toggle-on`.
- Type tags are neutral outlines. Labels use Chakra Petch, uppercase, with letter-spacing.
- Angled corners use `clip-path` (the top-right cut, or two opposite corners on panels and buttons).
- Touch targets ≥ 44px, text contrast ≥ 4.5:1, and real `<button>`/`<a>` elements.

---

## 8. Repo structure

```
gacha-signal/
├─ config/
│  ├─ games.json          # games, channels, subreddits, links, colors (edited by Settings)
│  ├─ schema.ts           # zod schema for games.json
│  ├─ classify.ts         # title rules
│  └─ overrides.json      # manual type fixes
├─ scripts/
│  ├─ fetch-feed.ts       # entry point
│  ├─ youtube.ts          # RSS + Data API
│  ├─ reddit.ts
│  ├─ classify.ts
│  ├─ pair.ts
│  └─ merge.ts
├─ src/
│  ├─ components/ …
│  ├─ pages/ (Feed, Game, Player, Settings)
│  ├─ lib/ (feed loading, storage, time formatting, ics, github api)
│  ├─ styles/tokens.css
│  └─ main.tsx
├─ shared/types.ts        # Feed types used by both scripts and src
├─ tests/                 # classifier + pairing
├─ public/ (icons, manifest assets)
└─ .github/workflows/update.yml
```

---

## 9. Build order (milestones)

1. **Setup:** Vite + React + TS scaffold, tokens.css, fonts, router, and a hand-written `sample-feed.json` that matches the mockup.
2. **Static UI from the mockup:** Feed (desktop + phone), Game page, Player overlay, Settings, all on sample data.
3. **Config:** fill in `config/games.json` + zod schema, and **verify** every channel ID and subreddit.
4. **YouTube job:** RSS, Data API enrichment, classifier with tests, EN/JP pairing with tests, chapters parsing, `feed.json` written locally (`npm run fetch`).
5. **Reddit:** register the app, fetch and filter by flair, with the fallback path.
6. **Wire the UI to real data:** filters, new/seen, language switching, Incoming panel and countdown, `.ics` reminders.
7. **Deploy:** the GitHub Actions workflow, Pages, secrets, a check that the merge keeps history across runs.
8. **Settings write path:** token entry, Save changes (commit `games.json`), Sync now, warnings from `feed.errors`.
9. **PWA and phone polish:** manifest, icons, offline cache, bottom nav, install test on the phone.

**v2 ideas:** web push for upcoming streams (Cloudflare Worker + VAPID), more languages (CN/KR channels), HoYoLAB news for HoYo games, a "watched" history sync across devices.

---

## 10. Setup checklist (things only I can do)

- [ ] Create the GitHub repo (public recommended) and turn on Pages (source: GitHub Actions).
- [ ] Google Cloud project, enable **YouTube Data API v3**, create an API key, add it as the repo secret `YOUTUBE_API_KEY`.
- [ ] Reddit: create a "script" app, add `REDDIT_CLIENT_ID` and `REDDIT_CLIENT_SECRET` as secrets.
- [ ] Create a fine-grained GitHub token (this repo only: Contents + Actions read/write) and paste it into Settings on each device that should be able to edit games.
- [ ] Confirm the game list, and add Silver Palace and Ananta channels once they exist.
