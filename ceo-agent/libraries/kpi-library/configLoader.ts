/**
 * Configuration loader for the KPI Library.
 *
 * Pipeline (mirrors libraries/framework-library/configLoader.ts):
 *   Excel (business authoring source, one workbook per category)
 *     -> configuration/*.json (normalized export, spaced column names preserved for traceability)
 *     -> this loader (validation + normalization into the typed domain model)
 *     -> KpiRepository (in-memory cache)
 *
 * This module never reads .xlsx files at request time. The JSON under
 * ./configuration is the compiled runtime artifact; regenerating it from a
 * refreshed Excel workbook is a separate, explicit export step.
 *
 * The per-category "KPI Library" sheets are the single source of truth.
 * master/Master_KPI_Library.xlsx, benchmarks/Industry_Benchmarks.xlsx,
 * recommendations/Recommended_Actions_Library.xlsx and
 * thresholds/Threshold_Master_Reference.xlsx are business-authored *views*
 * over the same rows (verified 1:1 against the category sheets at
 * conversion time) and are intentionally not re-exported here to avoid
 * maintaining the same KPI data in two places.
 */

import Financial_Health_KPI_Library from "./configuration/Financial_Health_KPI_Library.json";
import Growth_KPI_Library from "./configuration/Growth_KPI_Library.json";
import Profitability_KPI_Library from "./configuration/Profitability_KPI_Library.json";
import Market_Performance_KPI_Library from "./configuration/Market_Performance_KPI_Library.json";
import Customer_Success_KPI_Library from "./configuration/Customer_Success_KPI_Library.json";
import Operational_Excellence_KPI_Library from "./configuration/Operational_Excellence_KPI_Library.json";
import Strategic_Execution_KPI_Library from "./configuration/Strategic_Execution_KPI_Library.json";
import Investment_Capital_KPI_Library from "./configuration/Investment_Capital_KPI_Library.json";
import Innovation_Digital_KPI_Library from "./configuration/Innovation_Digital_KPI_Library.json";
import Sustainability_ESG_KPI_Library from "./configuration/Sustainability_ESG_KPI_Library.json";
import Library_Configuration from "./configuration/Library_Configuration.json";

import { KpiConfigurationError } from "./errors";
import {
  KPI_CATEGORIES,
  type KpiCategory,
  type KpiCategoryConfig,
  type KpiDefinition,
  type KpiLibraryConfiguration,
} from "./types";

export const KPI_LIBRARY_VERSION = "1.0.0";

const KPI_ID_PATTERN = /^[A-Z]+_\d{3}$/;

// ---------------------------------------------------------------------------
// Raw row shapes (mirror the spaced column names from the source spreadsheets)
// ---------------------------------------------------------------------------

export interface RawKpiRow {
  readonly "KPI ID": string;
  readonly "KPI Name": string;
  readonly Category: string;
  readonly Purpose: string;
  readonly "Business Questions": string;
  readonly Definition: string;
  readonly Formula: string;
  readonly "Calculation Logic": string;
  readonly "Required Data": string;
  readonly "SAP Data Source": string;
  readonly "SAP Tables": string;
  readonly "Update Frequency": string;
  readonly Unit: string;
  readonly "Industry Benchmark": string;
  readonly "Threshold - Excellent": string;
  readonly "Threshold - Good": string;
  readonly "Threshold - Average": string;
  readonly "Threshold - Critical": string;
  readonly "Business Meaning": string;
  readonly "Why CEO Cares": string;
  readonly "Common Root Causes": string;
  readonly "Business Impact": string;
  readonly "Related KPIs": string;
  readonly "Recommended Actions": string;
  readonly Visualization: string;
  readonly "Executive Summary": string;
  readonly "AI Prompt": string;
  readonly "Example Output": string;
}

export interface RawKpiCategoryConfigRow {
  readonly "Category Name": string;
  readonly "Folder Path": string;
  readonly "KPI ID Prefix": string;
  readonly "Number of KPIs": number;
  readonly "Primary Update Frequency": string;
  readonly "Color Theme": string;
}

// ---------------------------------------------------------------------------
// Parsing helpers
// ---------------------------------------------------------------------------

