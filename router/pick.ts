import {
  DEFAULT_SITE,
  SITES,
  type SiteName,
  getBase,
  isSiteName,
} from "./sites.ts";

/** Holds the picked site until the browser is closed. */
export const COOKIE = "site";
/** `?site=pips` switches to a site, any other value picks a new one. */
const PARAM = "site";

const BOTS = /bot|crawl|spider|slurp|preview|facebookexternalhit|lighthouse/i;

export interface Pick {
  /** Where to send the browser, after it asked for a site by name. */
  redirect?: URL;
  /** Whether the cookie has to be set. */
  remember: boolean;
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

export function pickSite(
  request: Request,
  cookie: string | undefined,
  draw = drawSite
): Pick {
  const url = new URL(request.url);
  const asked = url.searchParams.get(PARAM);
  if (asked !== null) {
    url.searchParams.delete(PARAM);
    const site = isSiteName(asked) ? asked : draw();
    return { redirect: url, remember: true, site };
  }
  if (isSiteName(cookie)) return { remember: false, site: cookie };
  if (isArriving(request)) return { remember: true, site: draw() };
  return { remember: false, site: DEFAULT_SITE };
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
