import { loadIndustryLibraryConfiguration } from "./configLoader";
import { PlaybookNotFoundError, UnknownIndustryError } from "./errors";
import { industryLibraryLogger } from "./logging";
import type {
  BusinessCategory,
  IndustryCoverageEntry,
  IndustryDriverEntry,
  IndustryLibraryConfiguration,
  IndustryPlaybook,
  PlaybookKpiMapEntry,
  PlaybookTriggerMapEntry,
} from "./types";

/**
 * Read-only, in-memory repository over a validated
 * {@link IndustryLibraryConfiguration}. Configuration is loaded and
 * validated once (at construction); all lookups below are plain in-memory
 * map/array operations. Mirrors libraries/framework-library/FrameworkRepository.ts.
 */
export class IndustryPlaybookRepository {
  private readonly config: IndustryLibraryConfiguration;
  private readonly playbooksById: ReadonlyMap<string, IndustryPlaybook>;

  constructor(config: IndustryLibraryConfiguration) {
    this.config = config;
    this.playbooksById = new Map(config.playbooks.map((p) => [p.playbookId, p]));
  }

  get version(): string {
    return this.config.version;
  }

  /** Non-fatal issues found at load time (currently: unresolved Framework ID references). */
  get loadWarnings(): readonly string[] {
    return this.config.loadWarnings;
  }

  /** All playbooks, active and inactive, in source order. */
  getAllPlaybooks(): readonly IndustryPlaybook[] {
    return this.config.playbooks;
  }

  /** Throws {@link PlaybookNotFoundError} if the ID does not exist. */
  getPlaybookById(playbookId: string): IndustryPlaybook {
    const playbook = this.playbooksById.get(playbookId);
    if (!playbook) {
      throw new PlaybookNotFoundError(playbookId);
    }
    return playbook;
  }

  /** Same lookup as {@link getPlaybookById} but returns undefined instead of throwing. */
  findPlaybookById(playbookId: string): IndustryPlaybook | undefined {
    return this.playbooksById.get(playbookId);
  }

  /** Playbooks with active = true, the only playbooks eligible for selection. */
  getActivePlaybooks(): readonly IndustryPlaybook[] {
    return this.config.playbooks.filter((p) => p.active);
  }

  /** Case-insensitive exact match on industry name (e.g. "Manufacturing", "Retail & E-commerce"). */
  getPlaybooksByIndustry(industry: string): readonly IndustryPlaybook[] {
    const needle = industry.trim().toLowerCase();
    return this.getActivePlaybooks().filter((p) => p.industry.toLowerCase() === needle);
  }

  /** Throws {@link UnknownIndustryError} if no active playbooks exist for the industry. */
  requirePlaybooksByIndustry(industry: string): readonly IndustryPlaybook[] {
    const playbooks = this.getPlaybooksByIndustry(industry);
    if (playbooks.length === 0) {
      throw new UnknownIndustryError(industry);
    }
    return playbooks;
  }

  getPlaybooksByIndustryAndCategory(
    industry: string,
    category: BusinessCategory,
  ): readonly IndustryPlaybook[] {
    return this.getPlaybooksByIndustry(industry).filter((p) => p.businessCategory === category);
  }

  /** Active playbooks for an industry whose Trigger Intent matches exactly (case-sensitive). */
  getPlaybooksByIndustryAndIntent(industry: string, triggerIntent: string): readonly IndustryPlaybook[] {
    return this.getPlaybooksByIndustry(industry).filter((p) => p.triggerIntent === triggerIntent);
  }

  /** Raw trigger-map rows for a given industry + Trigger Intent. */
  getTriggerMapEntries(industry: string, triggerIntent: string): readonly PlaybookTriggerMapEntry[] {
    const needle = industry.trim().toLowerCase();
    return this.config.triggerMap.filter(
      (row) => row.industry.toLowerCase() === needle && row.triggerIntent === triggerIntent,
    );
  }

  getAllTriggerMapEntries(): readonly PlaybookTriggerMapEntry[] {
    return this.config.triggerMap;
  }

  /** Raw KPI requirements (Primary + Industry-Specific) declared for a playbook. */
  getKpiRequirements(playbookId: string): readonly PlaybookKpiMapEntry[] {
    return this.config.kpiMap.filter((row) => row.playbookId === playbookId);
  }

  /** Raw industry-driver rows declared for a playbook. */
  getDrivers(playbookId: string): readonly IndustryDriverEntry[] {
    return this.config.driverMap.filter((row) => row.playbookId === playbookId);
  }

  getCoverage(industry?: string): readonly IndustryCoverageEntry[] {
    if (!industry) return this.config.coverage;
    const needle = industry.trim().toLowerCase();
    return this.config.coverage.filter((row) => row.industry.toLowerCase() === needle);
  }

  /**
   * Case-insensitive free-text search across playbook name, purpose, and
   * trigger questions, optionally narrowed to one industry. Intended for
   * exploratory lookups, not for question-driven selection — use
   * IndustryPlaybookSelector for that.
   */
  searchPlaybooks(query: string, industry?: string): readonly IndustryPlaybook[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    const pool = industry ? this.getPlaybooksByIndustry(industry) : this.getActivePlaybooks();
    return pool.filter((p) => {
      return (
        p.playbookName.toLowerCase().includes(needle) ||
        p.purpose.toLowerCase().includes(needle) ||
        p.triggerQuestions.some((q) => q.toLowerCase().includes(needle))
      );
    });
  }
}

let singleton: IndustryPlaybookRepository | undefined;

/**
 * Returns the process-wide {@link IndustryPlaybookRepository} singleton,
 * loading and validating configuration on first access. Prefer this over
 * constructing `new IndustryPlaybookRepository(...)` directly in application
 * code; construct directly only in tests that need an isolated/fixture
 * configuration.
 */
export function getIndustryPlaybookRepository(): IndustryPlaybookRepository {
  if (!singleton) {
    const config = loadIndustryLibraryConfiguration();
    singleton = new IndustryPlaybookRepository(config);
    industryLibraryLogger.info("industry_library_loaded", {
      version: config.version,
      playbookCount: config.playbooks.length,
      activePlaybookCount: config.playbooks.filter((p) => p.active).length,
      unresolvedFrameworkReferenceWarnings: config.loadWarnings.length,
    });
    for (const warning of config.loadWarnings) {
      industryLibraryLogger.warn("unresolved_framework_reference", { message: warning });
    }
  }
  return singleton;
}

/** Test-only hook to force a reload on next {@link getIndustryPlaybookRepository} call. */
export function resetIndustryPlaybookRepositoryForTests(): void {
  singleton = undefined;
}
