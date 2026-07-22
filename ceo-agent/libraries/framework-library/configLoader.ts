/**
 * Configuration loader for the Business Framework Library.
 *
 * Pipeline (see docs/libraries/framework-library.md):
 *   Excel (business authoring source, not checked into this repo)
 *     -> configuration/*.json (normalized export, spaced column names preserved for traceability)
 *     -> this loader (validation + normalization into the typed domain model)
 *     -> FrameworkRepository (in-memory cache)
 *
 * This module never reads .xlsx files at request time. The JSON under
 * ./configuration is the compiled runtime artifact; regenerating it from a
 * refreshed Excel workbook is a separate, explicit import step (see docs).
 */

import Framework_Master from "./configuration/Framework_Master.json";
import Framework_Trigger_Map from "./configuration/Framework_Trigger_Map.json";
import Framework_KPI_Map from "./configuration/Framework_KPI_Map.json";
import Framework_Relationships from "./configuration/Framework_Relationships.json";
import Category_Coverage from "./configuration/Category_Coverage.json";

import { FrameworkConfigurationError } from "./errors";
import {
  BUSINESS_CATEGORIES,
  COVERAGE_STATUSES,
  FRAMEWORK_PRIORITIES,
  KPI_REQUIREMENTS,
  KPI_ROLES,
  RELATIONSHIP_TYPES,
  type BusinessCategory,
  type BusinessFramework,
  type CategoryCoverageEntry,
  type CoverageStatus,
  type FrameworkKpiMapEntry,
  type FrameworkLibraryConfiguration,
  type FrameworkPriority,
  type FrameworkRelationship,
  type FrameworkTriggerMapEntry,
  type KpiRequirement,
  type KpiRole,
  type RelationshipType,
} from "./types";

export const FRAMEWORK_LIBRARY_VERSION = "1.0.0";

const FRAMEWORK_ID_PATTERN = /^BFL-[A-Z]+-\d{3}$/;

// ---------------------------------------------------------------------------
// Raw row shapes (mirror the spaced column names from the source spreadsheet)
// ---------------------------------------------------------------------------

export interface RawFrameworkMasterRow {
  readonly "Framework ID": string;
  readonly "Framework Name": string;
  readonly Category: string;
  readonly Purpose: string;
  readonly "Trigger Intent": string;
  readonly "Trigger Questions": string;
  readonly "Applicable Industries": string;
  readonly "Primary KPIs": string;
  readonly "Supporting KPIs": string;
  readonly "Required Dimensions": string;
  readonly "Analysis Method": string;
  readonly "Analysis Level 1": string;
  readonly "Analysis Level 2": string;
  readonly "Analysis Level 3": string;
  readonly "Decision Rules": string;
  readonly Output: string;
  readonly "Related Framework": string;
  readonly Priority: string;
  readonly Active: string;
}

export interface RawTriggerMapRow {
  readonly "Trigger Intent": string;
  readonly "Question Pattern": string;
  readonly "Business Category": string;
  readonly "Primary Framework ID": string;
  readonly "Supporting Framework ID": string;
  readonly Priority: string;
}

export interface RawKpiMapRow {
  readonly "Framework ID": string;
  readonly "KPI Name": string;
  readonly "KPI Role": string;
  readonly "Required / Optional": string;
}

export interface RawRelationshipRow {
  readonly "Primary Framework ID": string;
  readonly "Related Framework ID": string;
  readonly "Relationship Type": string;
  readonly "Usage Condition": string;
}

export interface RawCategoryCoverageRow {
  readonly "Business Category": string;
  readonly "Number of Frameworks": number;
  readonly "Framework IDs": string;
  readonly "Coverage Status": string;
  readonly "Missing Capability": string;
}

// ---------------------------------------------------------------------------
// Parsing helpers
// ---------------------------------------------------------------------------

