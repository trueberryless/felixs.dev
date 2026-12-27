import { isOnNetlify } from "@felixs.dev/shared/netlify";
import { getStore } from "@netlify/blobs";

import type { Visit } from "./visits";

const STORE_NAME = "visits";

interface VisitStore {
  delete: (key: string) => Promise<void>;
  get: (key: string) => Promise<Visit | null>;
  list: (prefix: string) => Promise<string[]>;
  set: (key: string, visit: Visit) => Promise<void>;
}

let memoryStore: VisitStore | undefined;

/** Netlify Blobs on Netlify, an in-memory store elsewhere (dev, e2e). */
export function getVisitStore(): VisitStore {
  if (!isOnNetlify()) {
    memoryStore ??= createMemoryStore();
    return memoryStore;
  }

  const store = getStore({ consistency: "strong", name: STORE_NAME });

  return {
    delete: (key) => store.delete(key),
    get: async (key) =>
      (await store.get(key, { type: "json" })) as Visit | null,
    list: async (prefix) => {
      const { blobs } = await store.list({ prefix });
      return blobs.map((blob) => blob.key);
    },
    set: async (key, visit) => {
      await store.setJSON(key, visit);
    },
  };
}

function createMemoryStore(): VisitStore {
  const visits = new Map<string, Visit>();

  return {
    delete: async (key) => {
      visits.delete(key);
    },
    get: async (key) => visits.get(key) ?? null,
    list: async (prefix) =>
      [...visits.keys()].filter((key) => key.startsWith(prefix)),
    set: async (key, visit) => {
      visits.set(key, visit);
    },
  };
}
