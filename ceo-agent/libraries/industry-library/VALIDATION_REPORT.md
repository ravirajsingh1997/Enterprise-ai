# Industry Playbook Library — Source Validation Report

Generated from `CEO_Agent_Industry_Playbook_Library_v1.0 (1).xlsx` during the
Excel → JSON conversion. This report documents every check requested in
Step 2 and Step 11 of the implementation task, calculated from the actual
source data (not hardcoded).

> **Update (this revision):** Section "Live Cross-Check Confirmation" below
> is new — it was added after implementing `configLoader.ts`'s live
> Business Framework Library cross-check (Step 3 of the follow-on
> implementation task). Everything above it is the original data-package
> validation report, updated in place, not discarded.

## Summary

| Metric | Value |
|---|---|
| Total Industries | 12 |
| Total Playbooks | 96 |
| Active Playbooks | 96 |
| Unique Playbook IDs | 96 (0 duplicates) |
| Total Trigger Mappings | 214 |
| Total KPI Mappings | 685 |
| Total Industry Driver Mappings | 388 |
| Missing required fields | 0 |
| Invalid `Active` values | 0 |
| Invalid `Version` values | 0 |
| Invalid Business Category values | 0 |
| Orphan Trigger Map references | 0 |
| Orphan KPI Map references | 0 |
| Orphan Driver Map references | 0 |
| **Broken Framework references** | **8** (see below — unresolved, not auto-corrected) |

## Playbooks per Industry

All 12 industries carry an identical shape: 8 playbooks each, split as
1× Profitability, 1× Growth, 1× Financial Health, 1× Operational Excellence,
2× Risk & Governance, 1× Customer Success, 1× Investment & Capital.

Manufacturing, Retail & E-commerce, Pharma & Life Sciences, Healthcare,
Technology & SaaS, Banking & Financial Services, Insurance, Energy &
Utilities, Construction & Engineering, Consumer Goods / FMCG, Logistics &
Transportation, Telecommunications — each: **8 total, 8 active**.

## Broken Framework References — reported, not corrected

Per the task's explicit instruction ("do not invent a replacement, preserve
traceability to the original source"), the 8 references below were **left
exactly as they appear in the source Excel** and flagged on the affected
JSON records via `frameworkReferenceStatus: "unresolved_reference"` and the
`unresolvedFrameworkReferences` array. All 8 come from the original
Manufacturing playbook rows (the pre-existing reference template, not the
11 industries generated afterward):

| Playbook ID | Field | Referenced ID | Not found in Business Framework Library |
|---|---|---|---|
| IPL-MFG-GRW-001 | Primary Framework ID | `BFL-GRW-001` | closest existing ID: `BFL-GRO-001` |
| IPL-MFG-GRW-001 | Supporting Framework IDs | `BFL-GRW-002` | closest existing ID: `BFL-GRO-002` |
| IPL-MFG-SC-001 | Primary Framework ID | `BFL-RSK-001` | closest existing ID: `BFL-RISK-001` |
| IPL-MFG-SC-001 | Supporting Framework IDs | `BFL-RSK-002` | closest existing ID: `BFL-RISK-002` |
| IPL-MFG-CUS-001 | Primary Framework ID | `BFL-CUS-001` | closest existing ID: `BFL-CUST-001` |
| IPL-MFG-CUS-001 | Supporting Framework IDs | `BFL-CUS-002` | closest existing ID: `BFL-CUST-002` |
| IPL-MFG-RSK-001 | Primary Framework ID | `BFL-RSK-001` | closest existing ID: `BFL-RISK-001` |
| IPL-MFG-RSK-001 | Supporting Framework IDs | `BFL-RSK-002` | closest existing ID: `BFL-RISK-002` |

**These look like abbreviation drift** (`GRW`→`GRO`, `RSK`→`RISK`,
`CUS`→`CUST`) rather than a real change in which framework was intended —
but that is a judgment call about business intent, not a formatting fix,
so it was intentionally **not** auto-corrected here. **Recommendation,
unchanged from the original data package: get a human decision on whether
`BFL-GRW-*` / `BFL-RSK-*` / `BFL-CUS-*` were meant to be `BFL-GRO-*` /
`BFL-RISK-*` / `BFL-CUST-*`** before touching the source data. Once
confirmed, update the 4 affected rows in `Industry_Playbook_Master.json`
(fields `primaryFrameworkId` / `supportingFrameworkIds`) directly — see
README.md "How to modify mappings safely".

## Live Cross-Check Confirmation (added this revision)

`configLoader.ts` independently recomputes `frameworkReferenceStatus` /
`unresolvedFrameworkReferences` on every load by querying the **live**
Business Framework Library (`getFrameworkRepository().findFrameworkById()`
over its 37 shipped frameworks) — it does not trust the static values
above, which were computed once at data-package generation time and could
drift if the Business Framework Library changes independently.

