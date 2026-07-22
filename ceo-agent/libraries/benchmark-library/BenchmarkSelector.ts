import type { BenchmarkRepository } from "./BenchmarkRepository";
import type { BenchmarkDefinition, BenchmarkSourceRegistryEntry, BusinessCategory } from "./types";

export interface BenchmarkSelectionInput {
  readonly kpiName: string;
  readonly industry: string;
  readonly businessCategory?: BusinessCategory;
}

export interface RejectedBenchmarkCandidate {
  readonly benchmark: BenchmarkDefinition;
  readonly reason: string;
}

export interface BenchmarkSelectionResult {
  /** The selected benchmark, or undefined if no applicable benchmark exists — never fabricated. */
  readonly benchmark?: BenchmarkDefinition;
  /** All benchmarks considered a match before disambiguation (length 0 or 1 for a clean v1.0 dataset). */
  readonly candidates: readonly BenchmarkDefinition[];
  /** Candidates (or near-misses) explicitly excluded, with the reason. */
  readonly rejectedCandidates: readonly RejectedBenchmarkCandidate[];
  /** The Source Registry entry covering the selected benchmark's industry, if any. */
  readonly source?: BenchmarkSourceRegistryEntry;
  readonly selectionReason: readonly string[];
  readonly confidence: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Deterministic, explainable Benchmark Selector. No LLM call is made here.
 * Mirrors libraries/industry-library/IndustryPlaybookSelector.ts's
 * reasons/confidence/warning-surfacing style. Precedence:
 *
 *   1. Exact KPI Name + Industry match -> confidence 0.95. If more than one
 *      benchmark matches (should not happen in the v1.0 dataset — it is 1
 *      benchmark per KPI+Industry), businessCategory narrows the set and a
 *      WARNING is raised rather than silently picking one.
 *   2. KPI exists in the library but not for the requested Industry ->
 *      no benchmark selected (candidates from other industries are listed as
 *      rejected, never substituted silently) -> confidence 0.
 *   3. KPI does not exist in the library at all -> no benchmark selected ->
 *      confidence 0.
 *
 * Every result also surfaces, as explicit reasons:
 *   - unresolved KPI/Industry cross-library references (industryReferenceStatus /
 *     BenchmarkKpiMapEntry.kpiReferenceStatus), and
 *   - the provenance status of the matched Source Registry entry — a
 *     "placeholder" source is always called out so callers never present an
 *     unvalidated benchmark value as a validated industry fact.
 */
export class BenchmarkSelector {
  constructor(private readonly repository: BenchmarkRepository) {}

