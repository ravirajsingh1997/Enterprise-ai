/**
 * Configuration loader for the Benchmark Library.
 *
 * Pipeline (mirrors libraries/framework-library/configLoader.ts and
 * libraries/industry-library/configLoader.ts):
 *   Excel (CEO_Agent_Benchmark_Library_v1.0.xlsx, business authoring source)
 *     -> configuration/*.json (normalized export, spaced column names preserved for traceability)
 *     -> this loader (validation + normalization + live cross-library checks)
 *     -> BenchmarkRepository (in-memory cache)
 *
 * This module never reads .xlsx files at request time. The JSON under
 * ./configuration is the compiled runtime artifact; regenerating it from a
 * refreshed workbook is a separate, explicit export step.
 *
 * Benchmark_Industry_Map.xlsx is intentionally NOT re-exported here: it was
 * verified 1:1 redundant with Benchmark_Master (identical Industry/
 * Sub-Industry/Geography/Company Size per Benchmark ID) and its one extra
 * column, "Applicability Rule", holds a single constant string across all 96
 * rows ("Use only when industry, sub-industry, geography and company-size
 * context are applicable") — see docs/libraries/benchmark-library.md.
 *
 * Cross-library reference check: a benchmark's KPI Name and Industry are NOT
 * trusted at face value. This loader recomputes kpiReferenceStatus /
 * industryReferenceStatus on every load by querying the LIVE KPI Library,
 * Industry Playbook Library repositories — not a hardcoded list. An
 * unresolved reference is a WARNING, not a fatal error (mirrors
 * frameworkReferenceStatus in industry-library): the library still loads,
 * and the gap is surfaced via loadWarnings / per-record status fields so
 * callers never silently trust a dangling reference.
 */

import Benchmark_Master from "./configuration/Benchmark_Master.json";
import Benchmark_KPI_Map from "./configuration/Benchmark_KPI_Map.json";
import Benchmark_Source_Registry from "./configuration/Benchmark_Source_Registry.json";
import Benchmark_Rules from "./configuration/Benchmark_Rules.json";

import { getKpiRepository } from "../kpi-library/KpiRepository";
import { getIndustryPlaybookRepository } from "../industry-library/IndustryPlaybookRepository";
import { BUSINESS_CATEGORIES, FRAMEWORK_PRIORITIES, type BusinessCategory, type FrameworkPriority } from "../framework-library/types";
import { BenchmarkConfigurationError } from "./errors";
import {
  BENCHMARK_DIRECTIONS,
  COMPARISON_TYPES,
  CONFIDENCE_LEVELS,
  SOURCE_LIBRARIES,
  type BenchmarkDefinition,
  type BenchmarkKpiMapEntry,
  type BenchmarkLibraryConfiguration,
  type BenchmarkRule,
  type BenchmarkSourceRegistryEntry,
  type BenchmarkThresholds,
  type ComparisonType,
  type ConfidenceLevel,
  type IndustryReferenceStatus,
  type KpiReferenceStatus,
  type ProvenanceStatus,
  type SourceLibrary,
} from "./types";

export const BENCHMARK_LIBRARY_VERSION = "1.0.0";

