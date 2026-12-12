// Settings: local preferences, plus games/channels/links committed to config/games.json via the GitHub API.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { GamesConfig, type Game, type Link as LinkT, type SourceStatus } from "../../shared/schema.ts";
import { GameEditDialog } from "../components/GameEditDialog.tsx";
import { IconBack, IconCheck, IconClose, IconEdit, IconPlus, IconWarn } from "../components/icons.tsx";
import { SectionHead } from "../components/bits.tsx";
import { useFeed } from "../lib/feed.tsx";
import { configStore, STATUS_LABEL, useConfig } from "../lib/games.ts";
import { checkConnection, connStore, dispatchSync, GitHubError, loadRemoteConfig, saveRemoteConfig } from "../lib/github.ts";
import { prefs, type Prefs } from "../lib/store.ts";
import { ago, useNow } from "../lib/time.ts";
import { gameVar } from "../lib/ui.ts";
import s from "./SettingsPage.module.css";

const SECTIONS = [
  { id: "general", label: "General" },
  { id: "games", label: "Games and channels" },
  { id: "links", label: "Links" },
  { id: "sync", label: "Sync and connection" },
] as const;

type Msg = { kind: "ok" | "error"; text: string } | null;

export function SettingsPage() {
  const savedPrefs = prefs.use();
  const savedConfig = useConfig();
  const conn = connStore.use();
  const { feed, reload } = useFeed();
  const now = useNow(30_000);
  const [params] = useSearchParams();

  const [draftPrefs, setDraftPrefs] = useState<Prefs>(savedPrefs);
  const [base, setBase] = useState<{ config: GamesConfig; sha?: string }>({ config: savedConfig });
  const [draft, setDraft] = useState<GamesConfig>(savedConfig);
  const [editing, setEditing] = useState<{ game: Game | null; index: number } | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState<string>("general");
  const canWrite = !!(conn.token && conn.repo);

  // With a token, start from the config as it is on GitHub right now (and remember its sha).
  useEffect(() => {
    if (!canWrite) return;
    let stop = false;
    loadRemoteConfig(conn)
      .then((r) => {
        if (stop) return;
        setBase({ config: r.config, sha: r.sha });
        setDraft(r.config);
        configStore.set(r.config);
      })
      .catch((e) => !stop && setMsg({ kind: "error", text: `Could not read config/games.json from GitHub: ${e.message}` }));
    return () => {
      stop = true;
    };
  }, [conn.token, conn.repo]); // eslint-disable-line react-hooks/exhaustive-deps

  // Deep link from the game page's EDIT (…?section=links).
  useEffect(() => {
    const id = params.get("section");
    if (id) document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [params]);

  const changes = useMemo(() => diffCount(savedPrefs, draftPrefs, base.config, draft), [savedPrefs, draftPrefs, base.config, draft]);
  const configChanged = JSON.stringify(base.config) !== JSON.stringify(draft);
  const sourceStatus = (gameId: string, lang: "en" | "jp") => feed?.sources.find((x) => x.game === gameId && x.kind === "youtube" && x.lang === lang);

  async function save() {
    setMsg(null);
    prefs.set(draftPrefs);
    if (!configChanged) {
      setMsg({ kind: "ok", text: "Saved on this device." });
      return;
    }
    const parsed = GamesConfig.safeParse(draft);
    if (!parsed.success) {
      setMsg({ kind: "error", text: `Not saved: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` });
      return;
    }
    if (!canWrite || !base.sha) {
      setMsg({ kind: "error", text: "Games and links are saved to GitHub: connect a token under Sync and connection first." });
      return;
    }
    setBusy(true);
    try {
      const sha = await saveRemoteConfig(conn, parsed.data, base.sha, commitMessage(base.config, parsed.data));
      setBase({ config: parsed.data, sha });
      configStore.set(parsed.data);
      setMsg({ kind: "ok", text: "Committed config/games.json. The feed rebuilds in about 2 minutes." });
    } catch (e) {
      if (e instanceof GitHubError && e.status === 409)
        setMsg({ kind: "error", text: "The config changed on GitHub since this page loaded. Reload the page and make your changes again." });
      else setMsg({ kind: "error", text: `Not saved: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  const go = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className={s.page}>
      <nav aria-label="Settings sections" className={s.nav}>
        <Link to="/" className={s.back}>
          <IconBack /> BACK TO FEED
        </Link>
        <span className={`label ${s.navLabel}`}>// Settings</span>
        {SECTIONS.map((x) => (
          <button key={x.id} type="button" className={s.navItem} aria-current={active === x.id ? "true" : undefined} onClick={() => go(x.id)}>
            {x.label}
            {x.id === "sync" && feed?.errors.length ? <span className="dot-live" aria-label={`${feed.errors.length} warnings`} /> : null}
          </button>
        ))}
      </nav>

      <div className={s.content}>
        <div className={s.head}>
          <div className={s.headTitle}>
            <span className="label">// System</span>
            <h1 className={s.h1}>SETTINGS</h1>
          </div>
          <span className={s.unsaved} aria-live="polite">
            {changes ? `${changes} unsaved change${changes > 1 ? "s" : ""}` : "No unsaved changes"}
            {configChanged ? " · saving commits the game config to GitHub" : ""}
          </span>
          <button type="button" className="btn-cta" onClick={save} disabled={!changes || busy}>
            {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
        {msg ? (
          <p className={msg.kind === "ok" ? s.ok : s.err} role={msg.kind === "error" ? "alert" : "status"}>
            {msg.text}
          </p>
        ) : null}

        {/* 01 GENERAL */}
        <section id="general" aria-labelledby="h-general" className={s.section}>
          <SectionHeadId id="h-general" n="01" title="General" />
          <div className={s.cards}>
            <div className={s.card}>
              <span className={s.cardTitle}>Default audio</span>
              <span className={s.cardText}>Which version a paired card shows first.</span>
              <div className="seg" role="group" aria-label="Default audio">
                {(["en", "jp"] as const).map((l) => (
                  <button key={l} type="button" aria-pressed={draftPrefs.defaultLang === l} onClick={() => setDraftPrefs({ ...draftPrefs, defaultLang: l })}>
                    {l.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className={s.card}>
              <span className={s.cardTitle}>Play videos</span>
              <span className={s.cardText}>What a click on a card does. The other option stays one tap away.</span>
              <div className="seg" role="group" aria-label="Play videos">
                <button type="button" aria-pressed={draftPrefs.playMode === "inline"} onClick={() => setDraftPrefs({ ...draftPrefs, playMode: "inline" })}>
                  IN THE APP
                </button>
                <button type="button" aria-pressed={draftPrefs.playMode === "youtube"} onClick={() => setDraftPrefs({ ...draftPrefs, playMode: "youtube" })}>
                  ON YOUTUBE
                </button>
              </div>
            </div>
            <div className={s.card}>
              <span className={s.cardTitle}>Feed content</span>
              <label className={s.check}>
                <input type="checkbox" checked={draftPrefs.showShorts} onChange={(e) => setDraftPrefs({ ...draftPrefs, showShorts: e.target.checked })} />
                Show Shorts
              </label>
              <label className={s.check}>
                <input type="checkbox" checked={draftPrefs.showReddit} onChange={(e) => setDraftPrefs({ ...draftPrefs, showReddit: e.target.checked })} />
                Show official Reddit posts
              </label>
            </div>
          </div>
        </section>

        {/* 02 GAMES */}
        <section id="games" aria-labelledby="h-games" className={s.section}>
          <SectionHeadId id="h-games" n="02" title="Games and channels">
            <button type="button" className="btn-outline btn-sm" disabled={!canWrite} onClick={() => setEditing({ game: null, index: -1 })}>
              <IconPlus /> Add game
            </button>
          </SectionHeadId>
          {!canWrite ? <ReadOnlyHint /> : null}
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "22%" }}>GAME</th>
                  <th scope="col" style={{ width: "11%" }}>STATUS</th>
                  <th scope="col" style={{ width: "19%" }}>EN CHANNEL</th>
                  <th scope="col" style={{ width: "19%" }}>JP CHANNEL</th>
                  <th scope="col" style={{ width: "17%" }}>SUBREDDIT</th>
                  <th scope="col" style={{ width: "6%" }}>SHOW</th>
                  <th scope="col" style={{ width: "6%" }}>
                    <span className="sr-only">Edit</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.games.map((g, i) => (
                  <tr key={g.id + i}>
                    <th scope="row">
                      <span className={s.gameCell} style={gameVar(g.color)}>
                        <span className="diamond" />
                        {g.name}
                      </span>
                    </th>
                    <td>
                      <span className="tag-outline">{STATUS_LABEL[g.status]}</span>
                    </td>
                    {(["en", "jp"] as const).map((lang) => (
                      <td key={lang}>
                        <ChannelCell ch={g.channels.find((c) => c.lang === lang)} status={sourceStatus(g.id, lang)} />
                      </td>
                    ))}
                    <td>{g.subreddits.length ? g.subreddits.map((r) => `r/${r.name}`).join(", ") : <span className={s.dim}>Not set</span>}</td>
                    <td>
                      <input
                        type="checkbox"
                        className={s.box}
                        checked={!g.hidden}
                        disabled={!canWrite}
                        aria-label={`Show ${g.name}`}
                        onChange={(e) => setDraft(updateGame(draft, i, { ...g, hidden: e.target.checked ? undefined : true }))}
                      />
                    </td>
                    <td>
                      <button type="button" className={s.rowBtn} aria-label={`Edit ${g.name}`} disabled={!canWrite} onClick={() => setEditing({ game: g, index: i })}>
                        <IconEdit />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className={s.note}>Channel changes take effect on the next sync, about 2 minutes after saving. Status shows the result of the last sync.</span>
        </section>

        {/* 03 LINKS */}
        <section id="links" aria-labelledby="h-links" className={s.section}>
          <SectionHeadId id="h-links" n="03" title="Links">
            <button
              type="button"
              className="btn-outline btn-sm"
              disabled={!canWrite}
              onClick={() => setDraft({ ...draft, links: [...draft.links, { label: "", url: "https://" }] })}
            >
              <IconPlus /> Add link
            </button>
          </SectionHeadId>
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: "28%" }}>LABEL</th>
                  <th scope="col" style={{ width: "44%" }}>URL</th>
                  <th scope="col" style={{ width: "20%" }}>SHOWN ON</th>
                  <th scope="col" style={{ width: "8%" }}>
                    <span className="sr-only">Remove</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {draft.links.map((l, i) => (
                  <tr key={i}>
                    <th scope="row">
                      <input className={s.input} value={l.label} disabled={!canWrite} aria-label="Label" onChange={(e) => setDraft(updateLink(draft, i, { ...l, label: e.target.value }))} />
                    </th>
                    <td>
                      <input className={s.input} value={l.url} disabled={!canWrite} aria-label="URL" inputMode="url" onChange={(e) => setDraft(updateLink(draft, i, { ...l, url: e.target.value }))} />
                    </td>
                    <td>
                      <select className={s.input} value={l.game ?? ""} disabled={!canWrite} aria-label="Shown on" onChange={(e) => setDraft(updateLink(draft, i, { ...l, game: e.target.value || undefined }))}>
                        <option value="">All games</option>
                        {draft.games.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button type="button" className={s.rowBtn} disabled={!canWrite} aria-label={`Remove ${l.label || "link"}`} onClick={() => setDraft({ ...draft, links: draft.links.filter((_, k) => k !== i) })}>
                        <IconClose size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <span className={s.note}>Links live in the game config, so every device sees the same list.</span>
        </section>

        {/* 04 SYNC */}
        <section id="sync" aria-labelledby="h-sync" className={s.section}>
          <SectionHeadId id="h-sync" n="04" title="Sync and connection" />
          <div className={s.cards}>
            <SyncCard canWrite={canWrite} lastSync={feed ? `${ago(feed.generatedAt, now)} ago` : "never"} onReload={reload} />
            <TokenCard />
            <div className={s.card}>
              <div className={s.warnHead}>
                {feed?.errors.length ? <span className="dot-live" /> : null}
                <span className="label">
                  {feed?.errors.length ? `${feed.errors.length} warning${feed.errors.length > 1 ? "s" : ""} from last sync` : "No warnings from last sync"}
                </span>
              </div>
              {feed?.errors.map((e, i) => (
                <span key={i} className={s.warn}>
                  {e.source} · {e.message}
                </span>
              ))}
            </div>
          </div>
        </section>
      </div>

      {editing ? (
        <GameEditDialog
          game={editing.game}
          existingIds={draft.games.filter((_, i) => i !== editing.index).map((g) => g.id)}
          onClose={() => setEditing(null)}
          onSave={(g) => {
            setDraft(editing.index < 0 ? { ...draft, games: [...draft.games, g] } : updateGame(draft, editing.index, g));
            setEditing(null);
          }}
          onDelete={
            editing.index < 0
              ? undefined
              : () => {
                  const id = draft.games[editing.index].id;
                  setDraft({ games: draft.games.filter((_, i) => i !== editing.index), links: draft.links.filter((l) => l.game !== id) });
                  setEditing(null);
                }
          }
        />
      ) : null}
    </div>
  );
}

function SectionHeadId({ id, ...rest }: { id: string; n: string; title: string; children?: ReactNode }) {
  return (
    <div id={id}>
      <SectionHead {...rest} />
    </div>
  );
}

function ReadOnlyHint() {
  return <p className={s.hint}>Read-only on this device. Connect a GitHub token under Sync and connection to edit, or edit config/games.json in the repo.</p>;
}

function ChannelCell({ ch, status }: { ch?: Game["channels"][number]; status?: SourceStatus }) {
  if (!ch) return <span className={s.dim}>Not set</span>;
  const name = ch.handle ?? ch.channelId!;
  if (status?.status === "not_found")
    return (
      <span className={s.bad}>
        <IconWarn /> Not found <span className="sr-only">({name})</span>
      </span>
    );
  if (status?.status === "error")
    return (
      <span className={s.bad}>
        <IconWarn /> Error · {name}
      </span>
    );
  return (
    <span className={s.okCell} title={ch.channelId}>
      {status ? <IconCheck size={12} /> : null}
      <span className={s.ellipsis}>{name}</span>
      {status?.status === "stale" ? <span className={s.dim}> · quiet</span> : null}
    </span>
  );
}

function SyncCard({ canWrite, lastSync, onReload }: { canWrite: boolean; lastSync: string; onReload: () => void }) {
  const conn = connStore.use();
  const [state, setState] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className={s.card}>
      <span className="label">Feed</span>
      <span className={s.cardTitle}>Last sync {lastSync}</span>
      <span className={s.cardText}>Runs about every 30 minutes on GitHub Actions.</span>
      <div className={s.row}>
        <button
          type="button"
          className="btn-outline btn-sm"
          disabled={!canWrite || busy}
          onClick={async () => {
            setBusy(true);
            try {
              await dispatchSync(conn);
              setState({ kind: "ok", text: "Sync started. New data in about 2 minutes." });
              setTimeout(onReload, 150_000);
            } catch (e) {
              setState({ kind: "error", text: (e as Error).message });
            } finally {
              setBusy(false);
            }
          }}
        >
          Sync now
        </button>
        <button type="button" className="btn-text" onClick={onReload}>
          Reload feed
        </button>
      </div>
      {state ? <span className={state.kind === "ok" ? s.okText : s.errText}>{state.text}</span> : null}
    </div>
  );
}

function TokenCard() {
  const conn = connStore.use();
  const [editing, setEditing] = useState(!conn.token);
  const [token, setToken] = useState("");
  const [repo, setRepo] = useState(conn.repo);
  const [state, setState] = useState<Msg>(null);
  const tokenRef = useRef<HTMLInputElement>(null);

  async function connect() {
    const next = { token: token.trim(), repo: repo.trim() };
    setState(null);
    try {
      const r = await checkConnection(next);
      if (!r.canPush) throw new Error("This token can read the repo but not write to it (needs Contents: read and write).");
      connStore.set(next);
      setEditing(false);
      setToken("");
      setState({ kind: "ok", text: `Connected to ${r.fullName}.` });
    } catch (e) {
      setState({ kind: "error", text: e instanceof GitHubError && e.status === 401 ? "GitHub rejected the token." : (e as Error).message });
    }
  }

  return (
    <div className={s.card}>
      <span className="label">GitHub</span>
      <span className={s.cardTitle}>{conn.token ? `Connected · ${conn.repo}` : "Not connected"}</span>
      <span className={s.cardText}>
        A fine-grained token for this one repo (Contents and Actions: read and write). Stored on this device only. Used to save the game config and start a sync.
      </span>
      {editing ? (
        <form
          className={s.tokenForm}
          onSubmit={(e) => {
            e.preventDefault();
            connect();
          }}
        >
          <label className={s.field}>
            <span>Repository (owner/name)</span>
            <input className={s.input} value={repo} onChange={(e) => setRepo(e.target.value)} placeholder="owner/gacha-signal" required pattern="[\w.\-]+/[\w.\-]+" />
          </label>
          <label className={s.field}>
            <span>Token</span>
            <input ref={tokenRef} className={s.input} type="password" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" required autoComplete="off" />
          </label>
          <div className={s.row}>
            <button type="submit" className="btn-outline btn-sm">
              Connect
            </button>
            {conn.token ? (
              <button type="button" className="btn-text" onClick={() => setEditing(false)}>
                Cancel
              </button>
            ) : null}
          </div>
        </form>
      ) : (
        <div className={s.row}>
          <button type="button" className="btn-outline btn-sm" onClick={() => setEditing(true)}>
            Change token
          </button>
          <button
            type="button"
            className="btn-text"
            onClick={() => {
              connStore.set({ ...conn, token: "" });
              setEditing(true);
            }}
          >
            Disconnect
          </button>
        </div>
      )}
      {state ? <span className={state.kind === "ok" ? s.okText : s.errText}>{state.text}</span> : null}
    </div>
  );
}

/* ---------- helpers ---------- */

function updateGame(cfg: GamesConfig, i: number, g: Game): GamesConfig {
  const oldId = cfg.games[i].id;
  return {
    games: cfg.games.map((x, k) => (k === i ? g : x)),
    // Renaming a game id moves its links along.
    links: oldId === g.id ? cfg.links : cfg.links.map((l) => (l.game === oldId ? { ...l, game: g.id } : l)),
  };
}
function updateLink(cfg: GamesConfig, i: number, l: LinkT): GamesConfig {
  return { ...cfg, links: cfg.links.map((x, k) => (k === i ? l : x)) };
}

function diffCount(p0: Prefs, p1: Prefs, c0: GamesConfig, c1: GamesConfig): number {
  let n = (Object.keys(p0) as (keyof Prefs)[]).filter((k) => p0[k] !== p1[k]).length;
  const byId0 = new Map(c0.games.map((g) => [g.id, JSON.stringify(g)]));
  const ids1 = new Set(c1.games.map((g) => g.id));
  for (const g of c1.games) if (byId0.get(g.id) !== JSON.stringify(g)) n++;
  for (const id of byId0.keys()) if (!ids1.has(id)) n++;
  const l0 = c0.links.map((l) => JSON.stringify(l));
  const l1 = c1.links.map((l) => JSON.stringify(l));
  n += l1.filter((x) => !l0.includes(x)).length + l0.filter((x) => !l1.includes(x)).length;
  return n;
}

function commitMessage(a: GamesConfig, b: GamesConfig): string {
  const before = new Map(a.games.map((g) => [g.id, JSON.stringify(g)]));
  const after = new Set(b.games.map((g) => g.id));
  const parts: string[] = [];
  const added = b.games.filter((g) => !before.has(g.id)).map((g) => g.id);
  const changed = b.games.filter((g) => before.has(g.id) && before.get(g.id) !== JSON.stringify(g)).map((g) => g.id);
  const removed = [...before.keys()].filter((id) => !after.has(id));
  if (added.length) parts.push(`add ${added.join(", ")}`);
  if (changed.length) parts.push(`update ${changed.join(", ")}`);
  if (removed.length) parts.push(`remove ${removed.join(", ")}`);
  if (JSON.stringify(a.links) !== JSON.stringify(b.links)) parts.push("update links");
  return `settings: ${parts.join("; ") || "update config"}`;
}
