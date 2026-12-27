import type { Nudge, World } from "@/lib/world";
import { withBase } from "@felixs.dev/shared/paths";

const ENDPOINT = withBase("/api/world");
const VISITOR_KEY = "visitor";

/** The world everyone shares, or nothing while it can not be reached. */
export async function fetchWorld(): Promise<World | undefined> {
  return request();
}

/** Nudges the world and brings back how it looks afterwards. */
export async function sendNudge(nudge: Nudge): Promise<World | undefined> {
  return request({
    body: JSON.stringify({ nudge, visitor: getVisitor() }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
}

async function request(init?: RequestInit): Promise<World | undefined> {
  try {
    // The CDN may answer, but never the browser with an older world.
    const response = await fetch(ENDPOINT, { cache: "no-cache", ...init });
    // Too many nudges still bring back the world.
    if (!response.ok && response.status !== 429) return undefined;
    return (await response.json()) as World;
  } catch {
    return undefined;
  }
}

function getVisitor() {
  const known = sessionStorage.getItem(VISITOR_KEY);
  if (known) return known;
  const visitor = crypto.randomUUID();
  sessionStorage.setItem(VISITOR_KEY, visitor);
  return visitor;
}
