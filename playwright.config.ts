import { defineConfig, devices } from "@playwright/test";

import { COOKIE } from "./router/pick.ts";
import { SITE_NAMES } from "./router/sites.ts";

const PORT = 4321;
const baseURL = `http://127.0.0.1:${PORT}`;
const DEVICES = {
  desktop: devices["Desktop Chrome"],
  mobile: devices["Pixel 7"],
};

export default defineConfig({
  forbidOnly: Boolean(process.env["CI"]),
  fullyParallel: true,
  projects: [
    {
      name: "router",
      testDir: "router/tests",
      testMatch: "*.spec.ts",
      use: DEVICES.desktop,
    },
    ...SITE_NAMES.flatMap((site) =>
      Object.entries(DEVICES).map(([device, use]) => ({
        name: `${site} ${device}`,
        testDir: `sites/${site}/tests/e2e`,
        use: { ...use, storageState: getStateOf(site) },
      }))
    ),
  ],
  reporter: process.env["CI"]
    ? [["github"], ["html", { open: "never" }]]
    : "list",
  retries: process.env["CI"] ? 2 : 0,
  use: { baseURL, screenshot: "only-on-failure", trace: "on-first-retry" },
  webServer: {
    command: `HOST=127.0.0.1 PORT=${PORT} node router/serve.ts`,
    reuseExistingServer: false,
    timeout: 120_000,
    url: baseURL,
  },
  workers: process.env["CI"] ? 2 : "50%",
});

/** A browser that already got a site. */
function getStateOf(site: string) {
  return {
    cookies: [
      {
        domain: "127.0.0.1",
        expires: -1,
        httpOnly: true,
        name: COOKIE,
        path: "/",
        sameSite: "Lax" as const,
        secure: false,
        value: site,
      },
    ],
    origins: [],
  };
}
