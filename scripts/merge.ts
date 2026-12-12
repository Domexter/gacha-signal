// Merge this run's videos into the previous feed: keep history, keep pairs, form new pairs, prune.
import type { Lang, LiveState, RedditPost, Variant, VideoItem, VideoType } from "../shared/schema.ts";
import { combineTypes } from "./classify.ts";
import { findPairs, type Single } from "./pair.ts";
import { defined } from "./parse.ts";

export type FreshVideo = { game: string; lang: Lang; variant: Partial<Variant> & Pick<Variant, "videoId"> };

export type Overrides = {
  /** videoId (or item id) → type */
  types?: Record<string, VideoType>;
  /** Force these [enVideoId, jpVideoId] together. */
  pairs?: [string, string][];
  /** Never pair this videoId with anything. */
  unpair?: string[];
};

type Flat = Single & { itemId?: string };

const LIVE_RANK: Record<LiveState, number> = { none: 0, upcoming: 1, live: 2 };
const ms = (iso?: string) => (iso ? Date.parse(iso) : NaN);

export function buildItems(args: {
  prev: VideoItem[];
  fresh: FreshVideo[];
  /** Video ids that were asked for and no longer exist (deleted or private): dropped. */
  removed?: Set<string>;
  classify: (title: string, game: string, videoId: string) => VideoType;
  overrides?: Overrides;
  now?: Date;
  maxAgeDays?: number;
  maxItems?: number;
}): VideoItem[] {
  const { prev, fresh, removed = new Set(), overrides = {}, now = new Date(), maxAgeDays = 30, maxItems = 600 } = args;
  const unpair = new Set(overrides.unpair ?? []);

  // 1. Flatten the previous feed: videoId → variant + which item it belonged to.
  const byVideo = new Map<string, Flat>();
  const prevPairs: [string, string][] = [];
  for (const item of prev) {
    const langs = Object.keys(item.variants) as Lang[];
    for (const lang of langs) {
      const v = item.variants[lang]!;
      byVideo.set(v.videoId, { game: item.game, lang, type: item.type, v, itemId: item.id });
    }
    if (item.variants.en && item.variants.jp) prevPairs.push([item.variants.en.videoId, item.variants.jp.videoId]);
  }

  // 2. Apply this run's data (new videos and refreshed upcoming/live ones).
  for (const f of fresh) {
    const old = byVideo.get(f.variant.videoId);
    const v = { ...(old?.v ?? { live: "none" }), ...defined(f.variant) } as Variant;
    byVideo.set(v.videoId, { game: f.game, lang: f.lang, type: "other", v, itemId: old?.itemId });
  }
  for (const id of removed) byVideo.delete(id);

  // 3. Classify every variant by its own title.
  for (const flat of byVideo.values()) flat.type = args.classify(flat.v.title, flat.game, flat.v.videoId);

  // 4. Keep old pairs, apply manual pairs, then pair the remaining singles.
  const pairs: [Flat, Flat][] = [];
  const paired = new Set<string>();
  const tryPair = (enId: string, jpId: string) => {
    const en = byVideo.get(enId);
    const jp = byVideo.get(jpId);
    if (!en || !jp || en.lang !== "en" || jp.lang !== "jp") return;
    if (paired.has(enId) || paired.has(jpId) || unpair.has(enId) || unpair.has(jpId)) return;
    pairs.push([en, jp]);
    paired.add(enId).add(jpId);
  };
  for (const [en, jp] of overrides.pairs ?? []) tryPair(en, jp);
  for (const [en, jp] of prevPairs) tryPair(en, jp);
  const singles = [...byVideo.values()].filter((f) => !paired.has(f.v.videoId) && !unpair.has(f.v.videoId));
  for (const [en, jp] of findPairs(singles)) tryPair(en.v.videoId, jp.v.videoId);

  // 5. Build items.
  const items: VideoItem[] = [];
  const toItem = (parts: Flat[]): VideoItem => {
    const oldest = [...parts].sort((a, b) => ms(a.v.publishedAt) - ms(b.v.publishedAt));
    // Stable id: reuse an existing item id (the oldest one), so URLs and "seen" state survive pairing.
    const id = oldest.find((p) => p.itemId)?.itemId ?? oldest[0].v.videoId;
    const live = parts.reduce<LiveState>((acc, p) => (LIVE_RANK[p.v.live] > LIVE_RANK[acc] ? p.v.live : acc), "none");
    const starts = parts.filter((p) => p.v.live !== "none" && p.v.scheduledStart).map((p) => p.v.scheduledStart!);
    starts.sort();
    const type =
      overrides.types?.[id] ??
      parts.map((p) => overrides.types?.[p.v.videoId]).find(Boolean) ??
      parts.map((p) => p.type).reduce(combineTypes);
    return {
      id,
      game: parts[0].game,
      type,
      publishedAt: oldest[0].v.publishedAt,
      live,
      ...(starts[0] ? { scheduledStart: starts[0] } : {}),
      variants: Object.fromEntries(parts.map((p) => [p.lang, p.v])),
    };
  };
  for (const pair of pairs) items.push(toItem(pair));
  for (const f of byVideo.values()) if (!paired.has(f.v.videoId)) items.push(toItem([f]));

  // 6. Prune old items (never upcoming or live ones), newest first, cap.
  const cutoff = now.getTime() - maxAgeDays * 86400_000;
  const keep = items.filter((i) => i.live !== "none" || ms(i.publishedAt) >= cutoff);
  keep.sort((a, b) => ms(b.publishedAt) - ms(a.publishedAt));
  const active = keep.filter((i) => i.live !== "none");
  const rest = keep.filter((i) => i.live === "none").slice(0, Math.max(0, maxItems - active.length));
  return [...active, ...rest].sort((a, b) => ms(b.publishedAt) - ms(a.publishedAt));
}

export function mergePosts(prev: RedditPost[], fresh: RedditPost[], now = new Date(), maxAgeDays = 30): RedditPost[] {
  const byId = new Map(prev.map((p) => [p.id, p]));
  for (const p of fresh) byId.set(p.id, p);
  const cutoff = now.getTime() - maxAgeDays * 86400_000;
  return [...byId.values()]
    .filter((p) => ms(p.createdAt) >= cutoff)
    .sort((a, b) => ms(b.createdAt) - ms(a.createdAt))
    .slice(0, 300);
}
