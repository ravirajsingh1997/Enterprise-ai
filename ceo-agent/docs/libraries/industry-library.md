# Industry Playbook Library

Version: **1.0.0** · Location: `libraries/industry-library/` · Service wrapper: `services/industryPlaybookLibraryService.ts`

## 1. What this library is

The Business Framework Library answers **how** the CEO Agent should
structure and analyze a business problem. The Industry Playbook Library
answers **what matters** for the CEO's specific industry once a framework
has been chosen — it ships 96 industry-specific playbooks across 12
industries (Manufacturing, Retail & E-commerce, Technology & SaaS, Banking
& Financial Services, Insurance, Energy & Utilities, Construction &
Engineering, Consumer Goods / FMCG, Logistics & Transportation,
Telecommunications, Healthcare, Pharma & Life Sciences), 8 playbooks per
industry (1 each: Profitability, Growth, Financial Health, Operational
Excellence, Customer Success, Investment & Capital, plus 2 Risk &
Governance).

It is configuration-driven, not hard-coded, mirroring
`libraries/framework-library/`: application code under
`libraries/industry-library/` is a fixed **engine**; the 96 playbooks and
their trigger/KPI/driver mappings live in versioned JSON under
`libraries/industry-library/configuration/` and are validated at load time.

This library was built on top of an **already-generated, already-validated
JSON data package** (see `libraries/industry-library/README.md` and
`VALIDATION_REPORT.md`) — the Excel workbook was not re-parsed here; only
the repository, selector, service layer, and tests described below were
added.

## 2. Folder / file responsibilities

```
libraries/industry-library/
├── configuration/
│   ├── Industry_Playbook_Master.json      # 96 playbooks (one row per playbook)
│   ├── Industry_Playbook_Trigger_Map.json # industry + question pattern -> Trigger Intent -> Primary Playbook ID
│   ├── Industry_Playbook_KPI_Map.json     # Playbook ID -> KPI Name, Role (Primary/Industry-Specific), Required/Optional
│   ├── Industry_Driver_Map.json           # Playbook ID -> industry-specific driver, driver type
│   └── Industry_Coverage.json             # per-industry playbook counts and category breakdown
├── types.ts                # domain model (IndustryPlaybook, PlaybookTriggerMapEntry, ...)
├── errors.ts                # IndustryLibraryConfigurationError, PlaybookNotFoundError, UnknownIndustryError
├── configLoader.ts          # raw JSON -> validated, normalized domain model (+ live Framework Library cross-check)
├── IndustryPlaybookRepository.ts   # cached, read-only lookups over the loaded configuration
├── IndustryPlaybookSelector.ts     # deterministic "which playbook answers this question" engine
├── logging.ts                # minimal structured logger (no external dependency)
├── index.ts                  # public barrel export
├── README.md                 # data-package README (updated in place from the original)
└── VALIDATION_REPORT.md      # Step 2/11 validation report (updated in place from the original)
```

`services/industryPlaybookLibraryService.ts` is the thin orchestration
layer other parts of the CEO Agent should import from — it is the single
public entry point; nothing outside this library should import
`IndustryPlaybookRepository` or the configuration JSON directly. It has
**no HTTP/controller wiring**, mirroring `frameworkLibraryService.ts` — that
is added once the platform's web framework is chosen.

## 3. Where the source of truth lives

The 5 configuration JSON files under `configuration/` are the compiled
runtime artifact, generated from the approved Excel workbook
(`CEO_Agent_Industry_Playbook_Library_v1.0 (1).xlsx`) by a Python pipeline
(see README.md "Regenerating the JSON from a new Excel export"). Unlike the
Business Framework Library's JSON (which preserves spaced Excel column
names for traceability), this JSON already uses camelCase field names — it
was compiled directly into that shape by the generation pipeline, so
`configLoader.ts`'s `Raw*Row` interfaces mirror the JSON 1:1 rather than
translating spaced columns.

Runtime code **never parses `.xlsx` at request time**, and this
implementation **never re-parsed the original Excel workbook either** — the
JSON under `configuration/` is treated as the given, already-validated
input (see `VALIDATION_REPORT.md`).

## 4. Runtime flow

```
CEO Question
    -> Intent Engine            (outside this library; not yet implemented)
    -> Business Framework Library   (selects HOW to analyze — see docs/libraries/framework-library.md)
    -> IndustryPlaybookSelector.select()   <- YOU ARE HERE
    -> (future) Benchmark Library, ERP Object Mapping, Decision Playbook, Risk Library, Executive Writing
    -> CEO Response -> Human Approval -> Automation
```

`IndustryPlaybookSelector.select(input)` takes:

