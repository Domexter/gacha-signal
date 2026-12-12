// Game + link config. Bundled from config/games.json at build time (every config commit redeploys),
// and replaced in memory after Settings saves, so changes show before the redeploy lands.
import { useMemo } from "react";
import bundled from "../../config/games.json";
import { GamesConfig, type Game, type Link } from "../../shared/schema.ts";
import { createStore } from "./store.ts";

export const configStore = createStore<GamesConfig>(null, GamesConfig.parse(bundled));

export function useConfig() {
  return configStore.use();
}

export function useGames(): Game[] {
  return configStore.use().games;
}

export function useGameMap(): Map<string, Game> {
  const games = useGames();
  return useMemo(() => new Map(games.map((g) => [g.id, g])), [games]);
}

export function linksFor(links: Link[], gameId?: string): Link[] {
  return links.filter((l) => !l.game || l.game === gameId);
}

export function channelUrl(c: Game["channels"][number]): string {
  return c.channelId ? `https://www.youtube.com/channel/${c.channelId}` : `https://www.youtube.com/${c.handle}`;
}

export const STATUS_LABEL: Record<Game["status"], string> = { playing: "Playing", trying: "Trying", upcoming: "Upcoming" };
