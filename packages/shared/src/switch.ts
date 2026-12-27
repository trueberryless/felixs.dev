import {
  DEFAULT_SITE,
  SITE_NAMES,
  getBase,
  getNextSite,
} from "../../../router/sites.ts";
import { withBase } from "./paths";

const site =
  SITE_NAMES.find((name) => getBase(name) === withBase("")) ?? DEFAULT_SITE;
const next = getNextSite(site);

/**
 * The attributes of a link to the same page in the next site. It must not be
 * prefetched, since already asking for it switches the site.
 */
export const switchLink = next && {
  "data-astro-prefetch": "false",
  "data-astro-reload": true,
  href: `?site=${next}`,
  rel: "nofollow",
};
