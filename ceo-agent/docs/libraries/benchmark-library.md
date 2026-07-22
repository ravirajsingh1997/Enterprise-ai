# Benchmark Library

Version: **1.0.0** · Location: `libraries/benchmark-library/` · Service wrapper: `services/benchmarkLibraryService.ts`

## 1. What this library is

The KPI Library owns **what** to measure. The Business Framework Library
owns **how** to structure the analysis. The Industry Playbook Library owns
**what matters** for a specific industry. The Benchmark Library answers the
question none of those three answer: **"is this performance good or bad,
and compared with what?"** — it ships 96 benchmarks across 12 industries (8
per industry: Profitability, Growth, Financial Health, Operational
Excellence, Customer Success, Investment & Capital, plus 2 Risk &
Governance — one benchmark per Industry Playbook Library playbook), 192
Performance Classification rules (2 per benchmark), and a 12-row per-industry
Source Registry.

It is configuration-driven, mirroring `libraries/framework-library/` and
`libraries/industry-library/`: application code under
`libraries/benchmark-library/` is a fixed **engine**; the benchmark data
lives in versioned JSON under `libraries/benchmark-library/configuration/`
and is validated (including live cross-library checks) at load time.

The source workbook, `CEO_Agent_Benchmark_Library_v1.0.xlsx`, was converted
to JSON by this implementation (Excel was not previously part of this repo's
JSON pipeline the way it was for the KPI/Framework/Industry libraries — see
`configLoader.ts`'s header comment for the exact conversion notes).

## 2. Folder / file responsibilities

```
libraries/benchmark-library/
├── configuration/
│   ├── Benchmark_Master.json           # 96 benchmarks (one row per benchmark)
│   ├── Benchmark_KPI_Map.json          # Benchmark ID -> KPI Name, Role, Required/Optional, Source Library
│   ├── Benchmark_Rules.json            # 192 rows: 2 Performance Classification rules per benchmark
│   └── Benchmark_Source_Registry.json  # 12 rows: one provenance entry per industry
├── types.ts                # domain model (BenchmarkDefinition, BenchmarkRule, ...) — reuses
│                            #   BusinessCategory/FrameworkPriority from framework-library, not redefined
├── errors.ts                # BenchmarkConfigurationError, BenchmarkNotFoundError, NoBenchmarkCandidateError
├── configLoader.ts          # raw JSON -> validated, normalized domain model (+ live KPI/Industry cross-checks)
├── BenchmarkRepository.ts   # cached, read-only lookups over the loaded configuration
├── BenchmarkSelector.ts     # deterministic "which benchmark applies to this KPI+Industry" engine
├── BenchmarkInterpreter.ts  # deterministic Critical/Normal/Strong classification of an actual value
├── logging.ts                # minimal structured logger (no external dependency)
└── index.ts                  # public barrel export
```

`services/benchmarkLibraryService.ts` is the thin orchestration layer other
parts of the CEO Agent should import from — the single public entry point;
nothing outside this library should import `BenchmarkRepository` or the
configuration JSON directly. It has **no HTTP/controller wiring**,
mirroring `frameworkLibraryService.ts` / `industryPlaybookLibraryService.ts`.

## 3. Why Benchmark_Industry_Map.xlsx was not re-exported

The source workbook has a 5th data sheet, `Benchmark_Industry_Map`. It was
verified **byte-for-byte redundant** with `Benchmark_Master` before being
excluded:

- `Industry` / `Sub-Industry` / `Geography` / `Company Size` match
  `Benchmark_Master` exactly for all 96 rows (0 mismatches).
- Its one extra column, `Applicability Rule`, holds the **same constant
  string** for all 96 rows: *"Use only when industry, sub-industry,
  geography and company-size context are applicable."*

Re-exporting it would have meant maintaining an identical copy of the same
96 rows in two files with no net new information — the opposite of the "do
not duplicate" instruction this library was built under. If a future
workbook version adds row-specific applicability rules, re-introduce this
file at that point.

`Benchmark_KPI_Map` was **not** excluded on the same grounds even though 4
of its 5 columns (`KPI Name`, `KPI Role`, `Required / Optional`) also
duplicate/are constant relative to `Benchmark_Master` — its 5th column,
`Source Library` (`"KPI Library"` vs `"Industry Playbook Library"`), is
genuinely variable and is the field this loader needs to know which library
to validate a KPI Name against (see §5).

## 4. Runtime flow

```
CEO Question
    -> Intent Engine                 (outside this library; not yet implemented)
    -> Business Framework Library    (selects HOW to analyze)
    -> Industry Playbook Library     (selects WHAT MATTERS for the industry)
    -> KPI Library                   (the actual/measured value for a KPI)
    -> BenchmarkSelector.select()    <- YOU ARE HERE (is that value good or bad, vs. what?)
    -> BenchmarkInterpreter.interpret()  <- classify the actual value against the selected benchmark
    -> (future) Decision Playbook, Risk Library, ERP Object Mapping, Executive Writing
    -> CEO Response -> Human Approval -> Automation
```

`BenchmarkSelector.select(input)` takes `{ kpiName, industry, businessCategory? }`
and returns the matched `BenchmarkDefinition` (or none — never fabricated),
the applicable `BenchmarkSourceRegistryEntry`, an ordered `selectionReason`
explanation, and a `confidence` in `[0, 1]`. See the JSDoc on
`BenchmarkSelector` for the full precedence model (exact KPI+Industry match
at 0.95; a KPI that exists but not for the requested industry, or a KPI
absent entirely, both return **no benchmark and confidence 0** — a
cross-industry benchmark is never silently substituted).

`BenchmarkInterpreter.interpret(benchmarkId, actualValue)` returns
`"classified"` (`Critical / Weak` | `Normal` | `Strong / Best-in-Class`,
each backed by the matching `BenchmarkRule` where one exists) or
`"insufficient_context"` — see §6 for exactly when each case fires.

## 5. Cross-library reference validation (live, not trusted from source data)

Mirroring `libraries/industry-library/configLoader.ts`'s
`frameworkReferenceStatus` pattern: a benchmark's `KPI Name` and `Industry`
are **not** trusted at face value. `configLoader.ts` recomputes, on every
load, against the *live* repositories:

- **`industryReferenceStatus`** — is `Industry` covered by the Industry
  Playbook Library? All 96 benchmarks resolve `"valid"` (the 12 industries
  match the Industry Playbook Library's 12 exactly).
- **`kpiReferenceStatus`** (on `BenchmarkKpiMapEntry`) — does `KPI Name`
  exist in the library declared by that row's `Source Library` tag
  (`"KPI Library"` -> `getKpiRepository()`; `"Industry Playbook Library"`
  -> the union of every playbook's `primaryKPIs` + `industrySpecificKPIs`)?

**Finding**: 60 of the 96 `Benchmark_KPI_Map` rows are tagged
`"KPI Library"`. Of those 60, only **12 actually exist** in the real KPI
Library (81 canonical KPIs, 10 categories). The other **48** name
industry-specific metrics (e.g. "Cash Conversion Cycle", "Net Interest
Margin", "Loan Book Growth", "Underwriting Margin") that exist only in the
Industry Playbook Library's `primaryKPIs` / `industrySpecificKPIs` lists —
i.e. the source workbook's `Source Library` tag appears to have been
authored incorrectly for these 48 rows (or the KPI Library needs 48 more
entries). **This was not silently corrected.** It surfaces as:

- 48 entries in `BenchmarkLibraryConfiguration.loadWarnings` /
  `BenchmarkRepository.loadWarnings`.
- `BenchmarkKpiMapEntry.kpiReferenceStatus === "unresolved_reference"` for
  those 48 rows specifically.
- An explicit `WARNING:` line in `BenchmarkSelectionResult.selectionReason`
  whenever the *selected* benchmark is one of the 48.

The benchmark is still selectable in every case (an unresolved KPI/Industry
reference is a warning, never a fatal load error) — a caller that ignores
`selectionReason` would not notice, but nothing here silently guesses the
"correct" library or KPI ID.

## 6. Benchmark interpretation — what is and isn't guessed

`Benchmark_Rules.json` encodes exactly **two** structured conditions per
benchmark: "below the Low Performance threshold" -> `Critical / Weak`, and
"above the Best-in-Class threshold" -> `Strong / Best-in-Class`. There is no
discrete rule for the middle bands (`Average Range` / `Good Performance`) —
a value triggering neither extreme is `Normal` by absence of either rule,
not by parsing which side of the Average/Good range boundary it falls on.

`Low Performance` and `Best-in-Class` were verified to always be a single
comparator + number (`< 8%`, `> 20%`, `≤ 0%`, `< 0.5x`, ...) across all 90
non-`Contextual` benchmarks — `Average Range` and `Good Performance` are
always ranges (`8%–15%`) with no single unambiguous decision boundary, so
they are exposed as descriptive context only and never used to decide a
classification.

`BenchmarkInterpreter.interpret()` returns `"insufficient_context"` — never
a guessed classification — when:

- `Direction === "Contextual"` (6 of 96 benchmarks: whether higher or lower
  is better depends on business context this library does not have; 2 of
  those 6 also have non-numeric threshold text, e.g. *"Below plan/prior
  period"*, which would be unparseable regardless), or
- `Low Performance` / `Best-in-Class` cannot be parsed as a bare comparator
  + number (defensive — did not occur in the bundled v1.0 data, but a
  future workbook edit could introduce it).

## 7. Provenance handling — the central data-governance rule of this library

**Every one of the 12 `Benchmark_Source_Registry` rows, and every one of
the 96 `Benchmark_Master` rows' `Source` / `Source Date` / `Valid From` /
`Valid To` fields, is a placeholder** (`"TO BE POPULATED..."` /
`"TO BE VALIDATED"`) in v1.0. None of this was fabricated or upgraded.

`computeProvenanceStatus()` in `configLoader.ts` derives
`BenchmarkSourceRegistryEntry.provenanceStatus` deterministically:

- **`"placeholder"`** — every identifying field (`Source Name`,
  `Publisher / Provider`, `Reference`, `Publication Date`, `Access Date`) is
  a `"TO BE ..."` marker. **All 12 registry entries are this status today.**
- **`"unvalidated_external"`** — identifying fields are populated, but
  `Reliability Level` is still `"TO BE VALIDATED"` or `"Low"`.
- **`"validated"`** — identifying fields are populated and `Reliability
  Level` is `Medium` or `High`.

`BenchmarkSelector.select()` always surfaces the resolved source's
`provenanceStatus` in `selectionReason` as a `WARNING:` line when it is not
`"validated"` — i.e. **every single selection in v1.0** carries this
warning today, by design, because no source has been validated yet. This
status can only change by populating the actual registry data — nothing in
this codebase upgrades it automatically.

`Benchmark_Master` has **no `Source ID` column** — the join to
`Benchmark_Source_Registry` is by `Industry` match
(`BenchmarkRepository.getSourceForIndustry`), since the registry has
exactly one entry per industry in v1.0.

## 8. Adding or updating a benchmark

1. Add one object to `Benchmark_Master.json` (see `RawBenchmarkRow` in
   `configLoader.ts` for the exact shape). Benchmark IDs follow
   `BMK-<INDUSTRY_CODE>-<CATEGORY_CODE>-<###>`.
2. Add the corresponding row to `Benchmark_KPI_Map.json`, tagging
   `Source Library` correctly (`"KPI Library"` only if the KPI Name is one
   of the 81 canonical KPI Library entries — see §5's 48-row finding before
   copying an existing row's tag).
3. Add 1–2 rows to `Benchmark_Rules.json` (`Rule ID` follows
   `BMR-<INDUSTRY_CODE>-<CATEGORY_CODE>-<###>`).
4. Confirm `Benchmark_Source_Registry.json` has an entry whose
   `Industry Coverage` matches the new benchmark's `Industry` (add one if
   not — every registry field defaults to a `"TO BE POPULATED"` /
   `"TO BE VALIDATED"` placeholder until a real source is confirmed; never
   invent a source name, publisher, or date).
5. Run `npm test` — schema validation (unknown enums, duplicate IDs,
   dangling Benchmark ID references) is fatal; unresolved KPI/Industry
   references and missing map/rule/source coverage are warnings that will
   show up as new `loadWarnings` entries and in the corresponding test
   assertions — update those tests deliberately if a new warning is
   expected.

## 9. Versioning

`BENCHMARK_LIBRARY_VERSION` in `configLoader.ts` (currently `"1.0.0"`) is
stamped onto every loaded `BenchmarkDefinition.version` and onto
`BenchmarkLibraryConfiguration.version`.

## 10. Testing

```
npm test
npx jest tests/unit/libraries/benchmark-library
npx jest tests/unit/services/benchmarkLibraryService.test.ts
```

Test files, one per component: `configLoader.test.ts` (bundled-data
assertions — 96/192/12 record counts, 0 unresolved industries, exactly 48
unresolved KPI references, 0 missing map/rule/source coverage — plus schema/
cross-reference validation against hand-built fixtures with injected
KPI/Industry resolvers), `BenchmarkRepository.test.ts` (lookup operations
against the real bundled singleton), `BenchmarkSelector.test.ts` (exact
match, placeholder-provenance warning, KPI-reference warning on one of the
48 mislabeled rows, clean resolution on a correctly-tagged row, no
cross-industry substitution, no fabrication for an absent KPI),
`BenchmarkInterpreter.test.ts` (Critical/Normal/Strong for both
higher-is-better and lower-is-better benchmarks, `Contextual`-direction
insufficient-context, unparseable-threshold insufficient-context), and
`benchmarkLibraryService.test.ts` (the service layer callers will actually
use).

## 11. Known issues (v1.0)

- **48 of 96 `Benchmark_KPI_Map` rows are tagged `Source Library: "KPI
  Library"` for KPI names that do not exist in the actual KPI Library** —
  see §5. Not silently corrected; surfaced as `loadWarnings` +
  `kpiReferenceStatus: "unresolved_reference"` + selection-time `WARNING:`
  lines.
- **All 12 Source Registry entries, and the `Source`/`Source Date`/
  `Valid From`/`Valid To` fields on all 96 benchmarks, are unvalidated
  placeholders** — see §7. No benchmark threshold in this dataset should be
  presented to a CEO as a validated industry fact yet.
- **6 of 96 benchmarks have `Direction: "Contextual"`** (2 of which also
  have non-numeric threshold text) — `BenchmarkInterpreter` always returns
  `insufficient_context` for these; nothing here assumes a direction.
- No Intent Engine exists yet in this repository, and there is no
  HTTP/controller/route wiring — `services/benchmarkLibraryService.ts` is
  the integration point for a future API layer, same posture as the other
  three libraries.
- `Benchmark_Industry_Map.xlsx` was intentionally not re-exported — see §3.
