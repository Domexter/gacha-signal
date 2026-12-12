// Redeem codes: hoyo-codes (tested on an account) + Gachafeed RSS (from official posts) + config/codes.json.
import { XMLParser } from "fast-xml-parser";
import type { CodeSource, Game, ManualCode, RedeemCode } from "../shared/schema.ts";

const UA = "gacha-signal/0.1 (personal feed reader; polls every 30 min)";
const HOYO_URL = "https://hoyo-codes.seria.moe/codes?game=";
export const GACHAFEED_URL = "https://gachafeed.moe/codes.xml";

export type FoundCode = { code: string; rewards?: string; expires?: string; added?: string };

/** hoyo-codes lists only codes that redeemed OK on its account. Rewards look like "Primogem*60;Mora*10000". */
export async function fetchHoyoCodes(game: string): Promise<FoundCode[]> {
  const res = await fetch(HOYO_URL + game, { headers: { "user-agent": UA, accept: "application/json" } });
  if (!res.ok) throw new Error(`hoyo-codes ${game}: HTTP ${res.status}`);
  const body = (await res.json()) as { codes?: { code?: string; status?: string; rewards?: string }[] };
  if (!Array.isArray(body.codes)) throw new Error(`hoyo-codes ${game}: unexpected response`);
  return body.codes
    .filter((c) => c.code && (c.status ?? "OK") === "OK")
    .map((c) => ({ code: c.code!.trim(), rewards: cleanRewards(c.rewards) }));
}

export function cleanRewards(r?: string): string | undefined {
  const s = (r ?? "")
    .split(";")
    .map((x) => x.trim().replace(/\s*\*\s*/, " ×"))
    .filter(Boolean)
    .join(", ");
  return s || undefined;
}

/** Gachafeed RSS: guid "wuwa:MECHREADY", description "Astrite ×100, … · Expires 2026-12-13". */
export function parseGachafeed(xml: string): Map<string, FoundCode[]> {
  const doc = new XMLParser({ ignoreAttributes: true, parseTagValue: false }).parse(xml);
  const raw = doc?.rss?.channel?.item;
  if (!doc?.rss?.channel) throw new Error("Gachafeed: not an RSS feed");
  const items: Record<string, unknown>[] = Array.isArray(raw) ? raw : raw ? [raw] : [];
  const out = new Map<string, FoundCode[]>();
  for (const it of items) {
    const guid = String(it.guid ?? "");
    const i = guid.indexOf(":");
    if (i < 1) continue;
    const slug = guid.slice(0, i);
    const code = guid.slice(i + 1).trim();
    if (!code) continue;
    let desc = String(it.description ?? "").trim();
    const exp = desc.match(/Expires (\d{4}-\d{2}-\d{2})/);
    desc = desc.replace(/\s*·?\s*Expires \d{4}-\d{2}-\d{2}\s*/, "").trim();
    const rewards = /^A new .* code\.?$/i.test(desc) || !desc ? undefined : desc;
    const date = Date.parse(String(it.pubDate ?? ""));
    const list = out.get(slug) ?? [];
    list.push({ code, rewards, expires: exp?.[1], added: Number.isNaN(date) ? undefined : new Date(date).toISOString() });
    out.set(slug, list);
  }
  return out;
}

export async function fetchGachafeed(): Promise<Map<string, FoundCode[]>> {
  const res = await fetch(GACHAFEED_URL, { headers: { "user-agent": UA, accept: "application/rss+xml, application/xml" } });
  if (!res.ok) throw new Error(`Gachafeed: HTTP ${res.status}`);
  return parseGachafeed(await res.text());
}

const key = (game: string, code: string) => `${game}:${code.toUpperCase()}`;

/** A date-only expiry counts as valid through the end of that day (UTC+14, the last timezone to finish it). */
export const expiryTime = (day: string) => Date.parse(`${day}T23:59:59+14:00`);

export type MergeInput = {
  prev: RedeemCode[] | undefined;
  games: Game[];
  /** Per game id; absent when the game has no hoyo source or its fetch failed (then nothing expires from it). */
  hoyo: Map<string, FoundCode[]>;
  /** Per game id; undefined when the Gachafeed fetch failed. */
  gachafeed: Map<string, FoundCode[]> | undefined;
  manual: ManualCode[];
  now: Date;
  /** Codes with no end date and no tested source are assumed expired after this many days. */
  untestedMaxDays?: number;
  /** Expired codes stay listed for this many days. */
  keepExpiredDays?: number;
};