Result: the live check reproduces **exactly the same 8 references** listed
above, on the same 4 playbooks (`IPL-MFG-GRW-001`, `IPL-MFG-SC-001`,
`IPL-MFG-CUS-001`, `IPL-MFG-RSK-001`), with the same field/ID pairs. The
other 92 playbooks all resolve cleanly. This is asserted directly in
`tests/unit/libraries/industry-library/configLoader.test.ts` — if the
Business Framework Library ever adds `BFL-GRW-001`, renames an ID, or the
count of unresolved references changes for any other reason, those tests
will fail loudly instead of silently going stale.

Per the task's Step 3 requirement, an unresolved reference is a **warning**
(`IndustryLibraryConfiguration.loadWarnings`, `IndustryPlaybookRepository.loadWarnings`),
never a fatal load error — the library loads all 96 playbooks successfully
either way. `IndustryPlaybookSelector` additionally surfaces the gap
per-selection: when a selected playbook has
`frameworkReferenceStatus === "unresolved_reference"`, `selectionReason`
gets an explicit `WARNING:` entry naming the dangling field(s) and ID(s)
(see `IndustryPlaybookSelector.explainFrameworkReferenceStatus`), so a
caller following `primaryFrameworkId` into the Business Framework Library
finds out immediately rather than getting a silent `undefined`.

## KPI Cross-Validation — partial, scope-limited

Only `CEO_Agent_Growth_KPI_Library (1).xlsx` was available as a canonical
KPI source at generation time, and it covers **only the Growth category**
(10 KPIs: YoY Growth, QoQ Growth, Market Share, New Customer Growth,
Existing Customer Growth, Geographic Growth, Business Unit Growth, Product
Growth, Revenue Mix, CAGR).

Cross-checking the 12 Growth-category playbooks' Primary KPIs against this
list produced **36 names not found** in the canonical Growth KPI Library
(e.g. `Same-Store Sales Growth`, `ARR Growth`, `Loan Book Growth`,
`Gross Written Premium Growth`). This is expected, not necessarily an
error: these are industry-specific KPI variants that intentionally go
beyond the generic Growth KPI set. **This is not a broken reference** —
it is a scope limitation of this validation pass. Two follow-ups are
possible and neither was assumed here:
1. If these industry-specific metrics should be canonical KPIs, add them
   to the KPI Library (with their own KPI IDs) and re-run this check.
2. If they're meant to stay industry-specific and never be canonicalized,
   no action is needed — `sourceLibrary` for these rows is already set to
   `"Industry Playbook Library"` rather than `"KPI Library"` in the KPI Map
   where applicable.

Full cross-validation across all 11 non-Growth categories (Profitability,
Financial Health, Operational Excellence, Risk & Governance, Customer
Success, Investment & Capital) was **not possible** in this pass — no
canonical KPI Library file covering those categories was provided. Re-run
this check once those KPI Library sheets exist. This remains open; nothing
in the TypeScript implementation changes this (KPI names are referenced as
plain strings, matched only against a caller-supplied `availableKpis` list
if one is ever wired in — no KPI Library runtime module exists in this
repository yet, mirroring the Business Framework Library's KPI Library
integration).

## Source Data Quality Note — delimiter inconsistency (normalized, not a content change)

The `Primary KPIs` column uses `|` as a separator in the 8 original
Manufacturing rows and `,` in the 88 rows added for the other 11
industries. The JSON generator detects and parses both correctly — this
is a pure formatting normalization (splitting a delimited list), not a
change to any business content. Recommend standardizing the source Excel
on one delimiter (comma, to match the majority of rows) in the next
Excel revision so this workaround can be removed from the generator. (This
note is unchanged — the compiled JSON already has plain string arrays, so
the TypeScript loader never re-parses a delimited string and is unaffected
either way.)

## What passed cleanly

- All 96 Playbook IDs are unique.
- All required `Industry_Playbook_Master` fields are populated on every
  row — zero missing-field errors, reconfirmed by `configLoader.ts`'s
  schema validation.
- All 214 Trigger Map rows reference a valid, existing Playbook ID.
- All 685 KPI Map rows reference a valid, existing Playbook ID.
- All 388 Industry Driver Map rows reference a valid, existing Playbook ID.
- All `active` values are booleans; all `version` values are valid
  semantic-version-like strings (`"1.0"`).
- All Business Category values fall within the 11 approved CEO categories
  plus Cross-Functional (shared enum with the Business Framework Library —
  see `libraries/framework-library/types.ts`'s `BUSINESS_CATEGORIES`).
- `Industry_Coverage.json`'s `totalPlaybooks` / `activePlaybooks` /
  `playbookIds` are internally consistent for all 12 industries, reconfirmed
  by `configLoader.ts`'s cross-reference validation (count must match ID
  list length, or the load throws).
