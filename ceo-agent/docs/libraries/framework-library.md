# Business Framework Library

Version: **1.0.0** · Location: `libraries/framework-library/` · Service wrapper: `services/frameworkLibraryService.ts`

## 1. What this library is

The KPI Library answers **what** the CEO Agent should measure. The Business
Framework Library answers **how** the CEO Agent should structure and analyze
a business problem once relevant KPIs are known. It ships 37 CEO-level
analytical frameworks (Profitability Driver Tree, Porter's Five Forces,
Capital Allocation Framework, Enterprise Risk Assessment, etc.) across 12
business categories, each a self-contained, machine-readable analytical
module: when to select it, what data it needs, how to structure the
analysis, how to reach a conclusion, and what it must produce.

It is configuration-driven, not hard-coded: application code (TypeScript
under `libraries/framework-library/`) is a fixed **engine**; the 37
frameworks and their relationships live in versioned JSON under
`libraries/framework-library/configuration/` and are validated at load time.

## 2. Folder / file responsibilities

```
libraries/framework-library/
├── configuration/
│   ├── Framework_Master.json         # the 37 frameworks (one row per framework)
│   ├── Framework_Trigger_Map.json    # CEO question pattern -> Trigger Intent -> Primary/Supporting Framework IDs
│   ├── Framework_KPI_Map.json        # Framework ID -> KPI Name, Role (Primary/Supporting), Required/Optional
│   ├── Framework_Relationships.json  # Framework ID -> related Framework ID, Relationship Type, Usage Condition
│   └── Category_Coverage.json        # per-category framework counts and known gaps (product-planning aid)
├── types.ts                # domain model (BusinessFramework, FrameworkTriggerMapEntry, ...)
├── errors.ts                # FrameworkConfigurationError, FrameworkNotFoundError, UnknownIntentError, DecisionRuleEvaluationError
├── configLoader.ts          # raw JSON -> validated, normalized domain model
├── FrameworkRepository.ts   # cached, read-only lookups over the loaded configuration
├── RelationshipEngine.ts    # resolves Framework_Relationships into concrete frameworks by type
├── FrameworkSelector.ts     # deterministic "which framework(s) answer this question" engine
├── DecisionRuleEngine.ts    # safe, structured (no-eval) IF/THEN condition evaluator
├── FrameworkExecutionContext.ts  # builds the structured, LLM-ready analysis context
├── logging.ts                # minimal structured logger (no external dependency)
└── index.ts                  # public barrel export
```

`services/frameworkLibraryService.ts` is the thin orchestration layer other
parts of the CEO Agent should import from. It has **no HTTP/controller
wiring** — that will be added once the platform's web framework is chosen;
this service is what that future controller layer will call.

## 3. Where the source of truth lives

The approved business specification (originally an Excel workbook with
sheets `Framework_Master`, `Framework_Trigger_Map`, `Framework_KPI_Map`,
`Framework_Relationships`, `Category_Coverage`, `README`) is compiled into
the JSON files under `configuration/`. Those JSON files intentionally keep
the **original spaced column names** ("Framework ID", "Trigger Questions",
...) instead of camelCase, so every field can be traced back to its source
column. `configLoader.ts` is the only place that translates spaced-column
JSON into the camelCase domain model in `types.ts`.

Runtime code **never parses `.xlsx` at request time** — `configuration/*.json`
*is* the runtime artifact. Regenerating it from a refreshed Excel workbook is
a deliberate, explicit step (see §6), not something that happens on every
CEO question.

## 4. Runtime flow

```
CEO Question
    -> Intent Engine            (outside this library; not yet implemented)
    -> Planning Engine          (outside this library; not yet implemented)
    -> KPI Library               (outside this library; not yet implemented)
    -> FrameworkSelector.select()   <- YOU ARE HERE
    -> buildFrameworkExecutionContext()
    -> Analysis / Reasoning Engine (LLM, outside this library)
    -> Industry Playbook / Benchmark / ERP Object Mapping / Decision Playbook / Risk / Executive Writing
    -> CEO Response -> Human Approval -> Automation
```

