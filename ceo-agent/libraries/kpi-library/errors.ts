/**
 * Thrown when the KPI Library configuration fails validation at load time.
 * Carries every issue found (not just the first) so a business author can
 * fix the source data in one pass.
 */
export class KpiConfigurationError extends Error {
  public readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[]) {
    const detail = issues.length > 0 ? `\n - ${issues.join("\n - ")}` : "";
    super(`${message}${detail}`);
    this.name = "KpiConfigurationError";
    this.issues = issues;
  }
}

/** Thrown when a caller asks for a KPI ID that does not exist. */
export class KpiNotFoundError extends Error {
  public readonly kpiId: string;

  constructor(kpiId: string) {
    super(`KPI not found: ${kpiId}`);
    this.name = "KpiNotFoundError";
    this.kpiId = kpiId;
  }
}
