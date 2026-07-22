/**
 * Domain model for the CEO Agent Industry Playbook Library.
 *
 * These types are the normalized runtime representation of the
 * business-authored configuration under ./configuration/*.json. Unlike the
 * Business Framework Library, these JSON files already use camelCase field
 * names (they were compiled directly from the approved data package, not a
 * spaced-column Excel export), so RawIndustryPlaybookRow etc. in configLoader.ts
 * mirror this shape 1:1.
 */

import type { BusinessCategory, FrameworkPriority } from "../framework-library/types";

export type { BusinessCategory } from "../framework-library/types";

export type IndustryPlaybookPriority = FrameworkPriority;

export const FRAMEWORK_REFERENCE_STATUSES = ["valid", "unresolved_reference"] as const;
export type FrameworkReferenceStatus = (typeof FRAMEWORK_REFERENCE_STATUSES)[number];

export const INDUSTRY_KPI_ROLES = ["Primary", "Industry-Specific"] as const;
export type IndustryKpiRole = (typeof INDUSTRY_KPI_ROLES)[number];

export const INDUSTRY_KPI_REQUIREMENTS = ["Required", "Optional/Diagnostic"] as const;
export type IndustryKpiRequirement = (typeof INDUSTRY_KPI_REQUIREMENTS)[number];

/**
 * One field on an IndustryPlaybook whose framework reference could not be
 * resolved against the live Business Framework Library at load time.
 */
export interface UnresolvedFrameworkReference {
  readonly field: "Primary Framework ID" | "Supporting Framework IDs";
  readonly referencedId: string;
}

/**
 * One industry-specific analytical playbook. `primaryFrameworkId` and
 * `supportingFrameworkIds` reference Business Framework Library IDs
 * (BFL-*) but are NOT trusted at face value — configLoader.ts recomputes
 * `frameworkReferenceStatus` / `unresolvedFrameworkReferences` live against
 * `getFrameworkRepository()` on every load, so these two fields always
 * reflect the current state of the Framework Library, not a stale snapshot
 * baked into the source JSON.
 */
export interface IndustryPlaybook {
  readonly playbookId: string;
  readonly playbookName: string;
  readonly industry: string;
  readonly subIndustry: string;
  readonly businessCategory: BusinessCategory;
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
  readonly priority: IndustryPlaybookPriority;
  readonly active: boolean;
  readonly version: string;
  readonly frameworkReferenceStatus: FrameworkReferenceStatus;
  readonly unresolvedFrameworkReferences: readonly UnresolvedFrameworkReference[];
}

export interface PlaybookTriggerMapEntry {
  readonly triggerIntent: string;
  readonly questionPattern: string;
  readonly industry: string;
  readonly businessCategory: BusinessCategory;
  readonly primaryPlaybookId: string;
  readonly priority: IndustryPlaybookPriority;
}

export interface PlaybookKpiMapEntry {
  readonly playbookId: string;
  readonly kpiName: string;
  readonly kpiRole: IndustryKpiRole;
  readonly requirement: IndustryKpiRequirement;
  /** Loose string, not an enum: observed values include "KPI Library", "Industry Playbook", and "Industry Playbook Library" in the source data. */
  readonly sourceLibrary: string;
}

export interface IndustryDriverEntry {
  readonly playbookId: string;
  readonly industry: string;
  readonly businessCategory: BusinessCategory;
  readonly driver: string;
  readonly driverType: string;
}

export interface IndustryCategoryCoverageEntry {
  readonly category: BusinessCategory;
  readonly playbookCount: number;
}

export interface IndustryCoverageEntry {
  readonly industry: string;
  readonly totalPlaybooks: number;
  readonly activePlaybooks: number;
  readonly businessCategories: readonly IndustryCategoryCoverageEntry[];
  readonly playbookIds: readonly string[];
}

/** Fully loaded, validated, normalized configuration for one library version. */
export interface IndustryLibraryConfiguration {
  readonly version: string;
  readonly playbooks: readonly IndustryPlaybook[];
  readonly triggerMap: readonly PlaybookTriggerMapEntry[];
  readonly kpiMap: readonly PlaybookKpiMapEntry[];
  readonly driverMap: readonly IndustryDriverEntry[];
  readonly coverage: readonly IndustryCoverageEntry[];
  /**
   * Non-fatal issues found while loading — currently only unresolved
   * Business Framework Library references (see UnresolvedFrameworkReference).
   * The library loads successfully despite these; callers that care should
   * inspect this list (or per-playbook frameworkReferenceStatus) rather than
   * treating a successful load as "everything resolved".
   */
  readonly loadWarnings: readonly string[];
}

/** Input to the Industry Playbook Selector. */
export interface PlaybookSelectionInput {
  readonly industry: string;
  readonly userQuestion?: string;
  readonly detectedIntent?: string;
  readonly businessCategory?: BusinessCategory;
}

/** Output of the Industry Playbook Selector. */
export interface PlaybookSelectionResult {
  readonly playbook: IndustryPlaybook;
  readonly matchedIntent?: string;
  readonly selectionReason: readonly string[];
  readonly confidence: number; // 0..1
}
