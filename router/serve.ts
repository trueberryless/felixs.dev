import {
  type IncomingMessage,
  type ServerResponse,
  createServer,
} from "node:http";

import {
  COOKIE,
  COOKIE_SECONDS,
  getAddress,
  isPage,
  pickSite,
} from "./pick.ts";
import { DEFAULT_SITE, SITE_NAMES, type SiteName, getBase } from "./sites.ts";

type Handler = (request: IncomingMessage, response: ServerResponse) => void;

const HOST = process.env.HOST ?? "localhost";
const PORT = Number(process.env.PORT ?? 4321);
/** How many ports to try, unless a certain one is asked for. */
const PORTS = process.env.PORT ? 1 : 10;

process.env.ASTRO_NODE_AUTOSTART = "disabled";
if (!process.env.GITHUB_TOKEN) {
  try {
    process.loadEnvFile();
  } catch {
    // Optional, it only raises GitHub's rate limit.
  }
}

const handlers = Object.fromEntries(
  await Promise.all(
    SITE_NAMES.map(async (site) => {
      const entry = new URL(
        `../sites/${site}/dist/server/entry.mjs`,
        import.meta.url
      );
      const { handler } = (await import(entry.href)) as { handler: Handler };
      return [site, handler] as const;
    })
  )
) as Record<SiteName, Handler>;

/** Does what the edge function and the paths of the functions do online. */
const server = createServer((request, response) => {
  const url = new URL(request.url ?? "/", `http://${request.headers.host}`);
  if (!isPage(url.pathname)) {
    const owner = SITE_NAMES.find(
      (site) =>
        site !== DEFAULT_SITE && url.pathname.startsWith(`${getBase(site)}/`)
    );
    handlers[owner ?? DEFAULT_SITE](request, response);
    return;
  }

  const stored = new RegExp(`(?:^|; )${COOKIE}=([\\w.]+)`).exec(
    request.headers.cookie ?? ""
  )?.[1];
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers)) {
    if (typeof value === "string") headers.set(name, value);
  }
  const { cookie, redirect, site } = pickSite(
    new Request(url, { headers }),
    stored
  );
  if (cookie) {
    response.appendHeader(
      "Set-Cookie",
      `${COOKIE}=${cookie}; Max-Age=${COOKIE_SECONDS}; Path=/; HttpOnly; SameSite=Lax`
    );
  }
  if (redirect) {
    response.writeHead(302, { Location: redirect.href }).end();
    return;
  }
  request.url = getAddress(site, url.pathname) + url.search;
  handlers[site](request, response);
});

listen(PORT);

function listen(port: number) {
  const onListening = () => console.log(`http://${HOST}:${port}`);
  server
    .once("error", (error: NodeJS.ErrnoException) => {
      if (error.code !== "EADDRINUSE") throw error;
      server.off("listening", onListening);
      if (port + 1 < PORT + PORTS) {
        console.log(`Port ${port} is in use, trying the next one.`);
        listen(port + 1);
      } else {
        console.error(`Port ${port} is in use.`);
        process.exitCode = 1;
      }
    })
    .listen(port, HOST, onListening);
}
