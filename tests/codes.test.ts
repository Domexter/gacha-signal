import { describe, expect, it } from "vitest";
import { cleanRewards, expiryTime, mergeCodes, parseGachafeed, type FoundCode, type MergeInput } from "../scripts/codes.ts";
import type { Game, RedeemCode } from "../shared/schema.ts";

const NOW = new Date("2026-12-12T12:00:00Z");
const day = (d: number) => new Date(NOW.getTime() + d * 86400_000);
const game = (id: string): Game => ({ id, name: id, color: "#FFFFFF", status: "playing", channels: [], subreddits: [] });
const GAMES = [game("GI"), game("WW"), game("NTE")];

const run = (o: Partial<MergeInput>): RedeemCode[] =>
  mergeCodes({ prev: [], games: GAMES, hoyo: new Map(), gachafeed: new Map(), manual: [], now: NOW, ...o });
const find = (codes: RedeemCode[], code: string) => codes.find((c) => c.code.toUpperCase() === code.toUpperCase());

const RSS = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>t</title>
<item><title>Wuthering Waves code: MECHREADY</title><guid isPermaLink="false">wuwa:MECHREADY</guid><pubDate>Fri, 11 Dec 2026 12:30:00 GMT</pubDate><category>Wuthering Waves</category><description>Astrite ×100, Premium Tuner ×20 · Expires 2026-12-13</description></item>
<item><title>GFL2 code: XMFDN5BP</title><guid isPermaLink="false">gfl2:XMFDN5BP</guid><pubDate>Sat, 12 Dec 2026 03:54:03 GMT</pubDate><description>Expires 2026-12-16</description></item>
<item><title>NTE code: RVRomance</title><guid isPermaLink="false">nte:RVRomance</guid><pubDate>Thu, 10 Dec 2026 03:00:00 GMT</pubDate><description>Annulith ×100</description></item>
<item><title>SW code</title><guid isPermaLink="false">summonerswar:DEC26REWARDS</guid><pubDate>Thu, 10 Dec 2026 03:00:00 GMT</pubDate><description>A new Summoners War redeem code.</description></item>
</channel></rss>`;

describe("source parsing", () => {
  it("reads Gachafeed items: slug, code, rewards, expiry, date", () => {
    const m = parseGachafeed(RSS);
    expect(m.get("wuwa")).toEqual([
      { code: "MECHREADY", rewards: "Astrite ×100, Premium Tuner ×20", expires: "2026-12-13", added: "2026-12-11T12:30:00.000Z" },
    ]);
    expect(m.get("gfl2")![0]).toMatchObject({ code: "XMFDN5BP", rewards: undefined, expires: "2026-12-16" });
    expect(m.get("nte")![0]).toMatchObject({ code: "RVRomance", rewards: "Annulith ×100", expires: undefined });
    expect(m.get("summonerswar")![0].rewards).toBeUndefined(); // generic text is not a reward
  });

  it("rejects something that isn't RSS", () => {
    expect(() => parseGachafeed("<html><body>maintenance</body></html>")).toThrow();
  });

  it("tidies hoyo-codes rewards", () => {
    expect(cleanRewards("Primogem*60;Adventurer's Experience*5")).toBe("Primogem ×60, Adventurer's Experience ×5");
    expect(cleanRewards("60 stellar jade")).toBe("60 stellar jade");
    expect(cleanRewards("")).toBeUndefined();
  });

  it("treats a date-only expiry as valid through that whole day everywhere", () => {
    expect(expiryTime("2026-12-13")).toBe(Date.parse("2026-12-13T09:59:59Z"));
  });
});

describe("mergeCodes", () => {
  it("marks hoyo-codes codes as tested, and leaves first-run backlog undated", () => {
    const codes = run({ prev: undefined, hoyo: new Map([["GI", [{ code: "ANASTASYA", rewards: "Mora ×20000" }]]]) });
    expect(codes).toEqual([{ game: "GI", code: "ANASTASYA", rewards: "Mora ×20000", sources: ["hoyo-codes"], tested: true, status: "active" }]);
  });

  it("dates codes that appear on later runs", () => {
    const codes = run({ hoyo: new Map([["GI", [{ code: "NEWONE" }]]]) });
    expect(find(codes, "NEWONE")!.added).toBe(NOW.toISOString());
  });

  it("expires a tested code once hoyo-codes stops listing it", () => {
    const prev = run({ prev: undefined, hoyo: new Map([["GI", [{ code: "OLD" }, { code: "KEEP" }]]]) });
    const next = run({ prev, hoyo: new Map([["GI", [{ code: "KEEP" }]]]) });
    expect(find(next, "OLD")).toMatchObject({ status: "expired", tested: false, expiredAt: NOW.toISOString() });
    expect(find(next, "KEEP")!.status).toBe("active");
  });

  it("does not expire anything when a source fails (game missing from the map)", () => {
    const prev = run({ prev: undefined, hoyo: new Map([["GI", [{ code: "OLD" }]]]) });
    expect(find(run({ prev, hoyo: new Map(), gachafeed: undefined }), "OLD")!.status).toBe("active");
  });

  it("expires codes after their end date, keeps them listed 30 days, then drops them", () => {
    const gf = new Map<string, FoundCode[]>([["WW", [{ code: "MECHREADY", expires: "2026-12-13", added: "2026-12-11T12:30:00Z" }]]]);
    const a = run({ gachafeed: gf });
    expect(find(a, "MECHREADY")!.status).toBe("active");
    const b = run({ prev: a, gachafeed: new Map(), now: day(2) });
    expect(find(b, "MECHREADY")!.status).toBe("expired");
    expect(find(run({ prev: b, gachafeed: new Map(), now: day(33) }), "MECHREADY")).toBeUndefined();
  });

  it("assumes untested codes without an end date expired after 30 days", () => {
    const a = run({ gachafeed: new Map([["WW", [{ code: "NODATE" }]]]) });
    expect(find(run({ prev: a, now: day(10) }), "NODATE")!.status).toBe("active");
    expect(find(run({ prev: a, now: day(31) }), "NODATE")!.status).toBe("expired");
  });

  it("merges the same code from two sources and keeps case-sensitive spellings", () => {
    const codes = run({
      hoyo: new Map([["GI", [{ code: "GS73XIABBB" }]]]),
      gachafeed: new Map([
        ["GI", [{ code: "GS73XIABBB", rewards: "Mora ×30,000", expires: "2026-12-20" }]],
        ["NTE", [{ code: "RVRomance" }]],
      ]),
    });
    expect(find(codes, "GS73XIABBB")).toMatchObject({ sources: ["hoyo-codes", "gachafeed"], tested: true, rewards: "Mora ×30,000", expires: "2026-12-20" });
    expect(find(codes, "RVROMANCE")!.code).toBe("RVRomance");
  });

  it("adds hand-written codes and removes them again when deleted from the config", () => {
    const a = run({ manual: [{ game: "WW", code: "WUTHERINGGIFT", rewards: "Astrite ×50" }] });
    expect(find(a, "WUTHERINGGIFT")).toMatchObject({ sources: ["manual"], tested: false, status: "active" });
    expect(find(run({ prev: a, manual: [], now: day(60) }), "WUTHERINGGIFT")).toBeUndefined();
  });

  it("ignores codes for games that aren't configured", () => {
    expect(run({ manual: [{ game: "XX", code: "NOPE" }] })).toEqual([]);
  });
});
