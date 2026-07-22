/**
 * Thrown when the Industry Playbook Library configuration fails validation
 * at load time. Carries every issue found (not just the first) so a business
 * author can fix the source data in one pass. Unresolved Business Framework
 * Library references are NOT included here — those are warnings, surfaced via
 * IndustryLibraryLoadWarning, because the library must still load successfully
 * even with known unresolved references (see docs/libraries/industry-library.md).
 */
export class IndustryLibraryConfigurationError extends Error {
  public readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[]) {
    const detail = issues.length > 0 ? `\n - ${issues.join("\n - ")}` : "";
    super(`${message}${detail}`);
    this.name = "IndustryLibraryConfigurationError";
    this.issues = issues;
  }
}

/** Thrown when a caller asks for a Playbook ID that does not exist. */
export class PlaybookNotFoundError extends Error {
  public readonly playbookId: string;

  constructor(playbookId: string) {
    super(`Industry playbook not found: ${playbookId}`);
    this.name = "PlaybookNotFoundError";
    this.playbookId = playbookId;
  }
}

/** Thrown when a caller asks for an industry with no configured playbooks. */
export class UnknownIndustryError extends Error {
  public readonly industry: string;

  constructor(industry: string) {
    super(`No playbooks are configured for industry: ${industry}`);
    this.name = "UnknownIndustryError";
    this.industry = industry;
  }
}
