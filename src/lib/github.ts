// Settings write path: commit config/games.json and start a sync, with a fine-grained token
// (this repo only, Contents + Actions read/write) stored on this device.
import { GamesConfig } from "../../shared/schema.ts";
import { createStore } from "./store.ts";

const CONFIG_PATH = "config/games.json";
const WORKFLOW = "update.yml";

type Conn = { token: string; repo: string };
const envRepo = (import.meta.env.VITE_GITHUB_REPO as string | undefined) || "";
export const connStore = createStore<Conn>("gs.github", { token: "", repo: envRepo }, (raw) => ({
  token: typeof raw?.token === "string" ? raw.token : "",
  repo: (typeof raw?.repo === "string" && raw.repo) || envRepo,
}));

export class GitHubError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function gh<T>(conn: Conn, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`https://api.github.com/repos/${conn.repo}${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${conn.token}`,
      "x-github-api-version": "2022-11-28",
      ...(init.body ? { "content-type": "application/json" } : {}),
    },
  });
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      msg = (await res.json()).message ?? msg;
    } catch {
      /* no body */
    }
    throw new GitHubError(res.status, msg);
  }
  return (res.status === 204 ? undefined : await res.json()) as T;
}

const b64encode = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin);
};
const b64decode = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), (c) => c.charCodeAt(0)));

export async function checkConnection(conn: Conn): Promise<{ fullName: string; canPush: boolean }> {
  const r = await gh<{ full_name: string; permissions?: { push?: boolean } }>(conn, "");
  return { fullName: r.full_name, canPush: !!r.permissions?.push };
}

export async function loadRemoteConfig(conn: Conn): Promise<{ sha: string; config: GamesConfig }> {
  const r = await gh<{ sha: string; content: string }>(conn, `/contents/${CONFIG_PATH}`);
  return { sha: r.sha, config: GamesConfig.parse(JSON.parse(b64decode(r.content))) };
}

/** Commits the config. A 409 means it changed on GitHub since `sha` was read. */
export async function saveRemoteConfig(conn: Conn, config: GamesConfig, sha: string, message: string): Promise<string> {
  const valid = GamesConfig.parse(config);
  const r = await gh<{ content: { sha: string } }>(conn, `/contents/${CONFIG_PATH}`, {
    method: "PUT",
    body: JSON.stringify({ message, sha, content: b64encode(formatConfig(valid)) }),
  });
  return r.content.sha;
}

export async function dispatchSync(conn: Conn): Promise<void> {
  await gh(conn, `/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST", body: JSON.stringify({ ref: "main" }) });
}

/** Same layout as the hand-written file: one game per block, readable diffs. */
export function formatConfig(cfg: GamesConfig): string {
  return JSON.stringify(cfg, null, 2) + "\n";
}
