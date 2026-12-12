// Next scheduled stream/premiere with a live countdown. Hidden when nothing is scheduled.
import type { Game, VideoItem } from "../../shared/schema.ts";
import { countdownClock, countdownParts, scheduleLabel, shortSchedule, useNow } from "../lib/time.ts";
import { gameVar, usePlay } from "../lib/ui.ts";
import { hasBoth, pickVariant, TYPE_TAG, useCardLang, youtubeUrl } from "../lib/view.ts";
import { GameTag, RemindButton, Thumb } from "./bits.tsx";
import { IconExternal, IconPlay } from "./icons.tsx";
import s from "./IncomingPanel.module.css";

export function IncomingPanel({ item, game, compact }: { item: VideoItem; game?: Game; compact?: boolean }) {
  const now = useNow(1000);
  const [lang] = useCardLang(item);
  const play = usePlay();
  const { v } = pickVariant(item, lang);
  const isLive = item.live === "live";
  const start = item.scheduledStart;
  const kind = item.type === "special_program" ? "Special Program" : TYPE_TAG[item.type];
  const streams = hasBoth(item) ? "EN + JP streams" : `${pickVariant(item, lang).lang.toUpperCase()} stream`;

  // One yellow action: Remind me before it starts, Watch live once it's on.
  const cta = isLive ? (
    <button type="button" className={`btn-cta ${compact ? "btn-sm" : ""}`} onClick={() => play(item, lang)}>
      <IconPlay size={14} />
      Watch live
    </button>
  ) : (
    <RemindButton item={item} game={game} lang={lang} small={compact} />
  );

  if (compact) {
    return (
      <section aria-label="Upcoming livestream" className={s.compact}>
        <div className={s.row}>
          <span className="label">{isLive ? "● Live now" : "▲ Incoming"}</span>
          <GameTag game={game}>{item.game}</GameTag>
          {start ? <span className={s.when}>{shortSchedule(start)}</span> : null}
        </div>
        <span className={s.ctitle}>{v.title}</span>
        <div className={s.row}>
          {isLive ? <span className={s.liveText}>ON AIR</span> : start ? <span className={`${s.clock} num`}>{countdownClock(start, now)}</span> : null}
          <span className={s.spacer} />
          {cta}
        </div>
      </section>
    );
  }

  const parts = start ? countdownParts(start, now) : null;
  return (
    <section aria-label="Upcoming livestream" className={`${s.hero} cut-lg`}>
      <div className={s.visual} style={gameVar(game?.color ?? "#888")}>
        <Thumb game={game} v={v} codeSize={84} className={s.thumb} />
        <span className={s.cornerTL} aria-hidden="true" />
        <span className={s.cornerBR} aria-hidden="true" />
        <span className={`badge-live ${s.status}`}>
          <span className="dot-live" />
          {isLive ? "LIVE" : "SCHEDULED"}
        </span>
      </div>
      <div className={s.info}>
        <div className={s.row}>
          <span className="label">
            {isLive ? "● Live now" : "▲ Incoming"} {kind}
          </span>
          <GameTag game={game}>{game?.name ?? item.game}</GameTag>
        </div>
        <h2 className={s.title}>{v.title}</h2>
        <div className={s.countRow}>
          {parts && !isLive ? (
            <div className={s.count} role="timer" aria-label={`Starts in ${parts.d} days ${parts.h} hours ${parts.m} minutes`}>
              {(
                [
                  [parts.d, "Days"],
                  [parts.h, "Hrs"],
                  [parts.m, "Min"],
                  [parts.s, "Sec"],
                ] as const
              ).map(([val, l]) => (
                <div key={l} className={s.unit} aria-hidden="true">
                  <span className={`${s.big} num`}>{val}</span>
                  <span className="label">{l}</span>
                </div>
              ))}
            </div>
          ) : null}
          <span className={s.when}>
            {start ? scheduleLabel(start) : ""} · {streams}
          </span>
        </div>
        <div className={s.actions}>
          {cta}
          <a className="btn-outline" href={youtubeUrl(v.videoId)} target="_blank" rel="noopener noreferrer">
            Open on YouTube
            <IconExternal />
          </a>
        </div>
      </div>
    </section>
  );
}
