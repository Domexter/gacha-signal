// Data job: build public/data/feed.json from YouTube + Reddit, merged with the live feed.
// Run with `npm run fetch`. Env: YOUTUBE_API_KEY, REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET (all optional),
// FEED_URL or GITHUB_REPOSITORY (where to load the previous feed), FEED_RESET=1 (ignore a broken previous feed).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CodesConfig,
  emptyFeed,
  Feed,
  GamesConfig,
  type FeedError,
  type Game,
  type Lang,
  type RedditPost,
  type SourceStatus,
} from "../shared/schema.ts";
import { classify } from "./classify.ts";
import { fetchGachafeed, fetchHoyoCodes, mergeCodes, type FoundCode } from "./codes.ts";
import { buildItems, mergePosts, type FreshVideo, type Overrides } from "./merge.ts";
import { fetchSubreddit, getToken } from "./reddit.ts";
import { fetchDetails, fetchRss, isShort, NotFoundError, resolveHandle } from "./youtube.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(root, "public/data/feed.json");
const now = new Date();
const errors: FeedError[] = [];
const sources: SourceStatus[] = [];
const warn = (source: string, message: string) => {
  console.warn(`! ${source}: ${message}`);
  errors.push({ source, message, at: now.toISOString() });
};

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) {
        const k = i++;
        out[k] = await fn(items[k]);
      }
    }),
  );
  return out;
}

/** The previous feed is the job's only memory. A 404 means "first run"; any other failure aborts. */
async function loadPrevious(): Promise<Feed> {
  const repo = process.env.GITHUB_REPOSITORY;
  let url = process.env.FEED_URL;
  if (!url && repo) {
    const [owner, name] = repo.split("/");
    const host = `${owner.toLowerCase()}.github.io`;
    url = name.toLowerCase() === host ? `https://${host}/data/feed.json` : `https://${host}/${name}/data/feed.json`;
  }
  let raw: unknown;
  if (url) {
    const res = await fetch(`${url}?t=${now.getTime()}`, { cache: "no-store" });
    if (res.status === 404) {
      console.log(`No previous feed at ${url}: starting empty.`);
      return emptyFeed();
    }
    if (!res.ok) throw new Error(`Could not load the previous feed (${res.status} ${url}). Not deploying, so history is kept.`);
    raw = await res.json();
  } else if (existsSync(OUT)) {
    raw = JSON.parse(await readFile(OUT, "utf8"));
  } else {
    return emptyFeed();
  }
  const parsed = Feed.safeParse(raw);
  if (parsed.success) return parsed.data;
  if (process.env.FEED_RESET === "1") {
    console.warn("Previous feed is invalid; FEED_RESET=1 so starting empty.");
    return emptyFeed();
  }
  throw new Error(`Previous feed failed validation (set FEED_RESET=1 to start over): ${parsed.error.message.slice(0, 400)}`);
}

async function loadJson<T>(path: string, fallback: T): Promise<T> {
  const p = resolve(root, path);
  return existsSync(p) ? (JSON.parse(await readFile(p, "utf8")) as T) : fallback;
}

