/**
 * Configuration loader for the Industry Playbook Library.
 *
 * Pipeline (mirrors the Business Framework Library — see
 * docs/libraries/industry-library.md):
 *   Approved data package (generated + validated outside this repo)
 *     -> configuration/*.json (already camelCase; not a spaced-column Excel export)
 *     -> this loader (schema validation + live Framework Library cross-check)
 *     -> IndustryPlaybookRepository (in-memory cache)
 *
 * This module never re-parses the original Excel workbook. The JSON under
 * ./configuration *is* the compiled runtime artifact.
 *
 * Framework-reference cross-check: `primaryFrameworkId` / `supportingFrameworkIds`
 * on each source row are NOT trusted at face value. This loader recomputes
 * `frameworkReferenceStatus` / `unresolvedFrameworkReferences` on every load by
 * querying the LIVE Business Framework Library (`getFrameworkRepository()`),
 * not a hardcoded list and not the static fields baked into the source JSON.
 * An unresolved reference is a WARNING, not a fatal error — the library must
 * still load successfully (see errors.ts), because a downstream selector can
 * still return the playbook and simply flag the gap.
 */

import Industry_Playbook_Master from "./configuration/Industry_Playbook_Master.json";
import Industry_Playbook_Trigger_Map from "./configuration/Industry_Playbook_Trigger_Map.json";
import Industry_Playbook_KPI_Map from "./configuration/Industry_Playbook_KPI_Map.json";
import Industry_Driver_Map from "./configuration/Industry_Driver_Map.json";
import Industry_Coverage from "./configuration/Industry_Coverage.json";

import { getFrameworkRepository } from "../framework-library/FrameworkRepository";
import { BUSINESS_CATEGORIES, FRAMEWORK_PRIORITIES, type BusinessCategory } from "../framework-library/types";
import { IndustryLibraryConfigurationError } from "./errors";
import {
  FRAMEWORK_REFERENCE_STATUSES,
  INDUSTRY_KPI_REQUIREMENTS,
  INDUSTRY_KPI_ROLES,
  type FrameworkReferenceStatus,
  type IndustryCategoryCoverageEntry,
  type IndustryCoverageEntry,
  type IndustryDriverEntry,
  type IndustryLibraryConfiguration,
  type IndustryKpiRequirement,
  type IndustryKpiRole,
  type IndustryPlaybook,
  type IndustryPlaybookPriority,
  type PlaybookKpiMapEntry,
  type PlaybookTriggerMapEntry,
  type UnresolvedFrameworkReference,
} from "./types";

export const INDUSTRY_LIBRARY_VERSION = "1.0.0";

const PLAYBOOK_ID_PATTERN = /^IPL-[A-Z]+-[A-Z]+-\d{3}$/;

function isOneOf<T extends string>(value: string, allowed: readonly T[]): value is T {
  return (allowed as readonly string[]).includes(value);
}

// ---------------------------------------------------------------------------
// Raw row shapes (mirror configuration/*.json exactly — already camelCase)
// ---------------------------------------------------------------------------

export interface RawUnresolvedFrameworkReference {
  readonly field: "Primary Framework ID" | "Supporting Framework IDs";
  readonly referencedId: string;
}

export interface RawIndustryPlaybookRow {
  readonly playbookId: string;
  readonly playbookName: string;
  readonly industry: string;
  readonly subIndustry: string;
  readonly businessCategory: string;
  readonly purpose: string;
  readonly triggerIntent: string;
  readonly triggerQuestions: readonly string[];
  readonly primaryFrameworkId: string;
  readonly supportingFrameworkIds: readonly string[];
  readonly primaryKPIs: readonly string[];
  readonly industrySpecificKPIs: readonly string[];
  readonly requiredDimensions: readonly string[];
  readonly industryDrivers: readonly string[];
  readonly analysisSteps: readonly string[];
  readonly diagnosticRules: readonly string[];
  readonly dataRequirements: readonly string[];
  readonly expectedOutput: readonly string[];
  readonly relatedDecisionPlaybooks: readonly string[];
  readonly relatedRiskAreas: readonly string[];
  readonly priority: string;
  readonly active: boolean;
  readonly version: string;
  /** Static value from the source data — NOT trusted; recomputed live. See module doc. */
  readonly frameworkReferenceStatus: string;
  /** Static value from the source data — NOT trusted; recomputed live. See module doc. */
  readonly unresolvedFrameworkReferences: readonly RawUnresolvedFrameworkReference[];
}

