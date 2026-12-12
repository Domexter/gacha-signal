import { DEFAULT_RULES } from "../config/classify.ts";
import type { Game, VideoType } from "../shared/schema.ts";
import { VIDEO_TYPES } from "../shared/schema.ts";

const compiled = new Map<string, [VideoType, RegExp[]][]>();

function gameRules(game?: Pick<Game, "id" | "classify">): [VideoType, RegExp[]][] {
  if (!game?.classify) return [];
  const key = game.id + JSON.stringify(game.classify);
  let rules = compiled.get(key);
  if (!rules) {
    rules = VIDEO_TYPES.filter((t) => game.classify?.[t]?.length).map((t) => [
      t,
      game.classify![t]!.flatMap((src) => {
        try {
          return [new RegExp(src, "i")];
        } catch {
          console.warn(`[classify] ${game.id}: bad pattern ${src}`);
          return [];
        }
      }),
    ]);
    compiled.set(key, rules);
  }
  return rules;
}

/** Classify a video by its title. Order: manual override → per-game rules → default rules → "other". */
export function classify(
  title: string,
  game?: Pick<Game, "id" | "classify">,
  override?: VideoType,
): VideoType {
  if (override) return override;
  for (const [type, patterns] of [...gameRules(game), ...DEFAULT_RULES]) {
    if (patterns.some((re) => re.test(title))) return type;
  }
  return "other";
}

/** When EN and JP titles disagree, keep the more specific type ("other" loses). */
export function combineTypes(a: VideoType, b: VideoType): VideoType {
  if (a === b) return a;
  if (a === "other") return b;
  if (b === "other") return a;
  // Both specific but different: same priority as the rules (program > demo > trailer).
  return PRIORITY.indexOf(a) < PRIORITY.indexOf(b) ? a : b;
}

const PRIORITY: VideoType[] = ["special_program", "character_demo", "trailer", "other"];