  select(input: BenchmarkSelectionInput): BenchmarkSelectionResult {
    const reasons: string[] = [];
    const rejectedCandidates: RejectedBenchmarkCandidate[] = [];

    const kpiName = input.kpiName?.trim();
    const industry = input.industry?.trim();

    if (!kpiName) {
      reasons.push("No KPI Name was provided — a benchmark cannot be selected without a KPI context.");
      return { candidates: [], rejectedCandidates, selectionReason: reasons, confidence: 0 };
    }
    if (!industry) {
      reasons.push("No Industry was provided — a benchmark cannot be selected without an industry context.");
      return { candidates: [], rejectedCandidates, selectionReason: reasons, confidence: 0 };
    }

    const exactMatches = this.repository.getBenchmarksByKpiAndIndustry(kpiName, industry);

    if (exactMatches.length > 0) {
      let candidates = exactMatches;
      if (input.businessCategory) {
        const filtered = candidates.filter((b) => b.businessCategory === input.businessCategory);
        if (filtered.length > 0) {
          for (const excluded of candidates) {
            if (!filtered.includes(excluded)) {
              rejectedCandidates.push({
                benchmark: excluded,
                reason: `Business Category "${excluded.businessCategory}" does not match requested "${input.businessCategory}"`,
              });
            }
          }
          candidates = filtered;
        }
      }

      const benchmark = [...candidates].sort((a, b) => a.benchmarkId.localeCompare(b.benchmarkId))[0]!;
      reasons.push(
        `KPI "${kpiName}" matched Industry "${industry}" exactly -> ${benchmark.benchmarkId} (${benchmark.benchmarkName}).`,
      );
      if (candidates.length > 1) {
        reasons.push(
          `WARNING: ${candidates.length} benchmarks matched KPI "${kpiName}" + Industry "${industry}"; ` +
            `selected ${benchmark.benchmarkId} deterministically (lowest Benchmark ID). This should not occur ` +
            `in the v1.0 dataset (1 benchmark per KPI+Industry) — treat as a data-integrity signal.`,
        );
      }

      const source = this.repository.getSourceForIndustry(benchmark.industry);
      this.explainReferenceStatus(benchmark, reasons);
      this.explainProvenance(benchmark, source, reasons);

      return {
        benchmark,
        candidates,
        rejectedCandidates,
        source,
        selectionReason: reasons,
        confidence: clamp(0.95, 0, 1),
      };
    }

    const anyIndustryMatches = this.repository.getBenchmarksByKpi(kpiName);
    if (anyIndustryMatches.length > 0) {
      for (const b of anyIndustryMatches) {
        rejectedCandidates.push({
          benchmark: b,
          reason: `Industry "${b.industry}" does not match requested "${industry}"`,
        });
      }
      reasons.push(
        `No benchmark exists for KPI "${kpiName}" in Industry "${industry}". ${anyIndustryMatches.length} ` +
          `benchmark(s) exist for this KPI in other industries (e.g. ${anyIndustryMatches[0]!.industry}), but a ` +
          `cross-industry benchmark is not a valid substitute without explicit user confirmation — none selected.`,
      );
      return { candidates: [], rejectedCandidates, selectionReason: reasons, confidence: 0 };
    }

    reasons.push(
      `No benchmark exists for KPI "${kpiName}" in the Benchmark Library (any industry). Do not fabricate a ` +
        `benchmark value for this KPI.`,
    );
    return { candidates: [], rejectedCandidates, selectionReason: reasons, confidence: 0 };
  }

  private explainReferenceStatus(benchmark: BenchmarkDefinition, reasons: string[]): void {
    if (benchmark.industryReferenceStatus === "unresolved_reference") {
      reasons.push(
        `WARNING: ${benchmark.benchmarkId}'s Industry "${benchmark.industry}" is not recognized by the live ` +
          `Industry Playbook Library.`,
      );
    }
    const kpiMapEntry = this.repository.getKpiMapEntry(benchmark.benchmarkId);
    if (!kpiMapEntry) {
      reasons.push(`WARNING: ${benchmark.benchmarkId} has no Benchmark_KPI_Map entry.`);
    } else if (kpiMapEntry.kpiReferenceStatus === "unresolved_reference") {
      reasons.push(
        `WARNING: ${benchmark.benchmarkId}'s KPI Name "${benchmark.kpiName}" was not found in its declared ` +
          `Source Library "${kpiMapEntry.sourceLibrary}".`,
      );
    }
  }

  private explainProvenance(
    benchmark: BenchmarkDefinition,
    source: BenchmarkSourceRegistryEntry | undefined,
    reasons: string[],
  ): void {
    if (!source) {
      reasons.push(
        `WARNING: no Benchmark_Source_Registry entry covers Industry "${benchmark.industry}" — provenance ` +
          `cannot be verified for this benchmark.`,
      );
      return;
    }
    if (source.provenanceStatus === "placeholder") {
      reasons.push(
        `WARNING: this benchmark's source is a PLACEHOLDER, not a validated external source ("${source.notes}"). ` +
          `Do not present its threshold values as validated industry facts.`,
      );
    } else if (source.provenanceStatus === "unvalidated_external") {
      reasons.push(
        `WARNING: this benchmark's source is populated but not yet confirmed reliable ` +
          `(Reliability Level: "${source.reliabilityLevel}").`,
      );
    }
  }
}
