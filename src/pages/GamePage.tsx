import { useMemo } from "react";
import { Link, useParams } from "react-router";
import { NewOnlyToggle, RemindButton, SectionHead, TypeTabs } from "../components/bits.tsx";
import { IconBack, IconChat, IconTicket, IconYoutube } from "../components/icons.tsx";
import { useOpenCodeCount } from "../lib/codes.ts";
import { LinkTable, RedditList } from "../components/lists.tsx";
import { VideoCard } from "../components/VideoCard.tsx";
import { useFeed } from "../lib/feed.tsx";
import { channelUrl, linksFor, STATUS_LABEL, useConfig } from "../lib/games.ts";
import { countdownClock, useNow } from "../lib/time.ts";
import { gameVar, useIsPhone } from "../lib/ui.ts";
import { nextScheduled, pickVariant, useCardLang, useIsNew, useNewOnly, useVisibleVideos } from "../lib/view.ts";
import type { Game, VideoItem } from "../../shared/schema.ts";
import { useTypeParam } from "./FeedPage.tsx";
import s from "./pages.module.css";

export function GamePage() {
  const { id = "" } = useParams();
  const config = useConfig();
  const { feed } = useFeed();
  const { videos, games } = useVisibleVideos();
  const [type, setType] = useTypeParam();
  const isNew = useIsNew();
  const newOnly = useNewOnly();
  const now = useNow(60_000);
  const phone = useIsPhone();
  const openCodes = useOpenCodeCount(id);

  const index = config.games.findIndex((g) => g.id === id);
  const game = config.games[index];
  const mine = useMemo(() => videos.filter((v) => v.game === id), [videos, id]);
  if (!game) {
    return (
      <>
        <Link to="/" className={s.back}>
          <IconBack /> ALL TRANSMISSIONS
        </Link>
        <p className="empty">No game with the id “{id}”.</p>
      </>
    );
  }

  const typed = type === "all" ? mine : mine.filter((v) => v.type === type);
  const shown = typed.filter(newOnly.keep);
  const newCount = typed.filter(isNew).length;
  const next = nextScheduled(mine, now);
  const posts = (feed?.posts ?? []).filter((p) => p.game === id);
  const en = game.channels.find((c) => c.lang === "en");
  const jp = game.channels.find((c) => c.lang === "jp");

  return (
    <>
      <Link to="/" className={s.back}>
        <IconBack /> ALL TRANSMISSIONS
      </Link>

      <header className={`${s.gameHeader} cut-lg`} style={gameVar(game.color)}>
        <span className={s.giantCode} aria-hidden="true">
          {game.id}
        </span>
        <span className={s.topBar} aria-hidden="true" />
        <div className={s.gameInfo}>
          <div className={s.gameMeta}>
            <span className="label">
              // Title {String(index + 1).padStart(2, "0")}
              {game.studio ? ` · ${game.studio}` : ""}
            </span>
            <span className="tag-outline">{STATUS_LABEL[game.status]}</span>
            {game.hidden ? <span className="tag-outline">Hidden</span> : null}
          </div>
          <h1 className={s.gameName}>{game.name}</h1>
          <div className={s.chips}>
            {en ? (
              <a className={s.chip} href={channelUrl(en)} target="_blank" rel="noopener noreferrer">
                <IconYoutube /> EN channel
              </a>
            ) : null}
            {jp ? (
              <a className={s.chip} href={channelUrl(jp)} target="_blank" rel="noopener noreferrer">
                <IconYoutube /> JP channel
              </a>
            ) : null}
            {game.codes ? (
              <Link className={s.chip} to={`/codes?game=${game.id}`}>
                <IconTicket size={14} /> Codes{openCodes ? ` · ${openCodes}` : ""}
              </Link>
            ) : null}
            {game.subreddits.map((r) => (
              <a key={r.name} className={s.chip} href={`https://www.reddit.com/r/${r.name}/`} target="_blank" rel="noopener noreferrer">
                <IconChat /> r/{r.name}
              </a>
            ))}
          </div>
        </div>
        {next ? <NextBox item={next} game={game} /> : null}
      </header>

      <TypeTabs value={type} onChange={setType} short />

      <div className={s.bodyRow}>
        <section aria-label="Videos" className={s.videos}>
          <SectionHead title={newCount ? `New · ${newCount}` : "Videos"} as="h2">
            <NewOnlyToggle on={newOnly.on} onChange={newOnly.set} />
          </SectionHead>
          {shown.length === 0 ? (
            <div className="empty">{newOnly.on && typed.length ? "All caught up: nothing new here." : "No videos for this filter in the last 30 days."}</div>
          ) : (
            <div className={phone ? s.list : s.grid}>
              {shown.map((v) => (
                <VideoCard key={v.id} item={v} game={game} isNew={isNew(v)} now={now} layout={phone ? "row" : "grid"} hideGame />
              ))}
            </div>
          )}
        </section>

        <aside className={s.asideCol}>
          {game.subreddits.length ? (
            <section aria-label="Official posts" className={s.asideSection}>
              <SectionHead title="Official posts" />
              <RedditList posts={posts.slice(0, 8)} games={games} now={now} showGame={false} />
            </section>
          ) : null}
          <section aria-label="Links" className={s.asideSection}>
            <SectionHead title="Links">
              <Link to="/settings?section=links" className={s.editLink}>
                EDIT
              </Link>
            </SectionHead>
            <LinkTable links={linksFor(config.links, game.id)} />
          </section>
        </aside>
      </div>
    </>
  );
}

function NextBox({ item, game }: { item: VideoItem; game: Game }) {
  const now = useNow(1000);
  const [lang] = useCardLang(item);
  const { v } = pickVariant(item, lang);
  return (
    <div className={s.nextBox}>
      <div className={s.nextHead}>
        <span className="dot-live" />
        <span className="label">{item.live === "live" ? "Live now" : "Next scheduled"}</span>
      </div>
      <span className={s.nextTitle}>{v.title}</span>
      <div className={s.nextRow}>
        {item.scheduledStart && item.live !== "live" ? <span className={`${s.nextClock} num`}>{countdownClock(item.scheduledStart, now)}</span> : null}
        {item.live !== "live" ? <RemindButton item={item} game={game} lang={lang} small /> : null}
      </div>
    </div>
  );
}
