// ESLint flat config for Voidclaim — STARTER, not yet in the repo.
//
// Where this file goes: the root of the sub-project you are linting —
//   game-v17/eslint.config.js   (standalone build, the GitHub Pages one)
//   game/eslint.config.js       (the Hatch-space version; same config works,
//                                it already covers the Bun server block below)
// There is deliberately no config at the repo root: the repo root has no
// package.json — the two JS/TS projects live in game/ and game-v17/.
//
// Stack this was matched to (verified from the repo, 1 Jan 2027):
//   - "type": "module" in both package.json files  -> this file is ESM
//   - TypeScript 5.6.3, strict tsconfig, target ES2022, React 19 + three.js
//   - Bun 1.3.10 is the package manager / bundler (bun.lock, bunfig.toml)
//   - Client code is browser code (DOM lib in client/tsconfig.json);
//     build scripts (*.mjs) run under Bun/Node; game/ also has a Bun server.
//
// Install (from inside game-v17/ or game/):
//   bun add -d eslint @eslint/js globals typescript-eslint
//   # npm equivalent:
//   npm install -D eslint @eslint/js globals typescript-eslint
//
// Run:
//   bunx eslint .            # npm: npx eslint .
//   bunx eslint . --fix      # npm: npx eslint . --fix
//
// NOT verified against the full codebase — Muse could not clone the repo,
// so treat the first run as a discovery run (see README.md).

import js from "@eslint/js";
import globals from "globals";
import tseslint from "typescript-eslint";

export default tseslint.config(
  // Never lint build output, vendored tarballs/deps, or TS build info.
  // vendor/ in game-v17 holds dependency .tgz files; dist/ is build output.
  {
    ignores: ["dist/**", "vendor/**", "node_modules/**", "**/*.tsbuildinfo"],
  },

  // Recommended baselines: ESLint core + typescript-eslint.
  js.configs.recommended,
  ...tseslint.configs.recommended,

  // Client + shared TypeScript/TSX: browser environment.
  {
    files: ["**/*.{ts,tsx,mts,cts}"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser },
    },
    rules: {
      // --- Deliberate starter overrides (kept few on purpose) ---
      // The codebase is large and was written with no linter (App.tsx alone
      // is ~106 KB). These two fire a LOT on first contact; starting them at
      // "warn" lets lint be adopted without blocking on a cleanup backlog.
      // Promote to "error" once the warning count is near zero.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
      "@typescript-eslint/no-explicit-any": "warn",
      // `==` on purpose is rare in game code; loose equality with null is
      // the only exception worth allowing.
      eqeqeq: ["warn", "always", { null: "ignore" }],
      // console.log is fine in build scripts (see the .mjs block below) but
      // in shipped client code it should be a conscious choice.
      "no-console": ["warn", { allow: ["warn", "error"] }],
    },
  },

  // Build scripts (*.mjs at the project root, client/build.mjs):
  // they run under Bun on Node APIs, not in the browser.
  {
    files: ["**/*.mjs"],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.node, Bun: "readonly" },
    },
    rules: {
      "no-console": "off", // build scripts report via console by design
    },
  },

  // game/ only: the Bun server (server/src/**, built --target=bun).
  // Harmless in game-v17, which has no server/ directory.
  {
    files: ["server/**/*.{ts,tsx,mts,cts}"],
    languageOptions: {
      globals: { ...globals.node, Bun: "readonly" },
    },
  },
);
