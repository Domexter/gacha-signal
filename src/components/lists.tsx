// Official Reddit posts and links.
import type { Game, Link, RedditPost } from "../../shared/schema.ts";
import { ago } from "../lib/time.ts";
import { GameTag } from "./bits.tsx";
import { IconCalendar, IconExternal } from "./icons.tsx";
import s from "./lists.module.css";

export function RedditList({ posts, games, now, showGame = true }: { posts: RedditPost[]; games: Map<string, Game>; now: number; showGame?: boolean }) {
  if (!posts.length) return <p className={s.note}>No official posts in the last 30 days.</p>;
  return (
    <ul className={s.posts}>
      {posts.map((p) => (
        <li key={p.id}>
          <a className={s.post} href={p.url} target="_blank" rel="noopener noreferrer">
            <span className={s.postMeta}>
              {showGame ? <GameTag game={games.get(p.game)}>{p.game}</GameTag> : <span className="tag-outline">{p.flair}</span>}
              {showGame ? <span className={s.muted}>r/{p.subreddit}</span> : null}
              <span className={s.ago}>{ago(p.createdAt, now)}</span>
            </span>
            <span className={s.postTitle}>{p.title}</span>
            {showGame ? <span className={`tag-outline ${s.flair}`}>{p.flair}</span> : null}
          </a>
        </li>
      ))}
    </ul>
  );
}

const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

/** Rail style: icon + label. */
export function RailLinks({ links }: { links: Link[] }) {
  return (
    <>
      {links.map((l) => (
        <a key={l.url + l.label} className={s.railLink} href={l.url} target="_blank" rel="noopener noreferrer">
          {/calendar/i.test(l.label + l.url) ? <IconCalendar /> : <IconExternal />}
          {l.label}
        </a>
      ))}
    </>
  );
}

/** Table style (game page, phone links tab): label, host, arrow. */
export function LinkTable({ links }: { links: Link[] }) {
  if (!links.length) return <p className={s.note}>No links yet. Add some in Settings.</p>;
  return (
    <ul className={s.table}>
      {links.map((l) => (
        <li key={l.url + l.label}>
          <a href={l.url} target="_blank" rel="noopener noreferrer">
            <span className={s.tlabel}>{l.label}</span>
            <span className={s.muted}>{host(l.url)}</span>
            <IconExternal size={13} />
          </a>
        </li>
      ))}
    </ul>
  );
}
