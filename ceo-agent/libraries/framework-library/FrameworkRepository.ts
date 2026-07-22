import { loadFrameworkLibraryConfiguration } from "./configLoader";
import { FrameworkNotFoundError } from "./errors";
import { frameworkLibraryLogger } from "./logging";
import type {
  BusinessCategory,
  BusinessFramework,
  CategoryCoverageEntry,
  FrameworkKpiMapEntry,
  FrameworkLibraryConfiguration,
  FrameworkRelationship,
  FrameworkTriggerMapEntry,
} from "./types";

/**
 * Read-only, in-memory repository over a validated
 * {@link FrameworkLibraryConfiguration}. Configuration is loaded and
 * validated once (at construction); all lookups below are plain in-memory
 * map/array operations, so selection stays fast and deterministic per
 * Step 14 (performance) of the library spec.
 */
export class FrameworkRepository {
  private readonly config: FrameworkLibraryConfiguration;
  private readonly frameworksById: ReadonlyMap<string, BusinessFramework>;

  constructor(config: FrameworkLibraryConfiguration) {
    this.config = config;
    this.frameworksById = new Map(config.frameworks.map((f) => [f.frameworkId, f]));
  }

  get version(): string {
    return this.config.version;
  }

  /** All frameworks, active and inactive, in source order. */
  getAllFrameworks(): readonly BusinessFramework[] {
    return this.config.frameworks;
  }

  /** Throws {@link FrameworkNotFoundError} if the ID does not exist. */
  getFrameworkById(frameworkId: string): BusinessFramework {
    const framework = this.frameworksById.get(frameworkId);
    if (!framework) {
      throw new FrameworkNotFoundError(frameworkId);
    }
    return framework;
  }

  /** Same lookup as {@link getFrameworkById} but returns undefined instead of throwing. */
  findFrameworkById(frameworkId: string): BusinessFramework | undefined {
    return this.frameworksById.get(frameworkId);
  }

  /** Frameworks with Active = Yes, the only frameworks eligible for selection. */
  getActiveFrameworks(): readonly BusinessFramework[] {
    return this.config.frameworks.filter((f) => f.active);
  }

  getFrameworksByCategory(category: BusinessCategory): readonly BusinessFramework[] {
    return this.getActiveFrameworks().filter((f) => f.category === category);
  }

  /** Active frameworks whose Trigger Intent matches exactly (case-sensitive, e.g. PROFITABILITY_DECLINE). */
  getFrameworksByIntent(triggerIntent: string): readonly BusinessFramework[] {
    return this.getActiveFrameworks().filter((f) => f.triggerIntent === triggerIntent);
  }

  /**
   * Active frameworks applicable to the given industry. "All" (and
   * "All, ...") applies to every industry; otherwise a case-insensitive
   * substring match against Applicable Industries is used.
   */
  getFrameworksByIndustry(industry: string): readonly BusinessFramework[] {
    const needle = industry.trim().toLowerCase();
    return this.getActiveFrameworks().filter((f) => {
      const applicable = f.applicableIndustries.toLowerCase();
      if (applicable.startsWith("all")) return true;
      return applicable.includes(needle);
    });
  }

  /** Raw trigger-map rows for a given Trigger Intent (may be several question patterns). */
  getTriggerMapEntriesByIntent(triggerIntent: string): readonly FrameworkTriggerMapEntry[] {
    return this.config.triggerMap.filter((row) => row.triggerIntent === triggerIntent);
  }

  getAllTriggerMapEntries(): readonly FrameworkTriggerMapEntry[] {
    return this.config.triggerMap;
  }

  /** Raw KPI requirements (Primary + Supporting) declared for a framework. */
  getKpiRequirements(frameworkId: string): readonly FrameworkKpiMapEntry[] {
    return this.config.kpiMap.filter((row) => row.frameworkId === frameworkId);
  }

  /** Raw relationship rows where the given framework is the primary side. */
  getRelationshipsFor(frameworkId: string): readonly FrameworkRelationship[] {
    return this.config.relationships.filter((row) => row.primaryFrameworkId === frameworkId);
  }

  getAllRelationships(): readonly FrameworkRelationship[] {
    return this.config.relationships;
  }

  getCategoryCoverage(category?: BusinessCategory): readonly CategoryCoverageEntry[] {
    if (!category) return this.config.categoryCoverage;
    return this.config.categoryCoverage.filter((row) => row.businessCategory === category);
  }

  /**
   * Case-insensitive free-text search across framework name, purpose,
   * trigger questions, and category. Intended for exploratory lookups
   * (e.g. an admin UI), not for question-driven selection — use
   * FrameworkSelector for that.
   */
  searchFrameworks(query: string): readonly BusinessFramework[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return this.getActiveFrameworks().filter((f) => {
      return (
        f.frameworkName.toLowerCase().includes(needle) ||
        f.purpose.toLowerCase().includes(needle) ||
        f.category.toLowerCase().includes(needle) ||
        f.triggerQuestions.some((q) => q.toLowerCase().includes(needle))
      );
    });
  }
}

let singleton: FrameworkRepository | undefined;

/**
 * Returns the process-wide {@link FrameworkRepository} singleton, loading and
 * validating configuration on first access. Prefer this over constructing
 * `new FrameworkRepository(...)` directly in application code; construct
 * directly only in tests that need an isolated/fixture configuration.
 */
export function getFrameworkRepository(): FrameworkRepository {
  if (!singleton) {
    const config = loadFrameworkLibraryConfiguration();
    singleton = new FrameworkRepository(config);
    frameworkLibraryLogger.info("framework_library_loaded", {
      version: config.version,
      frameworkCount: config.frameworks.length,
      activeFrameworkCount: config.frameworks.filter((f) => f.active).length,
    });
  }
  return singleton;
}

/** Test-only hook to force a reload on next {@link getFrameworkRepository} call. */
export function resetFrameworkRepositoryForTests(): void {
  singleton = undefined;
}
