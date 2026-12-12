// Redeem codes: active codes per game (copy, redeem, tick off), how to redeem, recently expired codes.
import { useState } from "react";
import { useSearchParams } from "react-router";
import type { Game, RedeemCode } from "../../shared/schema.ts";
import { GameTag, SectionHead } from "../components/bits.tsx";
import { IconCheck, IconCopy, IconExternal } from "../components/icons.tsx";
import { codeKey, codeKind, copyText, expiryTime, hideRedeemedStore, redeemUrl, setRedeemed, useCodes, useIsNewCode, useRedeemed } from "../lib/codes.ts";
import { useFeed } from "../lib/feed.tsx";
import { useConfig } from "../lib/games.ts";
import { ago, useNow } from "../lib/time.ts";
import { gameVar, useIsPhone } from "../lib/ui.ts";
import s from "./CodesPage.module.css";
import p from "./pages.module.css";

const DAY = 86400_000;
const fmtDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** "Ends in 3d" / "Ends in 5h" / "Last day Dec 13", plus whether it's under a day. */
function ending(c: RedeemCode, now: number): { text: string; soon: boolean; title?: string } {
  if (!c.expires) return { text: "No end date", soon: false };
  const left = expiryTime(c.expires) - now;
  const title = `Valid through ${fmtDay(c.expires)}`;
  if (left <= 0) return { text: "Ended", soon: true, title };
  if (left < DAY) return { text: `Ends in ${Math.max(1, Math.round(left / 3600_000))}h`, soon: true, title };
  return { text: `Ends in ${Math.floor(left / DAY)}d`, soon: false, title };
}

export function CodesPage() {
  const { feed, status, error } = useFeed();
  const config = useConfig();
  const { active, expired } = useCodes();
  const redeemed = useRedeemed();
  const hideRedeemed = hideRedeemedStore.use();
  // "Not redeemed" hides what was redeemed when you opened the page (or switched the filter on).
  // Codes you copy now stay put until you leave, so nothing vanishes under your finger.
  const [hiddenSet, setHiddenSet] = useState(() => new Set(redeemed));
  const showOnlyOpen = () => {
    setHiddenSet(new Set(redeemed));
    hideRedeemedStore.set(true);
  };
  const isNew = useIsNewCode();
  const now = useNow(60_000);
  const phone = useIsPhone();
  const [params, setParams] = useSearchParams();
  const filter = params.get("game") ?? "";

  if (status === "loading") return <p className={p.loading}>Loading codes…</p>;
  if (status === "error") return <p className="empty">Could not load the feed ({error}).</p>;

  const open = (g?: string) => active.filter((c) => (!g || c.game === g) && !redeemed.has(codeKey(c))).length;
  const withCodes = config.games.filter((g) => !g.hidden && (g.codes || active.some((c) => c.game === g.id)));
  const shownGames = withCodes.filter((g) => !filter || g.id === filter);
  const setFilter = (id: string) =>
    setParams(
      (x) => {
        if (id) x.set("game", id);
        else x.delete("game");
        return x;
      },
      { replace: true },
    );

  return (
    <>
      <div className={p.topbar}>
        <div className={p.titleBlock}>
          <span className="label">
            // {open()} to redeem{feed ? ` · checked ${ago(feed.generatedAt, now)} ago` : ""}
          </span>
          <h1 className={p.h1}>REDEEM CODES</h1>
        </div>
        <div className={`seg ${phone ? "seg-sm" : ""}`} role="group" aria-label="Redeemed codes">
          <button type="button" aria-pressed={!hideRedeemed} onClick={() => hideRedeemedStore.set(false)}>
            ALL
          </button>
          <button type="button" aria-pressed={hideRedeemed} onClick={showOnlyOpen}>
            NOT REDEEMED
          </button>
        </div>
      </div>

      <nav aria-label="Filter by game" className={s.filters}>
        <button type="button" className={s.filter} aria-pressed={!filter} onClick={() => setFilter("")}>
          All games <span className={s.n}>{open()}</span>
        </button>
        {withCodes.map((g) => (
          <button key={g.id} type="button" className={s.filter} aria-pressed={filter === g.id} onClick={() => setFilter(g.id)} style={gameVar(g.color)}>
            <span className="diamond" />
            {phone ? g.id : g.name}
            {open(g.id) ? <span className={s.n}>{open(g.id)}</span> : null}
          </button>
        ))}
      </nav>

      {shownGames.map((g, i) => (
        <GameCodes
          key={g.id}
          n={String(i + 1).padStart(2, "0")}
          game={g}
          active={active.filter((c) => c.game === g.id && !(hideRedeemed && hiddenSet.has(codeKey(c))))}
          hiddenCount={hideRedeemed ? active.filter((c) => c.game === g.id && hiddenSet.has(codeKey(c))).length : 0}
          expired={expired.filter((c) => c.game === g.id)}
          redeemed={redeemed}
          isNew={isNew}
          now={now}
        />
      ))}

      <p className={s.credit}>
        Codes are collected automatically every 30 minutes from{" "}
        <a href="https://hoyo-codes.seria.moe" target="_blank" rel="noopener noreferrer">
          hoyo-codes
        </a>{" "}
        (HoYoverse games; every code is tested on an Asia-server account, so a rare region-only code can still fail elsewhere) and{" "}
        <a href="https://gachafeed.moe" target="_blank" rel="noopener noreferrer">
          Gachafeed
        </a>{" "}
        (from official posts; not tested). Add your own in <code>config/codes.json</code>. Copying a code ticks it off as done (untick it if you didn’t redeem it); ticks are remembered on this device only.
      </p>
    </>
  );
}