/** Splits a comma-joined cell into trimmed, non-empty entries. */
function splitList(value: string, separator: string | RegExp): string[] {
  return value
    .split(separator)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

/** Splits "Business Questions" cells: sentences separated by a space after each "?". */
function splitQuestions(value: string): string[] {
  return splitList(value, /(?<=\?)\s+/);
}

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return (allowed as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Validation + normalization
// ---------------------------------------------------------------------------

function normalizeKpi(raw: RawKpiRow, version: string, issues: string[]): KpiDefinition | null {
  const id = raw["KPI ID"];
  const context = `KPI row "${id || "<missing id>"}"`;

  if (!KPI_ID_PATTERN.test(id)) {
    issues.push(`${context}: KPI ID "${id}" does not match pattern <PREFIX>_<###>`);
    return null;
  }
  if (!raw["KPI Name"]?.trim()) {
    issues.push(`${context}: KPI Name is required`);
  }
  if (!isOneOf(raw.Category, KPI_CATEGORIES)) {
    issues.push(`${context}: unknown Category "${raw.Category}"`);
    return null;
  }
  if (!raw.Formula?.trim()) {
    issues.push(`${context}: Formula is required`);
  }
  for (const key of ["Threshold - Excellent", "Threshold - Good", "Threshold - Average", "Threshold - Critical"] as const) {
    if (!raw[key]?.trim()) {
      issues.push(`${context}: ${key} is required`);
    }
  }

  return {
    kpiId: id,
    kpiName: raw["KPI Name"],
    category: raw.Category as KpiCategory,
    purpose: raw.Purpose,
    businessQuestions: splitQuestions(raw["Business Questions"]),
    definition: raw.Definition,
    formula: raw.Formula,
    calculationLogic: raw["Calculation Logic"],
    requiredData: splitList(raw["Required Data"], ","),
    sapDataSource: splitList(raw["SAP Data Source"], ","),
    sapTables: splitList(raw["SAP Tables"], ","),
    updateFrequency: raw["Update Frequency"],
    unit: raw.Unit,
    industryBenchmark: raw["Industry Benchmark"],
    thresholds: {
      excellent: raw["Threshold - Excellent"],
      good: raw["Threshold - Good"],
      average: raw["Threshold - Average"],
      critical: raw["Threshold - Critical"],
    },
    businessMeaning: raw["Business Meaning"],
    whyCeoCares: raw["Why CEO Cares"],
    commonRootCauses: splitList(raw["Common Root Causes"], ","),
    businessImpact: splitList(raw["Business Impact"], ","),
    relatedKpis: splitList(raw["Related KPIs"], ","),
    recommendedActions: splitList(raw["Recommended Actions"], ","),
    visualization: splitList(raw.Visualization, ","),
    executiveSummary: raw["Executive Summary"],
    aiPrompt: raw["AI Prompt"],
    exampleOutput: raw["Example Output"],
    version,
  };
}

function normalizeCategoryConfig(
  raw: RawKpiCategoryConfigRow,
  issues: string[],
): KpiCategoryConfig | null {
  const context = `Library_Configuration row "${raw["Category Name"]}"`;

  if (!isOneOf(raw["Category Name"], KPI_CATEGORIES)) {
    issues.push(`${context}: unknown Category Name "${raw["Category Name"]}"`);
    return null;
  }
  if (!raw["KPI ID Prefix"]?.trim()) {
    issues.push(`${context}: KPI ID Prefix is required`);
  }

  return {
    categoryName: raw["Category Name"] as KpiCategory,
    folderPath: raw["Folder Path"],
    kpiIdPrefix: raw["KPI ID Prefix"],
    kpiCount: raw["Number of KPIs"],
    primaryUpdateFrequency: raw["Primary Update Frequency"],
    colorTheme: raw["Color Theme"],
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
  kpis: readonly KpiDefinition[];
  categoryConfigs: readonly KpiCategoryConfig[];
}): string[] {
  const issues: string[] = [];

  const duplicateIds = findDuplicates(config.kpis.map((k) => k.kpiId));
  for (const dup of duplicateIds) {
    issues.push(`Duplicate KPI ID across category files: ${dup}`);
  }

  const countByCategory = new Map<string, number>();
  for (const kpi of config.kpis) {
    countByCategory.set(kpi.category, (countByCategory.get(kpi.category) ?? 0) + 1);
  }

  for (const categoryConfig of config.categoryConfigs) {
    const actualCount = countByCategory.get(categoryConfig.categoryName) ?? 0;
    if (actualCount !== categoryConfig.kpiCount) {
      issues.push(
        `Library_Configuration: "${categoryConfig.categoryName}" declares ${categoryConfig.kpiCount} KPIs but ${actualCount} were loaded`,
      );
    }
    for (const kpi of config.kpis) {
      if (kpi.category === categoryConfig.categoryName && !kpi.kpiId.startsWith(categoryConfig.kpiIdPrefix)) {
        issues.push(
          `KPI "${kpi.kpiId}" in category "${categoryConfig.categoryName}" does not match declared prefix "${categoryConfig.kpiIdPrefix}"`,
        );
      }
    }
  }

  const configuredCategories = new Set(config.categoryConfigs.map((c) => c.categoryName));
  for (const category of countByCategory.keys()) {
    if (!configuredCategories.has(category as KpiCategory)) {
      issues.push(`Category "${category}" has KPIs but no Library_Configuration entry`);
    }
  }

  return issues;
}

// ---------------------------------------------------------------------------
// Public entry points
// ---------------------------------------------------------------------------

export interface RawKpiLibraryInput {
  readonly kpiRows: readonly RawKpiRow[];
  readonly categoryConfigRows: readonly RawKpiCategoryConfigRow[];
}

/**
 * Validates and normalizes an already-parsed set of KPI rows plus category
 * configuration. This is the pure, mockable core of the loader — tests
 * exercise this function directly with hand-built raw rows instead of
 * mocking JSON module imports. {@link loadKpiLibraryConfiguration} is the
 * entry point application code should use.
 */
export function buildKpiLibraryConfiguration(
  raw: RawKpiLibraryInput,
  version: string = KPI_LIBRARY_VERSION,
): KpiLibraryConfiguration {
  const issues: string[] = [];

  const kpis = raw.kpiRows
    .map((row) => normalizeKpi(row, version, issues))
    .filter((k): k is KpiDefinition => k !== null);

  const categoryConfigs = raw.categoryConfigRows
    .map((row) => normalizeCategoryConfig(row, issues))
    .filter((c): c is KpiCategoryConfig => c !== null);

  if (issues.length > 0) {
    throw new KpiConfigurationError("KPI Library configuration failed validation", issues);
  }

  const crossReferenceIssues = validateCrossReferences({ kpis, categoryConfigs });
  if (crossReferenceIssues.length > 0) {
    throw new KpiConfigurationError("KPI Library configuration has broken cross-references", crossReferenceIssues);
  }

  return {
    version,
    kpis,
    categoryConfigs,
  };
}

/**
 * Loads, validates, and normalizes the bundled KPI Library configuration
 * (configuration/*.json, one file per category plus Library_Configuration).
 * Throws {@link KpiConfigurationError} with every issue found if the
 * configuration is invalid. Safe to call repeatedly, but callers should
 * prefer KpiRepository, which caches the result.
 */
export function loadKpiLibraryConfiguration(): KpiLibraryConfiguration {
  const kpiRows: readonly RawKpiRow[] = [
    ...(Financial_Health_KPI_Library as readonly RawKpiRow[]),
    ...(Growth_KPI_Library as readonly RawKpiRow[]),
    ...(Profitability_KPI_Library as readonly RawKpiRow[]),
    ...(Market_Performance_KPI_Library as readonly RawKpiRow[]),
    ...(Customer_Success_KPI_Library as readonly RawKpiRow[]),
    ...(Operational_Excellence_KPI_Library as readonly RawKpiRow[]),
    ...(Strategic_Execution_KPI_Library as readonly RawKpiRow[]),
    ...(Investment_Capital_KPI_Library as readonly RawKpiRow[]),
    ...(Innovation_Digital_KPI_Library as readonly RawKpiRow[]),
    ...(Sustainability_ESG_KPI_Library as readonly RawKpiRow[]),
  ];

  return buildKpiLibraryConfiguration({
    kpiRows,
    categoryConfigRows: Library_Configuration as readonly RawKpiCategoryConfigRow[],
  });
}
