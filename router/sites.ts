/**
 * Every version of felixs.dev by its code name, which is also its folder in
 * `sites/`. Shares are relative, so they don't have to add up to 100.
 */
export const SITES = {
  cosmos: { share: 75 },
  pips: { share: 25 },
} as const satisfies Record<string, { share: number }>;

export type SiteName = keyof typeof SITES;

/** Served from the root, to bots, and whenever nothing can be picked. */
export const DEFAULT_SITE: SiteName = "cosmos";

export const SITE_NAMES = Object.keys(SITES) as SiteName[];

export function isSiteName(value: unknown): value is SiteName {
  return SITE_NAMES.includes(value as SiteName);
}

/** The hidden folder a site is served from, like `/_pips`. */
export function getBase(site: SiteName): string {
  return site === DEFAULT_SITE ? "" : `/_${site}`;
}

/** The site after this one, without those that are only shown by name. */
export function getNextSite(site: SiteName): SiteName | undefined {
  const index = SITE_NAMES.indexOf(site);
  return [...SITE_NAMES.slice(index + 1), ...SITE_NAMES.slice(0, index)].find(
    (name) => (SITES[name].share as number) > 0
  );
}
