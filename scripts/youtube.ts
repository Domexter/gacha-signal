import { XMLParser } from "fast-xml-parser";
import type { LiveState, Variant } from "../shared/schema.ts";
import { parseChapters, parseIsoDuration } from "./parse.ts";

export class NotFoundError extends Error {}

const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", isArray: (name) => name === "entry" });

export type RssEntry = Pick<Variant, "videoId" | "title" | "channelTitle" | "publishedAt" | "thumbnail" | "description">;

export const thumbFor = (videoId: string) => `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
const DESC_MAX = 2000;

/** Last ~15 uploads of a channel. Free, no key, no quota. */
export async function fetchRss(channelId: string): Promise<{ channelTitle: string; entries: RssEntry[] }> {
  const res = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`);
  if (res.status === 404) throw new NotFoundError(`channel ${channelId} not found`);
  if (!res.ok) throw new Error(`RSS ${res.status}`);
  const doc = xml.parse(await res.text());
  const feed = doc.feed ?? {};
  const channelTitle = String(feed.title ?? feed.author?.name ?? "");
  const entries: RssEntry[] = (feed.entry ?? []).map((e: any) => {
    const videoId = String(e["yt:videoId"]);
    const desc = e["media:group"]?.["media:description"];
    return {
      videoId,
      title: String(e.title ?? ""),
      channelTitle: String(e.author?.name ?? channelTitle),
      publishedAt: new Date(e.published).toISOString(),
      thumbnail: thumbFor(videoId),
      description: typeof desc === "string" ? desc.slice(0, DESC_MAX) : undefined,
    };
  });
  return { channelTitle, entries };
}

/** @handle → UC… id. Uses the Data API when there's a key (1 unit), else reads the public channel page. */
export async function resolveHandle(handle: string, apiKey?: string): Promise<string> {
  if (apiKey) {
    const url = `https://www.googleapis.com/youtube/v3/channels?part=id&forHandle=${encodeURIComponent(handle)}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`channels.list ${res.status}`);
    const j: any = await res.json();
    const id = j.items?.[0]?.id;
    if (!id) throw new NotFoundError(`handle ${handle} not found`);
    return id;
  }
  const res = await fetch(`https://www.youtube.com/${encodeURIComponent(handle)}`, { headers: { "accept-language": "en" } });
  if (res.status === 404) throw new NotFoundError(`handle ${handle} not found`);
  if (!res.ok) throw new Error(`channel page ${res.status}`);
  const html = await res.text();
  const id = html.match(/"externalId":"(UC[\w-]{22})"/)?.[1] ?? html.match(/channel\/(UC[\w-]{22})/)?.[1];
  if (!id) throw new NotFoundError(`handle ${handle} not found`);
  return id;
}

export type VideoDetails = Partial<Variant> & { videoId: string };

/**
 * Duration, live state, schedule, embeddable, full title and description: 1 quota unit per 50 ids.
 * Ids missing from the response no longer exist (deleted or private).
 */
export async function fetchDetails(ids: string[], apiKey: string): Promise<{ details: Map<string, VideoDetails>; missing: Set<string> }> {
  const details = new Map<string, VideoDetails>();
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50);
    const url =
      "https://www.googleapis.com/youtube/v3/videos?part=contentDetails,liveStreamingDetails,snippet,status" +
      `&id=${batch.join(",")}&key=${apiKey}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`videos.list ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const j: any = await res.json();
    for (const it of j.items ?? []) {
      const sn = it.snippet ?? {};
      const ls = it.liveStreamingDetails ?? {};
      const thumbs = sn.thumbnails ?? {};
      const description: string | undefined = sn.description ? String(sn.description).slice(0, DESC_MAX) : undefined;
      let live: LiveState = sn.liveBroadcastContent === "upcoming" ? "upcoming" : sn.liveBroadcastContent === "live" ? "live" : "none";
      // Premieres/streams that ended are "none" with actualEndTime set: fine.
      if (live === "upcoming" && !ls.scheduledStartTime) live = "none";
      details.set(it.id, {
        videoId: it.id,
        title: sn.title,
        channelTitle: sn.channelTitle,
        publishedAt: sn.publishedAt ? new Date(sn.publishedAt).toISOString() : undefined,
        durationSec: parseIsoDuration(it.contentDetails?.duration),
        thumbnail: (thumbs.maxres ?? thumbs.standard ?? thumbs.high)?.url ?? thumbFor(it.id),
        description,
        chapters: parseChapters(description),
        embeddable: it.status?.embeddable,
        live,
        scheduledStart: ls.scheduledStartTime,
        actualStart: ls.actualStartTime,
        actualEnd: ls.actualEndTime,
      });
    }
  }
  const missing = new Set(ids.filter((id) => !details.has(id)));
  return { details, missing };
}

/**
 * Shorts can be up to 3 minutes, so duration alone can't tell. youtube.com/shorts/<id> answers 200
 * for a Short and redirects to /watch for a regular video.
 */
export async function isShort(videoId: string): Promise<boolean | undefined> {
  try {
    // SOCS=CAI is the "reject all" cookie choice; without it EU requests land on the consent page.
    const res = await fetch(`https://www.youtube.com/shorts/${videoId}`, { method: "HEAD", redirect: "manual", headers: { cookie: "SOCS=CAI" } });
    if (res.status === 200) return true;
    // Only a redirect to the regular watch page means "not a Short"; anything else is unknown.
    if (res.status >= 300 && res.status < 400 && /\/watch\?v=/.test(res.headers.get("location") ?? "")) return false;
    return undefined;
  } catch {
    return undefined;
  }
}
