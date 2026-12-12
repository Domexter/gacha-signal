// Redeem codes in the app: which are active, which you've used (this device), copy + redeem helpers.
import { useMemo } from "react";
import type { CodeKind, Game, RedeemCode } from "../../shared/schema.ts";
import { useFeed } from "./feed.tsx";
import { useGameMap } from "./games.ts";
import { createStore, seenStore } from "./store.ts";

export const codeKey = (c: Pick<RedeemCode, "game" | "code">) => `${c.game}:${c.code.toUpperCase()}`;

/** Codes you've marked as redeemed, on this device. */
export const redeemedStore = createStore<string[]>("gs.redeemed", [], (raw) => (Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : []));

export function setRedeemed(c: RedeemCode, on: boolean) {
  const k = codeKey(c);
  redeemedStore.set((list) => (on ? [...new Set([...list, k])] : list.filter((x) => x !== k)));
}

export function useRedeemed(): Set<string> {
  const list = redeemedStore.use();
  return useMemo(() => new Set(list), [list]);
}

/** Codes page: show only codes you haven't redeemed yet. */
export const hideRedeemedStore = createStore<boolean>("gs.codes.hideRedeemed", false, (raw) => raw === true);

/** Codes for visible games, split by status. */
export function useCodes() {
  const { feed } = useFeed();
  const games = useGameMap();
  return useMemo(() => {
    const all = (feed?.codes ?? []).filter((c) => games.has(c.game) && !games.get(c.game)!.hidden);
    return { active: all.filter((c) => c.status === "active"), expired: all.filter((c) => c.status === "expired"), games };
  }, [feed, games]);
}

/** Active codes you haven't redeemed yet (rail / tab badges). */
export function useOpenCodeCount(game?: string): number {
  const { active } = useCodes();
  const redeemed = useRedeemed();
  return active.filter((c) => (!game || c.game === game) && !redeemed.has(codeKey(c))).length;
}

/** New = showed up since your last visit (codes with no known date are never "new"). */
export function useIsNewCode(): (c: RedeemCode) => boolean {
  const { lastVisit } = seenStore.use();
  return (c) => !!c.added && c.added > lastVisit;
}

/** The special group a code belongs to (matched on its first letters), if any. */
export function codeKind(game: Game | undefined, c: RedeemCode): CodeKind | undefined {
  return game?.codes?.kinds?.find((k) => c.code.toUpperCase().startsWith(k.prefix.toUpperCase()));
}

export function redeemUrl(game: Game | undefined, c: RedeemCode): string | undefined {
  const t = game?.codes?.redeemUrl;
  return t ? t.replace("{code}", encodeURIComponent(c.code)) : undefined;
}

/** End of the last valid day, everywhere (matches the job's rule). */
export const expiryTime = (day: string) => Date.parse(`${day}T23:59:59+14:00`);

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / insecure contexts: select-and-copy fallback.
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
