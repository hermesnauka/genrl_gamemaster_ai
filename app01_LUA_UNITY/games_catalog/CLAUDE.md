# games_catalog — standalone browser games (NOT part of the GA/RL architecture)

Scope note: this file governs `app01_LUA_UNITY/games_catalog/` only. It narrows, not replaces,
`../CLAUDE.md` and the root `../../CLAUDE.md`.

## What this directory is

A catalogue of small, **standalone, single-file** browser games — independent demos that plug
into no other service (not sim-service-java, not orchestrator-py, not gateway-node). Each game
is fully self-contained: `npm run build` produces one `dist/index.html` with everything inlined
(JS + CSS), openable directly with no server. Per an explicit user decision made in this
directory's first session (2026-07-12), **games here stay standalone unless a future request
explicitly asks to wire one into the GA/RL evaluation loop** (that would mean adding a new
`gameType` to `sim-service-java`'s evaluator, `orchestrator-py`'s GA, etc. — a much bigger
architectural change than anything in this directory today).

Existing games: `game_minesweeper_01/`, `game_minesweeper_02/` — two independent Minesweeper
implementations (different visual styles), both verified building cleanly via `tsc --noEmit` +
`vite build`. **Do not modify either of these unless specifically asked to.** They were
originally scaffolded under misleading names (`game_pacman_01/02`, despite containing
Minesweeper, not Pacman) and renamed to match their actual content on 2026-07-12 — if you ever
find a game folder whose name doesn't match its content again, flag it and ask before assuming
which one is stale.

## Convention for adding a new game

Every game here follows the same scaffold: React 19 + Vite 7 + TypeScript + Tailwind 4,
bundled with `vite-plugin-singlefile` so `npm run build` emits one inlined `dist/index.html`.
`_template/` holds the exact shared boilerplate (verified to build clean as of 2026-07-12) —
copy it as the starting point for a new game rather than hand-rolling config:

```
cp -r games_catalog/_template games_catalog/game_<name>_<NN>
cd games_catalog/game_<name>_<NN>
# edit index.html's <title>, and write src/App.tsx (delete the placeholder)
npm install
npx tsc --noEmit   # must be clean before considering the game done
npm run build      # must succeed; verify dist/index.html contains the inlined bundle
```

Folder naming: `game_<lowercase_name>_<two-digit-number>` (e.g. `game_snake_01`), matching the
existing `game_minesweeper_01/02` pattern — the number lets the same game concept have multiple
independent variants side by side (as Minesweeper already does).

`package.json`, `vite.config.ts`, `tsconfig.json` in `_template/` are copied verbatim from the
two existing games (confirmed byte-identical between them) — don't diverge from this shared
config without a concrete reason, so all games in the catalogue stay uniformly buildable/testable
the same way.

`node_modules/` and `dist/` are already covered by `app01_LUA_UNITY/.gitignore` — no per-game
gitignore needed.
