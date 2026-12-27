import { isOnNetlify } from "@felixs.dev/shared/netlify";
import { getStore } from "@netlify/blobs";

import { type StoredWorld, createWorld } from "./world";

const STORE_NAME = "world";
// Bump to start over, for example when the world changes shape.
const KEY = "v3";
const MAX_TRIES = 6;

let memory = createWorld();

export async function readWorld(): Promise<StoredWorld> {
  if (!isOnNetlify()) return structuredClone(memory);
  const saved = await getWorldStore().get(KEY, { type: "json" });
  return (saved as StoredWorld | null) ?? createWorld();
}

/**
 * Changes the world everyone shares. Two visitors can do so at once, so a
 * change only counts if nobody was faster, and is tried again otherwise.
 */
export async function changeWorld(
  change: (world: StoredWorld) => StoredWorld
): Promise<StoredWorld | undefined> {
  if (!isOnNetlify()) {
    memory = change(structuredClone(memory));
    return structuredClone(memory);
  }

  const store = getWorldStore();
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const saved = await store.getWithMetadata(KEY, { type: "json" });
    const world = change((saved?.data as StoredWorld | null) ?? createWorld());
    const condition = saved?.etag
      ? { onlyIfMatch: saved.etag }
      : { onlyIfNew: true as const };
    const { modified } = await store.setJSON(KEY, world, condition);
    if (modified) return world;
    await new Promise((resolve) =>
      setTimeout(resolve, 20 + Math.random() * 60 * (attempt + 1))
    );
  }
  return undefined;
}

function getWorldStore() {
  return getStore({ consistency: "strong", name: STORE_NAME });
}
