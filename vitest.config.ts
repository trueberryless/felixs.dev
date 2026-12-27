import { defineConfig } from "vitest/config";

import { SITE_NAMES } from "./router/sites.ts";

export default defineConfig({
  test: {
    coverage: {
      include: [
        "packages/shared/src/cache.ts",
        "packages/shared/src/posts.ts",
        "router/pick.ts",
      ],
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      thresholds: { branches: 90, functions: 90, lines: 90, statements: 90 },
    },
    projects: [
      { test: { include: ["router/tests/*.test.ts"], name: "router" } },
      {
        test: {
          include: ["packages/shared/tests/*.test.ts"],
          name: "shared",
        },
      },
      ...SITE_NAMES.map((name) => ({
        resolve: {
          alias: {
            "@": new URL(`sites/${name}/src`, import.meta.url).pathname,
          },
        },
        test: { include: [`sites/${name}/tests/unit/*.test.ts`], name },
      })),
    ],
  },
});
