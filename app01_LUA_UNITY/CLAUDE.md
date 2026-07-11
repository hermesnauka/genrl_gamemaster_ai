# GenRL GameMaster AI — reference implementation (app01_LUA_UNITY)

See `../CLAUDE.md` for the full PRD/ARD/SDLC this app implements. **This directory no longer
holds Lua/Unity content** — the name is a leftover from an earlier, unrelated project
(SecureVision/LuaGuard, a threat-modeling card game) that lived here before 2026-07-12; that
work is preserved in git history (commit `3bbc708`) but is otherwise gone from the working
tree. If you have older context describing this directory as a Lua backend + Unity frontend,
it is stale — re-read `README.md` and the actual `db/`, `sim-service-java/`, `orchestrator-py/`,
`gateway-node/`, `react-ui/` directories before trusting anything else about it.

## What this is

An MVP scaffold of the full 5-service architecture from `../CLAUDE.md` §2.1: a genetic
algorithm evolving a linear policy (neuroevolution) for a small custom 2D Pacman-clone,
orchestrated by a LangGraph state machine, with a 3-tier LLM mutation cascade
(OpenRouter Hermes 3 → OpenCode → local deterministic fallback) that fires when fitness
stagnates. Built breadth-first across all 5 services rather than deep on one, per an explicit
scoping decision made with the user at the start of this build — see `README.md` for the
architecture diagram, run instructions, and an honest "what's real vs. what's a stand-in"
section (custom maze instead of licensed ROMs, linear policy instead of a deep net, etc).

## Current state (verify against the filesystem before trusting this)

As of this rewrite (2026-07-12): all 5 services exist with real, working code and were each
individually built/tested in this environment (JDK 25, Maven, Python 3.14, Node 22 are all
available here, unlike some sibling apps) — `sim-service-java` compiles and its
`/api/v1/evaluate` endpoint was curl-tested; `orchestrator-py` passed 18 pytest tests and was
further verified against a real disposable Postgres + a mock sim-service, proving the full
stagnation → LLM-cascade → `local_fallback` → DB-write path end to end; `gateway-node` boots
and proxies/relays without crashing when the orchestrator is unreachable; `react-ui` builds
cleanly with `tsc` + `vite build`. What has **not** yet been verified is the full 5-service
stack wired together via `docker-compose.yml` — check `README.md`'s "what's real" section and
this file's own freshness before assuming that's since been proven too.

## Key decisions

- **Game:** a small hand-built Pacman-style grid maze (`sim-service-java`'s `engine/Maze`),
  not a licensed Super Mario/Pacman ROM — sidesteps IP/emulation-legality questions entirely
  while still exercising the same RL-environment shape the PRD describes.
- **"Neural network":** a linear policy (feature vector · weight matrix → argmax action),
  evolved directly by the GA. This is real neuroevolution (GA optimizing a policy's
  parameters via environment rollout, per PRD §1.1/§2.2), just a shallower model than a full
  MLP — upgrading `LinearPolicy`/`FeatureExtractor` to a small MLP is the natural next step if
  you want to go deeper rather than broader.
- **LLM cascade (PRD US-02/US-04):** all three tiers are real code in
  `orchestrator-py/app/llm_client.py` — OpenRouter Hermes 3, an OpenCode-shaped failover, and a
  local deterministic mutation-rate heuristic. Only the third tier is expected to actually run
  in this environment (no API keys, no network); the first two are real HTTP call paths, not
  stubs, gated cleanly by env-var presence rather than silently no-op'ing.
- **Stagnation window is 5 generations here, not the PRD's illustrative 50** — a deliberate
  demo-scale choice (`orchestrator-py/app/graph.py`) so a short run actually exercises the LLM
  mutation path instead of finishing before it ever triggers. Restore 50 (or make it
  configurable) before treating this as anything but a demo.
- **Visual identity** follows `../CLAUDE.md` §2.3 exactly: navy `#002C5B` / gold `#B59A57` /
  cream `#FCFBFA`, serif headings, sans-serif data — implemented in `react-ui/src/App.css` /
  `index.css`.

## Where to look for more

`README.md` is the primary source for this directory: architecture diagram, per-service run
commands, `docker compose up` instructions, and the "what's real vs. stand-in" honesty section.
`db/init/001_schema.sql` is the schema every service was built against — read it before
changing any service's DB queries. Each service directory has its own tests
(`sim-service-java/src/test`, `orchestrator-py/tests`) worth running before further changes.
