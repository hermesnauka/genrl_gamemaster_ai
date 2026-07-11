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

The full cross-service contract (ports, JSON shapes, DB columns) that each service was built
against lives in the session scratchpad it was written in; the source of truth going forward
is the code itself plus this README.

## Running it

**Everything, via Docker:**
```bash
docker compose up --build
```
Then open `http://localhost:8080`. Postgres migrations run automatically from `db/init/`.

**Locally, service by service** (each README/`.env.example` inside a service directory has
specifics):
```bash
# 1. Postgres (or point DATABASE_URL at any Postgres 16 instance)
docker run -p 5432:5432 -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=genrl_gamemaster \
  -v $(pwd)/db/init:/docker-entrypoint-initdb.d:ro postgres:16-alpine

# 2. sim-service-java
cd sim-service-java && mvn spring-boot:run   # port 8081

# 3. orchestrator-py
cd orchestrator-py && pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000    # port 8000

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
Watch it live at `http://localhost:8080` (paste the `runId`, or use the dashboard's own form),
or via `GET /api/v1/runs/{runId}/status` / the SSE stream directly on orchestrator-py.

Stagnation window is intentionally short (5 generations, vs. the PRD's illustrative 50) so a
small demo run actually exercises the LLM mutation cascade instead of finishing before it ever
triggers.

## What's real vs. what's a stand-in

- **Real and tested per-service**: GA operators (tournament selection, crossover, gaussian
  mutation), the Pacman evaluator and its fitness formula, the FastAPI/LangGraph loop, the
  WebSocket/SSE relay, the React dashboard. Each service has its own unit tests.
- **Stand-in by design**: the game (custom maze, not Mario/Pacman ROMs — avoids licensing
  issues entirely); the "neural network" (linear policy, not a deep net — real neuroevolution,
  smaller scale); the OpenCode sandbox/API tier (a real code path, exercised via its
  "unreachable, fails over" branch rather than a live backend, since no such service exists
  here).
- **Not yet built**: authentication, the full institutional dashboard beyond the one page
  described above, deployment manifests (Kubernetes, Datadog/Firebase hooks) from the PRD's
  Phase 4.
