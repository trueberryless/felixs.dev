import type { Config, Context } from "@netlify/edge-functions";

import {
  COOKIE,
  COOKIE_SECONDS,
  getAddress,
  isPage,
  pickSite,
} from "../pick.ts";
import { DEFAULT_SITE } from "../sites.ts";

/** These only redirect to felixs.dev, which `_redirects` does afterwards. */
const OTHER_HOSTS = ["trueberryless.org", "www.felixs.dev"];

/**
 * Only answers with an address, never with a page, so Netlify keeps serving
 * every page straight from its cache.
 */
export default function pick(
  request: Request,
  { cookies }: Pick<Context, "cookies">
): Response | URL | undefined {
  const url = new URL(request.url);
  if (!isPage(url.pathname) || OTHER_HOSTS.includes(url.hostname)) {
    return undefined;
  }

  const { cookie, isDrawn, redirect, site } = pickSite(
    request,
    cookies.get(COOKIE)
  );
  if (cookie) {
    cookies.set({
      httpOnly: true,
      maxAge: COOKIE_SECONDS,
      name: COOKIE,
      path: "/",
      sameSite: "Lax",
      secure: true,
      value: cookie,
    });
  }
  if (redirect) {
    return new Response(null, {
      headers: { "Cache-Control": "no-store", Location: redirect.href },
      status: 302,
    });
  }

  // A rewrite to a page runs this function again, so it has to come to the same
  // result, which a site that was only just drawn would not.
  if (site === DEFAULT_SITE && isDrawn) return undefined;
  const address = getAddress(site, url.pathname);
  if (address === url.pathname) return undefined;
  url.pathname = address;
  return url;
}

export const config: Config = {
  // Netlify reads `.*` as anything, so `/.*` would exclude every page.
  excludedPath: ["/_*", "/.netlify/*", "/api/*", "/*.*"],
  onError: "bypass",
  path: "/*",
};
