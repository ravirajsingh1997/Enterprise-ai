import type { FrameworkSelectionInput, FrameworkSelectionResult, MissingDataReport, SelectedFrameworkRef } from "./FrameworkSelector";
import type { BusinessFramework } from "./types";

export type FrameworkContextRole = "primary" | "supporting" | "diagnostic";

/** Everything the reasoning/LLM layer needs from one framework, without exposing the full domain object. */
export interface FrameworkContextSummary {
  readonly frameworkId: string;
  readonly frameworkName: string;
  readonly category: string;
  readonly purpose: string;
  readonly analysisMethod: string;
  readonly analysisLevel1: string;
  readonly analysisLevel2: string;
  readonly analysisLevel3: string;
  readonly requiredDimensions: readonly string[];
  readonly primaryKpis: readonly string[];
  readonly supportingKpis: readonly string[];
  /** Raw IF/THEN prose from Framework_Master — reasoning instructions for the LLM, not executable rules. */
  readonly decisionRules: readonly string[];
  readonly outputDefinition: readonly string[];
  readonly role: FrameworkContextRole;
  readonly selectionRationale: string;
}

/**
 * Structured, LLM-ready analysis context (Step 7 of the library spec). The
 * framework only supplies structured reasoning instructions here — no
 * free-form generation happens inside the library. The Analysis/Reasoning
 * Engine (outside this library) is responsible for prompting an LLM within
 * these constraints.
 */
export interface FrameworkExecutionContext {
  readonly question: string;
  readonly intent?: string;
  readonly primaryFramework: FrameworkContextSummary;
  readonly supportingFrameworks: readonly FrameworkContextSummary[];
  readonly diagnosticFrameworks: readonly FrameworkContextSummary[];
  /** Union of Primary KPIs declared across the selected frameworks, primary framework first. */
  readonly selectedKpis: readonly string[];
  readonly missingData: MissingDataReport;
  readonly industryContext?: string;
  readonly decisionContext?: string;
  readonly libraryVersion: string;
  readonly confidence: number;
  readonly selectionReason: readonly string[];
}

function summarize(ref: BusinessFramework, role: FrameworkContextRole, selectionRationale: string): FrameworkContextSummary {
  return {
    frameworkId: ref.frameworkId,
    frameworkName: ref.frameworkName,
    category: ref.category,
    purpose: ref.purpose,
    analysisMethod: ref.analysisMethod,
    analysisLevel1: ref.analysisLevel1,
    analysisLevel2: ref.analysisLevel2,
    analysisLevel3: ref.analysisLevel3,
    requiredDimensions: ref.requiredDimensions,
    primaryKpis: ref.primaryKpis,
    supportingKpis: ref.supportingKpis,
    decisionRules: ref.decisionRules,
    outputDefinition: ref.outputDefinition,
    role,
    selectionRationale,
  };
}

function summarizeRefs(refs: readonly SelectedFrameworkRef[], role: FrameworkContextRole): FrameworkContextSummary[] {
  return refs.map((ref) => summarize(ref.framework, role, ref.reason));
}

function unionKpis(summaries: readonly FrameworkContextSummary[]): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const summary of summaries) {
    for (const kpi of summary.primaryKpis) {
      const key = kpi.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(kpi);
      }
    }
  }
  return ordered;
}

/**
 * Builds the structured analysis context that downstream stages (Industry
 * Playbook, Benchmark, ERP Object Mapping, Decision Playbook, Risk, and
 * ultimately the LLM Analysis Engine) consume. Pure function of a
 * {@link FrameworkSelectionResult} — call this immediately after
 * {@link FrameworkSelector.select}.
 */
export function buildFrameworkExecutionContext(
  selection: FrameworkSelectionResult,
  input: FrameworkSelectionInput,
  libraryVersion: string,
): FrameworkExecutionContext {
  const primarySummary = summarize(
    selection.primaryFramework,
    "primary",
    selection.selectionReason[0] ?? "Selected as the primary framework.",
  );
  const supportingSummaries = summarizeRefs(selection.supportingFrameworks, "supporting");
  const diagnosticSummaries = summarizeRefs(selection.diagnosticFrameworks, "diagnostic");

  return {
    question: input.userQuestion,
    intent: selection.matchedIntent,
    primaryFramework: primarySummary,
    supportingFrameworks: supportingSummaries,
    diagnosticFrameworks: diagnosticSummaries,
    selectedKpis: unionKpis([primarySummary, ...supportingSummaries, ...diagnosticSummaries]),
    missingData: selection.missingData,
    industryContext: input.industry,
    decisionContext: input.decisionContext,
    libraryVersion,
    confidence: selection.confidence,
    selectionReason: selection.selectionReason,
  };
}
