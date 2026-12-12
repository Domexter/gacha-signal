import { describe, expect, it } from "vitest";
import { classify } from "../scripts/classify.ts";
import { buildItems, mergePosts, type FreshVideo } from "../scripts/merge.ts";
import { findPairs, type Single } from "../scripts/pair.ts";
import { parseChapters, parseIsoDuration } from "../scripts/parse.ts";
import type { Variant } from "../shared/schema.ts";

const NOW = new Date("2026-12-12T12:00:00Z");
const at = (h: number) => new Date(NOW.getTime() + h * 3600_000).toISOString();

const v = (videoId: string, o: Partial<Variant> = {}): Variant => ({
  videoId,
  title: videoId,
  channelTitle: "ch",
  publishedAt: at(-2),
  thumbnail: "",
  live: "none",
  ...o,
});
const s = (lang: "en" | "jp", variant: Variant, game = "HSR", type: Single["type"] = "trailer"): Single => ({ game, lang, type, v: variant });

describe("findPairs", () => {
  it("pairs same game, close time, duration within 3 s", () => {
    const en = s("en", v("e", { durationSec: 185 }));
    const jp = s("jp", v("j", { durationSec: 187, publishedAt: at(-1) }));
    expect(findPairs([en, jp])).toEqual([[en, jp]]);
  });

  it("does not pair across games, outside ±12 h, or with a duration gap over 3 s when not posted together", () => {
    const en = s("en", v("e", { durationSec: 185 }));
    expect(findPairs([en, s("jp", v("j", { durationSec: 185 }), "GI")])).toEqual([]);
    expect(findPairs([en, s("jp", v("j", { durationSec: 185, publishedAt: at(-15) }))])).toEqual([]);
    expect(findPairs([en, s("jp", v("j", { durationSec: 190, publishedAt: at(-1) }))])).toEqual([]);
  });

  it("pairs GF2-style uploads 8 h apart with identical lengths", () => {
    const en = s("en", v("e", { durationSec: 128, publishedAt: "2026-12-03T01:00:00Z" }), "GF2", "character_demo");
    const jp = s("jp", v("j", { durationSec: 128, publishedAt: "2026-12-03T09:00:00Z" }), "GF2", "character_demo");
    expect(findPairs([en, jp])).toHaveLength(1);
  });

  it("allows 10 % length slack for regular videos posted within 5 minutes (ZZZ 418/408, AK 118/125, AKE 426/435)", () => {
    for (const [de, dj] of [[418, 408], [118, 125], [426, 435]]) {
      const en = s("en", v("e", { durationSec: de }), "ZZZ", "other");
      const jp = s("jp", v("j", { durationSec: dj, publishedAt: at(-2.02) }), "ZZZ", "other");
      expect(findPairs([en, jp])).toHaveLength(1);
    }
    // Not for Shorts, clips under a minute, gaps over 10 %, or uploads more than 5 min apart.
    expect(findPairs([s("en", v("e", { durationSec: 418, isShort: true })), s("jp", v("j", { durationSec: 408 }))])).toEqual([]);
    expect(findPairs([s("en", v("e", { durationSec: 40 })), s("jp", v("j", { durationSec: 44 }))])).toEqual([]);
    expect(findPairs([s("en", v("e", { durationSec: 100 })), s("jp", v("j", { durationSec: 115 }))])).toEqual([]);
    expect(findPairs([s("en", v("e", { durationSec: 418 })), s("jp", v("j", { durationSec: 408, publishedAt: at(-2.5) }))])).toEqual([]);
  });

  it("prefers an exact-length partner over a same-minute near match", () => {
    const en = s("en", v("e", { durationSec: 200 }));
    const near = s("jp", v("near", { durationSec: 190 }));
    const exact = s("jp", v("exact", { durationSec: 200, publishedAt: at(-6) }));
    expect(findPairs([en, near, exact])).toEqual([[en, exact]]);
  });

  it("pairs a specific type with 'other' but not two different specific types", () => {
    const en = s("en", v("e", { durationSec: 100 }), "HSR", "other");
    const jp = s("jp", v("j", { durationSec: 100 }), "HSR", "special_program");
    expect(findPairs([en, jp])).toHaveLength(1);
    const jp2 = s("jp", v("j2", { durationSec: 100 }), "HSR", "character_demo");
    expect(findPairs([s("en", v("e2", { durationSec: 100 }), "HSR", "trailer"), jp2])).toEqual([]);
  });

  it("pairs upcoming streams by scheduled start (±30 min)", () => {
    const en = s("en", v("e", { live: "upcoming", durationSec: 0, scheduledStart: at(20) }), "HSR", "special_program");
    const jp = s("jp", v("j", { live: "upcoming", durationSec: 0, scheduledStart: at(20.25) }), "HSR", "special_program");
    expect(findPairs([en, jp])).toHaveLength(1);
  });

  it("allows 2 % duration slack on longer videos (NTE Ver.1.6 PV: 348 s vs 344 s)", () => {
    const en = s("en", v("e", { durationSec: 348 }), "NTE");
    const jp = s("jp", v("j", { durationSec: 344 }), "NTE");
    expect(findPairs([en, jp])).toHaveLength(1);
    // Short clips keep the strict 3 s rule.
    expect(findPairs([s("en", v("e2", { durationSec: 10 })), s("jp", v("j2", { durationSec: 14 }))])).toEqual([]);
  });

  it("pairs finished streams by start time although the recordings differ in length", () => {
    const stream = (id: string, dur: number, start: string) =>
      v(id, { durationSec: dur, scheduledStart: start, actualStart: start, publishedAt: start });
    // Real cases: NTE 1.6 (3193 s vs 3488 s, 1 min apart), HSR 4.8 (2403 vs 2510), WW 4.0 (6266 vs 6311).
    const cases: [number, string, number, string][] = [
      [3193, "2026-12-09T11:19:11Z", 3488, "2026-12-09T11:20:18Z"],
      [2403, "2026-12-11T11:25:11Z", 2510, "2026-12-11T11:25:13Z"],
      [6266, "2026-12-11T10:50:34Z", 6311, "2026-12-11T10:50:41Z"],
    ];
    for (const [de, se, dj, sj] of cases) {
      const en = s("en", stream("e", de, se), "NTE", "special_program");
      const jp = s("jp", stream("j", dj, sj), "NTE", "special_program");
      expect(findPairs([en, jp])).toEqual([[en, jp]]);
    }
    // Starts over 30 min apart, or lengths over 15 % apart: not the same show.
    const en = s("en", stream("e", 3000, at(-3)), "NTE", "special_program");
    expect(findPairs([en, s("jp", stream("j", 3100, at(-2)), "NTE", "special_program")])).toEqual([]);
    expect(findPairs([en, s("jp", stream("j", 4000, at(-3)), "NTE", "special_program")])).toEqual([]);
  });

  it("does not pair a stream with a regular upload of a different length", () => {
    const jp = s("jp", v("j", { durationSec: 7650, scheduledStart: at(-3), actualStart: at(-3) }), "SP", "special_program");
    const en = s("en", v("e", { durationSec: 90 }), "SP", "other");
    expect(findPairs([en, jp])).toEqual([]);
  });

  it("never pairs without durations or schedules", () => {
    expect(findPairs([s("en", v("e")), s("jp", v("j"))])).toEqual([]);
  });

  it("picks the closest duration", () => {
    const en = s("en", v("e", { durationSec: 120 }));
    const far = s("jp", v("far", { durationSec: 122 }));
    const near = s("jp", v("near", { durationSec: 120 }));
    expect(findPairs([en, far, near])).toEqual([[en, near]]);
  });

  it("refuses ambiguous batches (several clips with identical durations at the same time)", () => {
    const e1 = s("en", v("e1", { durationSec: 30 }));
    const e2 = s("en", v("e2", { durationSec: 30 }));
    const j1 = s("jp", v("j1", { durationSec: 30 }));
    const j2 = s("jp", v("j2", { durationSec: 30 }));
    expect(findPairs([e1, e2, j1, j2])).toEqual([]);
  });
});