`FrameworkSelector.select(input)` takes:

```ts
{
  userQuestion: string;
  detectedIntent?: string;        // e.g. "PROFITABILITY_DECLINE", from the Intent Engine
  businessCategory?: BusinessCategory;
  availableKpis?: readonly string[];       // canonical KPI Names known to be available
  availableDimensions?: readonly string[];
  industry?: string;
  decisionContext?: string;
}
```

and returns:

```ts
{
  primaryFramework: BusinessFramework;
  supportingFrameworks: readonly { framework: BusinessFramework; reason: string }[];
  diagnosticFrameworks: readonly { framework: BusinessFramework; reason: string }[];
  selectionReason: readonly string[];   // ordered, human-readable explanation
  confidence: number;                   // 0..1
  missingData: { missingRequiredKpis: readonly string[]; missingRequiredDimensions: readonly string[] };
  matchedIntent?: string;
}
```

### Selection precedence (deterministic — no LLM call inside this library)

1. **Exact Trigger Intent match** against `Framework_Trigger_Map` — confidence 0.95.
2. **Business Category match**, ranked by framework `Priority` (High > Medium > Low), then by
   how many of the framework's Primary KPIs are in `availableKpis`, then by Framework ID
   (for determinism on ties) — confidence 0.7.
3. **Free-text keyword overlap** (Jaccard similarity of lowercase tokens) between the question
   and each active framework's Trigger Questions / name / purpose — confidence 0.3–0.65.
4. **Fallback**: the general-purpose diagnostic framework, `BFL-CROSS-001` (MECE Root Cause
   Tree) — confidence 0.2. This path never throws; an empty question or an unrecognized
   intent lands here instead of crashing.

KPI availability, dimension availability, and industry applicability never
eliminate a candidate in v1.0 — they lower `confidence` and populate
`missingData` so a Planning Engine can decide whether to request more data
before proceeding. Per the README rule of thumb, **at most 2** Supporting +
Diagnostic frameworks are attached in addition to the primary (see
`FrameworkSelector.MAX_RELATED_FRAMEWORKS`).

## 5. KPI Library integration

There is no KPI Library runtime module in this repository yet (only Excel
workbooks under `libraries/kpi-library/`). This library does **not**
duplicate KPI definitions or implement a second KPI system — it references
KPI Names as plain strings (`Framework_KPI_Map.json`, matched against
`FrameworkSelectionInput.availableKpis`). When a KPI Library service exists,
wiring it in is a one-line change at the call site: pass its resolved
canonical KPI names as `availableKpis`. Passing `availableKpis` is optional —
omitting it (as opposed to passing `[]`) means "not checked yet" and
suppresses the KPI-availability confidence penalty, since PLANNING code that
hasn't checked shouldn't be penalized as if everything were missing.

## 6. Adding or updating a framework

1. Add one object to `Framework_Master.json` (19 fields — see `RawFrameworkMasterRow`
   in `configLoader.ts` for the exact shape). Framework IDs follow `BFL-<CATEGORY_CODE>-<###>`.
2. Add one row per realistic CEO question to `Framework_Trigger_Map.json`, using the same
   Trigger Intent as the Framework_Master row.
3. Add one row per KPI referenced (Primary and Supporting) to `Framework_KPI_Map.json`.
4. Add any cross-framework relationships to `Framework_Relationships.json` with an explicit
   Usage Condition.
5. Update `Category_Coverage.json` for the framework's category (framework count and IDs list
   must match, or `configLoader` will reject it).
6. Run `npm test` — `configLoader.test.ts` and the cross-reference validation in
   `configLoader.ts` will catch unknown categories, duplicate IDs, and dangling references
   before the app ever starts.

There is no separate "build/import" command in v1.0 because the JSON already
*is* the normalized runtime configuration — you edit it directly. If a future
version reintroduces an actual `.xlsx` as the editing surface, add an import
script that emits these same five JSON files and run the same validation.

