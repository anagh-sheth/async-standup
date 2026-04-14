# Async Standup

A multi-agent AI design review tool. Submit a software feature design (as markdown), and five AI agents — each with a distinct engineering role and personality — review it like a real senior engineering standup. Agents react to each other's feedback across multiple rounds, then a Judge synthesizes the debate into a final verdict.

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                     React Frontend                       │
│  ┌──────────┐ ┌──────────────┐ ┌──────────────────────┐ │
│  │ Auth Page │ │  Dashboard   │ │    Standup Room       │ │
│  └──────────┘ └──────────────┘ │  ┌─────┐ ┌─────┐     │ │
│                                 │  │Agent│ │Agent│ ... │ │
│                                 │  │Card │ │Card │     │ │
│                                 │  └─────┘ └─────┘     │ │
│                                 │  ┌──────────────┐    │ │
│                                 │  │ Judge Panel   │    │ │
│                                 │  └──────────────┘    │ │
│                                 └──────────────────────┘ │
└────────────────────┬────────────────────────────────────┘
                     │ WebSocket (token-by-token streaming)
                     │ REST API (CRUD, Auth)
┌────────────────────▼────────────────────────────────────┐
│                   FastAPI Backend                         │
│                                                          │
│  ┌─────────┐  ┌───────────────────────────────────────┐ │
│  │JWT Auth  │  │     Agent Orchestration Engine        │ │
│  │Middleware│  │                                       │ │
│  └─────────┘  │  Round 1: 5 agents review in parallel │ │
│               │         (asyncio.gather)              │ │
│  ┌─────────┐  │              │                        │ │
│  │Sessions  │  │  Round 2: 5 agents react to Round 1  │ │
│  │CRUD API  │  │         (asyncio.gather)              │ │
│  └─────────┘  │              │                        │ │
│               │  Judge: synthesizes full debate        │ │
│  ┌─────────┐  │              │                        │ │
│  │WebSocket │  │  [Optional extra rounds from user]   │ │
│  │Streaming │  └───────────────────────────────────────┘ │
│  └─────────┘          │                                  │
│                       │ Anthropic SDK (streaming)        │
│                       ▼                                  │
│              ┌─────────────────┐                         │
│              │ Claude Sonnet   │                         │
│              │ (5 personas +   │                         │
│              │  1 judge)       │                         │
│              └─────────────────┘                         │
└───────┬────────────────────────┬─────────────────────────┘
        │                        │
   ┌────▼─────┐           ┌─────▼─────┐
   │PostgreSQL │           │   Redis   │
   │(sessions, │           │(WebSocket │
   │ responses,│           │ session   │
   │ users)    │           │ state)    │
   └──────────┘           └───────────┘
```

## Agent Personas

| Agent | Role | Personality |
|-------|------|-------------|
| **Marcus Chen** | Backend Lead | 12yr distributed systems vet. Thinks in data flow, API contracts, failure modes. Blunt but fair. |
| **Priya Sharma** | Security Engineer | Ex-CrowdStrike. Thinks like an attacker. Flags auth gaps, injection vectors, trust boundaries. |
| **Jordan Rivera** | Product Manager | Ex-engineer turned PM. Asks "what problem does this solve?" Fights scope creep. |
| **Alex Okafor** | SRE / Infrastructure | Ex-Google SRE. First question: "how will we know this is broken?" Thinks in SLOs and blast radius. |
| **Sam Nguyen** | Junior Developer | 8 months on the team. Asks the "dumb questions" that turn out to be smart. Cares about DX and docs. |

## Review Flow

1. **Round 1** — All 5 agents review the design independently and in parallel
2. **Round 2** — Each agent reads all Round 1 responses and reacts (agree, push back, raise new issues)
3. **Judge** — Synthesizes the debate: what's blocking, what's approved, what needs more thought
4. **User Reply** (optional) — User can respond to agents, triggering additional rounds

## Tech Stack

- **Backend**: Python, FastAPI, Anthropic SDK, LangGraph, SQLAlchemy, Alembic
- **Frontend**: React, TypeScript, Tailwind CSS, WebSocket
- **Infrastructure**: PostgreSQL, Redis, Docker Compose

## Setup

### Prerequisites

- Docker & Docker Compose
- An Anthropic API key

### Quick Start

```bash
# 1. Clone and configure
cp .env.example .env
# Edit .env and add your ANTHROPIC_API_KEY

# 2. Start all services
docker-compose up --build

# 3. Run database migrations
docker-compose exec backend alembic upgrade head

# 4. Open the app
# Frontend: http://localhost:5173
# API docs: http://localhost:8000/docs
```

### Local Development (without Docker)

```bash
# Backend
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
# Start Postgres and Redis locally, then:
alembic upgrade head
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Get JWT token |
| GET | `/api/auth/me` | Current user |
| POST | `/api/sessions/` | Create review session |
| GET | `/api/sessions/` | List sessions |
| GET | `/api/sessions/:id` | Get session with responses |
| PATCH | `/api/sessions/:id` | Update session |
| DELETE | `/api/sessions/:id` | Delete session |
| WS | `/ws/standup/:id?token=` | Real-time standup stream |

## Environment Variables

| Variable | Description |
|----------|-------------|
| `ANTHROPIC_API_KEY` | Your Anthropic API key |
| `DATABASE_URL` | PostgreSQL connection string |
| `REDIS_URL` | Redis connection string |
| `JWT_SECRET_KEY` | Secret for signing JWTs |
| `JWT_EXPIRATION_MINUTES` | Token lifetime (default: 1440) |
