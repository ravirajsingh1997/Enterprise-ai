/**
 * Domain model for the CEO Agent KPI Library.
 *
 * These types are the normalized, camelCase runtime representation of the
 * business-authored configuration (see configuration/*.json, which preserve
 * the original spaced column names from the source spreadsheets for
 * traceability).
 */

export const KPI_CATEGORIES = [
  "Financial Health",
  "Growth",
  "Profitability",
  "Market Performance",
  "Customer Success",
  "Operational Excellence",
  "Strategic Execution",
  "Investment & Capital",
  "Innovation & Digital",
  "Sustainability (ESG)",
] as const;

export type KpiCategory = (typeof KPI_CATEGORIES)[number];

/** Excellent / Good / Average / Critical bands, as free-text ranges (e.g. ">15%", "10-15%"). */
export interface KpiThresholds {
  readonly excellent: string;
  readonly good: string;
  readonly average: string;
  readonly critical: string;
}

/**
 * A single KPI definition. `relatedKpis` preserves the free-text "Related
 * KPIs" column as-is (it uses informal KPI names that don't always match a
 * KPI Name 1:1) — do not use it as an ID-based cross-reference.
 */
export interface KpiDefinition {
  readonly kpiId: string;
  readonly kpiName: string;
  readonly category: KpiCategory;
  readonly purpose: string;
  readonly businessQuestions: readonly string[];
  readonly definition: string;
  readonly formula: string;
  readonly calculationLogic: string;
  readonly requiredData: readonly string[];
  readonly sapDataSource: readonly string[];
  readonly sapTables: readonly string[];
  readonly updateFrequency: string;
  readonly unit: string;
  readonly industryBenchmark: string;
  readonly thresholds: KpiThresholds;
  readonly businessMeaning: string;
  readonly whyCeoCares: string;
  readonly commonRootCauses: readonly string[];
  readonly businessImpact: readonly string[];
  readonly relatedKpis: readonly string[];
  readonly recommendedActions: readonly string[];
  readonly visualization: readonly string[];
  readonly executiveSummary: string;
  readonly aiPrompt: string;
  readonly exampleOutput: string;
  readonly version: string;
}

/** Per-category authoring metadata (folder path, ID prefix, cadence, etc.). */
export interface KpiCategoryConfig {
  readonly categoryName: KpiCategory;
  readonly folderPath: string;
  readonly kpiIdPrefix: string;
  readonly kpiCount: number;
  readonly primaryUpdateFrequency: string;
  readonly colorTheme: string;
}

/** Fully loaded, validated, normalized configuration for one library version. */
export interface KpiLibraryConfiguration {
  readonly version: string;
  readonly kpis: readonly KpiDefinition[];
  readonly categoryConfigs: readonly KpiCategoryConfig[];
}
