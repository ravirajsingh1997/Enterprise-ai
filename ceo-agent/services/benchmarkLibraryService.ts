/**
 * Thin orchestration layer over the Benchmark Library — the single public
 * entry point other parts of the CEO Agent should import from. No direct
 * JSON or repository access from outside this module.
 *
 * No HTTP/controller wiring here by design, mirroring
 * services/frameworkLibraryService.ts and services/industryPlaybookLibraryService.ts.
 */

import {
  BENCHMARK_LIBRARY_VERSION,
  BenchmarkInterpreter,
  BenchmarkSelector,
  benchmarkLibraryLogger,
  getBenchmarkRepository,
  type BenchmarkDefinition,
  type BenchmarkInterpretationResult,
  type BenchmarkSelectionInput,
  type BenchmarkSelectionResult,
  type BenchmarkSourceRegistryEntry,
  type BusinessCategory,
} from "../libraries/benchmark-library";

let selectorSingleton: BenchmarkSelector | undefined;
let interpreterSingleton: BenchmarkInterpreter | undefined;

function getSelector(): BenchmarkSelector {
  if (!selectorSingleton) {
    selectorSingleton = new BenchmarkSelector(getBenchmarkRepository());
  }
  return selectorSingleton;
}

function getInterpreter(): BenchmarkInterpreter {
  if (!interpreterSingleton) {
    interpreterSingleton = new BenchmarkInterpreter(getBenchmarkRepository());
  }
  return interpreterSingleton;
}

/** Test-only hook: forces the selector/interpreter (and, transitively, the repository) to rebuild on next call. */
export function resetBenchmarkLibraryServiceForTests(): void {
  selectorSingleton = undefined;
  interpreterSingleton = undefined;
}

/**
 * Selects the applicable benchmark for a KPI + Industry context and logs the
 * decision without leaking enterprise data — only benchmark ID, confidence,
 * and reference/provenance status are logged.
 */
export function selectBenchmark(input: BenchmarkSelectionInput): BenchmarkSelectionResult {
  const result = getSelector().select(input);

  benchmarkLibraryLogger.info("benchmark_selected", {
    benchmarkId: result.benchmark?.benchmarkId,
    kpiName: input.kpiName,
    industry: input.industry,
    confidence: result.confidence,
    candidateCount: result.candidates.length,
    rejectedCount: result.rejectedCandidates.length,
    sourceProvenanceStatus: result.source?.provenanceStatus,
    libraryVersion: BENCHMARK_LIBRARY_VERSION,
  });

  return result;
}

/** Selects a benchmark and classifies `actualValue` against it in one call. Returns undefined interpretation if no benchmark was selected. */
export function selectAndInterpret(
  input: BenchmarkSelectionInput,
  actualValue: number,
): { selection: BenchmarkSelectionResult; interpretation?: BenchmarkInterpretationResult } {
  const selection = selectBenchmark(input);
  if (!selection.benchmark) {
    return { selection };
  }
  const interpretation = getInterpreter().interpret(selection.benchmark.benchmarkId, actualValue);
  return { selection, interpretation };
}

export function getBenchmark(benchmarkId: string): BenchmarkDefinition {
  return getBenchmarkRepository().getBenchmarkById(benchmarkId);
}

export function listBenchmarksByIndustry(industry: string): readonly BenchmarkDefinition[] {
  return getBenchmarkRepository().getBenchmarksByIndustry(industry);
}

export function listBenchmarksByKpi(kpiName: string): readonly BenchmarkDefinition[] {
  return getBenchmarkRepository().getBenchmarksByKpi(kpiName);
}

export function listBenchmarksByCategory(category: BusinessCategory): readonly BenchmarkDefinition[] {
  return getBenchmarkRepository().getBenchmarksByBusinessCategory(category);
}

export function searchBenchmarks(query: string): readonly BenchmarkDefinition[] {
  return getBenchmarkRepository().searchBenchmarks(query);
}

export function getSourceForIndustry(industry: string): BenchmarkSourceRegistryEntry | undefined {
  return getBenchmarkRepository().getSourceForIndustry(industry);
}

/** Non-fatal issues found while loading the library — unresolved KPI/Industry references, missing map/rule/source coverage. */
export function getBenchmarkLibraryLoadWarnings(): readonly string[] {
  return getBenchmarkRepository().loadWarnings;
}
