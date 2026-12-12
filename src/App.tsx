import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation, type Location } from "react-router";
import { AppShell } from "./components/AppShell.tsx";
import { CodesPage } from "./pages/CodesPage.tsx";
import { FeedPage } from "./pages/FeedPage.tsx";
import { GamePage } from "./pages/GamePage.tsx";
import { GamesPage, LinksPage, RedditPage } from "./pages/PhonePages.tsx";
import { PlayerPage } from "./pages/PlayerPage.tsx";
import { SettingsPage } from "./pages/SettingsPage.tsx";

/**
 * The player opens as an overlay over the page you came from ("background location"),
 * so closing it returns you exactly where you were. Opened directly, it stands alone.
 */
export function App() {
  const location = useLocation();
  const background = (location.state as { background?: Location } | null)?.background;
  const page = background ?? location;

  useEffect(() => {
    if (!background) window.scrollTo(0, 0);
  }, [page.pathname, background]);

  return (
    <>
      <AppShell bare={page.pathname === "/settings"}>
        <Routes location={page}>
          <Route path="/" element={<FeedPage />} />
          <Route path="/game/:id" element={<GamePage />} />
          <Route path="/games" element={<GamesPage />} />
          <Route path="/reddit" element={<RedditPage />} />
          <Route path="/links" element={<LinksPage />} />
          <Route path="/codes" element={<CodesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/watch/:id" element={<FeedPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      {page.pathname !== location.pathname || location.pathname.startsWith("/watch/") ? (
        <Routes>
          <Route path="/watch/:id" element={<PlayerPage />} />
          <Route path="*" element={null} />
        </Routes>
      ) : null}
    </>
  );
}
