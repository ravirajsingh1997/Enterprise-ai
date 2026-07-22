import { loadBenchmarkLibraryConfiguration } from "./configLoader";
import { BenchmarkNotFoundError } from "./errors";
import { benchmarkLibraryLogger } from "./logging";
import type {
  BenchmarkDefinition,
  BenchmarkKpiMapEntry,
  BenchmarkLibraryConfiguration,
  BenchmarkRule,
  BenchmarkSourceRegistryEntry,
  BusinessCategory,
  ComparisonType,
} from "./types";

/**
 * Read-only, in-memory repository over a validated
 * {@link BenchmarkLibraryConfiguration}. Configuration is loaded and
 * validated once (at construction); all lookups below are plain in-memory
 * map/array operations. Mirrors libraries/framework-library/FrameworkRepository.ts
 * and libraries/industry-library/IndustryPlaybookRepository.ts.
 */
export class BenchmarkRepository {
  private readonly config: BenchmarkLibraryConfiguration;
  private readonly benchmarksById: ReadonlyMap<string, BenchmarkDefinition>;

  constructor(config: BenchmarkLibraryConfiguration) {
    this.config = config;
    this.benchmarksById = new Map(config.benchmarks.map((b) => [b.benchmarkId, b]));
  }

  get version(): string {
    return this.config.version;
  }

  /** Non-fatal issues found at load time (unresolved KPI/Industry references, missing map/rule/source coverage). */
  get loadWarnings(): readonly string[] {
    return this.config.loadWarnings;
  }

  /** All benchmarks, active and inactive, in source order. */
  getAllBenchmarks(): readonly BenchmarkDefinition[] {
    return this.config.benchmarks;
  }

  /** Throws {@link BenchmarkNotFoundError} if the ID does not exist. */
  getBenchmarkById(benchmarkId: string): BenchmarkDefinition {
    const benchmark = this.benchmarksById.get(benchmarkId);
    if (!benchmark) {
      throw new BenchmarkNotFoundError(benchmarkId);
    }
    return benchmark;
  }

  /** Same lookup as {@link getBenchmarkById} but returns undefined instead of throwing. */
  findBenchmarkById(benchmarkId: string): BenchmarkDefinition | undefined {
    return this.benchmarksById.get(benchmarkId);
  }

  /** Active benchmarks, the only benchmarks eligible for selection. */
  getActiveBenchmarks(): readonly BenchmarkDefinition[] {
    return this.config.benchmarks.filter((b) => b.active);
  }

  /** Case-sensitive exact match on KPI Name. */
  getBenchmarksByKpi(kpiName: string): readonly BenchmarkDefinition[] {
    return this.getActiveBenchmarks().filter((b) => b.kpiName === kpiName);
  }

  /** Case-insensitive exact match on Industry name (e.g. "Manufacturing"). */
  getBenchmarksByIndustry(industry: string): readonly BenchmarkDefinition[] {
    const needle = industry.trim().toLowerCase();
    return this.getActiveBenchmarks().filter((b) => b.industry.toLowerCase() === needle);
  }

  getBenchmarksByKpiAndIndustry(kpiName: string, industry: string): readonly BenchmarkDefinition[] {
    const needle = industry.trim().toLowerCase();
    return this.getBenchmarksByKpi(kpiName).filter((b) => b.industry.toLowerCase() === needle);
  }

  getBenchmarksByBusinessCategory(category: BusinessCategory): readonly BenchmarkDefinition[] {
    return this.getActiveBenchmarks().filter((b) => b.businessCategory === category);
  }

  getBenchmarksByComparisonType(comparisonType: ComparisonType): readonly BenchmarkDefinition[] {
    return this.getActiveBenchmarks().filter((b) => b.comparisonType === comparisonType);
  }

  /** The Benchmark_KPI_Map row for a benchmark (1:1), or undefined if missing (see loadWarnings). */
  getKpiMapEntry(benchmarkId: string): BenchmarkKpiMapEntry | undefined {
    return this.config.kpiMap.find((row) => row.benchmarkId === benchmarkId);
  }

  getAllKpiMapEntries(): readonly BenchmarkKpiMapEntry[] {
    return this.config.kpiMap;
  }

  /** Performance Classification rules declared for a benchmark (typically 2: below-low and above-good). */
  getRulesForBenchmark(benchmarkId: string): readonly BenchmarkRule[] {
    return this.config.rules.filter((rule) => rule.benchmarkId === benchmarkId && rule.active);
  }

  getAllRules(): readonly BenchmarkRule[] {
    return this.config.rules;
  }

  /**
   * The Source Registry entry covering a benchmark's industry. Benchmark_Master
   * has no Source ID column — this join is by Industry match (Benchmark_Source_Registry
   * has exactly one entry per industry in v1.0). Returns undefined if no
   * registry entry covers the industry (see loadWarnings).
   */
  getSourceForIndustry(industry: string): BenchmarkSourceRegistryEntry | undefined {
    const needle = industry.trim().toLowerCase();
    return this.config.sourceRegistry.find((s) => s.industryCoverage.toLowerCase() === needle);
  }

  getAllSourceRegistryEntries(): readonly BenchmarkSourceRegistryEntry[] {
    return this.config.sourceRegistry;
  }

  /**
   * Case-insensitive free-text search across benchmark name, KPI name,
   * industry, and business category. Intended for exploratory lookups, not
   * for context-driven selection — use BenchmarkSelector for that.
   */
  searchBenchmarks(query: string): readonly BenchmarkDefinition[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return this.getActiveBenchmarks().filter((b) => {
      return (
        b.benchmarkName.toLowerCase().includes(needle) ||
        b.kpiName.toLowerCase().includes(needle) ||
        b.industry.toLowerCase().includes(needle) ||
        b.businessCategory.toLowerCase().includes(needle)
      );
    });
  }
}

let singleton: BenchmarkRepository | undefined;

/**
 * Returns the process-wide {@link BenchmarkRepository} singleton, loading and
 * validating configuration on first access. Prefer this over constructing
 * `new BenchmarkRepository(...)` directly in application code; construct
 * directly only in tests that need an isolated/fixture configuration.
 */
export function getBenchmarkRepository(): BenchmarkRepository {
  if (!singleton) {
    const config = loadBenchmarkLibraryConfiguration();
    singleton = new BenchmarkRepository(config);
    benchmarkLibraryLogger.info("benchmark_library_loaded", {
      version: config.version,
      benchmarkCount: config.benchmarks.length,
      ruleCount: config.rules.length,
      sourceRegistryCount: config.sourceRegistry.length,
      loadWarningCount: config.loadWarnings.length,
    });
    for (const warning of config.loadWarnings) {
      benchmarkLibraryLogger.warn("benchmark_library_load_warning", { message: warning });
    }
  }
  return singleton;
}

/** Test-only hook to force a reload on next {@link getBenchmarkRepository} call. */
export function resetBenchmarkRepositoryForTests(): void {
  singleton = undefined;
}
