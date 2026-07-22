import { loadKpiLibraryConfiguration } from "./configLoader";
import { KpiNotFoundError } from "./errors";
import { kpiLibraryLogger } from "./logging";
import type { KpiCategory, KpiCategoryConfig, KpiDefinition, KpiLibraryConfiguration } from "./types";

/**
 * Read-only, in-memory repository over a validated {@link KpiLibraryConfiguration}.
 * Configuration is loaded and validated once (at construction); all lookups
 * below are plain in-memory map/array operations, so access stays fast and
 * deterministic.
 */
export class KpiRepository {
  private readonly config: KpiLibraryConfiguration;
  private readonly kpisById: ReadonlyMap<string, KpiDefinition>;

  constructor(config: KpiLibraryConfiguration) {
    this.config = config;
    this.kpisById = new Map(config.kpis.map((k) => [k.kpiId, k]));
  }

  get version(): string {
    return this.config.version;
  }

  /** All KPIs, in source order. */
  getAllKpis(): readonly KpiDefinition[] {
    return this.config.kpis;
  }

  /** Throws {@link KpiNotFoundError} if the ID does not exist. */
  getKpiById(kpiId: string): KpiDefinition {
    const kpi = this.kpisById.get(kpiId);
    if (!kpi) {
      throw new KpiNotFoundError(kpiId);
    }
    return kpi;
  }

  /** Same lookup as {@link getKpiById} but returns undefined instead of throwing. */
  findKpiById(kpiId: string): KpiDefinition | undefined {
    return this.kpisById.get(kpiId);
  }

  /** Case-sensitive lookup by exact KPI Name. */
  findKpiByName(kpiName: string): KpiDefinition | undefined {
    return this.config.kpis.find((k) => k.kpiName === kpiName);
  }

  getKpisByCategory(category: KpiCategory): readonly KpiDefinition[] {
    return this.config.kpis.filter((k) => k.category === category);
  }

  getCategoryConfig(category: KpiCategory): KpiCategoryConfig | undefined {
    return this.config.categoryConfigs.find((c) => c.categoryName === category);
  }

  getAllCategoryConfigs(): readonly KpiCategoryConfig[] {
    return this.config.categoryConfigs;
  }

  /**
   * Case-insensitive free-text search across KPI name, purpose, definition,
   * and category. Intended for exploratory lookups (e.g. an admin UI or an
   * LLM tool call), not for high-frequency programmatic access — use
   * getKpiById / getKpisByCategory for that.
   */
  searchKpis(query: string): readonly KpiDefinition[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return this.config.kpis.filter((k) => {
      return (
        k.kpiName.toLowerCase().includes(needle) ||
        k.purpose.toLowerCase().includes(needle) ||
        k.definition.toLowerCase().includes(needle) ||
        k.category.toLowerCase().includes(needle)
      );
    });
  }
}

let singleton: KpiRepository | undefined;

/**
 * Returns the process-wide {@link KpiRepository} singleton, loading and
 * validating configuration on first access. Prefer this over constructing
 * `new KpiRepository(...)` directly in application code; construct directly
 * only in tests that need an isolated/fixture configuration.
 */
export function getKpiRepository(): KpiRepository {
  if (!singleton) {
    const config = loadKpiLibraryConfiguration();
    singleton = new KpiRepository(config);
    kpiLibraryLogger.info("kpi_library_loaded", {
      version: config.version,
      kpiCount: config.kpis.length,
      categoryCount: config.categoryConfigs.length,
    });
  }
  return singleton;
}

/** Test-only hook to force a reload on next {@link getKpiRepository} call. */
export function resetKpiRepositoryForTests(): void {
  singleton = undefined;
}
