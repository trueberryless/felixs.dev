import {
  DEFAULT_SITE,
  SITES,
  type SiteName,
  getBase,
  isSiteName,
} from "./sites.ts";

/** Holds the picked site and when it was last visited, like `pips.1798370000`. */
export const COOKIE = "site";
/**
 * How long browsers keep the cookie. Much longer than the break, so a page that
 * stays open still knows its site.
 */
export const COOKIE_SECONDS = 7 * 24 * 60 * 60;
/** Whoever comes back after a break this long gets a new site. */
const BREAK_SECONDS = 3 * 60 * 60;
/** Saves writing the cookie on every page. */
const REFRESH_SECONDS = 5 * 60;
/** `?site=pips` switches to a site, any other value picks a new one. */
const PARAM = "site";

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|lighthouse/i;

export interface Pick {
  /** The new value of the cookie, if it has to be written. */
  cookie?: string;
  /** Whether another request could get another site. */
  isDrawn: boolean;
  /** Where to send the browser, after it asked for a site by name. */
  redirect?: URL;
  site: SiteName;
}

/** Files, islands and endpoints already carry the site in their address. */
export function isPage(pathname: string): boolean {
  return !/^\/(?:_|\.|api\/)|\.[^/]*$/.test(pathname);
}

/**
 * Where a page of a site really is. The slash saves a redirect, which would
 * cost a round trip and show the hidden folder.
 */
export function getAddress(site: SiteName, pathname: string): string {
  return getBase(site) + pathname.replace(/\/?$/, "/");
}

export function drawSite(random = Math.random()): SiteName {
  const sites = Object.entries(SITES) as [SiteName, { share: number }][];
  let left = random * sites.reduce((sum, [, { share }]) => sum + share, 0);
  for (const [site, { share }] of sites) {
    left -= share;
    if (left < 0) return site;
  }
  return DEFAULT_SITE;
}

export function createCookie(site: SiteName, now = Date.now()): string {
  return `${site}.${Math.floor(now / 1000)}`;
}

export function pickSite(
  request: Request,
  cookie: string | undefined,
  { draw = drawSite, now = Date.now() } = {}
): Pick {
  const url = new URL(request.url);
  const asked = url.searchParams.get(PARAM);
  if (asked !== null) {
    url.searchParams.delete(PARAM);
    const site = isSiteName(asked) ? asked : draw();
    return {
      cookie: createCookie(site, now),
      isDrawn: true,
      redirect: url,
      site,
    };
  }

  const [name, visitedAt] = cookie?.split(".") ?? [];
  const known = isSiteName(name) ? name : undefined;
  const away = now / 1000 - (Number(visitedAt) || 0);
  if (isArriving(request) && (!known || away > BREAK_SECONDS)) {
    const site = draw();
    return { cookie: createCookie(site, now), isDrawn: true, site };
  }
  if (!known) return { isDrawn: false, site: DEFAULT_SITE };
  return {
    ...(away > REFRESH_SECONDS && { cookie: createCookie(known, now) }),
    isDrawn: false,
    site: known,
  };
}

/**
 * Whether somebody opens the site, instead of a bot or a page that is already
 * open and must not change its looks halfway through.
 */
function isArriving({ headers }: Request): boolean {
  return (
    headers.get("sec-fetch-mode") === "navigate" &&
    headers.get("sec-fetch-site") !== "same-origin" &&
    !BOTS.test(headers.get("user-agent") ?? "")
  );
}
