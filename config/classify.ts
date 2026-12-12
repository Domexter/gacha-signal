// Title rules, first match wins (in this order). Per-game rules in games.json run before these.
// Patterns were checked against real titles from every channel (see tests/classify.test.ts).
import type { VideoType } from "../shared/schema.ts";

// "PV" next to digits or kana ("Ver.4.8PV", "イベントPV") but not inside a Latin word.
const PV = /(?<![A-Za-z])PV(?![A-Za-z])/;

export const DEFAULT_RULES: [VideoType, RegExp[]][] = [
  [
    "special_program",
    [
      /special (preview )?program/i,
      /preview program/i,
      /special broadcast/i,
      /\bspecial preview$/i,
      /live ?stream/i,
      /予告番組/,
      /生放送/,
      /特別番組/,
      /特別記念番組/,
      /特別通信/,
      /特番/,
      /スペシャル番組/,
      /直播/,
    ],
  ],
  [
    "character_demo",
    [
      /character (demo|trailer|teaser|showcase)/i,
      /agent (demo|showcase)/i,
      /operator (showcase|spotlight|introduction)/i,
      /resonator (demo|showcase|trailer|teaser)/i,
      /combat showcase/i,
      /キャラ(クター)?(紹介|PV|実戦|デモ)/,
      /エージェント紹介/,
      /オペレーター紹介/,
      /共鳴者紹介/,
    ],
  ],
  [
    "trailer",
    [
      /trailer/i,
      /promotion(al)? video/i,
      PV,
      /teaser/i,
      /animated short/i,
      /cinematic/i,
      /トレーラー/,
      /宣伝映像/,
      /ティザー/,
      /ショートアニメ/,
      /アニメーション/,
    ],
  ],
];
