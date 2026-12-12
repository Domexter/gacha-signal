// Add/edit one game: name, id, color, status, EN/JP channel (UC… id or @handle), subreddit + flairs.
import { useEffect, useRef, useState } from "react";
import { CHANNEL_ID_RE, Game, GAME_STATUSES, HANDLE_RE, type Channel } from "../../shared/schema.ts";
import { STATUS_LABEL } from "../lib/games.ts";
import { IconClose } from "./icons.tsx";
import s from "./GameEditDialog.module.css";

type Form = {
  id: string;
  name: string;
  studio: string;
  color: string;
  status: Game["status"];
  en: string;
  jp: string;
  sub: string;
  flairs: string;
  hidden: boolean;
};

const chText = (c?: Channel) => c?.handle ?? c?.channelId ?? "";

function toForm(g: Game | null): Form {
  const r = g?.subreddits[0];
  return {
    id: g?.id ?? "",
    name: g?.name ?? "",
    studio: g?.studio ?? "",
    color: g?.color ?? "#9A9A9A",
    status: g?.status ?? "playing",
    en: chText(g?.channels.find((c) => c.lang === "en")),
    jp: chText(g?.channels.find((c) => c.lang === "jp")),
    sub: r?.name ?? "",
    flairs: r?.flairs.join(", ") ?? "Official, News",
    hidden: !!g?.hidden,
  };
}

/** Keep the UC id when the handle didn't change, so the job doesn't have to resolve it again. */
function toChannel(lang: "en" | "jp", text: string, prev?: Channel): Channel | null {
  const t = text.trim().replace(/^https?:\/\/(www\.)?youtube\.com\/(channel\/)?/, "");
  if (!t) return null;
  if (CHANNEL_ID_RE.test(t)) return { lang, channelId: t };
  const handle = t.startsWith("@") ? t : `@${t}`;
  if (prev?.handle === handle && prev.channelId) return { lang, channelId: prev.channelId, handle };
  return { lang, handle };
}

export function GameEditDialog({
  game,
  existingIds,
  onClose,
  onSave,
  onDelete,
}: {
  game: Game | null;
  existingIds: string[];
  onClose: () => void;
  onSave: (g: Game) => void;
  onDelete?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [f, setF] = useState<Form>(() => toForm(game));
  const [errors, setErrors] = useState<string[]>([]);

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  function submit() {
    const errs: string[] = [];
    const prevCh = (lang: "en" | "jp") => game?.channels.find((c) => c.lang === lang);
    const channels = [toChannel("en", f.en, prevCh("en")), toChannel("jp", f.jp, prevCh("jp"))].filter((c): c is Channel => !!c);
    for (const c of channels) if (c.handle && !c.channelId && !HANDLE_RE.test(c.handle)) errs.push(`${c.lang.toUpperCase()} channel: use a @handle or a UC… channel id`);
    const id = f.id.trim().toUpperCase();
    if (existingIds.includes(id)) errs.push(`The id ${id} is already used`);
    const sub = f.sub.trim().replace(/^\/?r\//i, "");
    const next = {
      ...(game ?? {}),
      id,
      name: f.name.trim(),
      studio: f.studio.trim() || undefined,
      color: f.color.toUpperCase(),
      status: f.status,
      channels,
      subreddits: sub ? [{ name: sub, flairs: f.flairs.split(",").map((x) => x.trim()).filter(Boolean) }, ...(game?.subreddits.slice(1) ?? [])] : [],
      hidden: f.hidden || undefined,
    };
    const parsed = Game.safeParse(next);
    if (!parsed.success) errs.push(...parsed.error.issues.map((i) => `${i.path.join(".") || "game"}: ${i.message}`));
    setErrors(errs);
    if (!errs.length && parsed.success) onSave(parsed.data);
  }

  return (
    <dialog ref={ref} className={s.dialog} onClose={onClose} aria-labelledby="edit-title">
      <form
        method="dialog"
        className={s.form}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className={s.head}>
          <h2 id="edit-title" className={s.title}>
            {game ? `Edit ${game.name}` : "Add game"}
          </h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={() => ref.current?.close()}>
            <IconClose />
          </button>
        </div>

        <div className={s.grid}>
          <label className={`${s.field} ${s.wide}`}>
            <span>Name</span>
            <input value={f.name} onChange={(e) => set("name", e.target.value)} required placeholder="Ananta" />
          </label>
          <label className={s.field}>
            <span>Code (1–6 letters)</span>
            <input value={f.id} onChange={(e) => set("id", e.target.value.toUpperCase())} required maxLength={6} placeholder="ANA" />
          </label>
          <label className={s.field}>
            <span>Color</span>
            <span className={s.colorRow}>
              <input type="color" value={f.color} onChange={(e) => set("color", e.target.value)} aria-label="Pick color" />
              <input value={f.color} onChange={(e) => set("color", e.target.value)} aria-label="Color hex" />
            </span>
          </label>
          <label className={s.field}>
            <span>Status</span>
            <select value={f.status} onChange={(e) => set("status", e.target.value as Game["status"])}>
              {GAME_STATUSES.map((x) => (
                <option key={x} value={x}>
                  {STATUS_LABEL[x]}
                </option>
              ))}
            </select>
          </label>
          <label className={s.field}>
            <span>Studio (optional)</span>
            <input value={f.studio} onChange={(e) => set("studio", e.target.value)} />
          </label>
          <label className={`${s.field} ${s.wide}`}>
            <span>EN channel: @handle or UC… id</span>
            <input value={f.en} onChange={(e) => set("en", e.target.value)} placeholder="@Ananta_Game" />
          </label>
          <label className={`${s.field} ${s.wide}`}>
            <span>JP channel: @handle or UC… id</span>
            <input value={f.jp} onChange={(e) => set("jp", e.target.value)} placeholder="@Ananta_JPN" />
          </label>
          <label className={s.field}>
            <span>Subreddit</span>
            <input value={f.sub} onChange={(e) => set("sub", e.target.value)} placeholder="r/…" />
          </label>
          <label className={s.field}>
            <span>Flairs to keep (comma separated)</span>
            <input value={f.flairs} onChange={(e) => set("flairs", e.target.value)} />
          </label>
          <label className={`${s.check} ${s.wide}`}>
            <input type="checkbox" checked={f.hidden} onChange={(e) => set("hidden", e.target.checked)} />
            Hide from the feed (keeps the config)
          </label>
        </div>

        <p className={s.help}>A @handle is turned into a channel id on the next sync. Settings shows “Not found” if it can't be resolved.</p>

        {errors.length ? (
          <ul className={s.errors} role="alert">
            {errors.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        ) : null}

        <div className={s.actions}>
          {onDelete ? (
            <button
              type="button"
              className={`btn-text ${s.delete}`}
              onClick={() => {
                if (confirm(`Remove ${game?.name} and its links from the config?`)) onDelete();
              }}
            >
              Remove game
            </button>
          ) : null}
          <span className={s.spacer} />
          <button type="button" className="btn-text" onClick={() => ref.current?.close()}>
            Cancel
          </button>
          <button type="submit" className="btn-outline btn-sm">
            Apply
          </button>
        </div>
      </form>
    </dialog>
  );
}