export interface RawPlaybookTriggerMapRow {
  readonly triggerIntent: string;
  readonly questionPattern: string;
  readonly industry: string;
  readonly businessCategory: string;
  readonly primaryPlaybookId: string;
  readonly priority: string;
}

export interface RawPlaybookKpiMapRow {
  readonly playbookId: string;
  readonly kpiName: string;
  readonly kpiRole: string;
  readonly requirement: string;
  readonly sourceLibrary: string;
}

export interface RawIndustryDriverRow {
  readonly playbookId: string;
  readonly industry: string;
  readonly businessCategory: string;
  readonly driver: string;
  readonly driverType: string;
}

export interface RawIndustryCategoryCoverageRow {
  readonly category: string;
  readonly playbookCount: number;
}

export interface RawIndustryCoverageRow {
  readonly industry: string;
  readonly totalPlaybooks: number;
  readonly activePlaybooks: number;
  readonly businessCategories: readonly RawIndustryCategoryCoverageRow[];
  readonly playbookIds: readonly string[];
}

// ---------------------------------------------------------------------------
// Live Business Framework Library cross-check
// ---------------------------------------------------------------------------

/** Returns true if the given Framework ID exists in the live Business Framework Library. */
export type FrameworkIdResolver = (frameworkId: string) => boolean;

function defaultFrameworkIdResolver(): FrameworkIdResolver {
  const repository = getFrameworkRepository();
  return (frameworkId: string) => repository.findFrameworkById(frameworkId) !== undefined;
}

/**
 * Recomputes frameworkReferenceStatus / unresolvedFrameworkReferences for one
 * playbook against the live Framework Library, ignoring the static values in
 * the source row. Returns the resolved fields plus any warning strings (one
 * per unresolved reference) to fold into the configuration's loadWarnings.
 */
function resolveFrameworkReferences(
  playbookId: string,
  primaryFrameworkId: string,
  supportingFrameworkIds: readonly string[],
  resolveFrameworkId: FrameworkIdResolver,
): {
  frameworkReferenceStatus: FrameworkReferenceStatus;
  unresolvedFrameworkReferences: readonly UnresolvedFrameworkReference[];
  warnings: readonly string[];
} {
  const unresolved: UnresolvedFrameworkReference[] = [];
  const warnings: string[] = [];

  if (!resolveFrameworkId(primaryFrameworkId)) {
    unresolved.push({ field: "Primary Framework ID", referencedId: primaryFrameworkId });
    warnings.push(
      `${playbookId}: Primary Framework ID "${primaryFrameworkId}" was not found in the Business Framework Library`,
    );
  }
  for (const supportingId of supportingFrameworkIds) {
    if (!resolveFrameworkId(supportingId)) {
      unresolved.push({ field: "Supporting Framework IDs", referencedId: supportingId });
      warnings.push(
        `${playbookId}: Supporting Framework ID "${supportingId}" was not found in the Business Framework Library`,
      );
    }
  }

  return {
    frameworkReferenceStatus: unresolved.length > 0 ? "unresolved_reference" : "valid",
    unresolvedFrameworkReferences: unresolved,
    warnings,
  };
}

// ---------------------------------------------------------------------------
// Validation + normalization
// ---------------------------------------------------------------------------

