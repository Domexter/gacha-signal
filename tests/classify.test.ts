import { describe, expect, it } from "vitest";
import games from "../config/games.json" with { type: "json" };
import { classify, combineTypes } from "../scripts/classify.ts";
import { GamesConfig, type VideoType } from "../shared/schema.ts";

const cfg = GamesConfig.parse(games);
const game = (id: string) => cfg.games.find((g) => g.id === id)!;

// Real titles from each official channel (RSS, December 2026).
const cases: [string, string, VideoType][] = [
  // Honkai: Star Rail
  ["HSR", 'Honkai: Star Rail Version 4.8 "Traveler from the Film Reel" Special Program', "special_program"],
  ["HSR", "『崩壊：スターレイル』Ver.4.8「フィルムから来た旅人」予告番組", "special_program"],
  ["HSR", "Ver.4.8「フィルムから来た旅人」予告番組速報", "special_program"],
  ["HSR", 'Version 4.8 Trailer: "Traveler from the Film Reel" | Honkai: Star Rail', "trailer"],
  ["HSR", "【崩壊：スターレイル】 Ver.4.8PV 「フィルムから来た旅人」", "trailer"],
  ["HSR", "Innominate Negative Trailer — \"Final Stop: Scene 1\" | Honkai: Star Rail", "trailer"],
  ["HSR", 'Animated Short: "A Joyful Funeral Beneath the Moon" | Honkai: Star Rail', "trailer"],
  ["HSR", "【崩壊：スターレイル】ショートアニメ「月下の愉快なお葬式」", "trailer"],
  ["HSR", "Honkai: Star Rail EP: Ex Nihilo", "other"],
  ["HSR", "【崩壊：スターレイル】EP「無中に有を生ず」", "other"],
  // Genshin Impact
  ["GI", 'Character Teaser - "Anastasya: A Night of Peaceful Slumber" | Genshin Impact #Anastasya', "character_demo"],
  ["GI", "【原神】エピソード アナスターシャ「一夜の安眠」", "character_demo"],
  ["GI", "Chess Game #GenshinImpact #Anastasya #TeyvatVSPhanes #TeamCryoArchon", "other"],
  // Zenless Zone Zero
  ["ZZZ", 'Robin Character Demo - "Intermission Flight" | Zenless Zone Zero', "character_demo"],
  ["ZZZ", "ロビン エキシビション「幕間飛行」｜ゼンレスゾーンゼロ", "character_demo"],
  ["ZZZ", "『ゼンゼロ』Ver.3.4直前生放送～プロキシ集合！極秘作戦会議～", "special_program"],
  ["ZZZ", 'Sunbringer Highlight - "In the Name of Sunbringer" | Zenless Zone Zero', "other"],
  // Wuthering Waves
  ["WW", "Wuthering Waves Version 4.0 Preview Special Broadcast", "special_program"],
  ["WW", "『鳴潮』Ver.4.0予告特別通信", "special_program"],
  ["WW", "Wuthering Waves: Embers of the Everbright Trailer | Time to Dream", "trailer"],
  ["WW", "『鳴潮：永遠に灯る残り火』PV｜Time to Dream", "trailer"],
  ["WW", "Wuthering Waves Version 4.0 Update Preview", "other"],
  ["WW", "Wuthering Waves TGA 2026 Promotion Video | Strider Mechsuit, Fully Charged", "trailer"],
  ["WW", "『鳴潮』TGA2026宣伝映像 | ストライダーメカスーツ、チャージ完了", "trailer"],
  ["WW", "Wuthering Waves Version 4.0 Geographic Preview", "other"],
  // Neverness to Everness
  ["NTE", "NTE Version 1.6 Preview Special Program", "special_program"],
  ["NTE", "『NTE』Ver.1.6予告番組", "special_program"],
  ["NTE", "NTE Combat Showcase | Nitsa", "character_demo"],
  ["NTE", "【NTE】キャラ実戦紹介｜ニーシャ", "character_demo"],
  ["NTE", "NTE Version 1.6 PV | Crimson Vows and Final Bows", "trailer"],
  ["NTE", "Hethereau Wardrobe | Exe Outfit Showcase", "other"],
  // Arknights
  ["AK", "Arknights Official Trailer - Thunder in the Azure Dream", "trailer"],
  ["AK", "アークナイツ「泡影を穿つ碧雷」イベントPV", "trailer"],
  ["AK", "Arknights Animation PV -  The Masses' Travels Rerun", "trailer"],
  ["AK", "Arknights EP - When Summer's Gone", "other"],
  // Arknights: Endfield
  ["AKE", "Arknights: Endfield TGA 2026 Promo Trailer", "trailer"],
  ["AKE", "『アークナイツ：エンドフィールド』TGA2026トレーラー", "trailer"],
  ["AKE", "Arknights: Endfield Cutscene - Shroom World Encounter", "other"],
  // Girls' Frontline 2
  ["GF2", "[2nd Anniversary Major Update] Special Preview Program | Girls' Frontline 2: Exilium", "special_program"],
  ["GF2", "【2周年特別番組】ホリ☆モリ☆ナイト", "special_program"],
  ["GF2", "リリース2周年特別記念番組【ドルフロ2】", "special_program"],
  ["GF2", "Asteria's PV | Girls' Frontline 2: Exilium | Girls' Frontline 2: Exilium", "character_demo"],
  ["GF2", "【人形PV】アステリア【ドルフロ2】", "character_demo"],
  ["GF2", "【イリオン包囲網】イベントPV", "trailer"],
  ["GF2", "Iliad OST | Last Stand | Girls' Frontline 2: Exilium", "other"],
  // Petit Planet
  ["PP", "Petit Planet Launch Trailer | Welcome, Planet Tenders!", "trailer"],
  ["PP", "『プチプラネット』正式リリースPV | ようこそ、ホシミビト！", "trailer"],
  ["PP", "『プチプラネット』引っ越し準備特番～リリース直前生放送～", "special_program"],
  // Silver Palace
  ["SP", "Silver Palace | Cinderella Character Demo - The Vengeful Ant", "character_demo"],
  ["SP", "Silver Palace | Cinderella Character Trailer - A Fairy Tale Buried Beneath the Ashes", "character_demo"],
  ["SP", "『白銀の城』キャラクター紹介 |「シンデレラ」 ：復讐の蟻", "character_demo"],
  ["SP", "『白銀の城』キャラクターPV |「シンデレラ」：灰かぶり", "character_demo"],
  ["SP", "Silver Palace | Official Launch Special Preview", "special_program"],
  ["SP", "『白銀の城』| リリース直前特別番組", "special_program"],
  ["SP", "Silver Palace | TGA 2026 Special Trailer - Through the Flames", "trailer"],
  // Ananta
  ["ANA", "ANANTA Game Overview Trailer", "trailer"],
  ["ANA", "『無限大ANANTA』ゲーム紹介トレーラー", "trailer"],
  ["ANA", "Project Mugen PV | Tomorrow and Surprises Come Together", "trailer"],
];

describe("classify", () => {
  it.each(cases)("%s: %s", (id, title, expected) => {
    expect(classify(title, game(id))).toBe(expected);
  });

  it("uses a manual override first", () => {
    expect(classify("NTE Version 1.6 PV", game("NTE"), "other")).toBe("other");
  });

  it("does not see PV inside a Latin word", () => {
    expect(classify("PVP season recap")).toBe("other");
  });

  it("combines types: specific beats other", () => {
    expect(combineTypes("other", "trailer")).toBe("trailer");
    expect(combineTypes("special_program", "other")).toBe("special_program");
    expect(combineTypes("trailer", "character_demo")).toBe("character_demo");
  });
});
