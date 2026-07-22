/**
 * Domain model for the CEO Agent Business Framework Library.
 *
 * These types are the normalized, camelCase runtime representation of the
 * business-authored configuration (see configuration/*.json, which preserve
 * the original spaced column names for traceability back to the approved
 * source spreadsheet).
 */

export const BUSINESS_CATEGORIES = [
  "Financial Health",
  "Growth",
  "Profitability",
  "Market Performance",
  "Customer Success",
  "Operational Excellence",
  "Strategic Execution",
  "Investment & Capital",
  "Innovation & Digital",
  "Sustainability & ESG",
  "Risk & Governance",
  "Cross-Functional",
] as const;

export type BusinessCategory = (typeof BUSINESS_CATEGORIES)[number];

export const FRAMEWORK_PRIORITIES = ["High", "Medium", "Low"] as const;
export type FrameworkPriority = (typeof FRAMEWORK_PRIORITIES)[number];

export const KPI_ROLES = ["Primary", "Supporting"] as const;
export type KpiRole = (typeof KPI_ROLES)[number];

export const KPI_REQUIREMENTS = ["Required", "Optional"] as const;
export type KpiRequirement = (typeof KPI_REQUIREMENTS)[number];

export const RELATIONSHIP_TYPES = [
  "Supporting",
  "Diagnostic",
  "Alternative",
  "Strategic Follow-up",
] as const;
export type RelationshipType = (typeof RELATIONSHIP_TYPES)[number];

export const COVERAGE_STATUSES = ["Strong", "Adequate", "Weak"] as const;
export type CoverageStatus = (typeof COVERAGE_STATUSES)[number];

/**
 * A single analytical framework. `relatedFrameworkNotes` preserves the
 * free-text "Related Framework" column from Framework_Master as-is (it uses
 * informal names that don't always match a Framework Name 1:1). The
 * authoritative, ID-based relationship graph lives in `FrameworkRelationship`
 * / RelationshipEngine — do not use `relatedFrameworkNotes` for navigation.
 */
export interface BusinessFramework {
  readonly frameworkId: string;
  readonly frameworkName: string;
  readonly category: BusinessCategory;
  readonly purpose: string;
  readonly triggerIntent: string;
  readonly triggerQuestions: readonly string[];
  readonly applicableIndustries: string;
  readonly primaryKpis: readonly string[];
  readonly supportingKpis: readonly string[];
  readonly requiredDimensions: readonly string[];
  readonly analysisMethod: string;
  readonly analysisLevel1: string;
  readonly analysisLevel2: string;
  readonly analysisLevel3: string;
  readonly decisionRules: readonly string[];
  readonly outputDefinition: readonly string[];
  readonly relatedFrameworkNotes: readonly string[];
  readonly priority: FrameworkPriority;
  readonly active: boolean;
  readonly version: string;
}

export interface FrameworkTriggerMapEntry {
  readonly triggerIntent: string;
  readonly questionPattern: string;
  readonly businessCategory: BusinessCategory;
  readonly primaryFrameworkId: string;
  readonly supportingFrameworkIds: readonly string[];
  readonly priority: FrameworkPriority;
}

export interface FrameworkKpiMapEntry {
  readonly frameworkId: string;
  readonly kpiName: string;
  readonly kpiRole: KpiRole;
  readonly requirement: KpiRequirement;
}

export interface FrameworkRelationship {
  readonly primaryFrameworkId: string;
  readonly relatedFrameworkId: string;
  readonly relationshipType: RelationshipType;
  readonly usageCondition: string;
}

export interface CategoryCoverageEntry {
  readonly businessCategory: BusinessCategory;
  readonly frameworkCount: number;
  readonly frameworkIds: readonly string[];
  readonly coverageStatus: CoverageStatus;
  readonly missingCapability: string;
}

/** Fully loaded, validated, normalized configuration for one library version. */
export interface FrameworkLibraryConfiguration {
  readonly version: string;
  readonly frameworks: readonly BusinessFramework[];
  readonly triggerMap: readonly FrameworkTriggerMapEntry[];
  readonly kpiMap: readonly FrameworkKpiMapEntry[];
  readonly relationships: readonly FrameworkRelationship[];
  readonly categoryCoverage: readonly CategoryCoverageEntry[];
}
