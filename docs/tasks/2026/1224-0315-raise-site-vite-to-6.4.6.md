---
status: completed
pipeline_phase: null
plan: null
base_ref: null
perspectives: null
max_refine_rounds: 3
retries_remaining: 1
check_command: "LICENSE_API_BASE_URL=https://api.sutto.example.com LICENSE_PURCHASE_URL=https://x7c1.github.io/sutto/pricing npm run build:release && npm run check:strict && npm run test:run && STORE_URL=https://example.com npm run site:build && npm audit && node -e 'const v=require(\"./node_modules/vitepress/node_modules/vite/package.json\").version;const [a,b,c]=v.split(\".\").map(Number);if(a!==6||b<4||(b===4&&c<6)){console.error(\"vite under vitepress is\",v);process.exit(1)}' && node -e 'const p=require(\"./package.json\");if(p.devDependencies.vitepress!==\"^1.6.4\"){console.error(p.devDependencies.vitepress);process.exit(1)}'"
assignee: null
branch: task/1224-0315-raise-site-vite-to-6.4.6
created_at: 2026-12-23T18:06:45Z
updated_at: 2026-12-23T18:14:49Z
---

# build(deps): raise the site's vite to 6.4.6 and fix `site:dev`

## Overview

The documentation site under `site/` is built with vitepress 1.6.4, which
depends on vite 5. That vite has a critical advisory: exposing the
development server with `--host` lets a remote client run arbitrary code.
`npm audit` on `main` reports it (2 vulnerabilities, 1 critical).

Fix it by overriding the vite that vitepress uses, without moving vitepress
itself (vitepress 2 is still an alpha and changes the HTML of every page):

- In `package.json`, change `overrides.vitepress.vite` from
  `{ "esbuild": "^0.28.2" }` to
  `{ ".": "^6.4.6", "esbuild": "^0.28.2" }`. Keep `vitepress` at `^1.6.4`
  in `devDependencies`. Regenerate `package-lock.json` with `npm install`;
  `npm ls vite` then shows `vite@6.4.6` (or a later 6.x) under vitepress.
  The vite that vitest uses is a separate copy and must not change.

`npm run site:dev` is also broken on `main`: the server starts, then
crashes as soon as a page is requested, because esbuild 0.28 cannot lower
the dependency pre-bundle to Vite's default target. `build.target` already
carries the same workaround for the production build. Fix the dev server in
the same way, in `site/.vitepress/config.ts`:

```ts
optimizeDeps: {
  esbuildOptions: {
    target: 'esnext',
  },
},
```

under `vite`, with a short comment like the one on `build.target`. A
trial showed this starts with both vite 5 and vite 6 and does not change the
build output.

Do not change `.github/`, the extension's code under `src/`, or the site's
pages. If a guide under `docs/guides/` describes the site's vite or the
`overrides` entry, update it to match.

What is protected, and why:

- **The published site must not change.** The upgrade is for the
  development server; the built pages must stay as they are.

## Acceptance criteria

### Automated (pipeline-verified)

- [x] The release build, strict lint, tests and the site build pass.
- [x] `npm audit` reports no vulnerabilities.
- [x] The vite under vitepress is 6.4.6 or a later 6.x, and `vitepress`
      stays at `^1.6.4`.

### Before merge (verified outside the check command)

- [x] `STORE_URL=https://example.com npm run site:build` on this branch and
      on the commit it branched from (each in its own tree with its own
      `npm ci`) produces the same set of HTML files under
      `site/.vitepress/dist/`, and each file is identical after removing
      the 8-character hashes in asset file names (`.<hash>.js`,
      `.<hash>.css`) and inline `<script>` elements. If any page differs,
      stop and report the difference instead of opening the PR.
- [x] `STORE_URL=https://example.com npx vitepress dev site --port <port>`
      keeps running after `/sutto/` and `/sutto/usage` are requested, both
      return HTTP 200, and its output shows no error.
