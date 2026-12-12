// Desktop: left rail + content. Phone: header + content + bottom nav.
import type { ReactNode } from "react";
import { Link, NavLink, useLocation, useMatch } from "react-router";
import { useFeed } from "../lib/feed.tsx";
import { linksFor, useConfig } from "../lib/games.ts";
import { ago, useNow } from "../lib/time.ts";
import { gameVar, useIsPhone } from "../lib/ui.ts";
import { useIsNew, useVisibleVideos } from "../lib/view.ts";
import { useOpenCodeCount } from "../lib/codes.ts";
import { IconChat, IconDiamond, IconFeed, IconGear, IconLink, IconTicket, Logo } from "./icons.tsx";
import { RailLinks } from "./lists.tsx";
import s from "./AppShell.module.css";

export function AppShell({ children, bare }: { children: ReactNode; bare?: boolean }) {
  const phone = useIsPhone();
  const { sample } = useFeed();
  return (
    <div className={s.shell}>
      {phone ? <PhoneHeader /> : bare ? null : <GameRail />}
      <main className={bare && !phone ? `${s.main} ${s.bare}` : s.main}>
        {sample ? (
          <p className={s.sample} role="status">
            Sample data. Run <code>npm run fetch</code> for the real feed.
          </p>
        ) : null}
        {children}
      </main>
      {phone ? <BottomNav /> : null}
    </div>
  );
}

function useNewCounts() {
  const { videos } = useVisibleVideos();
  const isNew = useIsNew();
  const counts = new Map<string, number>();
  let total = 0;
  for (const v of videos)
    if (isNew(v)) {
      counts.set(v.game, (counts.get(v.game) ?? 0) + 1);
      total++;
    }
  return { counts, total };
}

function GameRail() {
  const config = useConfig();
  const { feed } = useFeed();
  const now = useNow(30_000);
  const { counts, total } = useNewCounts();
  const gameMatch = useMatch("/game/:id");
  const openCodes = useOpenCodeCount();
  const onFeed = useMatch("/") !== null;
  const games = config.games.filter((g) => !g.hidden);

  return (
    <nav aria-label="Games" className={s.rail}>
      <Link to="/" className={s.brand}>
        <Logo />
        <span className={s.brandText}>
          <span className={s.brandName}>GACHA SIGNAL</span>
          <span className={s.sync}>{feed ? `SYNC · ${ago(feed.generatedAt, now).toUpperCase()} AGO` : "SYNCING…"}</span>
        </span>
      </Link>

      <div className={s.group}>
        <span className={`label ${s.groupLabel}`}>// Titles</span>
        <NavLink to="/" end className={s.item} aria-current={onFeed ? "page" : undefined}>
          <span className="diamond" style={gameVar("#EDEDED")} />
          <span className={s.itemName}>All games</span>
          {total ? <span className={s.totalBadge}>{total}</span> : null}
        </NavLink>
        {games.map((g) => (
          <NavLink
            key={g.id}
            to={`/game/${g.id}`}
            className={s.item}
            aria-current={gameMatch?.params.id === g.id ? "page" : undefined}
            style={gameVar(g.color)}
          >
            <span className="diamond" />
            <span className={s.itemName}>{g.name}</span>
            {counts.get(g.id) ? (
              <span className={s.count}>
                {counts.get(g.id)}
                <span className="sr-only"> new</span>
              </span>
            ) : null}
          </NavLink>
        ))}
      </div>

      <div className={s.group}>
        <span className={`label ${s.groupLabel}`}>// Codes</span>
        <NavLink to="/codes" className={s.item}>
          <IconTicket />
          <span className={s.itemName}>Redeem codes</span>
          {openCodes ? (
            <span className={s.totalBadge}>
              {openCodes}
              <span className="sr-only"> to redeem</span>
            </span>
          ) : null}
        </NavLink>
      </div>

      <div className={s.links}>
        <span className={`label ${s.groupLabel}`}>// Links</span>
        <RailLinks links={linksFor(config.links).filter((l) => !l.game)} />
        <NavLink to="/settings" className={s.railLink}>
          <IconGear />
          Settings
          {feed?.errors.length ? <span className="dot-live" aria-label={`${feed.errors.length} sync warnings`} /> : null}
        </NavLink>
      </div>
    </nav>
  );
}

function PhoneHeader() {
  return (
    <header className={s.phoneHeader}>
      <Link to="/" className={s.phoneBrand}>
        <Logo size={24} />
        <span className={s.brandName}>GACHA SIGNAL</span>
      </Link>
      <Link to="/settings" className="icon-btn" aria-label="Settings">
        <IconGear size={18} />
      </Link>
    </header>
  );
}

function BottomNav() {
  const { pathname } = useLocation();
  const { feed } = useFeed();
  // Reddit only gets a tab while it's switched on (subreddits configured and fetched).
  const reddit = feed?.sources.some((x) => x.kind === "reddit") ?? false;
  const tabs = [
    { to: "/", label: "Feed", icon: <IconFeed />, on: pathname === "/" },
    { to: "/games", label: "Games", icon: <IconDiamond size={20} />, on: pathname.startsWith("/game") },
    { to: "/codes", label: "Codes", icon: <IconTicket size={20} />, on: pathname === "/codes" },
    ...(reddit ? [{ to: "/reddit", label: "Reddit", icon: <IconChat size={20} />, on: pathname === "/reddit" }] : []),
    { to: "/links", label: "Links", icon: <IconLink />, on: pathname === "/links" },
  ];
  return (
    <nav aria-label="Main" className={s.bottomNav}>
      {tabs.map((t) => (
        <Link key={t.to} to={t.to} className={s.tab} aria-current={t.on ? "page" : undefined}>
          {t.icon}
          {t.label.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
