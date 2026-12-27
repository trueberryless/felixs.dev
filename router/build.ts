import { spawn } from "node:child_process";
import { cp, mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { DEFAULT_SITE, SITE_NAMES, type SiteName, getBase } from "./sites.ts";

/** Files that only count at the root, which the default site takes care of. */
const ROOT_FILES = ["_headers", "_redirects", "robots.txt"];
const isForNetlify = process.env.ADAPTER_TYPE === "netlify";

if (!process.env.GITHUB_TOKEN) {
  try {
    process.loadEnvFile();
  } catch {
    // Optional, it only raises GitHub's rate limit.
  }
}

await Promise.all(SITE_NAMES.map(buildSite));
if (isForNetlify) await assemble();

function buildSite(site: SiteName): Promise<void> {
  return new Promise((resolve, reject) => {
    spawn("pnpm", ["--filter", `./sites/${site}`, "build"], {
      env: { ...process.env, SITE_BASE: getBase(site) || "/" },
      stdio: "inherit",
    }).on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${site} failed to build`))
    );
  });
}

interface NetlifyConfig {
  headers: unknown[];
  images: { remote_images: string[] };
}

interface SkewProtection {
  patterns: string[];
  sources: unknown[];
}

/** Turns the builds of all sites into one deploy. */
async function assemble() {
  const output = join(".netlify", "v1");
  await Promise.all(
    ["dist", output].map((path) => rm(path, { force: true, recursive: true }))
  );
  await mkdir(join(output, "functions"), { recursive: true });

  // The default site first, since the others go into its folder.
  await cp(join("sites", DEFAULT_SITE, "dist"), "dist", { recursive: true });
  await Promise.all(
    SITE_NAMES.map(async (site) => {
      if (site !== DEFAULT_SITE) {
        const folder = join("dist", getBase(site));
        await cp(join("sites", site, "dist"), folder, { recursive: true });
        await Promise.all(
          ROOT_FILES.map((file) => rm(join(folder, file), { force: true }))
        );
      }
      await moveFunction(site, join(output, "functions", site));
    })
  );

  const configs = await readAll<NetlifyConfig>("config.json");
  await writeJson(join(output, "config.json"), {
    headers: configs.flatMap(({ value }) => value.headers),
    images: {
      remote_images: [
        ...new Set(configs.flatMap(({ value }) => value.images.remote_images)),
      ],
    },
  });

  // Only there when Netlify itself builds.
  const skews = await readAll<SkewProtection>("skew-protection.json");
  if (skews[0]) {
    await writeJson(join(output, "skew-protection.json"), {
      patterns: [
        ...new Set(
          skews.flatMap(({ site, value }) =>
            value.patterns.map((pattern) =>
              pattern.startsWith("/") ? getBase(site) + pattern : pattern
            )
          )
        ),
      ],
      sources: skews[0].value.sources,
    });
  }
}

/** Gives a site's server its own name and only the paths of that site. */
async function moveFunction(site: SiteName, target: string) {
  await rename(join("sites", site, ".netlify/v1/functions/ssr"), target);
  const entry = join(target, "ssr.mjs");
  const code = await readFile(entry, "utf8");
  const paths =
    site === DEFAULT_SITE
      ? `path: '/*', excludedPath: ${JSON.stringify(
          SITE_NAMES.filter((name) => name !== site).map(
            (name) => `${getBase(name)}/*`
          )
        )}`
      : `path: '${getBase(site)}/*'`;
  const moved = code
    .replace("path: '/*'", paths)
    .replace("name: 'Astro SSR'", `name: '${site}'`);
  if (!moved.includes(paths)) {
    throw new Error("The Netlify adapter changed how it writes functions");
  }
  await writeFile(join(target, `${site}.mjs`), moved);
  await rm(entry);
}

async function readAll<T>(
  file: string
): Promise<{ site: SiteName; value: T }[]> {
  const all = await Promise.all(
    SITE_NAMES.map(async (site) => {
      const path = join("sites", site, ".netlify/v1", file);
      const text = await readFile(path, "utf8").catch(() => undefined);
      return text ? [{ site, value: JSON.parse(text) as T }] : [];
    })
  );
  return all.flat();
}

function writeJson(path: string, value: unknown) {
  return writeFile(path, JSON.stringify(value));
}
