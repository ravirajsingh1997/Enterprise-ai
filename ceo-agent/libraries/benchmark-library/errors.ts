/**
 * Thrown when the Benchmark Library configuration fails schema or
 * cross-reference validation at load time. Carries every issue found (not
 * just the first) so a business author can fix the source data in one pass.
 */
export class BenchmarkConfigurationError extends Error {
  public readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[]) {
    const detail = issues.length > 0 ? `\n - ${issues.join("\n - ")}` : "";
    super(`${message}${detail}`);
    this.name = "BenchmarkConfigurationError";
    this.issues = issues;
  }
}

/** Thrown when a caller asks for a Benchmark ID that does not exist. */
export class BenchmarkNotFoundError extends Error {
  public readonly benchmarkId: string;

  constructor(benchmarkId: string) {
    super(`Benchmark not found: ${benchmarkId}`);
    this.name = "BenchmarkNotFoundError";
    this.benchmarkId = benchmarkId;
  }
}

/** Thrown when the selector is asked for a benchmark and no candidate exists for the given context. */
export class NoBenchmarkCandidateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NoBenchmarkCandidateError";
  }
}