function normalizePlaybook(
  raw: RawIndustryPlaybookRow,
  version: string,
  resolveFrameworkId: FrameworkIdResolver,
  issues: string[],
  warnings: string[],
): IndustryPlaybook | null {
  const context = `Industry_Playbook_Master row "${raw.playbookId || "<missing id>"}"`;

  if (!PLAYBOOK_ID_PATTERN.test(raw.playbookId)) {
    issues.push(`${context}: Playbook ID "${raw.playbookId}" does not match pattern IPL-<INDUSTRY>-<CATEGORY>-<###>`);
    return null;
  }
  if (!raw.playbookName?.trim()) {
    issues.push(`${context}: playbookName is required`);
  }
  if (!isOneOf(raw.businessCategory, BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown businessCategory "${raw.businessCategory}"`);
    return null;
  }
  if (!isOneOf(raw.priority, FRAMEWORK_PRIORITIES)) {
    issues.push(`${context}: unknown priority "${raw.priority}"`);
  }
  if (!raw.primaryFrameworkId?.trim()) {
    issues.push(`${context}: primaryFrameworkId is required`);
  }

  const resolved = resolveFrameworkReferences(
    raw.playbookId,
    raw.primaryFrameworkId,
    raw.supportingFrameworkIds,
    resolveFrameworkId,
  );
  warnings.push(...resolved.warnings);

  return {
    playbookId: raw.playbookId,
    playbookName: raw.playbookName,
    industry: raw.industry,
    subIndustry: raw.subIndustry,
    businessCategory: raw.businessCategory as BusinessCategory,
    purpose: raw.purpose,
    triggerIntent: raw.triggerIntent,
    triggerQuestions: raw.triggerQuestions,
    primaryFrameworkId: raw.primaryFrameworkId,
    supportingFrameworkIds: raw.supportingFrameworkIds,
    primaryKPIs: raw.primaryKPIs,
    industrySpecificKPIs: raw.industrySpecificKPIs,
    requiredDimensions: raw.requiredDimensions,
    industryDrivers: raw.industryDrivers,
    analysisSteps: raw.analysisSteps,
    diagnosticRules: raw.diagnosticRules,
    dataRequirements: raw.dataRequirements,
    expectedOutput: raw.expectedOutput,
    relatedDecisionPlaybooks: raw.relatedDecisionPlaybooks,
    relatedRiskAreas: raw.relatedRiskAreas,
    priority: (isOneOf(raw.priority, FRAMEWORK_PRIORITIES) ? raw.priority : "Medium") as IndustryPlaybookPriority,
    active: raw.active,
    version,
    frameworkReferenceStatus: resolved.frameworkReferenceStatus,
    unresolvedFrameworkReferences: resolved.unresolvedFrameworkReferences,
  };
}

function normalizeTriggerMapEntry(
  raw: RawPlaybookTriggerMapRow,
  issues: string[],
): PlaybookTriggerMapEntry | null {
  const context = `Industry_Playbook_Trigger_Map row "${raw.questionPattern || "<missing pattern>"}"`;

  if (!isOneOf(raw.businessCategory, BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown businessCategory "${raw.businessCategory}"`);
    return null;
  }
  if (!isOneOf(raw.priority, FRAMEWORK_PRIORITIES)) {
    issues.push(`${context}: unknown priority "${raw.priority}"`);
  }
  if (!raw.primaryPlaybookId?.trim()) {
    issues.push(`${context}: primaryPlaybookId is required`);
    return null;
  }

  return {
    triggerIntent: raw.triggerIntent,
    questionPattern: raw.questionPattern,
    industry: raw.industry,
    businessCategory: raw.businessCategory as BusinessCategory,
    primaryPlaybookId: raw.primaryPlaybookId,
    priority: (isOneOf(raw.priority, FRAMEWORK_PRIORITIES) ? raw.priority : "Medium") as IndustryPlaybookPriority,
  };
}

function normalizeKpiMapEntry(raw: RawPlaybookKpiMapRow, issues: string[]): PlaybookKpiMapEntry | null {
  const context = `Industry_Playbook_KPI_Map row "${raw.playbookId}" / "${raw.kpiName}"`;

  if (!isOneOf(raw.kpiRole, INDUSTRY_KPI_ROLES)) {
    issues.push(`${context}: unknown kpiRole "${raw.kpiRole}"`);
    return null;
  }
  if (!isOneOf(raw.requirement, INDUSTRY_KPI_REQUIREMENTS)) {
    issues.push(`${context}: unknown requirement "${raw.requirement}"`);
    return null;
  }
  if (!raw.playbookId?.trim() || !raw.kpiName?.trim()) {
    issues.push(`${context}: playbookId and kpiName are required`);
    return null;
  }

  return {
    playbookId: raw.playbookId,
    kpiName: raw.kpiName,
    kpiRole: raw.kpiRole as IndustryKpiRole,
    requirement: raw.requirement as IndustryKpiRequirement,
    sourceLibrary: raw.sourceLibrary,
  };
}

