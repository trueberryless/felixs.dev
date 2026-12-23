import { actorDid, pdsEndpoint } from "./const";
import { joinTerms } from "./launcher";
import { splitTrailingLink } from "./stories";

const ITEM_COLLECTION = "is.using.item";
const PROFILE_COLLECTION = "is.using.profile";
const TIMEOUT_MS = 15_000;
const TOKEN_RE = /^(?:is\.using\.defs#)?(?:kind|area|status)?([A-Za-z]+)$/;
const MONTH_RE = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/;

const KINDS = ["hardware", "software", "service"] as const;
const STATUSES = ["using", "trying", "planned", "dropped"] as const;

/** What one and several things of a kind are called. */
export const KIND_LABELS: Record<UseKind, { one: string; other: string }> = {
  hardware: { one: "device", other: "devices" },
  service: { one: "service", other: "services" },
  software: { one: "app", other: "apps" },
};

export interface UseItem {
  area: string | undefined;
  category: string | undefined;
  downside: string | undefined;
  endedAt: string | undefined;
  icon: UseIcon | undefined;
  includes: { name: string; url: string | undefined }[];
  isCounted: boolean;
  kind: UseKind | undefined;
  model: string | undefined;
  name: string;
  reason: string | undefined;
  rkey: string;
  startedAt: string | undefined;
  status: UseStatus;
  uri: string;
  url: string | undefined;
}

export interface UseDefault {
  items: UseItem[];
  label: string;
  role: string;
}

export interface Uses {
  defaults: UseDefault[];
  featured: UseItem[];
  items: UseItem[];
}

/** Every item, the favourites and the defaults from the using.is records. */
export async function fetchUses(): Promise<Uses | null> {
  const [records, profile] = await Promise.all([
    listRecords(ITEM_COLLECTION),
    getRecord(PROFILE_COLLECTION, "self").catch(() => null),
  ]);
  const items = records
    .map((record) => parseUseItem(record))
    .filter((item) => item !== undefined);
  if (items.length === 0) return null;

  return resolveUses(items, profile);
}

/** Pairs the profile's favourites and defaults with the items they name. */
export function resolveUses(items: UseItem[], profile: unknown): Uses {
  const byUri = new Map(items.map((item) => [item.uri, item]));
  const { defaults, featured } = parseUsesProfile(profile);
  const pick = (uris: string[]) =>
    uris
      .map((uri) => byUri.get(uri))
      .filter(
        (item): item is UseItem =>
          item !== undefined && item.status !== "dropped"
      );

  return {
    defaults: defaults
      .map(({ items: uris, role }) => ({
        items: pick(uris),
        label: formatRole(role),
        role,
      }))
      .filter((entry) => entry.items.length > 0),
    featured: pick(featured),
    items: items.toSorted(compareItems),
  };
}

/** Reads one `is.using.item` record, or nothing when it has no name. */
export function parseUseItem(record: unknown): UseItem | undefined {
  if (!isObject(record) || typeof record.uri !== "string") return undefined;
  const { uri, value } = record;
  if (!isObject(value)) return undefined;
  const name = getText(value.name);
  if (!name) return undefined;

  const kind = parseToken(value.kind);
  const status = parseToken(value.status);
  const model = getText(value.model);
  const brand = getText(value.brand);

  return {
    area: parseToken(value.area),
    category: getText(value.category),
    downside: getText(value.downside),
    endedAt: parseMonth(value.endedAt),
    icon: parseIcon(value.images),
    includes: Array.isArray(value.includes)
      ? value.includes
          .filter(isObject)
          .map((part) => ({ name: getText(part.name), url: getUrl(part.url) }))
          .filter(
            (part): part is { name: string; url: string | undefined } =>
              Boolean(part.name) && part.name !== name
          )
      : [],
    isCounted: value.excludeFromCounts !== true,
    kind: isOneOf(KINDS, kind) ? kind : undefined,
    model:
      model && !name.toLowerCase().includes(model.toLowerCase())
        ? [brand, model].filter(Boolean).join(" ")
        : undefined,
    name,
    reason: getText(value.reason),
    rkey: uri.split("/").at(-1) ?? uri,
    startedAt: parseMonth(value.startedAt),
    status: isOneOf(STATUSES, status) ? status : "using",
    uri,
    url: getUrl(value.url),
  };
}

/** Turns a role like `code-editor` into `Code editor`. */
export function formatRole(role: string): string {
  const words = role
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => (word === "ai" ? "AI" : word));
  const sentence = words.join(" ");
  return sentence.charAt(0).toUpperCase() + sentence.slice(1);
}

/** A website's host without `www.`, like "zed.dev". */
export function getHost(url: string): string {
  return new URL(url).hostname.replace(/^www\./, "");
}

/** Bluesky's image CDN serves any blob in my repo, sized and as WebP. */
export function getIconUrl(
  icon: UseIcon,
  size: "large" | "small" = "small"
): string {
  const preset = size === "large" ? "avatar" : "avatar_thumbnail";
  return `https://cdn.bsky.app/img/${preset}/plain/${actorDid}/${icon.cid}@webp`;
}

