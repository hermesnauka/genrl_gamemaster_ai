# GenRL GameMaster AI — reference implementation (app01_LUA_UNITY)

An MVP scaffold of the polyglot architecture described in
`../documentation_genrl_gamemaster_ai_en.md` (PRD/ARD/SDLC): a genetic algorithm evolving a
neural-network policy for a 2D game, evaluated in a real-time simulator, with an LLM-driven
mutation step that kicks in when evolution stagnates. This directory previously held an
unrelated app (see git history, commit `3bbc708`); it was repurposed for this build.

Scope note: this is a working MVP slice, not the full 6-month PRD. The game is a small
custom Pacman-style grid maze (not a licensed Super Mario/Pacman ROM), the "neural network"
is a linear policy (weights evolved directly by the GA — real neuroevolution, just not deep),
and the LLM mutation step defaults to a local deterministic fallback unless you supply real
`OPENROUTER_API_KEY` / `OPENCODE_API_KEY` values.

**Status: all 5 services build, all tests pass, and the full loop (start a run from the
dashboard → live-updating chart/table → completion) has been driven end-to-end through a real
browser.** See "Known-fixed issues" below for bugs this involved catching.

## Architecture

```
react-ui (5173/8080) --HTTP+WS--> gateway-node (4000) --HTTP+SSE--> orchestrator-py (8000)
                                                                          |         \
                                                                     Postgres    sim-service-java (8081)
                                                                     (5432)      (headless Pacman evaluator)
```

| Service | Stack | Role |
| --- | --- | --- |
| `react-ui` | Vite + React + TS | Navy/gold dashboard: start a run, watch fitness converge, read LLM reasoning live |
| `gateway-node` | Express + `ws` | BFF: proxies REST to orchestrator-py, re-broadcasts its SSE event stream as WebSocket messages |
| `orchestrator-py` | FastAPI + LangGraph | The evolutionary loop: population → evaluate → record → stagnation check → LLM mutation (3-tier cascade) → reproduce |
| `sim-service-java` | Spring Boot + LangChain4j | Headless Pacman-clone; runs a genome's linear policy for up to N steps and returns fitness |
| `db` | PostgreSQL 16 | `runs`, `generations`, `chromosomes`, `llm_sessions`, `audit_log` (see `db/init/001_schema.sql`) |

`games_catalog/` is a separate, **unrelated** thing living alongside these 5 services — see
its own section below.

The full cross-service contract (ports, JSON shapes, DB columns) that each service was built
against lives in the session scratchpad it was written in; the source of truth going forward
is the code itself plus this README.

## Running it

### Option A: Docker Compose (the intended path — not yet exercised in every environment)

```bash
docker compose up --build
```
Then open `http://localhost:8080`. Postgres migrations run automatically from `db/init/`.

**Caveat:** the `docker compose` v2 plugin isn't installed in every environment this has been
built in (`docker: unknown command: docker compose`) — if that's you, use Option B below, which
is the exact manual wiring that's actually been verified working end-to-end, including a full
browser-driven run.

### Option B: manual `docker run` wiring (verified working)

Equivalent to the compose file, one container at a time. Substitute your own host ports if
`5432`/`8081`/`8000`/`4000`/`8080` are already taken locally (this repo has been run with
`18000`/`14000`/`18080` substitutes when they were).

```bash
docker network create genrl-net

docker build -t genrl-sim ./sim-service-java
docker build -t genrl-orchestrator ./orchestrator-py
docker build -t genrl-gateway ./gateway-node
docker build -t genrl-react --build-arg VITE_GATEWAY_URL=http://localhost:4000 ./react-ui

docker run -d --name genrl-pg --network genrl-net --network-alias postgres \
  -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=genrl_gamemaster \
  -v "$(pwd)/db/init:/docker-entrypoint-initdb.d:ro" postgres:16

docker run -d --name genrl-sim --network genrl-net --network-alias sim-service-java \
  -p 8081:8081 genrl-sim

docker run -d --name genrl-orch --network genrl-net --network-alias orchestrator-py \
  -p 8000:8000 \
  -e DATABASE_URL=postgresql://postgres:postgres@postgres:5432/genrl_gamemaster \
  -e SIM_SERVICE_URL=http://sim-service-java:8081 \
  genrl-orchestrator

docker run -d --name genrl-gw --network genrl-net --network-alias gateway-node \
  -p 4000:4000 -e ORCHESTRATOR_URL=http://orchestrator-py:8000 genrl-gateway

docker run -d --name genrl-ui --network genrl-net -p 8080:80 genrl-react
```

Then open `http://localhost:8080`.

**If you rebuild a service's image after editing its source**, `docker rm -f <container>` and
re-run its `docker run` line — a stopped/removed container's image is *not* automatically
refreshed, and re-running an old image silently serves stale code (this bit us once this
session: the gateway's WS fix wasn't picked up until the container was rebuilt and recreated).

### Option C: locally, service by service (no Docker)

Each service directory's own `.env.example` (where present) has the specifics.

