/**
 * Thin orchestration layer over the Industry Playbook Library — the single
 * public entry point other parts of the CEO Agent should import from. No
 * direct JSON or repository access from outside this module.
 *
 * No HTTP/controller wiring here by design, mirroring
 * services/frameworkLibraryService.ts.
 */

import {
  INDUSTRY_LIBRARY_VERSION,
  IndustryPlaybookSelector,
  getIndustryPlaybookRepository,
  industryLibraryLogger,
  type IndustryCoverageEntry,
  type IndustryPlaybook,
  type PlaybookSelectionInput,
  type PlaybookSelectionResult,
} from "../libraries/industry-library";

let selectorSingleton: IndustryPlaybookSelector | undefined;

function getSelector(): IndustryPlaybookSelector {
  if (!selectorSingleton) {
    selectorSingleton = new IndustryPlaybookSelector(getIndustryPlaybookRepository());
  }
  return selectorSingleton;
}

/** Test-only hook: forces the selector (and, transitively, the repository) to rebuild on next call. */
export function resetIndustryPlaybookLibraryServiceForTests(): void {
  selectorSingleton = undefined;
}

/**
 * Selects the industry playbook for a CEO question and logs the decision
 * without leaking enterprise data — only playbook ID, confidence, and
 * framework-reference status are logged.
 */
export function selectPlaybookForQuestion(input: PlaybookSelectionInput): PlaybookSelectionResult {
  const result = getSelector().select(input);

  industryLibraryLogger.info("industry_playbook_selected", {
    playbookId: result.playbook.playbookId,
    industry: result.playbook.industry,
    matchedIntent: result.matchedIntent,
    confidence: result.confidence,
    frameworkReferenceStatus: result.playbook.frameworkReferenceStatus,
    libraryVersion: INDUSTRY_LIBRARY_VERSION,
  });

  return result;
}

export function getPlaybook(playbookId: string): IndustryPlaybook {
  return getIndustryPlaybookRepository().getPlaybookById(playbookId);
}

export function listPlaybooksByIndustry(industry: string): readonly IndustryPlaybook[] {
  return getIndustryPlaybookRepository().getPlaybooksByIndustry(industry);
}

export function listActivePlaybooks(): readonly IndustryPlaybook[] {
  return getIndustryPlaybookRepository().getActivePlaybooks();
}

export function searchPlaybooks(query: string, industry?: string): readonly IndustryPlaybook[] {
  return getIndustryPlaybookRepository().searchPlaybooks(query, industry);
}

export function getIndustryCoverage(industry?: string): readonly IndustryCoverageEntry[] {
  return getIndustryPlaybookRepository().getCoverage(industry);
}

/** Non-fatal issues found while loading the library — currently only unresolved Framework ID references. */
export function getIndustryLibraryLoadWarnings(): readonly string[] {
  return getIndustryPlaybookRepository().loadWarnings;
}
