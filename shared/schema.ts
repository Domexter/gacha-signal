// One schema for config/games.json and data/feed.json, used by the data job and the app.
import { z } from "zod";

export const LANGS = ["en", "jp"] as const;
export const Lang = z.enum(LANGS);
export type Lang = z.infer<typeof Lang>;

export const VIDEO_TYPES = ["special_program", "trailer", "character_demo", "other"] as const;
export const VideoType = z.enum(VIDEO_TYPES);
export type VideoType = z.infer<typeof VideoType>;

export const GAME_STATUSES = ["playing", "trying", "upcoming"] as const;
export const GameStatus = z.enum(GAME_STATUSES);
export type GameStatus = z.infer<typeof GameStatus>;

export const LiveState = z.enum(["none", "upcoming", "live"]);
export type LiveState = z.infer<typeof LiveState>;

/* ---------- config/games.json ---------- */

export const CHANNEL_ID_RE = /^UC[\w-]{22}$/;
export const HANDLE_RE = /^@[\w.\-·]{3,100}$/;

export const Channel = z
  .object({
    lang: Lang,
    channelId: z.string().regex(CHANNEL_ID_RE, "Channel id looks like UC + 22 characters").optional(),
    handle: z.string().regex(HANDLE_RE, "Handle starts with @").optional(),
    label: z.string().optional(),
  })
  .refine((c) => c.channelId || c.handle, { message: "Give a channel id (UC…) or a @handle" });
export type Channel = z.infer<typeof Channel>;

export const Subreddit = z.object({
  name: z.string().regex(/^[A-Za-z0-9_]{2,21}$/, "Subreddit name without r/"),
  flairs: z.array(z.string().min(1)).min(1, "List at least one flair to keep"),
});
export type Subreddit = z.infer<typeof Subreddit>;

/** Where a game's redeem codes come from and how to redeem them. */
export const HOYO_CODE_GAMES = ["genshin", "hkrpg", "nap", "hyg"] as const;
/** A group of codes redeemed somewhere else, told apart by their first letters (e.g. GFL2 "VT" Birthday Gala codes). */
export const CodeKind = z.object({
  prefix: z.string().min(1),
  label: z.string().min(1),
  /** Where to redeem, one link per server; {code} (optional) is replaced by the code. */
  links: z.array(z.object({ label: z.string().min(1), url: z.string().url() })).min(1),
  note: z.string().optional(),
});
export type CodeKind = z.infer<typeof CodeKind>;

export const GameCodes = z.object({
  /** hoyo-codes.seria.moe game key: codes tested by redeeming them on an account. */
  hoyo: z.enum(HOYO_CODE_GAMES).optional(),
  /** Gachafeed game slug (the prefix of its RSS guids, e.g. "wuwa"). */
  gachafeed: z.string().regex(/^[a-z0-9-]+$/).optional(),
  /** Official web redemption page; {code} is replaced by the code. */
  redeemUrl: z.string().includes("{code}").optional(),
  /** How to redeem in the game, one step per entry. */
  steps: z.array(z.string()).optional(),
  /** Notes such as "codes are case-sensitive". */
  notes: z.array(z.string()).optional(),
  kinds: z.array(CodeKind).optional(),
});
export type GameCodes = z.infer<typeof GameCodes>;

export const Game = z.object({
  id: z.string().regex(/^[A-Z0-9]{1,6}$/, "1–6 capital letters or digits"),
  name: z.string().min(1),
  studio: z.string().optional(),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Hex color like #9B8CFF"),
  status: GameStatus,
  channels: z.array(Channel),
  subreddits: z.array(Subreddit),
  /** Per-game title rules (regex source strings, case-insensitive), checked before the defaults. */
  classify: z.partialRecord(VideoType, z.array(z.string())).optional(),
  hidden: z.boolean().optional(),
  codes: GameCodes.optional(),
});
export type Game = z.infer<typeof Game>;

export const Link = z.object({
  label: z.string().min(1),
  url: z.url(),
  /** Game id, or absent for "all games". */
  game: z.string().optional(),
});
export type Link = z.infer<typeof Link>;

export const GamesConfig = z
  .object({
    games: z.array(Game),
    links: z.array(Link),
  })
  .superRefine((cfg, ctx) => {
    const seen = new Set<string>();
    cfg.games.forEach((g, i) => {
      if (seen.has(g.id)) ctx.addIssue({ code: "custom", message: `Duplicate game id ${g.id}`, path: ["games", i, "id"] });
      seen.add(g.id);
    });
    cfg.links.forEach((l, i) => {
      if (l.game && !seen.has(l.game)) ctx.addIssue({ code: "custom", message: `Link points at unknown game ${l.game}`, path: ["links", i, "game"] });
    });
  });
