# Industry Playbook Library — Runtime Data Package

This package is the **JSON runtime configuration and engine** for the CEO
Agent Industry Playbook Library, generated from the approved Excel source
`CEO_Agent_Industry_Playbook_Library_v1.0 (1).xlsx`.

> **Update (this revision):** the repository, selector, service layer, and
> tests described below as "next steps" in the original data-package README
> have now been implemented in this repo. This file has been updated in
> place rather than replaced, so the data-package provenance above stays
> intact. See `docs/libraries/industry-library.md` (repo root) for the full
> architecture writeup — this README stays focused on the data package
> itself.

Scope: **only** the Industry Playbook Library (repository, load-time
validation, selector, service layer, tests, documentation). Per the original
task's explicit scope boundary, this does **not** include an API layer, UI,
LLM reasoning integration, ERP Object Library, Benchmark Library, Decision
Playbook Library, Risk Library, Executive Writing Library, Automation
Library, or full CEO Agent orchestration.

## What's in here

```
libraries/industry-library/
  configuration/
    Industry_Playbook_Master.json      96 playbook definitions
    Industry_Playbook_Trigger_Map.json 214 question-pattern -> playbook rows
    Industry_Playbook_KPI_Map.json     685 KPI role mappings
    Industry_Driver_Map.json           388 industry-driver rows
    Industry_Coverage.json             12 industries, category/count summary
  types.ts                             domain model (IndustryPlaybook, ...)
  errors.ts                            IndustryLibraryConfigurationError, PlaybookNotFoundError, UnknownIndustryError
  configLoader.ts                      raw JSON -> validated, normalized domain model (+ live Framework Library cross-check)
  IndustryPlaybookRepository.ts        cached, read-only lookups over the loaded configuration
  IndustryPlaybookSelector.ts          deterministic "which playbook answers this question" engine
  logging.ts                           minimal structured logger (no external dependency)
  index.ts                             public barrel export
  README.md                            this file
  VALIDATION_REPORT.md                 full Step 2/11 validation results, including the 8 unresolved framework references
```

`services/industryPlaybookLibraryService.ts` (repo root) is the thin
orchestration layer other parts of the CEO Agent should import from — it is
the single public entry point; callers should not reach into
`IndustryPlaybookRepository` or the JSON directly.

## Architecture this fits into

```
KPI Library                = WHAT should be measured
Business Framework Library = HOW the problem should be structured/analyzed
Industry Playbook Library  = WHAT MATTERS for this specific industry   <- this package
```

Each playbook in `Industry_Playbook_Master.json` references, but does not
redefine:
- `primaryFrameworkId` / `supportingFrameworkIds` — IDs in the **Business
  Framework Library** (`BFL-*`)
- `primaryKPIs` — names that should exist in the **KPI Library**

No framework or KPI logic is duplicated here — only the industry-specific
overlay (industry KPIs, drivers, diagnostic rules, data requirements).

## Data model (see `types.ts` for full detail)

- **IndustryPlaybook** — one record per playbook. All array-typed fields
  (`triggerQuestions`, `analysisSteps`, `diagnosticRules`, etc.) are already
  parsed arrays in the source JSON — the runtime never has to split a
  string.
- Every playbook carries `frameworkReferenceStatus` and
  `unresolvedFrameworkReferences` — but unlike the original data package,
  these are **no longer trusted from the static JSON**. `configLoader.ts`
  recomputes both fields on every load by cross-checking
  `primaryFrameworkId` / `supportingFrameworkIds` against the **live**
  Business Framework Library (`getFrameworkRepository().findFrameworkById()`),
  not a hardcoded list. **4 playbooks (8 individual field references)
  currently resolve to `"unresolved_reference"`** — see
  `VALIDATION_REPORT.md` and `docs/libraries/industry-library.md` §6 before
  assuming a playbook's framework reference is safe to follow.
- An unresolved framework reference is a **warning**, not a fatal load
  error — the library loads all 96 playbooks successfully regardless; the
  gap is surfaced via `IndustryLibraryConfiguration.loadWarnings`,
  `IndustryPlaybookRepository.loadWarnings`, and (when the affected playbook
  is selected) an explicit `WARNING:` entry in
  `PlaybookSelectionResult.selectionReason`.

## How to add a new industry or playbook

1. Add rows to the source Excel (`Playbook_Master`, plus corresponding rows
   in `Playbook_Trigger_Map`, `Playbook_KPI_Map`, `Industry_Driver_Map`,
   and `Industry_Coverage`).
2. Re-run the extraction/validation/generation pipeline (openpyxl-based,
   3 steps: extract → validate → write JSON) — never hand-edit the JSON
   files directly; they are a build artifact.
3. Run `npx jest tests/unit/libraries/industry-library` — `configLoader.ts`'s
   schema and cross-reference validation, plus the live Framework Library
   cross-check, will catch unknown categories, duplicate IDs, dangling
   Playbook ID references, and unresolved Framework ID references before
   the app ever starts.
4. Check `VALIDATION_REPORT.md` for new broken references or orphan
   mappings before committing the regenerated JSON.

## How to modify mappings safely

- Changing a Playbook's `primaryFrameworkId`/KPI names only requires editing
  `Industry_Playbook_Master.json`; the Trigger/KPI/Driver map files key off
  `playbookId`, which should not change once assigned.
- Never delete a Playbook ID that's still referenced in
  `Industry_Playbook_Trigger_Map.json`, `Industry_Playbook_KPI_Map.json`,
  `Industry_Driver_Map.json`, or `Industry_Coverage.json` — reloading will
  surface these as orphan references and fail to load (fatal, unlike an
  unresolved framework reference).

## Testing

```
npm test                                              # everything
npx jest tests/unit/libraries/industry-library
npx jest tests/unit/services/industryPlaybookLibraryService.test.ts
```

## Regenerating the JSON from a new Excel export

The conversion is a 3-step Python pipeline (openpyxl-based, no external
services): extract all 5 data sheets → validate (uniqueness, required
fields, orphan references) → write the 5 JSON files with parsed array
fields. Point it at a new workbook path and re-run; it recalculates every
number in `VALIDATION_REPORT.md` from the actual data rather than assuming
the previous totals still hold. The live Business Framework Library
cross-check (frameworkReferenceStatus) is **not** part of this Python
pipeline — it happens at TypeScript load time in `configLoader.ts`, so it
always reflects the current state of the Business Framework Library, even
if this JSON is not regenerated.
