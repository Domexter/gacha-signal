// Full-screen player overlay. Esc or ✕ returns to where you were.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import type { Lang } from "../../shared/schema.ts";
import { GameTag, LangToggle, Thumb } from "../components/bits.tsx";
import { IconBack, IconCheck, IconClose, IconExternal, IconNext } from "../components/icons.tsx";
import { VideoCard } from "../components/VideoCard.tsx";
import { useFeed } from "../lib/feed.tsx";
import { markSeen, markUnseen } from "../lib/store.ts";
import { ago, duration, useNow } from "../lib/time.ts";
import type { BgState } from "../lib/ui.ts";
import { allIds, findItem, hasBoth, pickVariant, TYPE_TAG, useIsNew, useIsSeen, useVisibleVideos, youtubeUrl } from "../lib/view.ts";
import s from "./PlayerPage.module.css";

export function PlayerPage() {
  const { id = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { status } = useFeed();
  const { videos, games } = useVisibleVideos();
  const isNew = useIsNew();
  const isSeen = useIsSeen();
  const now = useNow(60_000);
  const frame = useRef<HTMLIFrameElement>(null);
  const [open, setOpen] = useState(false);

  const item = findItem(videos, id);
  const background = (location.state as BgState)?.background;
  const close = useCallback(() => (background ? navigate(-1) : navigate("/")), [background, navigate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [close]);

  // Opening the player marks the video as seen.
  useEffect(() => {
    if (item) markSeen(allIds(item));
  }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!item) {
    return (
      <div className={s.overlay} role="dialog" aria-modal="true" aria-label="Player">
        <TopBar close={close} />
        <p className={`empty ${s.missing}`}>{status === "loading" ? "Loading…" : "This video is no longer in the feed (older than 30 days, or removed)."}</p>
      </div>
    );
  }

  const game = games.get(item.game);
  const requested = (params.get("lang") === "jp" ? "jp" : "en") as Lang;
  const { lang, v } = pickVariant(item, requested);
  const setLang = (l: Lang) =>
    setParams(
      (p) => {
        p.set("lang", l);
        return p;
      },
      { replace: true, state: location.state },
    );
  const seen = isSeen(item);
  const more = videos.filter((x) => x.game === item.game && x.id !== item.id).slice(0, 6);
  const embeddable = v.embeddable !== false;
  const seek = (t: number) => {
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "seekTo", args: [t, true] }), "*");
    frame.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func: "playVideo", args: [] }), "*");
  };
  const meta = [v.channelTitle, `${ago(v.publishedAt, now)} ago`, duration(v.durationSec)].filter(Boolean).join(" · ");

  return (
    <div className={s.overlay} role="dialog" aria-modal="true" aria-label={`Player: ${v.title}`}>
      <TopBar close={close} />
      <div className={s.layout}>
        <section aria-label="Now playing" className={s.main}>
          <div className={s.video}>
            {embeddable ? (
              <iframe
                ref={frame}
                key={v.videoId}
                src={`https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1&rel=0&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}`}
                title={v.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write"
                allowFullScreen
              />
            ) : (
              <Thumb game={game} v={v} codeSize={140} className={s.noEmbed}>
                <a className={`btn-outline ${s.noEmbedBtn}`} href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer">
                  This video can only be watched on YouTube <IconExternal />
                </a>
              </Thumb>
            )}
          </div>

          <div className={s.tags}>
            <GameTag game={game}>{item.game}</GameTag>
            <span className="tag-type">{TYPE_TAG[item.type]}</span>
            <span className={s.meta}>{meta}</span>
          </div>
          <h1 className={s.title}>{v.title}</h1>

          <div className={s.actions}>
            {hasBoth(item) ? (
              <div className={s.audio}>
                <span className="label">Audio</span>
                <LangToggle value={lang} onChange={setLang} />
              </div>
            ) : null}
            <span className={s.spacer} />
            <button type="button" className="btn-outline btn-sm" aria-pressed={seen} onClick={() => (seen ? markUnseen(allIds(item)) : markSeen(allIds(item)))}>
              <IconCheck />
              {seen ? "Seen" : "Mark seen"}
            </button>
            <a className="btn-outline btn-sm" href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer">
              Open on YouTube <IconExternal />
            </a>
          </div>

          {v.description || v.chapters?.length ? (
            <div className={s.desc}>
              <span className="label">Description</span>
              {v.description ? <p className={open ? s.descText : `${s.descText} ${s.clamp}`}>{linkify(v.description)}</p> : null}
              {v.chapters?.length ? (
                <div className={s.chapters}>
                  <span className="label">Chapters</span>
                  {v.chapters.map((c) => (
                    <button key={c.t} type="button" className={s.chapter} onClick={() => seek(c.t)} disabled={!embeddable}>
                      <span className="num">{duration(c.t) || "0:00"}</span>
                      <span>{c.label}</span>
                    </button>
                  ))}
                </div>
              ) : null}
              {v.description && v.description.length > 240 ? (
                <button type="button" className={s.more} onClick={() => setOpen((o) => !o)} aria-expanded={open}>
                  {open ? "SHOW LESS" : "SHOW MORE"}
                </button>
              ) : null}
            </div>
          ) : null}
        </section>

        <aside aria-label={`More from ${game?.name ?? item.game}`} className={s.side}>
          <div className="section-head">
            <h2 className={s.sideTitle}>More from {game?.name ?? item.game}</h2>
            <span className="rule" />
          </div>
          {more.map((m) => (
            <VideoCard key={m.id} item={m} game={game} isNew={isNew(m)} now={now} layout="mini" />
          ))}
          <Link to={`/game/${item.game}`} className="btn-outline btn-sm">
            Open game page <IconNext />
          </Link>
        </aside>
      </div>
    </div>
  );
}

function TopBar({ close }: { close: () => void }) {
  return (
    <div className={s.top}>
      <button type="button" className={s.backBtn} onClick={close}>
        <IconBack size={16} /> BACK TO FEED
      </button>
      <span className={s.spacer} />
      <span className={`label ${s.esc}`}>Press Esc to close</span>
      <button type="button" className="icon-btn" onClick={close} aria-label="Close player">
        <IconClose />
      </button>
    </div>
  );
}

/** Plain text with clickable URLs. Never injects HTML. */
function linkify(text: string): ReactNode[] {
  const parts = text.split(/(https?:\/\/[^\s<>"]+)/g);
  return parts.map((p, i) =>
    i % 2 ? (
      <a key={i} href={p} target="_blank" rel="noopener noreferrer">
        {p}
      </a>
    ) : (
      p
    ),
  );
}