function normalizeDriverEntry(raw: RawIndustryDriverRow, issues: string[]): IndustryDriverEntry | null {
  const context = `Industry_Driver_Map row "${raw.playbookId}" / "${raw.driver}"`;

  if (!isOneOf(raw.businessCategory, BUSINESS_CATEGORIES)) {
    issues.push(`${context}: unknown businessCategory "${raw.businessCategory}"`);
    return null;
  }
  if (!raw.playbookId?.trim() || !raw.driver?.trim()) {
    issues.push(`${context}: playbookId and driver are required`);
    return null;
  }

  return {
    playbookId: raw.playbookId,
    industry: raw.industry,
    businessCategory: raw.businessCategory as BusinessCategory,
    driver: raw.driver,
    driverType: raw.driverType,
  };
}

function normalizeCoverageEntry(raw: RawIndustryCoverageRow, issues: string[]): IndustryCoverageEntry | null {
  const context = `Industry_Coverage row "${raw.industry}"`;

  if (raw.playbookIds.length !== raw.totalPlaybooks) {
    issues.push(
      `${context}: totalPlaybooks (${raw.totalPlaybooks}) does not match playbookIds count (${raw.playbookIds.length})`,
    );
  }

  const businessCategories: IndustryCategoryCoverageEntry[] = [];
  for (const cat of raw.businessCategories) {
    if (!isOneOf(cat.category, BUSINESS_CATEGORIES)) {
      issues.push(`${context}: unknown businessCategories.category "${cat.category}"`);
      continue;
    }
    businessCategories.push({ category: cat.category as BusinessCategory, playbookCount: cat.playbookCount });
  }

  return {
    industry: raw.industry,
    totalPlaybooks: raw.totalPlaybooks,
    activePlaybooks: raw.activePlaybooks,
    businessCategories,
    playbookIds: raw.playbookIds,
  };
}

// ---------------------------------------------------------------------------
// Cross-reference validation (runs after every sheet is individually valid)
// ---------------------------------------------------------------------------

