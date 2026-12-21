# Voidclaim Tycoon — Source Export Notes

Exported 21 Dec 2026 (Australia/Sydney) from the live Muse space
`voidclaim-tycoon-2` (v16) at `~/workspace/ts-spaces/voidclaim-tycoon-2`.
This export closes the gap found in `../CODEBASE-REVIEW-2026-12-21.md`:
the project repo previously held specs and reviews only — no game source.

**Staged locally only. Not pushed to GitHub.**

## What was exported

42 files, ~11 MB: the complete hand-written source and configuration,
byte-identical to the live space (verified with `diff -r`).

| Path | What it is |
|---|---|
| `client/src/` | React 19 client: `App.tsx` (2,901 lines), entry `main.tsx`, typed RPC client `api.ts`, `theme.css`, cover art, and the game itself in `client/src/game/` — `engine.ts` (Three.js scene), `logic.ts`, `data.ts`, `content.ts`, `audio.ts` (procedural WebAudio), `fallback2d.ts` |
| `client/index.html`, `client/build.mjs`, `client/tsconfig.json` | Client shell, bundler entry, TS config |
| `server/src/actions.ts` | The entire backend: three actions — `get_state`, `save_state`, `reset_game` (485 lines, incl. save validation, offline-earnings grant, backup/quarantine, save ordering) |
| `server/src/schema.ts` | Drizzle/SQLite schema: `game_save`, `save_backup`, `save_quarantine`, `save_meta` |
| `server/tsconfig.json` | Server TS config |
| `drizzle/` | SQL migrations 0001–0004 + journal — enough to recreate the save database from scratch |
| `package.json`, `bun.lock`, `bunfig.toml`, `tsconfig.base.json` | Bun project config and lockfile (bun 1.3.10) |
| `space.json` | Muse space manifest (slug, entry point) |
| `DATA-PLAN.md`, `AGENTS.md` | The space's own data plan and build house-rules |
| `icon.webp`, `.xmds-icon` | Space icon/metadata |
| `vendor/` | The 9 dependency tarballs `package.json` references by absolute `file:` path (see Coupling) — including `three`, `@types/three`, and `space-sdk.tgz` (`@hatch/space-sdk`) |

## What was deliberately excluded

- `node_modules/` (169 MB) — regenerable via `bun install`.
- Build output: `.space-build/`, `.space-build-cvm/`, `client/dist/`,
  `client/dist-cvm/`, `server/dist/` — regenerable via the build scripts.
- `audits/` (64 MB of QA screenshots/reports) and `.harness/` (builder
  state, probe databases) — Muse build tooling artifacts, not game source.
- `app.db` — the **live save database** (Nav's current game save). It is
  runtime data, not source. The schema is fully reproducible from
  `drizzle/`; a standalone copy starts with a fresh save.
- `.tsbuildinfo*` — TypeScript incremental-build caches.
- Historical snapshots in `~/workspace/space-versions/voidclaim-tycoon-2`
  (v7–v16 digests) and the dep tarballs in `~/workspace/space-deps/` stay
  where they are; the needed tarballs were copied into `vendor/`.

## Verification

- File counts match: 33 source files in scope on both sides, plus the 9
  vendored tarballs = 42 files in this export. `diff -r` clean.
- Typecheck (run on a scratch copy of this export, live space untouched):
  - Server: **passes** (`tsc --noEmit -p server/tsconfig.json`).
  - Client: **one pre-existing error** in the live v16 source —
    `client/src/game/logic.ts(286,7): error TS6133: 'CONSUMABLE_IDS' is
    declared but its value is never read.` The Bun bundler doesn't gate on
    it, which is why the live game builds; a strict standalone CI would
    fail until that unused constant is removed or used. Left as-is here so
    the export stays faithful to the shipped source.

## Muse-runtime coupling — the honest part

The game logic (client + `game/` modules) is ordinary React/Three.js and
is portable. The **backend and build are coupled to the Muse spaces
runtime** through one package, `@hatch/space-sdk`:

1. **Action framework** — `server/src/actions.ts` builds its three actions
   with `defineAction`/`Ctx` from `@hatch/space-sdk`, and gets its database
   via `ctx.db()` (Drizzle over a runtime-provided SQLite file, `app.db`).
   `ctx.invalidateQueries()` is also SDK-provided.
2. **RPC transport** — `client/src/api.ts` uses `createActionClient` from
   `@hatch/space-sdk/client`, which POSTs `{action, args}` to `./actions`;
   `main.tsx` uses the SDK's shared `spaceQueryClient` and expects the
   runtime's page shell (`[data-generated-space-root]`, `hatch-space-root`
   classes for safe-area/chrome layout).
3. **Build** — `client/build.mjs` is a 10-line call into
   `@hatch/space-sdk/build` (Bun.build config, Tailwind plugin, asset
   naming); the server build is a plain `bun build` of `actions.ts`.
4. **Absolute-path dependencies** — `package.json` (and `bun.lock`) point
   `three`, `@types/three`, six override packages, and `@hatch/space-sdk`
   itself at `file:` tarballs under `/home/hatch/workspace/space-deps/…`
   and `/opt/hatch/…`. Those tarballs are vendored in `vendor/`, but the
   paths in `package.json`/`bun.lock` still name the original locations.

There is no other hidden coupling: no Muse APIs, accounts, or network
calls in the game code; all audio/3D is procedural/local; the save is a
single versioned JSON blob (schema v2).

## Running it standalone — what it would take

Not runnable outside Muse as-is. The path, in order:

1. Install Bun 1.3.x. Rewrite the `file:` paths in `package.json` to the
   `vendor/*.tgz` copies (or publish the SDK tarballs to a local registry),
   delete `bun.lock`, and `bun install`.
2. Replace the SDK backend: a small Bun/Node HTTP server that accepts
   POST `{action, args}` at `/actions`, dispatches to the three actions in
   `server/src/actions.ts`, and supplies a Drizzle `bun:sqlite` database
   created by applying `drizzle/*.sql`. `defineAction` is a thin
   validation wrapper (Zod) — the action bodies port almost verbatim.
3. Replace the SDK client helpers: `createActionClient` is a typed proxy
   over that same POST endpoint (easy to reimplement in ~50 lines), and
   `spaceQueryClient` is a stock React Query `QueryClient`.
4. Replace `buildClient` with an equivalent direct `Bun.build` call
   (React production bundle + Tailwind), and serve `client/dist` plus the
   `/actions` endpoint from the same origin.
5. Fix the one client typecheck error above if strict CI is wanted.

Estimated effort: a day or less of plumbing; no game-logic changes needed.
Until that shim exists, this export is a complete, faithful **source
archive** — readable, diffable, typecheckable, and rebuildable inside the
Muse runtime — rather than a turnkey standalone build.