```bash
# 1. Postgres (or point DATABASE_URL at any Postgres 16 instance)
docker run -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=genrl_gamemaster \
  -v $(pwd)/db/init:/docker-entrypoint-initdb.d:ro postgres:16-alpine

# 2. sim-service-java
cd sim-service-java && mvn spring-boot:run   # port 8081

# 3. orchestrator-py
cd orchestrator-py && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --reload --port 8000    # port 8000

# 4. gateway-node
cd gateway-node && npm install && npm start  # port 4000

# 5. react-ui
cd react-ui && npm install && npm run dev    # port 5173
```

## Starting a training run

```bash
curl -X POST http://localhost:4000/api/v1/runs \
  -H 'Content-Type: application/json' \
  -d '{"gameType":"pacman","populationSize":20,"maxGenerations":30}'
# -> {"runId": "..."}
```
Watch it live at `http://localhost:8080` — use the dashboard's own "Start Run" form (it talks
to gateway-node directly), or connect to `ws://localhost:4000/ws/runs/{runId}` yourself, or
read the raw SSE stream directly off orchestrator-py at
`GET http://localhost:8000/api/v1/runs/{runId}/events`.

Stagnation window is intentionally short (5 generations, vs. the PRD's illustrative 50) so a
small demo run actually exercises the LLM mutation cascade instead of finishing before it ever
triggers.

## Running the tests

```bash
# orchestrator-py — 22 tests
cd orchestrator-py
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m pytest -q

# sim-service-java — 15 tests
cd sim-service-java
mvn test
```

**Gotcha:** if `mvn test` fails immediately with `LocalRepositoryNotAccessibleException`
pointing at a path you don't recognize, your machine's system-wide `~/.m2`/`/etc/maven`
settings may point `localRepository` somewhere unwritable/nonexistent. Override it rather than
editing that system config:
```bash
mvn -Dmaven.repo.local="$HOME/.m2/repository" test
```

## games_catalog/ — standalone browser games (unrelated to the GA/RL loop above)

A separate catalogue of small, single-file browser games that plug into **none** of the 5
services above — no shared database, no GA, no LLM cascade. Each is React 19 + Vite + TS +
Tailwind, built with `vite-plugin-singlefile` into one self-contained `dist/index.html`.

- `game_minesweeper_01/`, `game_minesweeper_02/` — two independent Minesweeper
  implementations (different visual styles). Both build clean (`npm install && npm run build`)
  and have been reviewed for correctness.
- `_template/` — the shared scaffold (verified to build clean) to copy when adding a new game.
- See `games_catalog/CLAUDE.md` for the full convention (folder naming, exact copy/build
  steps) and the explicit rule that existing games shouldn't be modified without being asked.

To run any single game locally:
```bash
cd games_catalog/game_minesweeper_01   # or _02, or a new one you've added
npm install
npm run dev      # dev server, or:
npm run build && open dist/index.html  # single static file, no server needed
```

## Known-fixed issues (worth knowing if you're touching these files)

Found and fixed while actually driving the app end-to-end (unit tests alone didn't catch any
of these — green tests + clean builds proved the code compiles, not that a user could complete
the workflow):

- **`gateway-node`'s SSE→WebSocket relay delivered zero events.** orchestrator-py's SSE frames
  (sse-starlette/uvicorn) are separated by `\r\n\r\n`, but the relay's frame-boundary parser
  searched for LF-only `\n\n`, which never matches inside a CRLF pair — so no frame boundary
  was ever found and no event was ever forwarded, even though the bytes did arrive over the
  wire. Fixed in `gateway-node/src/index.js` (`streamRunEvents`) by matching `/\r?\n\r?\n/` and
  splitting lines on `/\r?\n/`.
- **CORS blocked every fetch from react-ui to gateway-node** when served from a different
  origin/port (e.g. nginx on `:8080` vs. the gateway on `:4000`) — no
  `Access-Control-Allow-Origin` header, no `OPTIONS` handling. Fixed with a small CORS
  middleware in `gateway-node/src/index.js`.
- **react-ui posted to the wrong endpoint.** `api.ts`'s `startRun()` called `POST /api/runs`;
  every other service in the stack uses the `/api/v1/...` prefix. Fixed to `/api/v1/runs`.
- **The "Start Run" button never re-enabled after a run finished.** `App.tsx` checked
  `runStatus !== "complete"`, but orchestrator-py only ever emits the status string
  `"completed"` (or `"failed"`) — so the button stayed stuck on "Run in progress..." forever.
  Fixed the string comparison (and a matching stale fallback in `useRunSocket.ts`).

## What's real vs. what's a stand-in

- **Real and tested per-service**: GA operators (tournament selection, crossover, gaussian
  mutation), the Pacman evaluator and its fitness formula, the FastAPI/LangGraph loop, the
  WebSocket/SSE relay, the React dashboard. Each service has its own unit tests, and the full
  stack has been driven end-to-end through a real browser (see above).
- **Stand-in by design**: the game (custom maze, not Mario/Pacman ROMs — avoids licensing
  issues entirely); the "neural network" (linear policy, not a deep net — real neuroevolution,
  smaller scale); the OpenCode sandbox/API tier (a real code path, exercised via its
  "unreachable, fails over" branch rather than a live backend, since no such service exists
  here).
- **Not yet built**: authentication, the full institutional dashboard beyond the one page
  described above, deployment manifests (Kubernetes, Datadog/Firebase hooks) from the PRD's
  Phase 4. `docker compose up` itself also hasn't been exercised in every environment (see
  Option A above) — only the equivalent manual wiring has.
