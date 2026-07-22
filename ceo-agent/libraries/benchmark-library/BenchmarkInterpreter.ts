import type { BenchmarkRepository } from "./BenchmarkRepository";
import type { BenchmarkRule } from "./types";

/**
 * Deterministic benchmark performance classification.
 *
 * Benchmark_Rules.json encodes exactly two structured conditions per
 * benchmark: "below the Low Performance threshold" -> "Critical / Weak", and
 * "above the Best-in-Class threshold" -> "Strong / Best-in-Class". There is
 * no discrete rule row for the middle bands (Average Range / Good
 * Performance) — a value that triggers neither extreme is classified
 * "Normal" by absence of either rule, not by parsing the Average/Good range
 * text (which cannot be reduced to a single decision boundary without
 * guessing which bound the source authors intended).
 *
 * Low Performance and Best-in-Class are the only two threshold fields
 * verified to always be a single comparator + number (e.g. "< 8%", "> 20%",
 * "≤ 0%") across all 90 non-Contextual benchmarks in v1.0 — Average Range and
 * Good Performance are ranges ("8%–15%") with no single unambiguous boundary,
 * so they are surfaced as descriptive context only, never used as a decision
 * threshold.
 */

export type BenchmarkClassification = "Critical / Weak" | "Normal" | "Strong / Best-in-Class";

export interface ThresholdBoundary {
  readonly operator: "<" | ">" | "≤" | "≥";
  readonly value: number;
}

export type InterpretationStatus = "classified" | "insufficient_context";

export interface BenchmarkInterpretationResult {
  readonly status: InterpretationStatus;
  readonly classification?: BenchmarkClassification;
  readonly reason: string;
  readonly matchedRule?: BenchmarkRule;
}

const BOUNDARY_PATTERN = /^([<>]|≤|≥)\s*([\d.]+)\s*%?x?$/;

/** Parses a single-boundary threshold string (e.g. "< 8%", "> 1.5x"). Returns undefined if the format is not a bare comparator + number. */
export function parseThresholdBoundary(raw: string): ThresholdBoundary | undefined {
  const match = BOUNDARY_PATTERN.exec(raw.trim());
  if (!match) return undefined;
  const operator = match[1] as ThresholdBoundary["operator"];
  const value = Number(match[2]);
  if (Number.isNaN(value)) return undefined;
  return { operator, value };
}

function evaluateBoundary(boundary: ThresholdBoundary, actual: number): boolean {
  switch (boundary.operator) {
    case "<":
      return actual < boundary.value;
    case ">":
      return actual > boundary.value;
    case "≤":
      return actual <= boundary.value;
    case "≥":
      return actual >= boundary.value;
  }
}

export class BenchmarkInterpreter {
  constructor(private readonly repository: BenchmarkRepository) {}

  /**
   * Classifies `actualValue` against a benchmark's thresholds. Never guesses:
   * returns `insufficient_context` (never a classification) when Direction is
   * "Contextual" or either boundary threshold cannot be parsed as a bare
   * comparator + number.
   */
  interpret(benchmarkId: string, actualValue: number): BenchmarkInterpretationResult {
    const benchmark = this.repository.getBenchmarkById(benchmarkId);

    if (benchmark.direction === "Contextual") {
      return {
        status: "insufficient_context",
        reason:
          `Benchmark ${benchmarkId} has Direction "Contextual" for KPI "${benchmark.kpiName}" — ` +
          `whether higher or lower is better depends on business context this library does not have. ` +
          `Returning insufficient_context rather than assuming a direction.`,
      };
    }

    const lowBoundary = parseThresholdBoundary(benchmark.thresholds.lowPerformance);
    const bestBoundary = parseThresholdBoundary(benchmark.thresholds.bestInClass);

    if (!lowBoundary || !bestBoundary) {
      return {
        status: "insufficient_context",
        reason:
          `Benchmark ${benchmarkId}'s Low Performance ("${benchmark.thresholds.lowPerformance}") or ` +
          `Best-in-Class ("${benchmark.thresholds.bestInClass}") threshold is not a bare comparator + number — ` +
          `refusing to guess a classification rather than misparse it.`,
      };
    }

    const rules = this.repository.getRulesForBenchmark(benchmarkId);

    if (evaluateBoundary(lowBoundary, actualValue)) {
      return {
        status: "classified",
        classification: "Critical / Weak",
        reason:
          `Actual value ${actualValue} satisfies the Low Performance threshold "${benchmark.thresholds.lowPerformance}" ` +
          `for ${benchmark.kpiName} in ${benchmark.industry}.`,
        matchedRule: rules.find((r) => r.classification === "Critical / Weak"),
      };
    }

    if (evaluateBoundary(bestBoundary, actualValue)) {
      return {
        status: "classified",
        classification: "Strong / Best-in-Class",
        reason:
          `Actual value ${actualValue} satisfies the Best-in-Class threshold "${benchmark.thresholds.bestInClass}" ` +
          `for ${benchmark.kpiName} in ${benchmark.industry}.`,
        matchedRule: rules.find((r) => r.classification === "Strong / Best-in-Class"),
      };
    }

    return {
      status: "classified",
      classification: "Normal",
      reason:
        `Actual value ${actualValue} falls between the Low Performance and Best-in-Class thresholds ` +
        `(within the Average Range "${benchmark.thresholds.averageRange}" / Good Performance ` +
        `"${benchmark.thresholds.goodPerformance}" band) for ${benchmark.kpiName} in ${benchmark.industry}. ` +
        `The source data has no discrete rule distinguishing Average from Good — both are reported as "Normal".`,
    };
  }
}
