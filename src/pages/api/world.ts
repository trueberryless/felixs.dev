import { isVisitorId } from "@/lib/presence";
import {
  type StoredWorld,
  type World,
  isTooEager,
  nudgeWorld,
  parseNudge,
  tidyWorld,
} from "@/lib/world";
import { changeWorld, readWorld } from "@/lib/world-store";
import type { APIRoute } from "astro";

export const prerender = false;

// Everyone looks at the same world, so the CDN answers for a few seconds.
const SHARED_CACHE = "public, max-age=0, s-maxage=5, stale-while-revalidate=30";

export const GET: APIRoute = async () => {
  const world = tidyWorld(await readWorld(), Date.now());
  return Response.json(getPublicWorld(world), {
    headers: { "Cache-Control": SHARED_CACHE },
  });
};

export const POST: APIRoute = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as {
    nudge?: unknown;
    visitor?: unknown;
  } | null;
  const nudge = parseNudge(body?.nudge);
  const visitor = body?.visitor;
  if (!nudge || !isVisitorId(visitor))
    return Response.json({ error: "Invalid nudge." }, { status: 400 });

  const now = Date.now();
  let isRefused = false;
  const world = await changeWorld((before) => {
    isRefused = isTooEager(before, visitor, now);
    return isRefused
      ? before
      : nudgeWorld(before, nudge, { now, random: Math.random, visitor });
  });
  if (!world)
    return Response.json({ error: "The world is busy." }, { status: 503 });
  return Response.json(getPublicWorld(world), {
    headers: { "Cache-Control": "no-store" },
    status: isRefused ? 429 : 200,
  });
};

/** Leaves out who did what. */
function getPublicWorld({ pips, things }: StoredWorld): World {
  return { pips, things };
}