function validateCrossReferences(config: {
  playbooks: readonly IndustryPlaybook[];
  triggerMap: readonly PlaybookTriggerMapEntry[];
  kpiMap: readonly PlaybookKpiMapEntry[];
  driverMap: readonly IndustryDriverEntry[];
  coverage: readonly IndustryCoverageEntry[];
}): string[] {
  const issues: string[] = [];
  const playbookIds = new Set(config.playbooks.map((p) => p.playbookId));

  const duplicateIds = findDuplicates(config.playbooks.map((p) => p.playbookId));
  for (const dup of duplicateIds) {
    issues.push(`Duplicate Playbook ID in Industry_Playbook_Master: ${dup}`);
  }

  for (const row of config.triggerMap) {
    if (!playbookIds.has(row.primaryPlaybookId)) {
      issues.push(
        `Industry_Playbook_Trigger_Map: primaryPlaybookId "${row.primaryPlaybookId}" (intent ${row.triggerIntent}) does not exist in Industry_Playbook_Master`,
      );
    }
  }

  for (const row of config.kpiMap) {
    if (!playbookIds.has(row.playbookId)) {
      issues.push(`Industry_Playbook_KPI_Map: playbookId "${row.playbookId}" does not exist in Industry_Playbook_Master`);
    }
  }

  for (const row of config.driverMap) {
    if (!playbookIds.has(row.playbookId)) {
      issues.push(`Industry_Driver_Map: playbookId "${row.playbookId}" does not exist in Industry_Playbook_Master`);
    }
  }

  for (const row of config.coverage) {
    for (const id of row.playbookIds) {
      if (!playbookIds.has(id)) {
        issues.push(`Industry_Coverage: playbookId "${id}" (industry ${row.industry}) does not exist in Industry_Playbook_Master`);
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

export interface RawIndustryLibraryInput {
  readonly playbookMaster: readonly RawIndustryPlaybookRow[];
  readonly triggerMap: readonly RawPlaybookTriggerMapRow[];
  readonly kpiMap: readonly RawPlaybookKpiMapRow[];
  readonly driverMap: readonly RawIndustryDriverRow[];
  readonly coverage: readonly RawIndustryCoverageRow[];
}

/**
 * Validates and normalizes an already-parsed set of the five configuration
 * files, including the live Business Framework Library cross-check. This is
 * the pure, mockable core of the loader — tests exercise this function
 * directly with hand-built raw rows and an injected `resolveFrameworkId`
 * (rather than depending on the real Framework Library's data) instead of
 * mocking JSON module imports. {@link loadIndustryLibraryConfiguration} is
 * the entry point application code should use.
 *
 * Only schema/cross-reference problems (unknown enum values, dangling
 * Playbook ID references, duplicate IDs) are fatal (throw
 * IndustryLibraryConfigurationError). Unresolved Framework ID references are
 * collected into `loadWarnings` and never prevent a successful load.
 */
export function buildIndustryLibraryConfiguration(
  raw: RawIndustryLibraryInput,
  resolveFrameworkId: FrameworkIdResolver = defaultFrameworkIdResolver(),
  version: string = INDUSTRY_LIBRARY_VERSION,
): IndustryLibraryConfiguration {
  const issues: string[] = [];
  const warnings: string[] = [];

  const playbooks = raw.playbookMaster
    .map((row) => normalizePlaybook(row, version, resolveFrameworkId, issues, warnings))
    .filter((p): p is IndustryPlaybook => p !== null);

  const triggerMap = raw.triggerMap
    .map((row) => normalizeTriggerMapEntry(row, issues))
    .filter((e): e is PlaybookTriggerMapEntry => e !== null);

  const kpiMap = raw.kpiMap
    .map((row) => normalizeKpiMapEntry(row, issues))
    .filter((e): e is PlaybookKpiMapEntry => e !== null);

  const driverMap = raw.driverMap
    .map((row) => normalizeDriverEntry(row, issues))
    .filter((e): e is IndustryDriverEntry => e !== null);

  const coverage = raw.coverage
    .map((row) => normalizeCoverageEntry(row, issues))
    .filter((e): e is IndustryCoverageEntry => e !== null);

  if (issues.length > 0) {
    throw new IndustryLibraryConfigurationError(
      "Industry Playbook Library configuration failed validation",
      issues,
    );
  }

  const crossReferenceIssues = validateCrossReferences({ playbooks, triggerMap, kpiMap, driverMap, coverage });

  if (crossReferenceIssues.length > 0) {
    throw new IndustryLibraryConfigurationError(
      "Industry Playbook Library configuration has broken cross-references",
      crossReferenceIssues,
    );
  }

  return {
    version,
    playbooks,
    triggerMap,
    kpiMap,
    driverMap,
    coverage,
    loadWarnings: warnings,
  };
}

/**
 * Loads, validates, and normalizes the bundled Industry Playbook Library
 * configuration (configuration/*.json), cross-checking every framework
 * reference against the live Business Framework Library. Throws
 * {@link IndustryLibraryConfigurationError} if schema/cross-reference
 * validation fails. Safe to call repeatedly, but callers should prefer
 * IndustryPlaybookRepository, which caches the result.
 */
export function loadIndustryLibraryConfiguration(): IndustryLibraryConfiguration {
  return buildIndustryLibraryConfiguration({
    playbookMaster: Industry_Playbook_Master as readonly RawIndustryPlaybookRow[],
    triggerMap: Industry_Playbook_Trigger_Map as readonly RawPlaybookTriggerMapRow[],
    kpiMap: Industry_Playbook_KPI_Map as readonly RawPlaybookKpiMapRow[],
    driverMap: Industry_Driver_Map as readonly RawIndustryDriverRow[],
    coverage: Industry_Coverage as readonly RawIndustryCoverageRow[],
  });
}

export { FRAMEWORK_REFERENCE_STATUSES };
