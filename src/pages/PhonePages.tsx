// Bottom-nav destinations on the phone: Games, Reddit, Links. (On desktop, the rail covers these.)
import { Link } from "react-router";
import { LinkTable, RedditList } from "../components/lists.tsx";
import { useFeed } from "../lib/feed.tsx";
import { useConfig } from "../lib/games.ts";
import { useNow } from "../lib/time.ts";
import { gameVar } from "../lib/ui.ts";
import { useIsNew, useVisibleVideos } from "../lib/view.ts";
import { IconNext } from "../components/icons.tsx";
import s from "./pages.module.css";

export function GamesPage() {
  const config = useConfig();
  const { videos } = useVisibleVideos();
  const isNew = useIsNew();
  return (
    <>
      <h1 className={s.phoneTitle}>GAMES</h1>
      <ul className={s.gameList}>
        {config.games
          .filter((g) => !g.hidden)
          .map((g) => {
            const n = videos.filter((v) => v.game === g.id && isNew(v)).length;
            return (
              <li key={g.id}>
                <Link to={`/game/${g.id}`} className={s.gameRow} style={gameVar(g.color)}>
                  <span className="diamond" />
                  <span className={s.gameRowName}>{g.name}</span>
                  {n ? <span className="tag-outline">{n} new</span> : null}
                  <IconNext />
                </Link>
              </li>
            );
          })}
      </ul>
    </>
  );
}

export function RedditPage() {
  const { feed } = useFeed();
  const { games } = useVisibleVideos();
  const now = useNow(60_000);
  const posts = (feed?.posts ?? []).filter((p) => games.has(p.game) && !games.get(p.game)!.hidden);
  return (
    <>
      <h1 className={s.phoneTitle}>OFFICIAL POSTS</h1>
      <RedditList posts={posts} games={games} now={now} />
      <span className={s.note}>Only posts flaired Official / News from each game's subreddit.</span>
    </>
  );
}

export function LinksPage() {
  const config = useConfig();
  const general = config.links.filter((l) => !l.game);
  const perGame = config.games.filter((g) => config.links.some((l) => l.game === g.id));
  return (
    <>
      <h1 className={s.phoneTitle}>LINKS</h1>
      <LinkTable links={general} />
      {perGame.map((g) => (
        <section key={g.id} className={s.asideSection}>
          <div className="section-head">
            <h2>{g.name}</h2>
            <span className="rule" />
          </div>
          <LinkTable links={config.links.filter((l) => l.game === g.id)} />
        </section>
      ))}
    </>
  );
}
