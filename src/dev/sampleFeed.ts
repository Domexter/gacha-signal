// Hand-made feed that mirrors the mockup. Used in dev when there's no data/feed.json,
// or always with `npm run dev:sample`. Times are relative to now so countdowns tick.
import type { Feed, Lang, Variant, VideoItem, VideoType } from "../../shared/schema.ts";

export function sampleFeed(): Feed {
  const day = (d: number) => new Date(Date.now() + d * 86400_000).toISOString().slice(0, 10);
  const now = Date.now();
  const at = (h: number) => new Date(now + h * 3600_000).toISOString();
  let n = 0;
  const vid = (title: string, ch: string, h: number, dur: number, extra: Partial<Variant> = {}): Variant => ({
    videoId: `sample${++n}`,
    title,
    channelTitle: ch,
    publishedAt: at(h),
    durationSec: dur,
    thumbnail: "",
    live: "none",
    ...extra,
  });
  const item = (game: string, type: VideoType, variants: Partial<Record<Lang, Variant>>, extra: Partial<VideoItem> = {}): VideoItem => {
    const first = (variants.en ?? variants.jp)!;
    return { id: first.videoId, game, type, publishedAt: first.publishedAt, live: first.live, scheduledStart: first.scheduledStart, variants, ...extra };
  };
  const desc =
    "Tune in for the Version [X.X] Special Program! Redeem codes are shown during the stream.\n\n00:00 Opening\n04:12 New story chapter\n17:30 New characters\n35:05 Events and rewards\n\nOfficial site: https://example.com";

  const upcoming = at(28.4);
  const videos: VideoItem[] = [
    item("GI", "special_program", {
      en: vid("Version [X.X] Special Program", "Genshin Impact", -20, 0, { live: "upcoming", scheduledStart: upcoming }),
      jp: vid("Ver.[X.X] 予告番組", "原神-Genshin-公式", -20, 0, { live: "upcoming", scheduledStart: upcoming }),
    }),
    item("HSR", "special_program", {
      en: vid("Version [X.X] Special Program", "Honkai: Star Rail", -2, 2480, { description: desc, chapters: [{ t: 0, label: "Opening" }, { t: 252, label: "New story chapter" }, { t: 1050, label: "New characters" }, { t: 2105, label: "Events and rewards" }] }),
      jp: vid("Ver.[X.X] 予告番組", "崩壊：スターレイル", -2, 2482, { description: desc }),
    }),
    item("ZZZ", "character_demo", { en: vid("Agent Demo | [Agent name]", "Zenless Zone Zero", -3, 161), jp: vid("エージェント紹介 | [名前]", "ゼンレスゾーンゼロ-ZZZ-公式", -3, 161) }),
    item("WW", "trailer", { en: vid("Version [X.X] Trailer", "Wuthering Waves", -5, 185), jp: vid("Ver.[X.X] PV", "鳴潮 (Wuthering Waves)公式", -5, 185) }),
    item("AKE", "character_demo", { en: vid("Operator Showcase | [Operator]", "Arknights: Endfield", -8, 118), jp: vid("オペレーター紹介 | [名前]", "アークナイツ：エンドフィールド", -8, 118) }),
    item("GI", "trailer", { en: vid("Character Teaser | [Character]", "Genshin Impact", -11, 72), jp: vid("キャラクター予告 | [名前]", "原神-Genshin-公式", -11, 72) }),
    item("NTE", "other", { en: vid("Developer Update", "NTE Global", -26, 390) }),
    item("GF2", "trailer", { en: vid("New Event Trailer", "GIRLS' FRONTLINE 2: EXILIUM-Official", -30, 107) }),
    item("ANA", "trailer", { en: vid("Gameplay Trailer", "Ananta", -50, 252), jp: vid("ゲームプレイPV", "無限大Ananta", -50, 252) }),
    item("AK", "special_program", { en: vid("Anniversary Special Livestream", "Arknights Official - Yostar", -54, 3738), jp: vid("周年記念生放送", "アークナイツ 公式チャンネル", -54, 3738) }),
    item("WW", "character_demo", { en: vid("Resonator Demo | [Name]", "Wuthering Waves", -24, 132), jp: vid("共鳴者紹介 | [名前]", "鳴潮 (Wuthering Waves)公式", -24, 132) }),
    item("WW", "special_program", {
      en: vid("Version [X.X] Special Broadcast", "Wuthering Waves", -12, 0, { live: "upcoming", scheduledStart: at(53.2) }),
      jp: vid("Ver.[X.X] 予告特別通信", "鳴潮 (Wuthering Waves)公式", -12, 0, { live: "upcoming", scheduledStart: at(53.2) }),
    }),
    item("WW", "other", { en: vid("Developer Notes", "Wuthering Waves", -144, 471) }),
    item("WW", "trailer", { en: vid("Animated Short | [Title]", "Wuthering Waves", -216, 270), jp: vid("ショートアニメ「[タイトル]」", "鳴潮 (Wuthering Waves)公式", -216, 270) }),
    item("HSR", "character_demo", { en: vid("Character Trailer | [Name]", "Honkai: Star Rail", -24, 168), jp: vid("キャラクターPV | [名前]", "崩壊：スターレイル", -24, 168) }),
    item("HSR", "trailer", { en: vid("Version [X.X] Trailer", "Honkai: Star Rail", -72, 200) }),
    item("PP", "trailer", { en: vid("Season Trailer | [Title]", "Petit Planet", -80, 95), jp: vid("シーズンPV | [タイトル]", "プチプラネット", -80, 95) }),
  ];

  const post = (game: string, subreddit: string, title: string, flair: string, h: number) => ({
    id: `t3_${game}${h}`,
    game,
    subreddit,
    title,
    flair,
    url: `https://www.reddit.com/r/${subreddit}/`,
    createdAt: at(h),
  });

  return {
    version: 1,
    generatedAt: at(-4 / 60),
    videos,
    posts: [
      post("HSR", "HonkaiStarRail", "Version [X.X] Special Program airs this Friday", "Official", -1),
      post("WW", "WutheringWaves", "Version [X.X] update maintenance notice", "News", -4),
      post("AK", "arknights", "Upcoming event: [Event name] preview", "Official", -6),
      post("GI", "Genshin_Impact", "New web event is now live", "Official", -9),
      post("WW", "WutheringWaves", "New event preview: [Event name]", "Official", -72),
    ],
    errors: [
      { source: "ANA JP (@Ananta_JPN)", message: "channel not found", at: at(-0.1) },
      { source: "SP EN (@SilverPalace-Official)", message: "no uploads in 30 days", at: at(-0.1) },
    ],
    sources: [{ game: "ANA", kind: "youtube", lang: "jp", ref: "@Ananta_JPN", status: "not_found" }],
    codes: [
      { game: "WW", code: "SAMPLECODE1", rewards: "Astrite ×100, Premium Tuner ×20", sources: ["gachafeed"], tested: false, added: at(-5), expires: day(1), status: "active" },
      { game: "WW", code: "SAMPLEGIFT", rewards: "Astrite ×50, Shell Credit ×10000", sources: ["manual"], tested: false, status: "active" },
      { game: "HSR", code: "SAMPLE48HSR", rewards: "Stellar Jade ×60", sources: ["hoyo-codes", "gachafeed"], tested: true, added: at(-30), expires: day(6), status: "active" },
      { game: "GI", code: "SAMPLEGENSHIN", rewards: "Primogem ×60, Mora ×10000", sources: ["hoyo-codes"], tested: true, status: "active" },
      { game: "NTE", code: "SampleCase", sources: ["gachafeed"], tested: false, added: at(-60), expires: day(0), status: "active" },
      { game: "WW", code: "OLDSAMPLE", rewards: "Astrite ×100", sources: ["gachafeed"], tested: false, expires: day(-5), status: "expired", expiredAt: at(-100) },
    ],
  };
}
