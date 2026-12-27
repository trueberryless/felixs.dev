import { defineSite } from "@felixs.dev/shared/astro.config";

export default defineSite({
  fonts: {
    defaults: {
      // The two fonts of every first screen.
      preload: (family, { meta, style }) =>
        /Nunito|Fredoka/.test(family) &&
        meta?.subset === "latin" &&
        style !== "italic",
    },
  },
});