/** A `YYYY` or `YYYY-MM` date as the first of its month in UTC. */
function monthToMs(month: string | undefined): number {
  const match = month ? MONTH_RE.exec(month) : null;
  if (!match) return Number.NaN;
  return Date.UTC(Number(match[1]), Number(match[2] ?? 1) - 1, 1);
}

/** Like "Oct 2025", or the year alone when the record has no month. */
export function formatMonth(month: string | undefined): string | undefined {
  const ms = monthToMs(month);
  if (Number.isNaN(ms)) return undefined;
  if (month?.length === 4) return month;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    timeZone: "UTC",
    year: "numeric",
  }).format(ms);
}

/** Like "since Oct 2025", or "Dec 2023 to Oct 2024" for a dropped item. */
export function formatPeriod(item: UseItem): string | undefined {
  const start = formatMonth(item.startedAt);
  if (!start) return undefined;
  if (item.status !== "dropped") return `since ${start}`;
  const end = formatMonth(item.endedAt);
  return end ? `${start} to ${end}` : `from ${start}, no longer in use`;
}

/** Whole months from a start until `nowMs`, or until the item was dropped. */
export function getMonthsUsed(item: UseItem, nowMs: number): number {
  const start = monthToMs(item.startedAt);
  if (Number.isNaN(start)) return Number.NaN;
  const endMs = item.status === "dropped" ? monthToMs(item.endedAt) : nowMs;
  const end = new Date(Number.isNaN(endMs) ? nowMs : endMs);
  const from = new Date(start);
  const months =
    (end.getUTCFullYear() - from.getUTCFullYear()) * 12 +
    end.getUTCMonth() -
    from.getUTCMonth();
  return Math.max(0, months);
}

/** "8 years", "1 year and 3 months", "5 months" or "new this month". */
export function formatDuration(months: number): string {
  if (months < 1) return "new this month";
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const plural = (count: number, unit: string) =>
    `${count} ${unit}${count === 1 ? "" : "s"}`;
  if (years === 0) return plural(rest, "month");
  if (rest === 0 || years >= 3) return plural(years, "year");
  return `${plural(years, "year")} and ${plural(rest, "month")}`;
}

/** Items I use or try, without dropped and planned ones or hidden counts. */
export function getActiveItems(items: UseItem[]): UseItem[] {
  return items.filter(
    (item) =>
      item.isCounted && (item.status === "using" || item.status === "trying")
  );
}

/** Items I use, try or have dropped, without planned ones or hidden counts. */
export function getStartedItems(items: UseItem[]): UseItem[] {
  return items.filter((item) => item.isCounted && item.status !== "planned");
}

/** How many items of each kind, in the order devices, apps, services. */
export function getKindCounts(
  items: UseItem[]
): { count: number; kind: UseKind }[] {
  return KINDS.map((kind) => ({
    count: items.filter((item) => item.kind === kind).length,
    kind,
  })).filter(({ count }) => count > 0);
}

/** Items by the year I started using them, from the first year to now. */
export function getItemsPerYear(
  items: UseItem[],
  nowMs: number
): { items: UseItem[]; year: number }[] {
  const perYear = new Map<number, UseItem[]>();
  for (const item of items) {
    const start = monthToMs(item.startedAt);
    if (Number.isNaN(start)) continue;
    const year = new Date(start).getUTCFullYear();
    perYear.set(year, [...(perYear.get(year) ?? []), item]);
  }
  if (perYear.size === 0) return [];

  const first = Math.min(...perYear.keys());
  const last = new Date(nowMs).getUTCFullYear();
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    items: (perYear.get(first + index) ?? []).toSorted(
      (a, b) =>
        monthToMs(a.startedAt) - monthToMs(b.startedAt) ||
        a.name.localeCompare(b.name)
    ),
    year: first + index,
  }));
}

/** Items by how long I have used them, longest first. */
export function getLongestUsed(
  items: UseItem[],
  nowMs: number
): { item: UseItem; months: number }[] {
  return items
    .map((item) => ({ item, months: getMonthsUsed(item, nowMs) }))
    .filter(({ months }) => !Number.isNaN(months))
    .toSorted(
      (a, b) => b.months - a.months || a.item.name.localeCompare(b.item.name)
    );
}

/** Items started in the year of `nowMs`. */
export function getStartedThisYear(items: UseItem[], nowMs: number): UseItem[] {
  const year = new Date(nowMs).getUTCFullYear();
  return items.filter((item) => {
    const start = monthToMs(item.startedAt);
    return !Number.isNaN(start) && new Date(start).getUTCFullYear() === year;
  });
}

/** The jobs each item is my default for, by item URI. */
export function getRolesByItem(defaults: UseDefault[]): Map<string, string[]> {
  const roles = new Map<string, string[]>();
  for (const { items, label } of defaults) {
    for (const { uri } of items)
      roles.set(uri, [...(roles.get(uri) ?? []), label]);
  }
  return roles;
}

