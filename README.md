<p align="center">
  <strong>DevPulse AI</strong><br/>
  <em>Understand any codebase in seconds, not weeks.</em>
</p>

<p align="center">
  <a href="#"><img src="https://img.shields.io/github/actions/workflow/status/devpulse-ai/devpulse-ai/ci.yml?style=flat-square" alt="CI"/></a>
  <a href="#"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="License"/></a>
  <a href="#"><img src="https://img.shields.io/github/stars/devpulse-ai/devpulse-ai?style=flat-square" alt="Stars"/></a>
  <a href="#"><img src="https://img.shields.io/badge/demo-live-purple?style=flat-square" alt="Demo"/></a>
</p>

---

## What is DevPulse AI?

DevPulse AI is an intelligent code intelligence platform powered by RAG pipelines, LLMs, and real-time codebase understanding. Connect any GitHub repository and ask natural language questions — get precise, cited answers backed by AST-level code comprehension.

## Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                        DevPulse AI                                │
│                                                                    │
│  ┌─────────┐    ┌─────────┐    ┌─────────┐                       │
│  │  Web    │───▸│  API    │───▸│  AI     │                       │
│  │ Next.js │    │ Express │    │ FastAPI │                       │
│  │ :3000   │    │ :4000   │    │ :8000   │                       │
│  └─────────┘    └────┬────┘    └────┬────┘                       │
│                      │              │                             │
│                 ┌────┴────┐   ┌────┴────┐                        │
│                 │Postgres │   │Pinecone │                        │
│                 │ :5432   │   │ (cloud) │                        │
│                 └─────────┘   └─────────┘                        │
│                      │                                            │
│                 ┌────┴────┐                                       │
│                 │  Redis  │                                       │
│                 │ :6379   │                                       │
│                 └─────────┘                                       │
└──────────────────────────────────────────────────────────────────┘
```

## Key Features

- **Codebase Q&A** — Natural language queries with cited, context-aware answers
- **AST-Aware Chunking** — Tree-sitter parses functions, classes, and interfaces
- **Hybrid Retrieval** — Dense vectors + BM25 + Reciprocal Rank Fusion
- **Sub-400ms P99** — Embedding cache + optimized pipeline
- **Real-time Indexing** — WebSocket progress updates, delta re-indexing
- **GitHub Integration** — OAuth, private repos, automatic sync

## Benchmarks

| Metric | Result |
|--------|--------|
| P99 query latency | 340ms at 50 concurrent users (k6) |
| Embedding cache hit rate | 72% on repeated queries |
| Delta re-index time | avg 8.4s for incremental commits |
| Full index (10k LOC repo) | ~47s |

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/devpulse-ai/devpulse-ai.git
cd devpulse-ai && pnpm install

# 2. Start infrastructure
docker compose up -d postgres redis

# 3. Configure environment
cp .env.example .env  # Edit with your API keys

# 4. Run all services
pnpm turbo dev
```

The web app will be available at `http://localhost:3000`.

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | ✅ |
| `REDIS_URL` | Redis connection string | ✅ |
| `GITHUB_CLIENT_ID` | GitHub OAuth app client ID | ✅ |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth app secret | ✅ |
| `OPENAI_API_KEY` | OpenAI API key for embeddings + chat | ✅ |
| `PINECONE_API_KEY` | Pinecone vector DB API key | ✅ |
| `PINECONE_ENVIRONMENT` | Pinecone environment (e.g. us-east-1-aws) | ✅ |
| `PINECONE_INDEX_NAME` | Pinecone index name | ✅ |
| `JWT_SECRET` | JWT signing secret (min 32 chars) | ✅ |
| `API_SECRET` | AES-256-GCM encryption key (min 32 chars) | ✅ |
| `APP_URL` | Frontend URL (default: http://localhost:3000) | |
| `AI_SERVICE_URL` | AI service URL (default: http://localhost:8000) | |

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, TypeScript, Tailwind CSS, Zustand, SWR |
| API | Express 4, Drizzle ORM, BullMQ, WebSocket |
| AI | FastAPI, OpenAI, Pinecone, tree-sitter, tiktoken |
| Database | PostgreSQL 16, Redis 7 |
| Infrastructure | Docker Compose, Turborepo, GitHub Actions |

## Project Structure

```
devpulse-ai/
├── apps/
│   ├── web/          # Next.js 14 frontend
│   ├── api/          # Express API server
│   └── ai/           # FastAPI AI service
├── packages/
│   ├── types/        # Shared TypeScript types
│   ├── config/       # Shared configuration
│   └── utils/        # Shared utilities
├── infra/
│   └── load-tests/   # k6 performance tests
├── docker-compose.yml
├── turbo.json
└── pnpm-workspace.yaml
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feat/my-feature`
3. Commit changes: `git commit -m 'feat: add my feature'`
4. Push: `git push origin feat/my-feature`
5. Open a Pull Request

## Deploy on Vercel (frontend)

1. Import this repo in [Vercel](https://vercel.com/new), set **Root Directory** to `apps/web`.
2. **Install** / **Build** are set via `apps/web/vercel.json` (runs `pnpm install` and `turbo build` from the monorepo root).
3. In Vercel **Environment Variables**, add at least `NEXT_PUBLIC_API_URL` pointing to your deployed API (or a placeholder). Copy values from `.env.example`; never commit `.env`.

## License

MIT © DevPulse AI