const BENCHMARK_ID_PATTERN = /^BMK-[A-Z]+-[A-Z]+-\d{3}$/;
const RULE_ID_PATTERN = /^BMR-[A-Z]+-[A-Z]+-\d{3}$/;
const SOURCE_ID_PATTERN = /^SRC-\d{3}$/;

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return (allowed as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Raw row shapes (mirror the spaced column names from the source workbook)
// ---------------------------------------------------------------------------

export interface RawBenchmarkRow {
  readonly "Benchmark ID": string;
  readonly "Benchmark Name": string;
  readonly "KPI Name": string;
  readonly "Business Category": string;
  readonly Industry: string;
  readonly "Sub-Industry": string;
  readonly "Benchmark Type": string;
  readonly "Comparison Type": string;
  readonly "Benchmark Scope": string;
  readonly Geography: string;
  readonly "Company Size": string;
  readonly Unit: string;
  readonly "Low Performance": string;
  readonly "Average Range": string;
  readonly "Good Performance": string;
  readonly "Best-in-Class": string;
  readonly Direction: string;
  readonly "Comparison Logic": string;
  readonly "Interpretation Rule": string;
  readonly "Data Source Type": string;
  readonly Source: string;
  readonly "Source Date": string;
  readonly "Valid From": string;
  readonly "Valid To": string;
  readonly "Confidence Level": string;
  readonly Priority: string;
  readonly Active: string;
  readonly Version: string;
}

export interface RawBenchmarkKpiMapRow {
  readonly "Benchmark ID": string;
  readonly "KPI Name": string;
  readonly "KPI Role": string;
  readonly "Required / Optional": string;
  readonly "Source Library": string;
}

export interface RawBenchmarkSourceRegistryRow {
  readonly "Source ID": string;
  readonly "Source Name": string;
  readonly "Source Type": string;
  readonly "Publisher / Provider": string;
  readonly Reference: string;
  readonly "Publication Date": string;
  readonly "Access Date": string;
  readonly Geography: string;
  readonly "Industry Coverage": string;
  readonly "Reliability Level": string;
  readonly Notes: string;
  readonly Active: string;
}

export interface RawBenchmarkRuleRow {
  readonly "Rule ID": string;
  readonly "Benchmark ID": string;
  readonly "Rule Type": string;
  readonly Condition: string;
  readonly Classification: string;
  readonly "Business Interpretation": string;
  readonly Priority: string;
  readonly Active: string;
}

// ---------------------------------------------------------------------------
// Live cross-library resolvers
// ---------------------------------------------------------------------------

/** Returns true if `kpiName` exists in the library declared by `sourceLibrary`. */
export type KpiNameResolver = (kpiName: string, sourceLibrary: SourceLibrary) => boolean;

/** Returns true if `industry` has active coverage in the Industry Playbook Library. */
export type IndustryResolver = (industry: string) => boolean;

function defaultKpiNameResolver(): KpiNameResolver {
  const kpiNames = new Set(getKpiRepository().getAllKpis().map((k) => k.kpiName));
  const playbookKpiNames = new Set<string>();
  for (const playbook of getIndustryPlaybookRepository().getAllPlaybooks()) {
    for (const kpi of playbook.primaryKPIs) playbookKpiNames.add(kpi);
    for (const kpi of playbook.industrySpecificKPIs) playbookKpiNames.add(kpi);
  }
  return (kpiName, sourceLibrary) =>
    sourceLibrary === "KPI Library" ? kpiNames.has(kpiName) : playbookKpiNames.has(kpiName);
}

function defaultIndustryResolver(): IndustryResolver {
  const industries = new Set(getIndustryPlaybookRepository().getCoverage().map((c) => c.industry));
  return (industry) => industries.has(industry);
}

// ---------------------------------------------------------------------------
// Parsing / provenance helpers
// ---------------------------------------------------------------------------

const PLACEHOLDER_PATTERN = /^TO BE (POPULATED|VALIDATED)/i;

function isPlaceholder(value: string): boolean {
  return PLACEHOLDER_PATTERN.test(value.trim());
}

function computeProvenanceStatus(raw: RawBenchmarkSourceRegistryRow): ProvenanceStatus {
  const identifyingFields = [
    raw["Source Name"],
    raw["Publisher / Provider"],
    raw.Reference,
    raw["Publication Date"],
    raw["Access Date"],
  ];
  if (identifyingFields.every(isPlaceholder)) {
    return "placeholder";
  }
  if (isPlaceholder(raw["Reliability Level"]) || raw["Reliability Level"].trim() === "Low") {
    return "unvalidated_external";
  }
  return "validated";
}

// ---------------------------------------------------------------------------
// Validation + normalization
// ---------------------------------------------------------------------------

function normalizeBenchmark(
  raw: RawBenchmarkRow,
  version: string,
  resolveIndustry: IndustryResolver,
  issues: string[],
  warnings: string[],
): BenchmarkDefinition | null {
  const id = raw["Benchmark ID"];
  const context = `Benchmark_Master row "${id || "<missing id>"}"`;

  if (!BENCHMARK_ID_PATTERN.test(id)) {
    issues.push(`${context}: Benchmark ID "${id}" does not match pattern BMK-<INDUSTRY>-<CATEGORY>-<###>`);
    return null;
  }
  if (!raw["Benchmark Name"]?.trim()) {
    issues.push(`${context}: Benchmark Name is required`);
  }
  if (!raw["KPI Name"]?.trim()) {
    issues.push(`${context}: KPI Name is required`);
  }
  if (!isOneOf(raw["Business Category"], BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown Business Category "${raw["Business Category"]}"`);
    return null;
  }
  if (!raw.Industry?.trim()) {
    issues.push(`${context}: Industry is required`);
    return null;
  }
  if (!isOneOf(raw["Comparison Type"], COMPARISON_TYPES)) {
    issues.push(`${context}: unknown Comparison Type "${raw["Comparison Type"]}"`);
    return null;
  }
  if (!isOneOf(raw.Direction, BENCHMARK_DIRECTIONS)) {
    issues.push(`${context}: unknown Direction "${raw.Direction}"`);
    return null;
  }
  if (!isOneOf(raw["Confidence Level"], CONFIDENCE_LEVELS)) {
    issues.push(`${context}: unknown Confidence Level "${raw["Confidence Level"]}"`);
    return null;
  }
  if (!isOneOf(raw.Priority, FRAMEWORK_PRIORITIES)) {
    issues.push(`${context}: unknown Priority "${raw.Priority}"`);
  }
  if (raw.Active !== "Yes" && raw.Active !== "No") {
    issues.push(`${context}: Active must be "Yes" or "No", got "${raw.Active}"`);
  }
  for (const key of ["Low Performance", "Average Range", "Good Performance", "Best-in-Class"] as const) {
    if (!raw[key]?.trim()) {
      issues.push(`${context}: ${key} is required`);
    }
  }

  let industryReferenceStatus: IndustryReferenceStatus = "valid";
  if (!resolveIndustry(raw.Industry)) {
    industryReferenceStatus = "unresolved_reference";
    warnings.push(`${id}: Industry "${raw.Industry}" was not found in the Industry Playbook Library`);
  }

  const thresholds: BenchmarkThresholds = {
    lowPerformance: raw["Low Performance"],
    averageRange: raw["Average Range"],
    goodPerformance: raw["Good Performance"],
    bestInClass: raw["Best-in-Class"],
  };

  return {
    benchmarkId: id,
    benchmarkName: raw["Benchmark Name"],
    kpiName: raw["KPI Name"],
    businessCategory: raw["Business Category"] as BusinessCategory,
    industry: raw.Industry,
    subIndustry: raw["Sub-Industry"],
    benchmarkType: raw["Benchmark Type"],
    comparisonType: raw["Comparison Type"] as ComparisonType,
    benchmarkScope: raw["Benchmark Scope"],
    geography: raw.Geography,
    companySize: raw["Company Size"],
    unit: raw.Unit,
    thresholds,
    direction: raw.Direction as BenchmarkDefinition["direction"],
    comparisonLogic: raw["Comparison Logic"],
    interpretationRule: raw["Interpretation Rule"],
    dataSourceType: raw["Data Source Type"],
    source: raw.Source,
    sourceDate: raw["Source Date"],
    validFrom: raw["Valid From"],
    validTo: raw["Valid To"],
    confidenceLevel: raw["Confidence Level"] as ConfidenceLevel,
    priority: (isOneOf(raw.Priority, FRAMEWORK_PRIORITIES) ? raw.Priority : "Medium") as FrameworkPriority,
    active: raw.Active === "Yes",
    version,
    industryReferenceStatus,
  };
}

function normalizeKpiMapEntry(
  raw: RawBenchmarkKpiMapRow,
  resolveKpiName: KpiNameResolver,
  issues: string[],
  warnings: string[],
): BenchmarkKpiMapEntry | null {
  const context = `Benchmark_KPI_Map row "${raw["Benchmark ID"]}" / "${raw["KPI Name"]}"`;

  if (!raw["Benchmark ID"]?.trim() || !raw["KPI Name"]?.trim()) {
    issues.push(`${context}: Benchmark ID and KPI Name are required`);
    return null;
  }
  if (!isOneOf(raw["Source Library"], SOURCE_LIBRARIES)) {
    issues.push(`${context}: unknown Source Library "${raw["Source Library"]}"`);
    return null;
  }

  const sourceLibrary = raw["Source Library"] as SourceLibrary;
  let kpiReferenceStatus: KpiReferenceStatus = "valid";
  if (!resolveKpiName(raw["KPI Name"], sourceLibrary)) {
    kpiReferenceStatus = "unresolved_reference";
    warnings.push(
      `${raw["Benchmark ID"]}: KPI Name "${raw["KPI Name"]}" was not found in the declared Source Library "${sourceLibrary}"`,
    );
  }

  return {
    benchmarkId: raw["Benchmark ID"],
    kpiName: raw["KPI Name"],
    kpiRole: raw["KPI Role"],
    requirement: raw["Required / Optional"],
    sourceLibrary,
    kpiReferenceStatus,
  };
}

function normalizeRule(raw: RawBenchmarkRuleRow, issues: string[]): BenchmarkRule | null {
  const context = `Benchmark_Rules row "${raw["Rule ID"] || "<missing id>"}"`;

  if (!RULE_ID_PATTERN.test(raw["Rule ID"])) {
    issues.push(`${context}: Rule ID "${raw["Rule ID"]}" does not match pattern BMR-<INDUSTRY>-<CATEGORY>-<###>`);
    return null;
  }
  if (!raw["Benchmark ID"]?.trim()) {
    issues.push(`${context}: Benchmark ID is required`);
    return null;
  }
  if (!isOneOf(raw.Priority, FRAMEWORK_PRIORITIES)) {
    issues.push(`${context}: unknown Priority "${raw.Priority}"`);
  }
  if (raw.Active !== "Yes" && raw.Active !== "No") {
    issues.push(`${context}: Active must be "Yes" or "No", got "${raw.Active}"`);
  }

  return {
    ruleId: raw["Rule ID"],
    benchmarkId: raw["Benchmark ID"],
    ruleType: raw["Rule Type"],
    condition: raw.Condition,
    classification: raw.Classification,
    businessInterpretation: raw["Business Interpretation"],
    priority: (isOneOf(raw.Priority, FRAMEWORK_PRIORITIES) ? raw.Priority : "Medium") as FrameworkPriority,
    active: raw.Active === "Yes",
  };
}

function normalizeSourceRegistryEntry(
  raw: RawBenchmarkSourceRegistryRow,
  issues: string[],
): BenchmarkSourceRegistryEntry | null {
  const context = `Benchmark_Source_Registry row "${raw["Source ID"] || "<missing id>"}"`;

  if (!SOURCE_ID_PATTERN.test(raw["Source ID"])) {
    issues.push(`${context}: Source ID "${raw["Source ID"]}" does not match pattern SRC-<###>`);
    return null;
  }
  if (raw.Active !== "Yes" && raw.Active !== "No") {
    issues.push(`${context}: Active must be "Yes" or "No", got "${raw.Active}"`);
  }

  return {
    sourceId: raw["Source ID"],
    sourceName: raw["Source Name"],
    sourceType: raw["Source Type"],
    publisher: raw["Publisher / Provider"],
    reference: raw.Reference,
    publicationDate: raw["Publication Date"],
    accessDate: raw["Access Date"],
    geography: raw.Geography,
    industryCoverage: raw["Industry Coverage"],
    reliabilityLevel: raw["Reliability Level"],
    notes: raw.Notes,
    active: raw.Active === "Yes",
    provenanceStatus: computeProvenanceStatus(raw),
  };
}

// ---------------------------------------------------------------------------
// Cross-reference validation (runs after every sheet is individually valid)
// ---------------------------------------------------------------------------

function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

function validateCrossReferences(config: {
  benchmarks: readonly BenchmarkDefinition[];
  kpiMap: readonly BenchmarkKpiMapEntry[];
  rules: readonly BenchmarkRule[];
  sourceRegistry: readonly BenchmarkSourceRegistryEntry[];
}): { issues: string[]; warnings: string[] } {
  const issues: string[] = [];
  const warnings: string[] = [];
  const benchmarkIds = new Set(config.benchmarks.map((b) => b.benchmarkId));

  const duplicateBenchmarkIds = findDuplicates(config.benchmarks.map((b) => b.benchmarkId));
  for (const dup of duplicateBenchmarkIds) {
    issues.push(`Duplicate Benchmark ID in Benchmark_Master: ${dup}`);
  }

  const duplicateRuleIds = findDuplicates(config.rules.map((r) => r.ruleId));
  for (const dup of duplicateRuleIds) {
    issues.push(`Duplicate Rule ID in Benchmark_Rules: ${dup}`);
  }

  const duplicateSourceIds = findDuplicates(config.sourceRegistry.map((s) => s.sourceId));
  for (const dup of duplicateSourceIds) {
    issues.push(`Duplicate Source ID in Benchmark_Source_Registry: ${dup}`);
  }

  const kpiMapBenchmarkIds = new Set<string>();
  for (const row of config.kpiMap) {
    if (!benchmarkIds.has(row.benchmarkId)) {
      issues.push(`Benchmark_KPI_Map: Benchmark ID "${row.benchmarkId}" does not exist in Benchmark_Master`);
    }
    kpiMapBenchmarkIds.add(row.benchmarkId);
  }

  const ruleBenchmarkIds = new Set<string>();
  for (const row of config.rules) {
    if (!benchmarkIds.has(row.benchmarkId)) {
      issues.push(`Benchmark_Rules: Benchmark ID "${row.benchmarkId}" does not exist in Benchmark_Master`);
    }
    ruleBenchmarkIds.add(row.benchmarkId);
  }

  const registryIndustries = new Set(config.sourceRegistry.map((s) => s.industryCoverage));

  for (const benchmark of config.benchmarks) {
    if (!kpiMapBenchmarkIds.has(benchmark.benchmarkId)) {
      warnings.push(`${benchmark.benchmarkId}: no Benchmark_KPI_Map entry found`);
    }
    if (!ruleBenchmarkIds.has(benchmark.benchmarkId)) {
      warnings.push(`${benchmark.benchmarkId}: no Benchmark_Rules entries found`);
    }
    if (!registryIndustries.has(benchmark.industry)) {
      warnings.push(
        `${benchmark.benchmarkId}: no Benchmark_Source_Registry entry covers Industry "${benchmark.industry}"`,
      );
    }
  }

  return { issues, warnings };
}

// ---------------------------------------------------------------------------
// Public entry points
// ---------------------------------------------------------------------------

export interface RawBenchmarkLibraryInput {
  readonly benchmarkRows: readonly RawBenchmarkRow[];
  readonly kpiMapRows: readonly RawBenchmarkKpiMapRow[];
  readonly ruleRows: readonly RawBenchmarkRuleRow[];
  readonly sourceRegistryRows: readonly RawBenchmarkSourceRegistryRow[];
}

/**
 * Validates and normalizes an already-parsed set of the four configuration
 * datasets, including live KPI Library / Industry Playbook Library
 * cross-checks. This is the pure, mockable core of the loader — tests
 * exercise this function directly with hand-built raw rows and injected
 * resolvers instead of mocking JSON module imports or the real repositories.
 * {@link loadBenchmarkLibraryConfiguration} is the entry point application
 * code should use.
 *
 * Only schema/cross-reference problems (unknown enum values, dangling
 * Benchmark ID references, duplicate IDs) are fatal (throw
 * BenchmarkConfigurationError). Unresolved KPI/Industry references and
 * missing map/rule/source coverage are collected into `loadWarnings` and
 * never prevent a successful load.
 */
export function buildBenchmarkLibraryConfiguration(
  raw: RawBenchmarkLibraryInput,
  resolveKpiName: KpiNameResolver = defaultKpiNameResolver(),
  resolveIndustry: IndustryResolver = defaultIndustryResolver(),
  version: string = BENCHMARK_LIBRARY_VERSION,
): BenchmarkLibraryConfiguration {
  const issues: string[] = [];
  const warnings: string[] = [];

  const benchmarks = raw.benchmarkRows
    .map((row) => normalizeBenchmark(row, version, resolveIndustry, issues, warnings))
    .filter((b): b is BenchmarkDefinition => b !== null);

  const kpiMap = raw.kpiMapRows
    .map((row) => normalizeKpiMapEntry(row, resolveKpiName, issues, warnings))
    .filter((e): e is BenchmarkKpiMapEntry => e !== null);

  const rules = raw.ruleRows
    .map((row) => normalizeRule(row, issues))
    .filter((r): r is BenchmarkRule => r !== null);

  const sourceRegistry = raw.sourceRegistryRows
    .map((row) => normalizeSourceRegistryEntry(row, issues))
    .filter((s): s is BenchmarkSourceRegistryEntry => s !== null);

  if (issues.length > 0) {
    throw new BenchmarkConfigurationError("Benchmark Library configuration failed validation", issues);
  }

  const crossReference = validateCrossReferences({ benchmarks, kpiMap, rules, sourceRegistry });
  warnings.push(...crossReference.warnings);

  if (crossReference.issues.length > 0) {
    throw new BenchmarkConfigurationError(
      "Benchmark Library configuration has broken cross-references",
      crossReference.issues,
    );
  }

  return {
    version,
    benchmarks,
    kpiMap,
    rules,
    sourceRegistry,
    loadWarnings: warnings,
  };
}

/**
 * Loads, validates, and normalizes the bundled Benchmark Library
 * configuration (configuration/*.json), cross-checking every KPI/Industry
 * reference against the live KPI Library and Industry Playbook Library.
 * Throws {@link BenchmarkConfigurationError} if schema/cross-reference
 * validation fails. Safe to call repeatedly, but callers should prefer
 * BenchmarkRepository, which caches the result.
 */
export function loadBenchmarkLibraryConfiguration(): BenchmarkLibraryConfiguration {
  return buildBenchmarkLibraryConfiguration({
    benchmarkRows: Benchmark_Master as readonly RawBenchmarkRow[],
    kpiMapRows: Benchmark_KPI_Map as readonly RawBenchmarkKpiMapRow[],
    ruleRows: Benchmark_Rules as readonly RawBenchmarkRuleRow[],
    sourceRegistryRows: Benchmark_Source_Registry as readonly RawBenchmarkSourceRegistryRow[],
  });
}