```ts
{
  industry: string;                  // required — this library has no cross-industry fallback
  userQuestion?: string;
  detectedIntent?: string;           // e.g. "PROFITABILITY_DECLINE", from the Intent Engine
  businessCategory?: BusinessCategory;
}
```

and returns:

```ts
{
  playbook: IndustryPlaybook;
  matchedIntent?: string;
  selectionReason: readonly string[];   // ordered, human-readable explanation
  confidence: number;                   // 0..1
}
```

### Selection precedence (deterministic — no LLM call inside this library)

1. **Exact Trigger Intent match** within the given industry — confidence 0.95.
2. **Business Category match** within the industry, ranked by playbook
   `priority` (High > Medium > Low), then by Playbook ID (for determinism
   on ties) — confidence 0.7. Every industry has **2** Risk & Governance
   playbooks, so this tier is genuinely ambiguous for that category —
   supplying `detectedIntent` is the only way to reliably pick the intended
   one (see §6 worked example).
3. **Free-text keyword overlap** (Jaccard token-overlap of lowercase
   tokens) between the question and each active playbook's Trigger
   Questions / name / purpose, scoped to the industry — confidence
   0.3–0.65.
4. **Fallback**: the highest-priority active playbook in the industry —
   confidence 0.2. This path never throws for an unmatched question. The
   only thing that throws is an `industry` value with zero configured
   playbooks (`UnknownIndustryError`) — unlike the Business Framework
   Library, there is no cross-industry general-purpose playbook to fall
   back to, because "industry" is the entire reason this library exists.

### Unresolved framework references are surfaced, never silently followed

4 of the 96 playbooks (8 individual field references, all in the original
Manufacturing template rows — see `VALIDATION_REPORT.md`) have a
`primaryFrameworkId` or `supportingFrameworkIds` entry that does not
currently exist in the Business Framework Library
(`BFL-GRW-*` / `BFL-RSK-*` / `BFL-CUS-*`, likely meant to be
`BFL-GRO-*` / `BFL-RISK-*` / `BFL-CUST-*`). Rather than trust the static
`frameworkReferenceStatus` field baked into the source JSON,
**`configLoader.ts` recomputes it on every load** against the *live*
`getFrameworkRepository()` from `libraries/framework-library/`. This is a
warning, not a fatal error — the playbook still loads and is still
selectable — but:

- `IndustryLibraryConfiguration.loadWarnings` / `IndustryPlaybookRepository.loadWarnings`
  list every unresolved reference found at load time.
- If the *selected* playbook has `frameworkReferenceStatus === "unresolved_reference"`,
  `PlaybookSelectionResult.selectionReason` gets an explicit `WARNING:`
  entry naming the exact field(s) and dangling ID(s), so a caller that
  blindly follows `primaryFrameworkId` into the Framework Library finds out
  immediately instead of silently getting `undefined`.

## 5. KPI Library integration

Same posture as the Business Framework Library: there is no KPI Library
runtime module in this repository yet. This library does **not** duplicate
KPI definitions — `primaryKPIs` / `industrySpecificKPIs` /
`PlaybookKpiMapEntry.kpiName` are plain strings, with `sourceLibrary`
recording whether the source Excel classified the KPI as `"KPI Library"`
(canonical) or `"Industry Playbook"` / `"Industry Playbook Library"`
(industry-specific, not yet canonicalized — see `VALIDATION_REPORT.md`'s
"KPI Cross-Validation" section for the known scope gap here).

## 6. Adding or updating a playbook

1. Add one object to `Industry_Playbook_Master.json` (see
   `RawIndustryPlaybookRow` in `configLoader.ts` for the exact shape).
   Playbook IDs follow `IPL-<INDUSTRY_CODE>-<CATEGORY_CODE>-<###>`.
2. Add one row per realistic CEO question to `Industry_Playbook_Trigger_Map.json`.
3. Add one row per KPI referenced (Primary and Industry-Specific) to `Industry_Playbook_KPI_Map.json`.
4. Add any industry-specific drivers to `Industry_Driver_Map.json`.
5. Update `Industry_Coverage.json` for the playbook's industry (playbook
   count and ID list must match, or `configLoader` will reject it).
6. Run `npm test` — `configLoader.test.ts` and the cross-reference
   validation in `configLoader.ts` will catch unknown categories, duplicate
   IDs, and dangling references before the app ever starts. Any new
   unresolved Framework ID reference will show up as a new entry in
   `IndustryPlaybookRepository.loadWarnings` and in the corresponding test
   assertion — update that test deliberately if the new warning is
   expected, don't just delete the assertion.

There is no separate "build/import" command for day-to-day edits — you edit
the JSON directly, same as the Business Framework Library. Regenerating
from a fresh Excel export is a separate, explicit pipeline run (see
README.md).

