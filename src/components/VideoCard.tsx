import type { Game, VideoItem } from "../../shared/schema.ts";
import { markSeen } from "../lib/store.ts";
import { ago, duration, shortSchedule } from "../lib/time.ts";
import { usePlay } from "../lib/ui.ts";
import { allIds, hasBoth, pickVariant, TYPE_TAG, TYPE_TAG_SHORT, useCardLang, youtubeUrl } from "../lib/view.ts";
import { Corners, GameTag, LangToggle, Thumb } from "./bits.tsx";
import { IconExternal, IconPlay } from "./icons.tsx";
import s from "./VideoCard.module.css";

/**
 * One video (or an EN/JP pair). `layout="grid"` is the desktop card, `"row"` the phone list card,
 * `"mini"` the "More from" list in the player. `hideGame` drops the game tag on a game's own page.
 */
export function VideoCard({
  item,
  game,
  isNew,
  now,
  layout = "grid",
  hideGame,
}: {
  item: VideoItem;
  game?: Game;
  isNew: boolean;
  now: number;
  layout?: "grid" | "row" | "mini";
  hideGame?: boolean;
}) {
  const [lang, setLang] = useCardLang(item);
  const play = usePlay();
  const { v } = pickVariant(item, lang);
  const both = hasBoth(item);
  const title = v.title;
  const label = `Play: ${title}`;

  const badge =
    item.live === "live" ? (
      <span className={`${s.dur} ${s.live}`}>
        <span className="dot-live" /> LIVE
      </span>
    ) : item.live === "upcoming" && item.scheduledStart ? (
      <span className={s.dur}>{shortSchedule(item.scheduledStart)}</span>
    ) : v.durationSec ? (
      <span className={`${s.dur} num`}>{duration(v.durationSec)}</span>
    ) : null;

  if (layout === "mini") {
    return (
      <button type="button" className={s.mini} onClick={() => play(item, lang, "inline", true)} aria-label={label}>
        <Thumb game={game} v={v} codeSize={22} className={s.miniThumb}>
          {badge}
        </Thumb>
        <span className={s.miniBody}>
          <span className={s.miniMeta}>
            {TYPE_TAG[item.type]} · {ago(item.publishedAt, now)}
          </span>
          <span className={s.miniTitle}>{title}</span>
        </span>
      </button>
    );
  }

  if (layout === "row") {
    return (
      <article className={s.row}>
        <button type="button" className={s.rowThumbBtn} onClick={() => play(item, lang)} aria-label={label}>
          <Thumb game={game} v={v} codeSize={26} className={s.rowThumb}>
            {badge}
            {isNew ? <span className={`badge-new ${s.rowNew}`}>NEW</span> : null}
          </Thumb>
        </button>
        <div className={s.rowBody}>
          <div className={s.meta}>
            {hideGame ? null : <GameTag game={game}>{item.game}</GameTag>}
            <span className="tag-type">{TYPE_TAG_SHORT[item.type]}</span>
            <span className={s.ago}>{ago(item.publishedAt, now)}</span>
          </div>
          <button type="button" className={s.rowTitle} onClick={() => play(item, lang)}>
            {title}
          </button>
          {both ? (
            <div className={s.rowLang}>
              <LangToggle value={lang} onChange={setLang} small />
            </div>
          ) : null}
        </div>
      </article>
    );
  }

  return (
    <article className={s.card}>
      <Thumb game={game} v={v}>
        <Corners />
        {isNew ? <span className={`badge-new ${s.new}`}>NEW</span> : null}
        {badge}
        <button type="button" className={s.play} onClick={() => play(item, lang)} aria-label={label}>
          <IconPlay />
        </button>
      </Thumb>
      <div className={s.body}>
        <div className={s.meta}>
          {hideGame ? null : <GameTag game={game}>{item.game}</GameTag>}
          <span className="tag-type">{TYPE_TAG[item.type]}</span>
          <span className={s.ago}>{ago(item.publishedAt, now)}</span>
        </div>
        <button type="button" className={s.title} onClick={() => play(item, lang)}>
          {title}
        </button>
        <div className={s.foot}>
          <span className={s.channel}>{v.channelTitle}</span>
          {both ? <LangToggle value={lang} onChange={setLang} small /> : null}
          <a
            className={s.yt}
            href={youtubeUrl(v.videoId)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Open on YouTube: ${title}`}
            onClick={() => markSeen(allIds(item))}
          >
            <IconExternal size={13} />
          </a>
        </div>
      </div>
    </article>
  );
}