describe("buildItems", () => {
  const cls = (title: string) => classify(title);
  const fresh = (lang: "en" | "jp", variant: Variant, game = "HSR"): FreshVideo => ({ game, lang, variant });

  it("merges a pair into one item with both variants", () => {
    const items = buildItems({
      prev: [],
      fresh: [fresh("en", v("e", { title: "Version 4.8 Trailer", durationSec: 200 })), fresh("jp", v("j", { title: "Ver.4.8PV", durationSec: 201 }))],
      classify: cls,
      now: NOW,
    });
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("trailer");
    expect(items[0].variants.en?.videoId).toBe("e");
    expect(items[0].variants.jp?.videoId).toBe("j");
  });

  it("keeps the first item id when the partner arrives in a later run", () => {
    const run1 = buildItems({ prev: [], fresh: [fresh("jp", v("j", { title: "Ver.4.8PV", durationSec: 200, publishedAt: at(-3) }))], classify: cls, now: NOW });
    expect(run1[0].id).toBe("j");
    const run2 = buildItems({ prev: run1, fresh: [fresh("en", v("e", { title: "Version 4.8 Trailer", durationSec: 200 }))], classify: cls, now: NOW });
    expect(run2).toHaveLength(1);
    expect(run2[0].id).toBe("j");
  });

  it("keeps a pair after the streams end with different lengths", () => {
    const up = (id: string, start: number) => v(id, { title: "Special Program", live: "upcoming", durationSec: 0, scheduledStart: at(start) });
    const run1 = buildItems({ prev: [], fresh: [fresh("en", up("e", 5)), fresh("jp", up("j", 5))], classify: cls, now: NOW });
    expect(run1).toHaveLength(1);
    expect(run1[0].live).toBe("upcoming");
    const done = (id: string, dur: number) => v(id, { title: "Special Program", live: "none", durationSec: dur, scheduledStart: at(5) });
    const run2 = buildItems({ prev: run1, fresh: [fresh("en", done("e", 2400)), fresh("jp", done("j", 2520))], classify: cls, now: NOW });
    expect(run2).toHaveLength(1);
    expect(run2[0].live).toBe("none");
  });

  it("does not erase known fields with undefined values", () => {
    const run1 = buildItems({ prev: [], fresh: [fresh("en", v("e", { durationSec: 99, description: "d" }))], classify: cls, now: NOW });
    const run2 = buildItems({ prev: run1, fresh: [{ game: "HSR", lang: "en", variant: { videoId: "e", title: "new title", durationSec: undefined } }], classify: cls, now: NOW });
    expect(run2[0].variants.en).toMatchObject({ durationSec: 99, description: "d", title: "new title" });
  });

  it("drops items older than 30 days but keeps upcoming ones, and removes deleted videos", () => {
    const items = buildItems({
      prev: [],
      fresh: [
        fresh("en", v("old", { publishedAt: at(-24 * 40) })),
        fresh("en", v("oldUpcoming", { publishedAt: at(-24 * 40), live: "upcoming", scheduledStart: at(48) })),
        fresh("en", v("gone")),
        fresh("en", v("fresh")),
      ],
      removed: new Set(["gone"]),
      classify: cls,
      now: NOW,
    });
    expect(items.map((i) => i.id).sort()).toEqual(["fresh", "oldUpcoming"]);
  });

  it("applies manual type overrides and forced pairs", () => {
    const items = buildItems({
      prev: [],
      fresh: [fresh("en", v("e", { durationSec: 10 })), fresh("jp", v("j", { durationSec: 300, publishedAt: at(-30) }))],
      overrides: { pairs: [["e", "j"]], types: { j: "special_program" } },
      classify: cls,
      now: NOW,
    });
    expect(items).toHaveLength(1);
    expect(items[0].type).toBe("special_program");
  });
});