/** Splits a delimiter-joined cell into trimmed, non-empty entries. */
function splitList(value: string, separator: string | RegExp): string[] {
  return value
    .split(separator)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return (allowed as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Validation + normalization
// ---------------------------------------------------------------------------

function normalizeFramework(
  raw: RawFrameworkMasterRow,
  version: string,
  issues: string[],
): BusinessFramework | null {
  const id = raw["Framework ID"];
  const context = `Framework_Master row "${id || "<missing id>"}"`;

  if (!FRAMEWORK_ID_PATTERN.test(id)) {
    issues.push(`${context}: Framework ID "${id}" does not match pattern BFL-<CATEGORY>-<###>`);
    return null;
  }
  if (!raw["Framework Name"]?.trim()) {
    issues.push(`${context}: Framework Name is required`);
  }
  if (!isOneOf(raw.Category, BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown Category "${raw.Category}"`);
    return null;
  }
  if (!raw["Trigger Intent"]?.trim()) {
    issues.push(`${context}: Trigger Intent is required`);
  }
  if (!isOneOf(raw.Priority, FRAMEWORK_PRIORITIES)) {
    issues.push(`${context}: unknown Priority "${raw.Priority}"`);
  }
  if (raw.Active !== "Yes" && raw.Active !== "No") {
    issues.push(`${context}: Active must be "Yes" or "No", got "${raw.Active}"`);
  }

  return {
    frameworkId: id,
    frameworkName: raw["Framework Name"],
    category: raw.Category as BusinessCategory,
    purpose: raw.Purpose,
    triggerIntent: raw["Trigger Intent"],
    triggerQuestions: splitList(raw["Trigger Questions"], "\n"),
    applicableIndustries: raw["Applicable Industries"],
    primaryKpis: splitList(raw["Primary KPIs"], ","),
    supportingKpis: splitList(raw["Supporting KPIs"], ","),
    requiredDimensions: splitList(raw["Required Dimensions"], ","),
    analysisMethod: raw["Analysis Method"],
    analysisLevel1: raw["Analysis Level 1"],
    analysisLevel2: raw["Analysis Level 2"],
    analysisLevel3: raw["Analysis Level 3"],
    decisionRules: splitList(raw["Decision Rules"], "\n"),
    outputDefinition: splitList(raw.Output, ";"),
    relatedFrameworkNotes: splitList(raw["Related Framework"], ","),
    priority: (isOneOf(raw.Priority, FRAMEWORK_PRIORITIES) ? raw.Priority : "Medium") as FrameworkPriority,
    active: raw.Active === "Yes",
    version,
  };
}

function normalizeTriggerMapEntry(
  raw: RawTriggerMapRow,
  issues: string[],
): FrameworkTriggerMapEntry | null {
  const context = `Framework_Trigger_Map row "${raw["Question Pattern"] || "<missing pattern>"}"`;

  if (!isOneOf(raw["Business Category"], BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown Business Category "${raw["Business Category"]}"`);
    return null;
  }
  if (!isOneOf(raw.Priority, FRAMEWORK_PRIORITIES)) {
    issues.push(`${context}: unknown Priority "${raw.Priority}"`);
  }
  if (!raw["Primary Framework ID"]?.trim()) {
    issues.push(`${context}: Primary Framework ID is required`);
    return null;
  }

  return {
    triggerIntent: raw["Trigger Intent"],
    questionPattern: raw["Question Pattern"],
    businessCategory: raw["Business Category"] as BusinessCategory,
    primaryFrameworkId: raw["Primary Framework ID"],
    supportingFrameworkIds: splitList(raw["Supporting Framework ID"], ","),
    priority: (isOneOf(raw.Priority, FRAMEWORK_PRIORITIES) ? raw.Priority : "Medium") as FrameworkPriority,
  };
}

function normalizeKpiMapEntry(raw: RawKpiMapRow, issues: string[]): FrameworkKpiMapEntry | null {
  const context = `Framework_KPI_Map row "${raw["Framework ID"]}" / "${raw["KPI Name"]}"`;

  if (!isOneOf(raw["KPI Role"], KPI_ROLES)) {
    issues.push(`${context}: unknown KPI Role "${raw["KPI Role"]}"`);
    return null;
  }
  if (!isOneOf(raw["Required / Optional"], KPI_REQUIREMENTS)) {
    issues.push(`${context}: unknown Required/Optional "${raw["Required / Optional"]}"`);
    return null;
  }
  if (!raw["Framework ID"]?.trim() || !raw["KPI Name"]?.trim()) {
    issues.push(`${context}: Framework ID and KPI Name are required`);
    return null;
  }

  return {
    frameworkId: raw["Framework ID"],
    kpiName: raw["KPI Name"],
    kpiRole: raw["KPI Role"] as KpiRole,
    requirement: raw["Required / Optional"] as KpiRequirement,
  };
}

function normalizeRelationship(
  raw: RawRelationshipRow,
  issues: string[],
): FrameworkRelationship | null {
  const context = `Framework_Relationships row "${raw["Primary Framework ID"]}" -> "${raw["Related Framework ID"]}"`;

  if (!isOneOf(raw["Relationship Type"], RELATIONSHIP_TYPES)) {
    issues.push(`${context}: unknown Relationship Type "${raw["Relationship Type"]}"`);
    return null;
  }
  if (!raw["Primary Framework ID"]?.trim() || !raw["Related Framework ID"]?.trim()) {
    issues.push(`${context}: Primary and Related Framework ID are required`);
    return null;
  }

  return {
    primaryFrameworkId: raw["Primary Framework ID"],
    relatedFrameworkId: raw["Related Framework ID"],
    relationshipType: raw["Relationship Type"] as RelationshipType,
    usageCondition: raw["Usage Condition"],
  };
}

function normalizeCategoryCoverage(
  raw: RawCategoryCoverageRow,
  issues: string[],
): CategoryCoverageEntry | null {
  const context = `Category_Coverage row "${raw["Business Category"]}"`;

  if (!isOneOf(raw["Business Category"], BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown Business Category "${raw["Business Category"]}"`);
    return null;
  }
  if (!isOneOf(raw["Coverage Status"], COVERAGE_STATUSES)) {
    issues.push(`${context}: unknown Coverage Status "${raw["Coverage Status"]}"`);
    return null;
  }

  const frameworkIds = splitList(raw["Framework IDs"], ",");
  if (frameworkIds.length !== raw["Number of Frameworks"]) {
    issues.push(
      `${context}: Number of Frameworks (${raw["Number of Frameworks"]}) does not match Framework IDs count (${frameworkIds.length})`,
    );
  }

  return {
    businessCategory: raw["Business Category"] as BusinessCategory,
    frameworkCount: raw["Number of Frameworks"],
    frameworkIds,
    coverageStatus: raw["Coverage Status"] as CoverageStatus,
    missingCapability: raw["Missing Capability"],
  };
}

// ---------------------------------------------------------------------------
// Cross-reference validation (runs after every sheet is individually valid)
// ---------------------------------------------------------------------------

function validateCrossReferences(config: {
  frameworks: readonly BusinessFramework[];
  triggerMap: readonly FrameworkTriggerMapEntry[];
  kpiMap: readonly FrameworkKpiMapEntry[];
  relationships: readonly FrameworkRelationship[];
  categoryCoverage: readonly CategoryCoverageEntry[];
}): string[] {
  const issues: string[] = [];
  const frameworkIds = new Set(config.frameworks.map((f) => f.frameworkId));

  const duplicateIds = findDuplicates(config.frameworks.map((f) => f.frameworkId));
  for (const dup of duplicateIds) {
    issues.push(`Duplicate Framework ID in Framework_Master: ${dup}`);
  }

  for (const row of config.triggerMap) {
    if (!frameworkIds.has(row.primaryFrameworkId)) {
      issues.push(
        `Framework_Trigger_Map: Primary Framework ID "${row.primaryFrameworkId}" (intent ${row.triggerIntent}) does not exist in Framework_Master`,
      );
    }
    for (const supportingId of row.supportingFrameworkIds) {
      if (!frameworkIds.has(supportingId)) {
        issues.push(
          `Framework_Trigger_Map: Supporting Framework ID "${supportingId}" (intent ${row.triggerIntent}) does not exist in Framework_Master`,
        );
      }
    }
  }

  for (const row of config.relationships) {
    if (!frameworkIds.has(row.primaryFrameworkId)) {
      issues.push(`Framework_Relationships: Primary Framework ID "${row.primaryFrameworkId}" does not exist`);
    }
    if (!frameworkIds.has(row.relatedFrameworkId)) {
      issues.push(`Framework_Relationships: Related Framework ID "${row.relatedFrameworkId}" does not exist`);
    }
  }

  for (const row of config.kpiMap) {
    if (!frameworkIds.has(row.frameworkId)) {
      issues.push(`Framework_KPI_Map: Framework ID "${row.frameworkId}" does not exist`);
    }
  }

  for (const row of config.categoryCoverage) {
    for (const id of row.frameworkIds) {
      if (!frameworkIds.has(id)) {
        issues.push(`Category_Coverage: Framework ID "${id}" (category ${row.businessCategory}) does not exist`);
      }
    }
  }

  return issues;
}

function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return [...duplicates];
}

// ---------------------------------------------------------------------------
// Public entry points
// ---------------------------------------------------------------------------

export interface RawFrameworkLibraryInput {
  readonly frameworkMaster: readonly RawFrameworkMasterRow[];
  readonly triggerMap: readonly RawTriggerMapRow[];
  readonly kpiMap: readonly RawKpiMapRow[];
  readonly relationships: readonly RawRelationshipRow[];
  readonly categoryCoverage: readonly RawCategoryCoverageRow[];
}

/**
 * Validates and normalizes an already-parsed set of the five configuration
 * sheets. This is the pure, mockable core of the loader — tests exercise
 * this function directly with hand-built raw rows instead of mocking JSON
 * module imports. {@link loadFrameworkLibraryConfiguration} is the entry
 * point application code should use.
 */
export function buildFrameworkLibraryConfiguration(
  raw: RawFrameworkLibraryInput,
  version: string = FRAMEWORK_LIBRARY_VERSION,
): FrameworkLibraryConfiguration {
  const issues: string[] = [];

  const frameworks = raw.frameworkMaster
    .map((row) => normalizeFramework(row, version, issues))
    .filter((f): f is BusinessFramework => f !== null);

  const triggerMap = raw.triggerMap
    .map((row) => normalizeTriggerMapEntry(row, issues))
    .filter((e): e is FrameworkTriggerMapEntry => e !== null);

  const kpiMap = raw.kpiMap
    .map((row) => normalizeKpiMapEntry(row, issues))
    .filter((e): e is FrameworkKpiMapEntry => e !== null);

  const relationships = raw.relationships
    .map((row) => normalizeRelationship(row, issues))
    .filter((e): e is FrameworkRelationship => e !== null);

  const categoryCoverage = raw.categoryCoverage
    .map((row) => normalizeCategoryCoverage(row, issues))
    .filter((e): e is CategoryCoverageEntry => e !== null);

  if (issues.length > 0) {
    throw new FrameworkConfigurationError(
      "Business Framework Library configuration failed validation",
      issues,
    );
  }

  const crossReferenceIssues = validateCrossReferences({
    frameworks,
    triggerMap,
    kpiMap,
    relationships,
    categoryCoverage,
  });

  if (crossReferenceIssues.length > 0) {
    throw new FrameworkConfigurationError(
      "Business Framework Library configuration has broken cross-references",
      crossReferenceIssues,
    );
  }

  return {
    version,
    frameworks,
    triggerMap,
    kpiMap,
    relationships,
    categoryCoverage,
  };
}

/**
 * Loads, validates, and normalizes the bundled Business Framework Library
 * configuration (configuration/*.json). Throws
 * {@link FrameworkConfigurationError} with every issue found if the
 * configuration is invalid. Safe to call repeatedly, but callers should
 * prefer FrameworkRepository, which caches the result.
 */
export function loadFrameworkLibraryConfiguration(): FrameworkLibraryConfiguration {
  return buildFrameworkLibraryConfiguration({
    frameworkMaster: Framework_Master as readonly RawFrameworkMasterRow[],
    triggerMap: Framework_Trigger_Map as readonly RawTriggerMapRow[],
    kpiMap: Framework_KPI_Map as readonly RawKpiMapRow[],
    relationships: Framework_Relationships as readonly RawRelationshipRow[],
    categoryCoverage: Category_Coverage as readonly RawCategoryCoverageRow[],
  });
}
