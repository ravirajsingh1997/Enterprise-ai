# CEO Agent

Standalone executive decision-intelligence service for the CEO Agent. Self-contained — no
dependency on other executive agents. Everything the CEO Agent needs (API, AI orchestration,
memory, RAG, workspaces, libraries, configuration, dashboards, integrations, reports) lives in
this repository.

## Quick start

```bash
cp .env .env.local   # fill in real secrets
npm install
docker compose up -d postgres vector-db
npm run migrate
npm run seed
npm run dev
```

## Structure

| Folder | Purpose |
|---|---|
| `config/` | Typed application configuration (app, ai, database, rag, memory, security, prompt, workspace) |
| `database/` | Migrations, schema, seeds, backups |
| `api/` | HTTP API surface: chat, workspace, dashboard, library, configuration, automation, health |
| `controllers/`, `services/`, `repositories/`, `middleware/`, `routes/`, `validators/`, `utils/` | Standard layered backend architecture |
| `ai/` | Orchestrator, reasoning, planner, prompt engine, response generator, confidence engine, citation engine, executive summary generation |
| `memory/` | Short-term, long-term, conversation, and entity memory |
| `rag/` | Retriever, reranker, chunking, embeddings, vector search, metadata filter, hybrid search |
| `workspaces/` | Research, analysis, strategy, decision, risk, executive-brief, board-report, automation |
| `libraries/` | KPI, framework, industry, decision, executive-writing, benchmark, risk, automation, and ERP object libraries |
| `configuration/` | SAP SPRO-style admin configuration domains (see [`docs/configuration/ceo-configuration-screen.md`](docs/configuration/ceo-configuration-screen.md)) |
| `dashboard/` | Executive, KPI, strategy, risk, and board dashboards |
| `integrations/` | SAP, Power BI, Excel, PowerPoint, Outlook, Teams, Slack, email |
| `reports/` | Board, investor, executive, strategy, transformation, risk reports |
| `prompts/` | System and workspace-scoped prompt library |
| `consulting-engine/` | Hypothesis engine, issue tree, root-cause, scenario engine, recommendation engine, value engine |
| `boardroom/` | Board pack, quarterly review, annual plan, investor pack, CEO briefing, presentation generation |
| `tests/` | Unit, integration, API, and RAG tests |
| `docs/` | Architecture, API, configuration, library, and deployment documentation |

## Configuration principle

No behavior is hardcoded. Every domain under `configuration/` is metadata-driven and persisted
through `database/` so business users can change AI behavior, prompts, and libraries without a
code deployment.
