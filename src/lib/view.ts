// Helpers that turn feed items into what the UI shows.
import { useMemo, useState } from "react";
import type { Game, Lang, Variant, VideoItem, VideoType } from "../../shared/schema.ts";
import { useFeed } from "./feed.tsx";
import { useGameMap } from "./games.ts";
import { langOverrides, prefs, seenStore } from "./store.ts";

export const TYPE_TABS: { key: VideoType | "all"; label: string; short: string }[] = [
  { key: "all", label: "All", short: "All" },
  { key: "special_program", label: "Special Programs", short: "Programs" },
  { key: "trailer", label: "Trailers", short: "Trailers" },
  { key: "character_demo", label: "Character Demos", short: "Demos" },
  { key: "other", label: "Other", short: "Other" },
];

export const TYPE_TAG: Record<VideoType, string> = {
  special_program: "Special Program",
  trailer: "Trailer",
  character_demo: "Character Demo",
  other: "Other",
};
export const TYPE_TAG_SHORT: Record<VideoType, string> = {
  special_program: "Program",
  trailer: "Trailer",
  character_demo: "Demo",
  other: "Other",
};

export const youtubeUrl = (videoId: string) => `https://www.youtube.com/watch?v=${videoId}`;

/** The variant to show for a language, falling back to the other one. */
export function pickVariant(item: VideoItem, lang: Lang): { lang: Lang; v: Variant } {
  const other: Lang = lang === "en" ? "jp" : "en";
  const v = item.variants[lang];
  if (v) return { lang, v };
  return { lang: other, v: item.variants[other]! };
}

export const hasBoth = (item: VideoItem) => !!(item.variants.en && item.variants.jp);
export const allIds = (item: VideoItem) => [item.id, ...Object.values(item.variants).map((v) => v!.videoId)];

/** Language this card shows: per-card choice, else the default. */
export function useCardLang(item: VideoItem): [Lang, (l: Lang) => void] {
  const overrides = langOverrides.use();
  const { defaultLang } = prefs.use();
  const lang = pickVariant(item, overrides[item.id] ?? defaultLang).lang;
  return [lang, (l) => langOverrides.set((o) => ({ ...o, [item.id]: l }))];
}

export function isShortItem(item: VideoItem): boolean {
  return Object.values(item.variants).every((v) => v!.isShort || (v!.isShort === undefined && v!.live === "none" && !!v!.durationSec && v!.durationSec < 70));
}

/**
 * Videos the user wants to see: visible games, never Shorts (the job drops them; this catches old
 * data), and never Japanese-only uploads. Those stay in the feed so they pair when the EN one arrives.
 */
export function useVisibleVideos(): { videos: VideoItem[]; games: Map<string, Game> } {
  const { feed } = useFeed();
  const games = useGameMap();
  const videos = useMemo(
    () => (feed?.videos ?? []).filter((v) => games.has(v.game) && !games.get(v.game)!.hidden && !isShortItem(v) && !!v.variants.en),
    [feed, games],
  );
  return { videos, games };
}

export function useIsNew(): (item: VideoItem) => boolean {
  const { lastVisit, seen } = seenStore.use();
  return useMemo(() => {
    const set = new Set(seen);
    const lv = Date.parse(lastVisit);
    return (item: VideoItem) => Date.parse(item.publishedAt) > lv && !allIds(item).some((id) => set.has(id));
  }, [lastVisit, seen]);
}

/**
 * The ALL / NEW switch. With NEW on, the list is judged against a snapshot of the seen state taken
 * when the page opened (or the switch was turned on), so a video you just watched stays put until you
 * leave; videos that arrive later still show. "Mark all seen" empties the list straight away.
 */
export function useNewOnly(): { on: boolean; set: (on: boolean) => void; keep: (item: VideoItem) => boolean } {
  const { newOnly } = prefs.use();
  const live = seenStore.use();
  const [snap, setSnap] = useState(live);
  if (snap.lastVisit !== live.lastVisit) setSnap(live);
  const keep = useMemo(() => {
    const set = new Set(snap.seen);
    const lv = Date.parse(snap.lastVisit);
    return (item: VideoItem) => !newOnly || (Date.parse(item.publishedAt) > lv && !allIds(item).some((id) => set.has(id)));
  }, [snap, newOnly]);
  const set = (on: boolean) => {
    if (on) setSnap(seenStore.get());
    prefs.set((x) => ({ ...x, newOnly: on }));
  };
  return { on: newOnly, set, keep };
}

export function useIsSeen(): (item: VideoItem) => boolean {
  const { seen } = seenStore.use();
  return useMemo(() => {
    const set = new Set(seen);
    return (item: VideoItem) => allIds(item).some((id) => set.has(id));
  }, [seen]);
}

/** The next thing to watch live: a live item first, else the soonest upcoming one. */
export function nextScheduled(videos: VideoItem[], now = Date.now()): VideoItem | undefined {
  const live = videos.find((v) => v.live === "live");
  if (live) return live;
  return videos
    .filter((v) => v.live === "upcoming" && v.scheduledStart && Date.parse(v.scheduledStart) > now - 2 * 3600_000)
    .sort((a, b) => Date.parse(a.scheduledStart!) - Date.parse(b.scheduledStart!))[0];
}

export function findItem(videos: VideoItem[], id: string): VideoItem | undefined {
  return videos.find((v) => v.id === id) ?? videos.find((v) => allIds(v).includes(id));
}
