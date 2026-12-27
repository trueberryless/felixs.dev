# My corner of the internet

[![Built with Astro](https://astro.badg.es/v2/built-with-astro/tiny.svg)](https://astro.build)
![Core Web Vitals](https://page-speed.dev/badge/felixs.dev)
[![Netlify Status](https://api.netlify.com/api/v1/badges/4f136a11-bf8c-4211-b702-78b79a5426ef/deploy-status)](https://app.netlify.com/projects/trueberryless/deploys)

## Sites

felixs.dev comes in more than one version. Whoever opens it gets one of them at random and keeps it for the whole visit. After a break of three hours, the next visit draws again.

| Code name | Share | Look                                             |
| --------- | ----- | ------------------------------------------------ |
| `cosmos`  | 75%   | Space, planets and a dark mode                   |
| `pips`    | 25%   | A little heaven where the Pips live, full of hues |

To see a certain one, add its name to any address, like [felixs.dev/?site=pips](https://felixs.dev/?site=pips). `?site=random` draws again. The footer has a link to the next one.

- `sites/` has one Astro project per version.
- `packages/shared` loads the posts, books, music and everything else they show, and has the Astro config they share.
- `router/` picks the version in a Netlify Edge Function and builds all of them into one deploy.

### Add a site

1. Create `sites/<name>` with a `package.json`, an `astro.config.mjs` and a `tsconfig.json` like the ones in `sites/pips`.
2. Add the name and its share to `router/sites.ts`. The build, the tests and the preview pick it up from there.
3. Write links to pages as usual, like `/blog`. Files from `public/` and endpoints need `withBase` from `@felixs.dev/shared/paths`, and `Astro.url.pathname` needs `withoutBase`, since every site but `cosmos` is served from a folder like `/_pips`.

Every site needs the same pages, so that links keep working whichever version somebody gets. A site with a share of `0` is only shown to those who ask for it by name.

## Development

Requires Node.js 24 and pnpm.

```shell
pnpm install
pnpm --filter pips dev
```

| Command             | Description                                                          |
| ------------------- | -------------------------------------------------------------------- |
| `pnpm dev`          | Start every site, each on its own port                               |
| `pnpm build`        | Build every site                                                     |
| `pnpm preview`      | Serve the built sites together, with the same draw as online         |
| `pnpm check`        | Type check everything                                                |
| `pnpm lint`         | Lint with oxlint                                                     |
| `pnpm format:check` | Check formatting with oxfmt                                          |
| `pnpm knip`         | Find unused files and dependencies                                   |
| `pnpm test`         | Unit tests with Vitest                                               |
| `pnpm test:e2e`     | Build, then run the Playwright tests of every site through the draw  |

The content on the landing page is loaded at request time through server islands from GitHub and ATproto. The end-to-end tests therefore only assert what does not depend on that data.

## License

Licensed under the MIT license, Copyright © trueberryless.

See [LICENSE](https://github.com/trueberryless/felixs.dev/blob/main/LICENSE) for more information.
