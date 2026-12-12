// Loads data/feed.json on start and every 10 minutes while the tab is visible.
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Feed } from "../../shared/schema.ts";

type FeedState = {
  feed: Feed | null;
  status: "loading" | "ready" | "error";
  error?: string;
  sample: boolean;
  reload: () => void;
};

const Ctx = createContext<FeedState>({ feed: null, status: "loading", sample: false, reload: () => {} });
const REFRESH_MS = 10 * 60_000;

async function loadSample(): Promise<Feed> {
  const { sampleFeed } = await import("../dev/sampleFeed.ts");
  return sampleFeed();
}

export function FeedProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<FeedState, "reload">>({ feed: null, status: "loading", sample: false });

  const load = useCallback(async () => {
    if (import.meta.env.VITE_SAMPLE === "1") {
      setState({ feed: await loadSample(), status: "ready", sample: true });
      return;
    }
    try {
      // "no-cache" revalidates with the server (ETag) instead of trusting a stale copy.
      const res = await fetch("./data/feed.json", { cache: "no-cache" });
      if (!res.ok) throw new Error(`feed.json: HTTP ${res.status}`);
      const parsed = Feed.safeParse(await res.json());
      if (!parsed.success) throw new Error("feed.json does not match the schema");
      setState({ feed: parsed.data, status: "ready", sample: false });
    } catch (e) {
      if (import.meta.env.DEV) {
        console.warn("No feed.json, using sample data. Run `npm run fetch` for real data.", e);
        setState({ feed: await loadSample(), status: "ready", sample: true });
        return;
      }
      setState((s) => ({ ...s, status: s.feed ? "ready" : "error", error: (e as Error).message }));
    }
  }, []);

  useEffect(() => {
    load();
    const tick = () => document.visibilityState === "visible" && load();
    const t = setInterval(tick, REFRESH_MS);
    const onVis = () => {
      if (document.visibilityState === "visible") load();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [load]);

  return <Ctx.Provider value={{ ...state, reload: load }}>{children}</Ctx.Provider>;
}

export const useFeed = () => useContext(Ctx);
