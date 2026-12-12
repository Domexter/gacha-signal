// EN/JP pairing: the same video uploaded to an EN and a JP channel becomes one card.
import type { Lang, Variant, VideoType } from "../shared/schema.ts";

export type Single = { game: string; lang: Lang; type: VideoType; v: Variant };

export const PAIR_DEFAULTS = {
  windowMs: 6 * 3600_000, // published within ±6 h
  durTolSec: 3, // durations within ±3 s…
  durTolRatio: 0.02, // …or ±2 % for longer videos (language cuts differ: NTE "Ver.1.6 PV" is 348 s vs 344 s)
  schedTolMs: 30 * 60_000, // or: both streams start within ±30 min
  streamDurRatio: 0.15, // finished streams: EN/JP recordings may differ by up to 15 %
};

/** Rank stream-start matches after every duration match. */
const STREAM_RANK = 1000;

const t = (iso?: string) => (iso ? Date.parse(iso) : NaN);

/** Durations are only comparable for finished uploads (upcoming streams report 0). */
const usableDuration = (v: Variant) => (v.live === "none" && v.durationSec && v.durationSec > 0 ? v.durationSec : undefined);

/** Same type, or one side is "other": EN and JP titles often word things differently. */
const typesCompatible = (a: VideoType, b: VideoType) => a === b || a === "other" || b === "other";

type Candidate = { en: Single; jp: Single; primary: number; timeDiff: number };

function candidate(en: Single, jp: Single, o: typeof PAIR_DEFAULTS): Candidate | null {
  if (en.game !== jp.game || !typesCompatible(en.type, jp.type)) return null;
  const timeDiff = Math.abs(t(en.v.publishedAt) - t(jp.v.publishedAt));
  if (!(timeDiff <= o.windowMs)) return null;

  const de = usableDuration(en.v);
  const dj = usableDuration(jp.v);
  if (de !== undefined && dj !== undefined) {
    const d = Math.abs(de - dj);
    if (d <= Math.max(o.durTolSec, o.durTolRatio * Math.max(de, dj))) return { en, jp, primary: d, timeDiff };
  }
  // Streams (upcoming, live or finished): match on start time. Finished EN/JP recordings start
  // within minutes of each other but run different lengths, so durations only need to be close.
  const se = t(en.v.actualStart ?? en.v.scheduledStart);
  const sj = t(jp.v.actualStart ?? jp.v.scheduledStart);
  if (!Number.isNaN(se) && !Number.isNaN(sj)) {
    const d = Math.abs(se - sj);
    if (d > o.schedTolMs) return null;
    if (de !== undefined && dj !== undefined && Math.abs(de - dj) > o.streamDurRatio * Math.max(de, dj)) return null;
    return { en, jp, primary: STREAM_RANK + d / 60_000, timeDiff };
  }
  return null; // no close duration and no stream start (e.g. no API key): never guess
}

/**
 * Returns [en, jp] pairs. Best matches first (closest duration, then closest publish time).
 * When two candidates are indistinguishable (same duration gap, published within a minute of
 * each other), neither is paired: a separate card is better than a wrong merge.
 */
export function findPairs(singles: Single[], opts: Partial<typeof PAIR_DEFAULTS> = {}): [Single, Single][] {
  const o = { ...PAIR_DEFAULTS, ...opts };
  const en = singles.filter((s) => s.lang === "en");
  const jp = singles.filter((s) => s.lang === "jp");
  const cands: Candidate[] = [];
  for (const a of en) for (const b of jp) {
    const c = candidate(a, b, o);
    if (c) cands.push(c);
  }
  cands.sort((a, b) => a.primary - b.primary || a.timeDiff - b.timeDiff);

  const used = new Set<Single>();
  const blocked = new Set<Single>();
  const out: [Single, Single][] = [];
  for (const c of cands) {
    if (used.has(c.en) || used.has(c.jp) || blocked.has(c.en) || blocked.has(c.jp)) continue;
    const rival = cands.find(
      (r) =>
        r !== c &&
        (r.en === c.en || r.jp === c.jp) &&
        !used.has(r.en) &&
        !used.has(r.jp) &&
        r.primary === c.primary &&
        Math.abs(r.timeDiff - c.timeDiff) < 60_000,
    );
    if (rival) {
      blocked.add(c.en).add(c.jp).add(rival.en).add(rival.jp);
      continue;
    }
    used.add(c.en).add(c.jp);
    out.push([c.en, c.jp]);
  }
  return out;
}
