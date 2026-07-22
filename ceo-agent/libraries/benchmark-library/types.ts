/**
 * Domain model for the CEO Agent Benchmark Library.
 *
 * These types are the normalized, camelCase runtime representation of the
 * business-authored configuration (see configuration/*.json, which preserve
 * the original spaced column names from CEO_Agent_Benchmark_Library_v1.0.xlsx
 * for traceability).
 *
 * `BusinessCategory` and `FrameworkPriority` are NOT redefined here — they
 * are owned by the Business Framework Library and reused as-is, matching the
 * existing libraries/industry-library/types.ts convention. Benchmark_Master's
 * "Business Category" column draws from that same platform-wide taxonomy
 * (it currently uses 7 of its 12 values; kpi-library's own category list is
 * a stricter subset and is intentionally NOT used here — see
 * docs/libraries/benchmark-library.md).
 */

import type { BusinessCategory, FrameworkPriority } from "../framework-library/types";

export type { BusinessCategory, FrameworkPriority } from "../framework-library/types";

export const BENCHMARK_DIRECTIONS = ["Higher is Better", "Lower is Better", "Contextual"] as const;
export type BenchmarkDirection = (typeof BENCHMARK_DIRECTIONS)[number];

export const COMPARISON_TYPES = [
  "Percentage",
  "Days",
  "Months",
  "Period",
  "Ratio",
  "Score",
  "Count",
  "Currency",
] as const;
export type ComparisonType = (typeof COMPARISON_TYPES)[number];

export const CONFIDENCE_LEVELS = ["High", "Medium", "Low"] as const;
export type ConfidenceLevel = (typeof CONFIDENCE_LEVELS)[number];

/** Where a Benchmark_KPI_Map row's KPI Name should be validated against. */
export const SOURCE_LIBRARIES = ["KPI Library", "Industry Playbook Library"] as const;
export type SourceLibrary = (typeof SOURCE_LIBRARIES)[number];

/**
 * Provenance status for a benchmark's applicable Source Registry entry.
 * "placeholder": every identifying field (name/publisher/reference/dates) is
 * an unpopulated "TO BE POPULATED" marker — this is the state of all 12
 * Source Registry entries in v1.0. "unvalidated_external": identifying
 * fields are populated but Reliability Level has not been confirmed.
 * "validated": identifying fields are populated and Reliability Level is
 * Medium or High. This status must never be upgraded except by populating
 * the source data itself — see docs/libraries/benchmark-library.md.
 */
export const PROVENANCE_STATUSES = ["placeholder", "unvalidated_external", "validated"] as const;
export type ProvenanceStatus = (typeof PROVENANCE_STATUSES)[number];

/** Cross-reference status for a benchmark's KPI Name, recomputed live at load time. See configLoader.ts. */
export const KPI_REFERENCE_STATUSES = ["valid", "unresolved_reference"] as const;
export type KpiReferenceStatus = (typeof KPI_REFERENCE_STATUSES)[number];

/** Cross-reference status for a benchmark's Industry, recomputed live at load time. See configLoader.ts. */
export const INDUSTRY_REFERENCE_STATUSES = ["valid", "unresolved_reference"] as const;
export type IndustryReferenceStatus = (typeof INDUSTRY_REFERENCE_STATUSES)[number];

/** The four free-text comparison bands from Benchmark_Master. Units and format vary by Comparison Type — see BenchmarkInterpreter. */
export interface BenchmarkThresholds {
  readonly lowPerformance: string;
  readonly averageRange: string;
  readonly goodPerformance: string;
  readonly bestInClass: string;
}

/**
 * A single benchmark definition (one row of Benchmark_Master). `kpiName` and
 * `industry` are free-text references — do not trust them as guaranteed
 * cross-library matches; use `getKpiReferenceStatus` /
 * `getIndustryReferenceStatus` on BenchmarkRepository, which recompute the
 * status live against the KPI Library, Industry Playbook Library, and
 * Business Framework Library rather than trusting any static flag.
 */
export interface BenchmarkDefinition {
  readonly benchmarkId: string;
  readonly benchmarkName: string;
  readonly kpiName: string;
  readonly businessCategory: BusinessCategory;
  readonly industry: string;
  readonly subIndustry: string;
  readonly benchmarkType: string;
  readonly comparisonType: ComparisonType;
  readonly benchmarkScope: string;
  readonly geography: string;
  readonly companySize: string;
  readonly unit: string;
  readonly thresholds: BenchmarkThresholds;
  readonly direction: BenchmarkDirection;
  readonly comparisonLogic: string;
  readonly interpretationRule: string;
  readonly dataSourceType: string;
  readonly source: string;
  readonly sourceDate: string;
  readonly validFrom: string;
  readonly validTo: string;
  readonly confidenceLevel: ConfidenceLevel;
  readonly priority: FrameworkPriority;
  readonly active: boolean;
  readonly version: string;
  /** Recomputed live against the Industry Playbook Library at load time — see configLoader.ts. */
  readonly industryReferenceStatus: IndustryReferenceStatus;
}

/**
 * Declares which library a benchmark's KPI Name should resolve against.
 * `kpiReferenceStatus` is recomputed live at load time (see configLoader.ts)
 * — the source workbook's own tagging is not trusted at face value, mirroring
 * libraries/industry-library's frameworkReferenceStatus pattern.
 */
export interface BenchmarkKpiMapEntry {
  readonly benchmarkId: string;
  readonly kpiName: string;
  readonly kpiRole: string;
  readonly requirement: string;
  readonly sourceLibrary: SourceLibrary;
  readonly kpiReferenceStatus: KpiReferenceStatus;
}

/** One Performance Classification rule for a benchmark (Benchmark_Rules.json). */
export interface BenchmarkRule {
  readonly ruleId: string;
  readonly benchmarkId: string;
  readonly ruleType: string;
  readonly condition: string;
  readonly classification: string;
  readonly businessInterpretation: string;
  readonly priority: FrameworkPriority;
  readonly active: boolean;
}

/**
 * Per-industry source provenance entry (Benchmark_Source_Registry.json).
 * Benchmark_Master has no Source ID column — the link to a registry entry is
 * resolved by Industry match (BenchmarkRepository.getSourceForIndustry).
 */
export interface BenchmarkSourceRegistryEntry {
  readonly sourceId: string;
  readonly sourceName: string;
  readonly sourceType: string;
  readonly publisher: string;
  readonly reference: string;
  readonly publicationDate: string;
  readonly accessDate: string;
  readonly geography: string;
  readonly industryCoverage: string;
  readonly reliabilityLevel: string;
  readonly notes: string;
  readonly active: boolean;
  readonly provenanceStatus: ProvenanceStatus;
}

/** Fully loaded, validated, normalized configuration for one library version. */
export interface BenchmarkLibraryConfiguration {
  readonly version: string;
  readonly benchmarks: readonly BenchmarkDefinition[];
  readonly kpiMap: readonly BenchmarkKpiMapEntry[];
  readonly rules: readonly BenchmarkRule[];
  readonly sourceRegistry: readonly BenchmarkSourceRegistryEntry[];
  /** Non-fatal issues found at load time (unresolved KPI/Industry references). Never prevents a successful load. */
  readonly loadWarnings: readonly string[];
}