export function mergeCodes(o: MergeInput): RedeemCode[] {
  const { now } = o;
  const nowIso = now.toISOString();
  const untestedMs = (o.untestedMaxDays ?? 30) * 86400_000;
  const keepMs = (o.keepExpiredDays ?? 30) * 86400_000;
  const firstRun = o.prev === undefined;
  const byKey = new Map<string, RedeemCode>((o.prev ?? []).map((c) => [key(c.game, c.code), { ...c, sources: [...c.sources] }]));

  const upsert = (game: string, f: FoundCode, source: CodeSource) => {
    const k = key(game, f.code);
    let c = byKey.get(k);
    if (!c) {
      // On the very first run, codes already listed get no "added" date (they're not new to anyone);
      // Gachafeed's own publish date is still a real date.
      const added = f.added ?? (firstRun ? undefined : nowIso);
      c = { game, code: f.code, sources: [source], tested: false, status: "active", ...(added ? { added } : {}) };
      byKey.set(k, c);
    }
    if (!c.sources.includes(source)) c.sources.push(source);
    if (f.added && !c.added) c.added = f.added; // Gachafeed's publish date beats "unknown"
    // Keep the source's spelling when it isn't all caps (NTE codes are case-sensitive: "RVRomance").
    if (f.code !== c.code && f.code !== f.code.toUpperCase()) c.code = f.code;
    if (f.rewards && (!c.rewards || source === "manual")) c.rewards = f.rewards;
    if (f.expires && (!c.expires || source !== "hoyo-codes")) c.expires = f.expires;
    return c;
  };

  // 1. hoyo-codes: listed = tested OK now. Previously tested codes that vanished stopped redeeming.
  for (const [game, found] of o.hoyo) {
    const listed = new Set(found.map((f) => key(game, f.code)));
    for (const f of found) {
      const c = upsert(game, f, "hoyo-codes");
      c.tested = true;
      if (c.status === "expired") {
        c.status = "active";
        delete c.expiredAt;
      }
    }
    for (const [k, c] of byKey)
      if (c.game === game && c.sources.includes("hoyo-codes") && !listed.has(k) && c.status === "active") {
        c.status = "expired";
        c.expiredAt = nowIso;
        c.tested = false;
      }
  }

  // 2. Gachafeed (only the last week or so of codes is in the feed; dropping out of it means nothing).
  if (o.gachafeed) for (const [game, found] of o.gachafeed) for (const f of found) upsert(game, f, "gachafeed");

  // 3. Hand-added codes. Removing one from config/codes.json removes it here unless another source has it.
  const manualKeys = new Set(o.manual.map((m) => key(m.game, m.code)));
  for (const m of o.manual) upsert(m.game, m, "manual");
  for (const [k, c] of byKey)
    if (c.sources.includes("manual") && !manualKeys.has(k)) {
      c.sources = c.sources.filter((s) => s !== "manual");
      if (!c.sources.length) byKey.delete(k);
    }

  // 4. Expiry, then prune.
  const known = new Set(o.games.map((g) => g.id));
  const out: RedeemCode[] = [];
  for (const c of byKey.values()) {
    if (!known.has(c.game)) continue;
    if (c.status === "active") {
      const ended = c.expires && now.getTime() > expiryTime(c.expires);
      const stale = !c.expires && !c.tested && !c.sources.includes("manual") && c.added && now.getTime() - Date.parse(c.added) > untestedMs;
      if (ended || stale) {
        c.status = "expired";
        c.expiredAt = nowIso;
      }
    }
    if (c.status === "expired" && c.expiredAt && now.getTime() - Date.parse(c.expiredAt) > keepMs) continue;
    out.push(c);
  }
  // Active first, newest first; codes without a date (first-run backlog) after dated ones.
  return out.sort(
    (a, b) =>
      (a.status === b.status ? 0 : a.status === "active" ? -1 : 1) ||
      (b.added ?? "").localeCompare(a.added ?? "") ||
      a.code.localeCompare(b.code),
  );
}