### Decision Rule format

`Framework_Master["Decision Rules"]` is authored prose (`"IF ... THEN ..."`),
split on newlines into `BusinessFramework.decisionRules: string[]`. It is
passed to the LLM reasoning layer as structured *reasoning instructions* via
`FrameworkExecutionContext` — the library never executes it. Separately,
`DecisionRuleEngine.ts` provides a safe, structured, no-`eval` condition
evaluator (`evaluateCondition` / `evaluateRuleSet`) for callers that define
real structured rules with configured thresholds (facts + AND/OR/NOT +
comparison operators). See `DecisionRuleEngine.test.ts` for worked examples,
including a structured mirror of the Profitability Driver Tree's first rule.

## 7. Versioning

`FRAMEWORK_LIBRARY_VERSION` in `configLoader.ts` (currently `"1.0.0"`) is
stamped onto every loaded `BusinessFramework.version` and onto
`FrameworkLibraryConfiguration.version`. Bump it whenever the configuration
JSON changes in a way that affects selection behavior, so logs and analysis
contexts (`FrameworkExecutionContext.libraryVersion`) stay traceable to the
exact configuration that produced them.

## 8. Testing

```
npm test                       # everything
npx jest tests/unit/libraries/framework-library
npx jest tests/unit/services/frameworkLibraryService.test.ts
```

Test files, one per component: `configLoader.test.ts` (loading + schema
validation + cross-reference validation), `FrameworkRepository.test.ts`
(lookup operations), `RelationshipEngine.test.ts`, `DecisionRuleEngine.test.ts`
(structured evaluation, including a missing-fact and a malformed-comparison
case), `FrameworkSelector.test.ts` (selection precedence, KPI/dimension/industry
handling, the 2-framework cap, and 5 realistic CEO business-acceptance
questions), and `frameworkLibraryService.test.ts` (the service layer callers
will actually use).

## 9. Example end-to-end CEO question

```
CEO: "Why is our profitability declining?"

Intent Engine (not yet implemented): PROFITABILITY_DECLINE
KPI Library (not yet implemented):    Revenue, Gross Margin, EBITDA Margin, COGS, OPEX

frameworkLibraryService.buildAnalysisContext({
  userQuestion: "Why is our profitability declining?",
  detectedIntent: "PROFITABILITY_DECLINE",
  availableKpis: ["Revenue", "Gross Margin", "EBITDA Margin", "OPEX"],
})

-> primaryFramework:      BFL-PROF-001, Profitability Driver Tree      (confidence 0.95)
-> supportingFrameworks:  BFL-CROSS-001 (MECE Root Cause Tree)
                           BFL-PROF-003 (Margin Bridge Analysis)
-> missingData:           { missingRequiredKpis: [], missingRequiredDimensions: [] }
-> selectedKpis:          Revenue, Gross Margin, EBITDA Margin, OPEX, ... (union across selected frameworks)

Future downstream (not yet implemented): Industry Playbook, Benchmark,
ERP Object Mapping, Decision Playbook, Risk Library, Executive Writing.
```

## 10. Known limitations (v1.0)

- No Intent Engine, Planning Engine, or KPI Library runtime exists yet in
  this repository — `detectedIntent` and `availableKpis` must be supplied by
  the caller until those are built.
- No HTTP/controller/route wiring — `services/frameworkLibraryService.ts` is
  the integration point for a future API layer.
- Free-text keyword matching (selection precedence tier 3) is a Jaccard
  token-overlap heuristic, not semantic/embedding-based; it is a fallback for
  when no Intent Engine has run, not a replacement for one.
- `BusinessFramework.relatedFrameworkNotes` (the free-text "Related
  Framework" column in the original spec) is exposed for display only — it
  uses informal names that don't always match a `frameworkName` 1:1. Use
  `RelationshipEngine` / `Framework_Relationships.json` for anything that
  needs to be machine-navigable.
