/**
 * Thrown when the Business Framework Library configuration fails validation
 * at load time. Carries every issue found (not just the first) so a business
 * author can fix the source data in one pass.
 */
export class FrameworkConfigurationError extends Error {
  public readonly issues: readonly string[];

  constructor(message: string, issues: readonly string[]) {
    const detail = issues.length > 0 ? `\n - ${issues.join("\n - ")}` : "";
    super(`${message}${detail}`);
    this.name = "FrameworkConfigurationError";
    this.issues = issues;
  }
}

/** Thrown when a caller asks for a Framework ID that does not exist. */
export class FrameworkNotFoundError extends Error {
  public readonly frameworkId: string;

  constructor(frameworkId: string) {
    super(`Framework not found: ${frameworkId}`);
    this.name = "FrameworkNotFoundError";
    this.frameworkId = frameworkId;
  }
}

/** Thrown when a caller asks for a Trigger Intent with no configured mapping. */
export class UnknownIntentError extends Error {
  public readonly intent: string;

  constructor(intent: string) {
    super(`No framework is configured for trigger intent: ${intent}`);
    this.name = "UnknownIntentError";
    this.intent = intent;
  }
}

/**
 * Thrown when a structured Decision Rule condition is authored incorrectly
 * (e.g. a numeric comparison operator applied to a non-numeric fact). This
 * indicates a bug in the rule definition, not a runtime data gap — missing
 * facts are handled separately and do not throw.
 */
export class DecisionRuleEvaluationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DecisionRuleEvaluationError";
  }
}
