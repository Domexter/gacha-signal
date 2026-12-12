import { useCallback, useSyncExternalStore, type CSSProperties } from "react";
import { useLocation, useNavigate, type Location } from "react-router";
import type { Lang, VideoItem } from "../../shared/schema.ts";
import { markSeen, prefs } from "./store.ts";
import { allIds, pickVariant, youtubeUrl } from "./view.ts";

const phoneQuery = "(max-width: 760px)";
const subscribeMq = (cb: () => void) => {
  const mq = window.matchMedia(phoneQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
export function useIsPhone(): boolean {
  return useSyncExternalStore(subscribeMq, () => window.matchMedia(phoneQuery).matches);
}

export type BgState = { background?: Location } | null;

/** Play according to the setting: overlay player in the app, or a new YouTube tab. */
export function usePlay() {
  const navigate = useNavigate();
  const location = useLocation();
  const { playMode } = prefs.use();
  return useCallback(
    (item: VideoItem, lang: Lang, mode = playMode, replace = false) => {
      if (mode === "youtube") {
        markSeen(allIds(item));
        window.open(youtubeUrl(pickVariant(item, lang).v.videoId), "_blank", "noopener");
        return;
      }
      const background = (location.state as BgState)?.background ?? location;
      navigate(`/watch/${item.id}?lang=${lang}`, { state: { background }, replace });
    },
    [navigate, location, playMode],
  );
}

export function gameVar(color: string): CSSProperties {
  return { ["--game" as string]: color };
}