/** A role as the end of a sentence, like "code editor" or "AI coding agent". */
export function formatRoleInSentence(label: string): string {
  const [first = ""] = label.split(" ");
  if (first.length > 1 && first === first.toUpperCase()) return label;
  return label.charAt(0).toLowerCase() + label.slice(1);
}

/**
 * Splits a trailing link off a text, keeping brackets around it, as in
 * "a theme (https://…)".
 */
export function splitTextLink(text: string): {
  after: string;
  before: string;
  link: { host: string; url: string } | undefined;
} {
  const { link, text: before } = splitTrailingLink(text);
  if (!link) return { after: "", before, link };
  const isBracketed = before.endsWith("(");
  return {
    after: isBracketed ? ")" : "",
    before: isBracketed ? before.slice(0, -1).trimEnd() : before,
    link,
  };
}

/**
 * Items for the landing page launcher, favourites first, with what each can
 * be found by: its name, category, the jobs it does and its kind.
 */
export function getLauncherItems(
  uses: Uses,
  items: UseItem[]
): { item: UseItem; terms: string }[] {
  const roles = getRolesByItem(uses.defaults);
  const favourites = new Map(
    uses.featured.map((item, index) => [item.uri, index])
  );
  const rank = (item: UseItem) => favourites.get(item.uri) ?? favourites.size;

  return items
    .toSorted((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
    .map((item) => ({
      item,
      terms: joinTerms([
        item.name,
        item.category,
        ...(roles.get(item.uri) ?? []),
        item.kind && KIND_LABELS[item.kind].one,
        item.model,
      ]),
    }));
}

/** Joins names like "A, B and C". */
export function formatList(parts: string[]): string {
  return new Intl.ListFormat("en-GB", {
    style: "long",
    type: "conjunction",
  }).format(parts);
}

function parseUsesProfile(value: unknown): {
  defaults: { items: string[]; role: string }[];
  featured: string[];
} {
  if (!isObject(value)) return { defaults: [], featured: [] };
  const uris = (list: unknown) =>
    Array.isArray(list)
      ? list.filter((uri): uri is string => typeof uri === "string")
      : [];

  return {
    defaults: Array.isArray(value.defaults)
      ? value.defaults
          .filter(isObject)
          .map((entry) => ({
            items: uris(entry.items),
            role: getText(entry.role) ?? "",
          }))
          .filter((entry) => entry.role && entry.items.length > 0)
      : [],
    featured: uris(value.featured),
  };
}

function compareItems(a: UseItem, b: UseItem) {
  const kind = (item: UseItem) =>
    item.kind ? KINDS.indexOf(item.kind) : KINDS.length;
  return (
    kind(a) - kind(b) ||
    a.name.localeCompare(b.name, "en", { sensitivity: "base" })
  );
}

function parseIcon(images: unknown): UseIcon | undefined {
  if (!Array.isArray(images)) return undefined;
  for (const image of images) {
    if (!isObject(image) || !isObject(image.image)) continue;
    const { ref } = image.image;
    const cid =
      isObject(ref) && typeof ref.$link === "string" ? ref.$link : undefined;
    if (cid) return { alt: getText(image.alt) ?? "", cid };
  }
  return undefined;
}

function parseToken(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const token = TOKEN_RE.exec(value)?.[1];
  return token ? token.charAt(0).toLowerCase() + token.slice(1) : undefined;
}

function parseMonth(value: unknown): string | undefined {
  return typeof value === "string" && MONTH_RE.test(value) ? value : undefined;
}

function getText(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function getUrl(value: unknown): string | undefined {
  return typeof value === "string" &&
    /^https?:\/\//.test(value) &&
    URL.canParse(value)
    ? value
    : undefined;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isOneOf<T extends string>(
  list: readonly T[],
  value: string | undefined
): value is T {
  return value !== undefined && (list as readonly string[]).includes(value);
}

async function listRecords(collection: string): Promise<unknown[]> {
  const records: unknown[] = [];
  let cursor: string | undefined;
  do {
    const url = new URL("/xrpc/com.atproto.repo.listRecords", pdsEndpoint);
    url.searchParams.set("repo", actorDid);
    url.searchParams.set("collection", collection);
    url.searchParams.set("limit", "100");
    if (cursor) url.searchParams.set("cursor", cursor);
    const page = (await fetchJson(url)) as {
      cursor?: string;
      records?: unknown[];
    };
    records.push(...(page.records ?? []));
    cursor = page.records?.length ? page.cursor : undefined;
  } while (cursor);
  return records;
}

async function getRecord(collection: string, rkey: string): Promise<unknown> {
  const url = new URL("/xrpc/com.atproto.repo.getRecord", pdsEndpoint);
  url.searchParams.set("repo", actorDid);
  url.searchParams.set("collection", collection);
  url.searchParams.set("rkey", rkey);
  const record = (await fetchJson(url)) as { value?: unknown };
  return record.value;
}

async function fetchJson(url: URL): Promise<unknown> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok)
    throw new Error(`${response.status} ${response.statusText} - ${url}`);
  return response.json();
}

export type UseKind = (typeof KINDS)[number];
type UseStatus = (typeof STATUSES)[number];

interface UseIcon {
  alt: string;
  cid: string;
}
