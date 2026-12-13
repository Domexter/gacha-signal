// Tiny stores on top of localStorage (preferences, seen state) plus in-memory per-card language.
import { useSyncExternalStore } from "react";
import type { Lang } from "../../shared/schema.ts";

type Listener = () => void;

export function createStore<T>(key: string | null, initial: T, validate?: (raw: any) => T) {
  let state: T = initial;
  if (key) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) state = validate ? validate(JSON.parse(raw)) : JSON.parse(raw);
    } catch {
      /* keep initial */
    }
  }
  const listeners = new Set<Listener>();
  const get = () => state;
  const set = (next: T | ((s: T) => T)) => {
    state = typeof next === "function" ? (next as (s: T) => T)(state) : next;
    if (key) localStorage.setItem(key, JSON.stringify(state));
    listeners.forEach((l) => l());
  };
  const subscribe = (l: Listener) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };
  if (key) {
    window.addEventListener("storage", (e) => {
      if (e.key !== key || !e.newValue) return;
      try {
        state = validate ? validate(JSON.parse(e.newValue)) : JSON.parse(e.newValue);
        listeners.forEach((l) => l());
      } catch {
        /* ignore */
      }
    });
  }
  const use = () => useSyncExternalStore(subscribe, get, get);
  return { get, set, subscribe, use };
}

/* ---------- preferences ---------- */

export type Prefs = {
  defaultLang: Lang;
  playMode: "inline" | "youtube";
  showReddit: boolean;
  /** Feed and game pages list only videos still marked NEW. */
  newOnly: boolean;
};
export const DEFAULT_PREFS: Prefs = { defaultLang: "en", playMode: "inline", showReddit: true, newOnly: false };
export const prefs = createStore<Prefs>("gs.prefs", DEFAULT_PREFS, (raw) => ({ ...DEFAULT_PREFS, ...raw }));

/* ---------- seen ---------- */

type SeenState = { lastVisit: string; seen: string[] };
// First visit: treat the last 3 days as new, so the first look isn't 200 "NEW" badges.
const firstVisit = (): SeenState => ({ lastVisit: new Date(Date.now() - 3 * 86400_000).toISOString(), seen: [] });
export const seenStore = createStore<SeenState>("gs.seen", firstVisit(), (raw) =>
  raw && typeof raw.lastVisit === "string" && Array.isArray(raw.seen) ? raw : firstVisit(),
);
if (!localStorage.getItem("gs.seen")) seenStore.set(seenStore.get());

export function markSeen(ids: string[]) {
  seenStore.set((s) => ({ ...s, seen: [...new Set([...s.seen, ...ids])] }));
}
export function markUnseen(ids: string[]) {
  const drop = new Set(ids);
  seenStore.set((s) => ({ ...s, seen: s.seen.filter((x) => !drop.has(x)) }));
}
/** Moves "last visit" to now; older seen ids are no longer needed. */
export function markAllSeen() {
  seenStore.set({ lastVisit: new Date().toISOString(), seen: [] });
}

/* ---------- per-card language (in memory, reset on reload or when the default changes) ---------- */

export const langOverrides = createStore<Record<string, Lang>>(null, {});
let lastDefault = prefs.get().defaultLang;
prefs.subscribe(() => {
  const d = prefs.get().defaultLang;
  if (d !== lastDefault) {
    lastDefault = d;
    langOverrides.set({});
  }
});
