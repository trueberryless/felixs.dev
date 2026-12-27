import sitemap from "@astrojs/sitemap";
import { defineSite } from "@felixs.dev/shared/astro.config";

export default defineSite({ integrations: [sitemap()] });
