import type { Chapter } from "../shared/schema.ts";

/** "PT1H2M3S" / "P1DT2H" → seconds. Returns undefined for anything unparseable. */
export function parseIsoDuration(iso?: string): number | undefined {
  if (!iso) return undefined;
  const m = iso.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m) return undefined;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

const TS = /^\s*[\[(]?((?:\d{1,2}:)?\d{1,2}:\d{2})[\])]?\s*(?:[-–—|:·]\s*)?(.+?)\s*$/;

function toSeconds(ts: string): number {
  return ts.split(":").map(Number).reduce((acc, n) => acc * 60 + n, 0);
}

/**
 * Chapters from "00:00 Title" lines, the way YouTube reads them: the first one must be at 0:00,
 * there must be at least 3, and they must go forward in time.
 */
export function parseChapters(description?: string): Chapter[] | undefined {
  if (!description) return undefined;
  const out: Chapter[] = [];
  for (const line of description.split(/\r?\n/)) {
    const m = line.match(TS);
    if (!m) continue;
    const t = toSeconds(m[1]);
    if (out.length && t <= out[out.length - 1].t) continue;
    out.push({ t, label: m[2] });
  }
  return out.length >= 3 && out[0].t === 0 ? out : undefined;
}

/** Removes keys whose value is undefined, so spreading the result never erases known fields. */
export function defined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}