function GameCodes({
  n,
  game,
  active,
  hiddenCount,
  expired,
  redeemed,
  isNew,
  now,
}: {
  n: string;
  game: Game;
  active: RedeemCode[];
  hiddenCount: number;
  expired: RedeemCode[];
  redeemed: Set<string>;
  isNew: (c: RedeemCode) => boolean;
  now: number;
}) {
  // Fixed order (newest first, undated last): ticking a code never moves it, so you can work down the list.
  const sorted = [...active].sort((a, b) => (b.added ?? "").localeCompare(a.added ?? "") || a.code.localeCompare(b.code));
  const url = game.codes?.redeemUrl;
  return (
    <section className={s.group} style={gameVar(game.color)} aria-labelledby={`codes-${game.id}`}>
      <SectionHead n={n} title={game.name} as="h2" id={`codes-${game.id}`}>
        <span className="tag-outline">{active.length + hiddenCount} active</span>
      </SectionHead>

      {sorted.length ? (
        <div className={s.grid}>
          {sorted.map((c) => (
            <CodeCard key={codeKey(c)} c={c} game={game} done={redeemed.has(codeKey(c))} isNew={isNew(c)} now={now} />
          ))}
        </div>
      ) : (
        <p className="empty">
          {hiddenCount ? `All ${hiddenCount} active codes redeemed.` : "No active codes right now. New ones usually come with version livestreams."}
        </p>
      )}

      <div className={s.foot}>
        <details className={s.details}>
          <summary className="label">How to redeem</summary>
          <ol className={s.steps}>
            {url ? <li>Tap Redeem: the official page opens with the code filled in. Log in, pick your server and character, then confirm.</li> : null}
            {(game.codes?.steps ?? []).map((st) => (
              <li key={st}>{st}</li>
            ))}
            {!url && !game.codes?.steps?.length ? <li>Redeem in the game: look for “Redemption code” or “Redeem” in the settings or account menu, then paste the code.</li> : null}
            <li>Rewards are sent to the in-game mailbox.</li>
          </ol>
          <ul className={s.notes}>
            {(game.codes?.notes ?? []).map((x) => (
              <li key={x}>{x}</li>
            ))}
            {(game.codes?.kinds ?? []).map((k) => (
              <li key={k.prefix}>{k.note ?? `Codes starting with ${k.prefix} are redeemed on the ${k.label} page, not in the game.`}</li>
            ))}
            <li>Each code works once per account. Copy rather than type: some codes are case-sensitive.</li>
          </ul>
        </details>

        {expired.length ? (
          <details className={s.details}>
            <summary className="label">Expired · {expired.length}</summary>
            <table className={s.expired}>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Rewards</th>
                  <th scope="col">Ended</th>
                </tr>
              </thead>
              <tbody>
                {expired.map((c) => (
                  <tr key={codeKey(c)}>
                    <td className={s.expCode}>{c.code}</td>
                    <td>{c.rewards ?? "—"}</td>
                    <td className={s.expDate}>{c.expires ? fmtDay(c.expires) : c.expiredAt ? new Date(c.expiredAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
        ) : null}
      </div>
    </section>
  );
}

function CodeCard({ c, game, done, isNew, now }: { c: RedeemCode; game: Game; done: boolean; isNew: boolean; now: number }) {
  const [copied, setCopied] = useState(false);
  const end = ending(c, now);
  const kind = codeKind(game, c);
  // Special codes (e.g. a web event) go to that event's page, one link per server, instead of the normal redeem page.
  const links = kind
    ? kind.links.map((l) => ({ label: l.label, url: l.url.replace("{code}", encodeURIComponent(c.code)) }))
    : (() => {
        const u = redeemUrl(game, c);
        return u ? [{ label: "Redeem", url: u }] : [];
      })();
  // Copying a code means you're redeeming it: tick it off too (untick with Done if you didn't).
  const copy = async () => {
    if (await copyText(c.code)) {
      setRedeemed(c, true);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <article className={s.card} data-done={done || undefined} aria-label={`${game.name} code ${c.code}`}>
      <div className={s.meta}>
        {isNew && !done ? <span className="badge-new">NEW</span> : null}
        <GameTag game={game} />
        {kind ? (
          <span className="tag-outline" title={kind.note}>
            {kind.label} · web
          </span>
        ) : null}
        {c.tested ? (
          <span className="tag-outline" title="Redeemed successfully on a test account">
            Tested
          </span>
        ) : null}
        <span className={s.end} data-soon={end.soon || undefined} title={end.title}>
          {end.text}
        </span>
      </div>
      <span className={c.code.length > 14 ? `${s.code} ${s.long}` : s.code}>{c.code}</span>
      <span className={s.rewards}>{c.rewards ?? <span className={s.dim}>Rewards not listed</span>}</span>
      <div className={s.actions}>
        <button type="button" className="btn-outline btn-sm" onClick={copy} aria-label={`Copy ${c.code}`}>
          {copied ? <IconCheck /> : <IconCopy />}
          {copied ? "Copied" : "Copy"}
        </button>
        {links.map((l) => (
          <a
            key={l.label}
            className="btn-outline btn-sm"
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            title={kind ? `${kind.label} page for ${l.label} servers` : undefined}
            onClick={() => void copy()}
          >
            {l.label} <IconExternal size={12} />
          </a>
        ))}
        <button
          type="button"
          className={`btn-text ${s.done}`}
          aria-pressed={done}
          aria-label={`Redeemed ${c.code}`}
          title={done ? "Redeemed on this account" : "Mark as redeemed"}
          onClick={() => setRedeemed(c, !done)}
        >
          <span className={s.box} aria-hidden="true">
            {done ? <IconCheck size={12} /> : null}
          </span>
          Done
        </button>
      </div>
    </article>
  );
}
