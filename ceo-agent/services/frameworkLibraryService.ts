/**
 * Thin orchestration layer over the Business Framework Library.
 *
 * No HTTP/controller wiring here by design — the API surface (routes/,
 * controllers/) will be added separately once the platform's HTTP framework
 * is chosen. This module is what that future controller layer will call.
 */

import {
  FRAMEWORK_LIBRARY_VERSION,
  buildFrameworkExecutionContext,
  frameworkLibraryLogger,
  getFrameworkRepository,
  FrameworkSelector,
  RelationshipEngine,
  type BusinessCategory,
  type BusinessFramework,
  type FrameworkExecutionContext,
  type FrameworkSelectionInput,
  type FrameworkSelectionResult,
} from "../libraries/framework-library";

let selectorSingleton: FrameworkSelector | undefined;

function getSelector(): FrameworkSelector {
  if (!selectorSingleton) {
    const repository = getFrameworkRepository();
    const relationshipEngine = new RelationshipEngine(repository);
    selectorSingleton = new FrameworkSelector(repository, relationshipEngine);
  }
  return selectorSingleton;
}

/** Test-only hook: forces the selector (and, transitively, the repository) to rebuild on next call. */
export function resetFrameworkLibraryServiceForTests(): void {
  selectorSingleton = undefined;
}

/**
 * Selects the Primary/Supporting/Diagnostic frameworks for a CEO question
 * and logs the decision (Step 11: observability) without leaking enterprise
 * data — only framework IDs, confidence, and counts are logged.
 */
export function selectFrameworksForQuestion(input: FrameworkSelectionInput): FrameworkSelectionResult {
  const result = getSelector().select(input);

  frameworkLibraryLogger.info("framework_selected", {
    primaryFrameworkId: result.primaryFramework.frameworkId,
    matchedIntent: result.matchedIntent,
    confidence: result.confidence,
    supportingFrameworkIds: result.supportingFrameworks.map((f) => f.framework.frameworkId),
    diagnosticFrameworkIds: result.diagnosticFrameworks.map((f) => f.framework.frameworkId),
    missingRequiredKpiCount: result.missingData.missingRequiredKpis.length,
    missingRequiredDimensionCount: result.missingData.missingRequiredDimensions.length,
    libraryVersion: FRAMEWORK_LIBRARY_VERSION,
  });

  return result;
}

/** Selects frameworks and builds the structured, LLM-ready analysis context in one call. */
export function buildAnalysisContext(input: FrameworkSelectionInput): FrameworkExecutionContext {
  const selection = selectFrameworksForQuestion(input);
  return buildFrameworkExecutionContext(selection, input, FRAMEWORK_LIBRARY_VERSION);
}

export function getFramework(frameworkId: string): BusinessFramework {
  return getFrameworkRepository().getFrameworkById(frameworkId);
}

export function listFrameworksByCategory(category: BusinessCategory): readonly BusinessFramework[] {
  return getFrameworkRepository().getFrameworksByCategory(category);
}

export function listActiveFrameworks(): readonly BusinessFramework[] {
  return getFrameworkRepository().getActiveFrameworks();
}

export function searchFrameworks(query: string): readonly BusinessFramework[] {
  return getFrameworkRepository().searchFrameworks(query);
}
