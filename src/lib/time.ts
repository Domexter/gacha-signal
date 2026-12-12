import { useEffect, useState } from "react";

/** Re-render every `ms` (default 1 s) while mounted. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

/** "now", "12m", "3h", "2d", "5w" */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 86400 * 14) return `${Math.floor(s / 86400)}d`;
  return `${Math.floor(s / (86400 * 7))}w`;
}

/** 41:20 / 1:02:18 */
export function duration(sec?: number): string {
  if (sec === undefined || sec <= 0) return "";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function countdownParts(targetIso: string, now = Date.now()) {
  const total = Math.max(0, Math.floor((Date.parse(targetIso) - now) / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    total,
    d: pad(Math.floor(total / 86400)),
    h: pad(Math.floor((total % 86400) / 3600)),
    m: pad(Math.floor((total % 3600) / 60)),
    s: pad(total % 60),
  };
}

/** "02D 05:10:44" */
export function countdownClock(targetIso: string, now = Date.now()): string {
  const p = countdownParts(targetIso, now);
  return `${p.d}D ${p.h}:${p.m}:${p.s}`;
}

/** "Fri 13 Dec · 13:00 CET" in the device's time zone. */
export function scheduleLabel(iso: string): string {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }).format(d);
  return `${day.replace(",", "")} · ${time}`;
}

/** "Fri 13:00" */
export function shortSchedule(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)).replace(",", "");
}