async function main() {
  const config = GamesConfig.parse(await loadJson("config/games.json", {}));
  const overrides = await loadJson<Overrides>("config/overrides.json", {});
  const prev = await loadPrevious();
  const apiKey = process.env.YOUTUBE_API_KEY || undefined;
  if (!apiKey) warn("youtube", "YOUTUBE_API_KEY not set: no durations, live status or EN/JP pairing.");

  const games = config.games;
  const gameById = new Map(games.map((g) => [g.id, g]));

  // 1. RSS for every channel (5 at a time).
  const channels = games.flatMap((g) => g.channels.map((c) => ({ g, c })));
  const fresh: FreshVideo[] = [];
  await pool(channels, 5, async ({ g, c }) => {
    const ref = c.channelId ?? c.handle!;
    const src = `${g.id} ${c.lang.toUpperCase()} (${c.handle ?? c.channelId})`;
    const status: SourceStatus = { game: g.id, kind: "youtube", lang: c.lang, ref, status: "ok" };
    sources.push(status);
    try {
      const channelId = c.channelId ?? (await resolveHandle(c.handle!, apiKey));
      status.channelId = channelId;
      const { entries } = await fetchRss(channelId);
      for (const e of entries) fresh.push({ game: g.id, lang: c.lang, variant: { ...e, live: "none" } });
      const latest = entries.map((e) => e.publishedAt).sort().at(-1);
      status.lastItemAt = latest;
      if (!latest || now.getTime() - Date.parse(latest) > 30 * 86400_000) {
        status.status = "stale";
        warn(src, "no uploads in 30 days");
      }
    } catch (e) {
      status.status = e instanceof NotFoundError ? "not_found" : "error";
      warn(src, e instanceof NotFoundError ? "channel not found" : (e as Error).message);
    }
  });

  // RSS gives "published" for new uploads; don't let it overwrite enriched fields of known videos.
  const known = new Map(prev.videos.flatMap((i) => Object.values(i.variants).map((v) => [v!.videoId, v!] as const)));
  // Shorts are not wanted at all: remember their ids (so they're never fetched again) and drop them.
  const shortIds = new Set([...(prev.shorts ?? []), ...[...known.values()].filter((v) => v.isShort).map((v) => v.videoId)]);
  for (const id of shortIds) known.delete(id);
  const rssIds = new Set(fresh.map((f) => f.variant.videoId));
  for (let i = fresh.length - 1; i >= 0; i--) if (shortIds.has(fresh[i].variant.videoId)) fresh.splice(i, 1);
  const freshIds = new Set(fresh.map((f) => f.variant.videoId));
  const newIds = [...freshIds].filter((id) => !known.has(id));
  const activeIds = [...known.values()].filter((v) => v.live !== "none").map((v) => v.videoId);
  // Known videos never enriched (seen before the API key existed, or a failed API call): backfill them.
  const bareIds = [...known.values()].filter((v) => v.live === "none" && v.durationSec === undefined).map((v) => v.videoId);

  // 2. Enrich new + still-upcoming/live + never-enriched videos.
  const removed = new Set<string>(shortIds);
  if (apiKey) {
    const toFetch = [...new Set([...newIds, ...activeIds, ...bareIds])].slice(0, 1000);
    try {
      const { details, missing } = await fetchDetails(toFetch, apiKey);
      console.log(`videos.list: ${toFetch.length} ids, ${Math.ceil(toFetch.length / 50)} units, ${missing.size} gone`);
      for (const id of missing) if (!freshIds.has(id)) removed.add(id);
      const where = new Map(fresh.map((f) => [f.variant.videoId, f]));
      for (const [id, d] of details) {
        const f = where.get(id);
        if (f) f.variant = { ...f.variant, ...d };
        else {
          // Known upcoming/live video that dropped out of RSS: refresh it in place.
          const item = prev.videos.find((i) => Object.values(i.variants).some((v) => v?.videoId === id))!;
          const lang = (Object.keys(item.variants) as Lang[]).find((l) => item.variants[l]?.videoId === id)!;
          fresh.push({ game: item.game, lang, variant: d });
        }
      }
    } catch (e) {
      warn("youtube api", (e as Error).message);
    }
  }

  // 3. Shorts: check new videos of 3 minutes or less (or every new video when there is no duration).
  const newSet = new Set(newIds);
  const shortCandidates = fresh.filter(
    (f) => newSet.has(f.variant.videoId) && f.variant.live === "none" && (f.variant.durationSec === undefined || f.variant.durationSec <= 180),
  );
  await pool(shortCandidates, 8, async (f) => {
    const s = await isShort(f.variant.videoId);
    if (s !== undefined) f.variant.isShort = s;
  });
  for (let i = fresh.length - 1; i >= 0; i--) {
    if (fresh[i].variant.isShort) {
      shortIds.add(fresh[i].variant.videoId);
      fresh.splice(i, 1);
    }
  }
  console.log(`shorts skipped: ${[...shortIds].filter((id) => rssIds.has(id)).length}`);

  // Known videos: only pass on what changed (RSS title/description can be fresher; keep the rest).
  for (const f of fresh) {
    const k = known.get(f.variant.videoId);
    if (k && f.variant.durationSec === undefined) {
      f.variant = { videoId: k.videoId, title: f.variant.title ?? k.title, description: k.description ?? f.variant.description };
    }
  }

  // 4–5. Classify, pair, merge, prune.
  const videos = buildItems({
    prev: prev.videos,
    fresh,
    removed,
    overrides,
    now,
    classify: (title, gameId, videoId) => classify(title, gameById.get(gameId), overrides.types?.[videoId]),
  });

  // 6. Reddit.
  let posts: RedditPost[] = prev.posts;
  const subs = games.flatMap((g: Game) => g.subreddits.map((s) => ({ g, s })));
  const { REDDIT_CLIENT_ID: rid, REDDIT_CLIENT_SECRET: rsecret } = process.env;
  if (subs.length && rid && rsecret) {
    try {
      const token = await getToken(rid, rsecret);
      const got: RedditPost[] = [];
      await pool(subs, 3, async ({ g, s }) => {
        const status: SourceStatus = { game: g.id, kind: "reddit", ref: s.name, status: "ok" };
        sources.push(status);
        try {
          const r = await fetchSubreddit(token, g.id, s.name, s.flairs);
          if (r.notFound) {
            status.status = "not_found";
            warn(`r/${s.name}`, "subreddit not found");
            return;
          }
          got.push(...r.posts);
          status.lastItemAt = r.posts[0]?.createdAt;
          if (!r.posts.length && r.flairsSeen.length)
            warn(`r/${s.name}`, `no posts matched flairs [${s.flairs.join(", ")}]; flairs seen: ${r.flairsSeen.join(", ")}`);
        } catch (e) {
          status.status = "error";
          warn(`r/${s.name}`, (e as Error).message);
        }
      });
      posts = mergePosts(prev.posts, got, now);
    } catch (e) {
      warn("reddit", (e as Error).message);
    }
  } else if (subs.length) {
    warn("reddit", "REDDIT_CLIENT_ID / REDDIT_CLIENT_SECRET not set: official posts are not updated.");
  }
  posts = posts.filter((p) => gameById.has(p.game));

  // 7. Redeem codes.
  const codes = await collectCodes(games, prev);

  // 8. Write.
  const feed: Feed = Feed.parse({ version: 1, generatedAt: now.toISOString(), videos, posts, errors, sources, codes,
    // Only ids still in a channel's RSS feed need remembering; older ones never come back.
    shorts: [...shortIds].filter((id) => rssIds.has(id)) });
  await mkdir(dirname(OUT), { recursive: true });
  await writeFile(OUT, JSON.stringify(feed));
  const pairs = videos.filter((v) => v.variants.en && v.variants.jp).length;
  const active = codes.filter((c) => c.status === "active").length;
  console.log(`Wrote ${OUT}: ${videos.length} videos (${pairs} EN/JP pairs), ${posts.length} posts, ${active} active codes, ${errors.length} warnings.`);
}

async function collectCodes(games: Game[], prev: Feed) {
  const manual = CodesConfig.parse(await loadJson("config/codes.json", { codes: [] })).codes;
  const hoyo = new Map<string, FoundCode[]>();
  await Promise.all(
    games
      .filter((g) => g.codes?.hoyo)
      .map(async (g) => {
        try {
          hoyo.set(g.id, await fetchHoyoCodes(g.codes!.hoyo!));
        } catch (e) {
          warn(`codes ${g.id} (hoyo-codes)`, (e as Error).message);
        }
      }),
  );
  let gachafeed: Map<string, FoundCode[]> | undefined;
  const slugs = new Map(games.filter((g) => g.codes?.gachafeed).map((g) => [g.codes!.gachafeed!, g.id]));
  if (slugs.size) {
    try {
      const bySlug = await fetchGachafeed();
      gachafeed = new Map();
      for (const [slug, found] of bySlug) {
        const id = slugs.get(slug);
        if (id) gachafeed.set(id, found);
      }
    } catch (e) {
      warn("codes (Gachafeed)", (e as Error).message);
    }
  }
  return mergeCodes({ prev: prev.codes, games, hoyo, gachafeed, manual, now });
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
