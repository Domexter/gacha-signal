// Small shared pieces: tags, thumbnail, EN|JP toggle, type tabs, remind button, section head.
import type { ReactNode } from "react";
import type { Game, Lang, Variant, VideoItem, VideoType } from "../../shared/schema.ts";
import { buildIcs, downloadIcs } from "../lib/ics.ts";
import { gameVar } from "../lib/ui.ts";
import { pickVariant, TYPE_TABS, youtubeUrl } from "../lib/view.ts";
import { IconBell } from "./icons.tsx";
import s from "./bits.module.css";

export function GameTag({ game, children }: { game?: Game; children?: ReactNode }) {
  return (
    <span className="tag-game" style={gameVar(game?.color ?? "#EDEDED")}>
      {children ?? game?.id}
    </span>
  );
}

/** Real thumbnail over the game's hatch pattern (the hatch shows while loading or if there's none). */
export function Thumb({
  game,
  v,
  codeSize = 54,
  className,
  children,
}: {
  game?: Game;
  v?: Variant;
  codeSize?: number;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={`${s.thumb} hatch ${className ?? ""}`} style={gameVar(game?.color ?? "#888888")}>
      <span className={s.code} style={{ fontSize: codeSize }} aria-hidden="true">
        {game?.id}
      </span>
      {v?.thumbnail ? <img className={s.img} src={v.thumbnail} alt="" loading="lazy" decoding="async" /> : null}
      {children}
    </div>
  );
}

export function LangToggle({ value, onChange, small, label = "Audio version" }: { value: Lang; onChange: (l: Lang) => void; small?: boolean; label?: string }) {
  return (
    <div className={`seg ${small ? "seg-sm" : ""}`} role="group" aria-label={label}>
      {(["en", "jp"] as const).map((l) => (
        <button key={l} type="button" aria-pressed={value === l} onClick={() => onChange(l)}>
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

export function TypeTabs({
  value,
  onChange,
  short,
  counts,
}: {
  value: VideoType | "all";
  onChange: (t: VideoType | "all") => void;
  short?: boolean;
  counts?: Partial<Record<VideoType | "all", number>>;
}) {
  return (
    <div className={`tabs ${s.tabs}`} role="tablist" aria-label="Video type">
      {TYPE_TABS.map((t) => (
        <button key={t.key} type="button" role="tab" className="tab" aria-selected={value === t.key} onClick={() => onChange(t.key)}>
          {(short ? t.short : t.label).toUpperCase()}
          {counts?.[t.key] !== undefined ? <span className="sr-only"> ({counts[t.key]})</span> : null}
        </button>
      ))}
    </div>
  );
}

export function RemindButton({ item, game, lang, small }: { item: VideoItem; game?: Game; lang: Lang; small?: boolean }) {
  if (!item.scheduledStart) return null;
  const { v } = pickVariant(item, lang);
  const onClick = () =>
    downloadIcs(
      `${item.game}-${item.id}.ics`,
      buildIcs({
        uid: item.id,
        title: `${game?.name ?? item.game}: ${v.title}`,
        start: item.scheduledStart!,
        minutes: 60,
        url: youtubeUrl(v.videoId),
      }),
    );
  return (
    <button type="button" className={`btn-cta ${small ? "btn-sm" : ""}`} onClick={onClick} title="Adds a calendar event with a 10-minute alert">
      <IconBell size={small ? 14 : 16} />
      Remind me
    </button>
  );
}

/** ALL / NEW switch for video lists. */
export function NewOnlyToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="seg seg-sm" role="group" aria-label="Show videos">
      <button type="button" aria-pressed={!on} onClick={() => onChange(false)}>
        ALL
      </button>
      <button type="button" aria-pressed={on} onClick={() => onChange(true)} title="Only videos you haven't seen yet">
        NEW
      </button>
    </div>
  );
}

export function SectionHead({ n, title, children, as: H = "h2", id }: { n?: string; title: string; children?: ReactNode; as?: "h2" | "h3"; id?: string }) {
  return (
    <div className="section-head">
      {n ? <span className="n">{n}</span> : null}
      <H id={id}>{title}</H>
      <span className="rule" />
      {children}
    </div>
  );
}

export function Corners({ size = 12, inset = 10, color = "rgba(237,237,237,0.6)", which = "tl-bl" }: { size?: number; inset?: number; color?: string; which?: "tl-bl" | "tl-br" }) {
  const base = { position: "absolute" as const, width: size, height: size, pointerEvents: "none" as const };
  const b = `2px solid ${color}`;
  return (
    <>
      <span aria-hidden="true" style={{ ...base, top: inset, left: inset, borderTop: b, borderLeft: b }} />
      {which === "tl-bl" ? (
        <span aria-hidden="true" style={{ ...base, bottom: inset, left: inset, borderBottom: b, borderLeft: b }} />
      ) : (
        <span aria-hidden="true" style={{ ...base, bottom: inset, right: inset, borderBottom: b, borderRight: b }} />
      )}
    </>
  );
}
