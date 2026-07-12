# genrl_gamemaster_ai

Genetic Algorithms with Reinforcement Learning: gamemaster with ai (player's gaming simulation of the 2D game).
This technical documentation constitutes the formal functional and architectural specification for the advanced neuroevolutionary system **GenRL GameMaster AI**, designed for automated learning and strategy optimization in two-dimensional game environments (2D Simulators such as *Super Mario* and *Pacman*). The system integrates Reinforcement Learning (RL) techniques with meta-optimization driven by Genetic Algorithms (GA), coordinated via a multi-agent LLM/LRM orchestration framework.

## Quick start: ./$PROJECT/scripts/local-dev-up.sh script and 'docker compose' (recommended)

ATTENTION!!! Remember about hiding secrets and passwords in Vaults, secured .env file (not commited) or environment variables (like "${POSTGRES_PASSWORD}") to keep them in secret.
In this manual secrets and passwords are not secured in such proper way: only for educational purpose and better understanding what is going on. Learn how to hide and keep in secret in Vaults... You can run this open-source code at your own risk. Caveat emptor. 

### Quick start:

This repo currently contains one implementation, `app01_LUA_UNITY/`. See that directory's
`README.md` for the actual quick start (Docker Compose, required API keys):

```bash
cd app01_LUA_UNITY
cp .env.example .env
# edit .env: OPENROUTER_API_KEY (required), JWT_SECRET
./scripts/local-dev-up.sh
docker compose up --build
```

## Documentation

- `CLAUDE.md` — repo map and pointers.
- `app01_LUA_UNITY/CLAUDE.md` — architecture and current status.
- `app01_LUA_UNITY/CONTRACT.md` — the binding API/event contract across all services.
- `documentation_genrl_gamemaster_ai_en.md` / `dokumentacja_genrl_gamemaster_ai_PL.md` — full PRD/ARD/SDLC
  (product vision, personas, sprint plan).

## SOURCES:

