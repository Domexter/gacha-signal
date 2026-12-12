import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router";
import "@fontsource/chakra-petch/500.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource/chakra-petch/700.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "./styles/tokens.css";
import "./styles/global.css";
import { App } from "./App.tsx";
import { FeedProvider } from "./lib/feed.tsx";
import { registerSW } from "virtual:pwa-register";

// Switch to a new app version as soon as it is deployed: the page reloads by itself once the new
// service worker takes over. Check for one every 30 minutes and whenever the app comes back to the
// front (an installed PWA can stay open for days). Feed refreshes don't count; only code changes do.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => void reg.update().catch(() => {});
    setInterval(check, 30 * 60_000);
    document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check());
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <FeedProvider>
        <App />
      </FeedProvider>
    </HashRouter>
  </StrictMode>,
);
