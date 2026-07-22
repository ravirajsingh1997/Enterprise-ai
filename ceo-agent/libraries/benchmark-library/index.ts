/**
 * CEO Agent Benchmark Library — public entry point.
 *
 * See docs/libraries/benchmark-library.md for architecture, data-governance
 * notes, and known cross-library reference gaps.
 */

export * from "./types";
export * from "./errors";
export { BENCHMARK_LIBRARY_VERSION, loadBenchmarkLibraryConfiguration } from "./configLoader";
export {
  BenchmarkRepository,
  getBenchmarkRepository,
  resetBenchmarkRepositoryForTests,
} from "./BenchmarkRepository";
export { BenchmarkSelector } from "./BenchmarkSelector";
export type {
  BenchmarkSelectionInput,
  BenchmarkSelectionResult,
  RejectedBenchmarkCandidate,
} from "./BenchmarkSelector";
export { BenchmarkInterpreter, parseThresholdBoundary } from "./BenchmarkInterpreter";
export type {
  BenchmarkClassification,
  BenchmarkInterpretationResult,
  InterpretationStatus,
  ThresholdBoundary,
} from "./BenchmarkInterpreter";
export { benchmarkLibraryLogger } from "./logging";
export type { LogLevel, LogFields } from "./logging";