## 7. Worked example — disambiguating the 2 Risk & Governance playbooks

Every industry has exactly 2 Risk & Governance playbooks (e.g. for Banking
& Financial Services: `IPL-BNK-CAR-001`, "Capital Adequacy & Compliance
Risk Diagnostic", priority Medium; and `IPL-BNK-RSK-001`, "Enterprise Risk
Diagnostic", priority High). This is the one case in the dataset where
`businessCategory` alone is not enough to know which playbook the CEO
meant:

```
selector.select({ industry: "Banking & Financial Services", businessCategory: "Risk & Governance" })
  -> IPL-BNK-RSK-001 (High priority wins the tiebreak — deterministic, but only a category-level guess)

selector.select({ industry: "Banking & Financial Services", detectedIntent: "CAPITAL_COMPLIANCE_RISK" })
  -> IPL-BNK-CAR-001 (exact intent match)

selector.select({ industry: "Banking & Financial Services", detectedIntent: "ENTERPRISE_RISK_ASSESSMENT" })
  -> IPL-BNK-RSK-001 (exact intent match)
```

Always prefer passing `detectedIntent` when the Intent Engine has one
available; `businessCategory` alone should be treated as a lower-confidence
fallback (reflected in the 0.7 vs. 0.95 confidence tiers).

## 8. Versioning

`INDUSTRY_LIBRARY_VERSION` in `configLoader.ts` (currently `"1.0.0"`) is
stamped onto every loaded `IndustryPlaybook.version` and onto
`IndustryLibraryConfiguration.version`. Bump it whenever the configuration
JSON changes in a way that affects selection behavior.

## 9. Testing

```
npm test                       # everything
npx jest tests/unit/libraries/industry-library
npx jest tests/unit/services/industryPlaybookLibraryService.test.ts
```

Test files, one per component: `configLoader.test.ts` (bundled-data
assertions — 96 playbooks, 12 industries × 8, exactly the 4 known unresolved
playbooks/8 warnings, live cross-check confirmation — plus schema/
cross-reference validation against hand-built fixtures with an injected
Framework ID resolver so the tests don't depend on the real Business
Framework Library's data), `IndustryPlaybookRepository.test.ts` (lookup
operations against both a fixture repository and the real bundled
singleton), `IndustryPlaybookSelector.test.ts` (the required
business-acceptance cases: Manufacturing/PROFITABILITY_DECLINE,
Technology & SaaS/PROFITABILITY_DECLINE, Retail & E-commerce/GROWTH_SLOWDOWN,
Construction & Engineering/PROFITABILITY_DECLINE, the Banking Risk &
Governance disambiguation worked example, and `IPL-MFG-GRW-001`'s
selectability + WARNING reasoning — plus fixture-based precedence
mechanics), and `industryPlaybookLibraryService.test.ts` (the service layer
callers will actually use).

## 10. Example end-to-end CEO question

```
CEO: "Why is profitability declining?" (Manufacturing)

Intent Engine (not yet implemented): PROFITABILITY_DECLINE

industryPlaybookLibraryService.selectPlaybookForQuestion({
  industry: "Manufacturing",
  userQuestion: "Why is profitability declining?",
  detectedIntent: "PROFITABILITY_DECLINE",
})

-> playbook:          IPL-MFG-PROF-001, Manufacturing Profitability Diagnostic
-> matchedIntent:      PROFITABILITY_DECLINE
-> confidence:         0.95
-> frameworkReferenceStatus: valid (primaryFrameworkId BFL-PROF-001 resolves in the live Business Framework Library)

Future downstream (not yet implemented): Benchmark Library, ERP Object
Mapping, Decision Playbook, Risk Library, Executive Writing.
```

## 11. Known limitations (v1.0)

- No Intent Engine or Planning Engine exists yet in this repository —
  `detectedIntent` must be supplied by the caller until one is built.
- No HTTP/controller/route wiring — `services/industryPlaybookLibraryService.ts`
  is the integration point for a future API layer.
- Free-text keyword matching (selection precedence tier 3) is a Jaccard
  token-overlap heuristic, same limitation as the Business Framework
  Library's selector.
- **8 unresolved Business Framework Library references remain unresolved
  by design** (see §4 and `VALIDATION_REPORT.md`) pending a human decision
  on the `BFL-GRW-*`/`BFL-RSK-*`/`BFL-CUS-*` vs.
  `BFL-GRO-*`/`BFL-RISK-*`/`BFL-CUST-*` question — this implementation
  surfaces the gap (warnings + per-selection WARNING reasoning) but
  deliberately does not silently correct it.
- Full KPI cross-validation is scope-limited to the Growth category only
  (see `VALIDATION_REPORT.md`) — no canonical KPI Library file covering the
  other 11 categories was available at generation time.
