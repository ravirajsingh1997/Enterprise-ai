# CEO Agent Configuration (SAP SPRO Style)

Left-hand navigation tree for the CEO Agent's admin configuration screen. Each node is
metadata-driven and persisted in `database/schema`, surfaced through `api/configuration/`, and
implemented by the matching folder under `configuration/` or `libraries/`.

```
CEO Agent Configuration
├── General Settings              → configuration/general
├── AI Configuration              → configuration/ai-model
├── Memory Configuration          → configuration/memory
├── Prompt Configuration          → configuration/prompt
├── Workspace Configuration       → configuration/workspace
├── Executive Dashboard Configuration → configuration/dashboard
├── KPI Library                   → libraries/kpi-library
├── Business Framework Library    → libraries/framework-library
├── Industry Playbook Library     → libraries/industry-library
├── Decision Playbook Library     → libraries/decision-library
├── Executive Writing Library     → libraries/executive-writing
├── Benchmark Library             → libraries/benchmark-library
├── Risk Library                  → libraries/risk-library
├── Automation Library            → libraries/automation-library
├── ERP Object Library            → libraries/erp-object-library
├── Board Report Configuration    → configuration/executive-output, boardroom/board-pack
├── Executive Summary Configuration → ai/executive-summary
├── AI Model Routing              → config/ai.config.ts, configuration/ai-model
├── RAG Configuration             → configuration/rag, rag/
├── Knowledge Configuration       → configuration/rag, rag/embeddings
├── Security                      → configuration/security, config/security.config.ts
├── User Roles                    → configuration/security
├── Audit Logs                    → configuration/audit
└── Version Management            → database/migrations, database/backup
```

## Screen convention

Every configuration object exposes: **General** (ID, name, category, status, version),
**Rules** (formula/logic, thresholds), **AI** (related prompts, model routing overrides),
**Mapping** (relationships to other objects), **Version** (change history), **Audit**
(created/modified by, timestamps, approval status).

## Data storage principle

Nothing here is hardcoded. Every screen reads/writes rows in `database/schema` (e.g.
`kpi_master`, `prompt_master`, `ai_model_route`, `rag_rule`) so admins can change CEO Agent
behavior and knowledge libraries without a code deployment.
