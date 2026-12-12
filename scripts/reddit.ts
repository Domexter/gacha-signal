// Official Reddit API, application-only OAuth (client_credentials).
// There is deliberately no unauthenticated fallback: Reddit refuses anonymous JSON/RSS from most
// servers (403), and working around that would break their terms.
import type { RedditPost } from "../shared/schema.ts";

const UA = "web:gacha-signal:v0.1 (personal feed reader)";

export async function getToken(clientId: string, secret: string): Promise<string> {
  const res = await fetch("https://www.reddit.com/api/v1/access_token", {
    method: "POST",
    headers: {
      authorization: "Basic " + Buffer.from(`${clientId}:${secret}`).toString("base64"),
      "content-type": "application/x-www-form-urlencoded",
      "user-agent": UA,
    },
    body: "grant_type=client_credentials",
  });
  if (!res.ok) throw new Error(`Reddit token ${res.status}`);
  const j: any = await res.json();
  if (!j.access_token) throw new Error("Reddit token missing in response");
  return j.access_token;
}

export type SubResult = { posts: RedditPost[]; flairsSeen: string[]; notFound?: boolean };

/** Newest 50 posts, kept only when the flair matches the allowlist (case-insensitive, substring). */
export async function fetchSubreddit(token: string, game: string, sub: string, flairs: string[]): Promise<SubResult> {
  const res = await fetch(`https://oauth.reddit.com/r/${sub}/new?limit=50&raw_json=1`, {
    headers: { authorization: `Bearer ${token}`, "user-agent": UA },
    redirect: "manual",
  });
  // Unknown subreddits redirect to search or answer 404.
  if (res.status === 404 || (res.status >= 300 && res.status < 400)) return { posts: [], flairsSeen: [], notFound: true };
  if (!res.ok) throw new Error(`r/${sub} ${res.status}`);
  const j: any = await res.json();
  const allow = flairs.map((f) => f.toLowerCase());
  const seen = new Set<string>();
  const posts: RedditPost[] = [];
  for (const { data: d } of j.data?.children ?? []) {
    const flair: string = d.link_flair_text ?? "";
    if (flair) seen.add(flair);
    if (!flair || !allow.some((a) => flair.toLowerCase().includes(a))) continue;
    posts.push({
      id: d.name,
      game,
      subreddit: sub,
      title: d.title,
      flair,
      url: `https://www.reddit.com${d.permalink}`,
      createdAt: new Date(d.created_utc * 1000).toISOString(),
    });
  }
  return { posts, flairsSeen: [...seen].sort() };
}
