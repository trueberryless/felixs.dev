import { HUES } from "@/lib/scenery";
import { getVisitStore } from "@/lib/visit-store";
import {
  type Guest,
  isAround,
  isVisitorId,
  parsePlace,
  parseWay,
} from "@/lib/visits";
import type { APIRoute } from "astro";
import { createHash } from "node:crypto";

export const prerender = false;

/** More would be a crowd, and cost too many reads. */
const MAX_GUESTS = 10;

export const POST: APIRoute = async ({ request }) => {
  const body = (await request.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  const id = body?.id;
  const place = parsePlace(body?.place);
  const way = parseWay(body?.way ?? []);
  if (!isVisitorId(id) || !place || !way)
    return Response.json({ error: "Invalid visit." }, { status: 400 });

  const store = getVisitStore();
  const own = `${place}/${id}`;
  if (body?.isLeaving === true) {
    await store.delete(own);
    return new Response(null, { status: 204 });
  }

  const now = Date.now();
  const [keys] = await Promise.all([
    store.list(`${place}/`),
    store.set(own, { time: now, way }),
  ]);
  const others = keys.filter((key) => key !== own).slice(0, MAX_GUESTS);
  const guests = await Promise.all(
    others.map(async (key): Promise<Guest | undefined> => {
      const visit = await store.get(key);
      if (!visit) return undefined;
      if (!isAround(visit, now)) {
        await store.delete(key);
        return undefined;
      }
      const name = createHash("sha256").update(key).digest("hex").slice(0, 12);
      return {
        ...visit,
        name,
        tint: Number.parseInt(name.slice(0, 4), 16) % HUES.length,
      };
    })
  );
  return Response.json(
    { guests: guests.filter((guest) => guest !== undefined) },
    { headers: { "Cache-Control": "no-store" } }
  );
};
