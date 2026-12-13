import { useMemo } from "react";
import { useSearchParams } from "react-router";
import { VIDEO_TYPES, type VideoType } from "../../shared/schema.ts";
import { IncomingPanel } from "../components/IncomingPanel.tsx";
import { RedditList } from "../components/lists.tsx";
import { LangToggle, NewOnlyToggle, SectionHead, TypeTabs } from "../components/bits.tsx";
import { VideoCard } from "../components/VideoCard.tsx";
import { useFeed } from "../lib/feed.tsx";
import { markAllSeen, prefs } from "../lib/store.ts";
import { useNow } from "../lib/time.ts";
import { useIsPhone } from "../lib/ui.ts";
import { nextScheduled, useIsNew, useNewOnly, useVisibleVideos } from "../lib/view.ts";
import s from "./pages.module.css";

export function useTypeParam(): [VideoType | "all", (t: VideoType | "all") => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("type");
  const type = (VIDEO_TYPES as readonly string[]).includes(raw ?? "") ? (raw as VideoType) : "all";
  const set = (t: VideoType | "all") =>
    setParams(
      (p) => {
        if (t === "all") p.delete("type");
        else p.set("type", t);
        return p;
      },
      { replace: true },
    );
  return [type, set];
}

export function FeedPage() {
  const { feed, status, error } = useFeed();
  const { videos, games } = useVisibleVideos();
  const [params] = useSearchParams();
  const [type, setType] = useTypeParam();
  const gameFilter = params.get("game") ?? "";
  const p = prefs.use();
  const isNew = useIsNew();
  const newOnly = useNewOnly();
  const now = useNow(60_000);
  const phone = useIsPhone();

  const scoped = useMemo(() => (gameFilter ? videos.filter((v) => v.game === gameFilter) : videos), [videos, gameFilter]);
  const next = nextScheduled(scoped, now);
  // The pinned stream sits in the Incoming panel; don't show it twice.
  const typed = useMemo(
    () => scoped.filter((v) => v.id !== next?.id && (type === "all" || v.type === type)),
    [scoped, type, next?.id],
  );
  const shown = useMemo(() => typed.filter(newOnly.keep), [typed, newOnly.keep]);
  const newCount = typed.filter(isNew).length;
  const posts = (feed?.posts ?? []).filter((x) => games.has(x.game) && !games.get(x.game)!.hidden && (!gameFilter || x.game === gameFilter));
  const scopeGame = games.get(gameFilter);
  const visibleGames = [...games.values()].filter((g) => !g.hidden).length;

  if (status === "loading") return <p className={s.loading}>Loading transmissions…</p>;
  if (status === "error") return <p className="empty">Could not load the feed ({error}).</p>;

  return (
    <>
      {phone ? (
        <TypeTabs value={type} onChange={setType} short />
      ) : (
        <div className={s.topbar}>
          <div className={s.titleBlock}>
            <span className="label">{scopeGame ? `// ${scopeGame.name}` : `// All ${visibleGames} titles`}</span>
            <h1 className={s.h1}>TRANSMISSIONS</h1>
          </div>
          <TypeTabs value={type} onChange={setType} />
          <div className={s.defLang}>
            <span>DEFAULT AUDIO</span>
            <LangToggle value={p.defaultLang} onChange={(l) => prefs.set((x) => ({ ...x, defaultLang: l }))} small label="Default audio" />
          </div>
        </div>
      )}

      {next ? <IncomingPanel item={next} game={games.get(next.game)} compact={phone} /> : null}

      <div className={s.bodyRow}>
        <section aria-label="Videos" className={s.videos}>
          <SectionHead n="01" title={newCount ? `New since last visit · ${newCount}` : "Latest"} as="h2">
            {newCount ? (
              <button type="button" className="btn-text" onClick={markAllSeen}>
                Mark all seen
              </button>
            ) : null}
            <NewOnlyToggle on={newOnly.on} onChange={newOnly.set} />
          </SectionHead>
          {shown.length === 0 ? (
            <div className="empty">{newOnly.on && typed.length ? "All caught up: nothing new here." : "No transmissions for this filter."}</div>
          ) : (
            <div className={phone ? s.list : s.grid}>
              {shown.map((v) => (
                <VideoCard key={v.id} item={v} game={games.get(v.game)} isNew={isNew(v)} now={now} layout={phone ? "row" : "grid"} />
              ))}
            </div>
          )}
        </section>

        {p.showReddit && !phone && (posts.length > 0 || (feed?.sources.some((x) => x.kind === "reddit") ?? false)) ? (
          <aside aria-label="Official Reddit posts" className={s.aside}>
            <SectionHead n="02" title="Official posts" as="h2" />
            <RedditList posts={posts.slice(0, 12)} games={games} now={now} />
            <span className={s.note}>Only posts flaired Official / News from each game's subreddit.</span>
          </aside>
        ) : null}
      </div>
    </>
  );
}