export type GamesConfig = z.infer<typeof GamesConfig>;

/* ---------- data/feed.json ---------- */

export const Chapter = z.object({ t: z.number(), label: z.string() });
export type Chapter = z.infer<typeof Chapter>;

export const Variant = z.object({
  videoId: z.string(),
  title: z.string(),
  channelTitle: z.string(),
  publishedAt: z.string(),
  durationSec: z.number().optional(),
  thumbnail: z.string(),
  description: z.string().optional(),
  chapters: z.array(Chapter).optional(),
  /** status.embeddable; false → the player offers "Open on YouTube" only. */
  embeddable: z.boolean().optional(),
  /** Detected via youtube.com/shorts/<id> (Shorts can be up to 3 minutes, so duration alone is not enough). */
  isShort: z.boolean().optional(),
  live: LiveState,
  scheduledStart: z.string().optional(),
  actualStart: z.string().optional(),
  actualEnd: z.string().optional(),
});
export type Variant = z.infer<typeof Variant>;

export const VideoItem = z.object({
  /** Stable id: the videoId of the first variant ever seen. Never changes when a pair forms later. */
  id: z.string(),
  game: z.string(),
  type: VideoType,
  publishedAt: z.string(),
  live: LiveState,
  scheduledStart: z.string().optional(),
  variants: z.partialRecord(Lang, Variant),
});
export type VideoItem = z.infer<typeof VideoItem>;

export const RedditPost = z.object({
  id: z.string(),
  game: z.string(),
  subreddit: z.string(),
  title: z.string(),
  flair: z.string(),
  url: z.string(),
  createdAt: z.string(),
});
export type RedditPost = z.infer<typeof RedditPost>;

export const FeedError = z.object({ source: z.string(), message: z.string(), at: z.string() });
export type FeedError = z.infer<typeof FeedError>;

/** Per-source health from the last run, for the Settings table (OK / Not found / …). */
export const SourceStatus = z.object({
  game: z.string(),
  kind: z.enum(["youtube", "reddit"]),
  lang: Lang.optional(),
  /** What the config says: a UC id, a @handle or a subreddit name. */
  ref: z.string(),
  channelId: z.string().optional(),
  status: z.enum(["ok", "not_found", "error", "stale"]),
  lastItemAt: z.string().optional(),
});
export type SourceStatus = z.infer<typeof SourceStatus>;

/* ---------- redeem codes ---------- */

export const CODE_SOURCES = ["hoyo-codes", "gachafeed", "manual"] as const;
export const CodeSource = z.enum(CODE_SOURCES);
export type CodeSource = z.infer<typeof CodeSource>;

export const RedeemCode = z.object({
  game: z.string(),
  code: z.string().min(1),
  rewards: z.string().optional(),
  sources: z.array(CodeSource).min(1),
  /** Tested by hoyo-codes: redeemed successfully on a (Asia-server) account. */
  tested: z.boolean(),
  /** When the code first showed up (absent for codes already listed on the very first run). */
  added: z.string().optional(),
  /** Last valid day (YYYY-MM-DD), when a source gives one. */
  expires: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(["active", "expired"]),
  expiredAt: z.string().optional(),
});
export type RedeemCode = z.infer<typeof RedeemCode>;

/** config/codes.json: codes added by hand. */
export const ManualCode = z.object({
  game: z.string(),
  code: z.string().min(1),
  rewards: z.string().optional(),
  expires: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type ManualCode = z.infer<typeof ManualCode>;
export const CodesConfig = z.object({ codes: z.array(ManualCode) });
export type CodesConfig = z.infer<typeof CodesConfig>;

export const Feed = z.object({
  version: z.literal(1),
  generatedAt: z.string(),
  videos: z.array(VideoItem),
  posts: z.array(RedditPost),
  errors: z.array(FeedError),
  sources: z.array(SourceStatus),
  codes: z.array(RedeemCode).optional(),
  /** Video ids known to be Shorts: skipped, and remembered so they are not checked again. */
  shorts: z.array(z.string()).optional(),
});
export type Feed = z.infer<typeof Feed>;

export const emptyFeed = (): Feed => ({ version: 1, generatedAt: new Date(0).toISOString(), videos: [], posts: [], errors: [], sources: [] });

export const TYPE_LABEL: Record<VideoType, string> = {
  special_program: "Special Program",
  trailer: "Trailer",
  character_demo: "Character Demo",
  other: "Other",
};