describe("parse", () => {
  it("parses ISO durations", () => {
    expect(parseIsoDuration("PT41M20S")).toBe(2480);
    expect(parseIsoDuration("PT1H2M18S")).toBe(3738);
    expect(parseIsoDuration("P0D")).toBe(0);
    expect(parseIsoDuration("nope")).toBeUndefined();
  });

  it("parses chapters the way YouTube does", () => {
    const d = "Watch now!\n00:00 Opening\n04:12 - New characters\n17:30 Events\n1:02:05 Redeem codes\nhttps://x";
    expect(parseChapters(d)).toEqual([
      { t: 0, label: "Opening" },
      { t: 252, label: "New characters" },
      { t: 1050, label: "Events" },
      { t: 3725, label: "Redeem codes" },
    ]);
    expect(parseChapters("01:00 a\n02:00 b\n03:00 c")).toBeUndefined(); // must start at 0:00
    expect(parseChapters("00:00 a\n02:00 b")).toBeUndefined(); // needs 3
  });
});

describe("mergePosts", () => {
  it("dedupes and drops old posts", () => {
    const p = (id: string, h: number) => ({ id, game: "HSR", subreddit: "x", title: id, flair: "Official", url: "", createdAt: at(h) });
    const out = mergePosts([p("a", -1), p("old", -24 * 40)], [p("a", -1), p("b", -2)], NOW);
    expect(out.map((x) => x.id)).toEqual(["a", "b"]);
  });
});
