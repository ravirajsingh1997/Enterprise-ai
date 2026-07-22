import type { FrameworkRepository } from "./FrameworkRepository";
import type { RelationshipEngine } from "./RelationshipEngine";
import type { BusinessCategory, BusinessFramework } from "./types";

/** Fallback framework used when no intent, category, or question keyword yields a match. */
const GENERAL_DIAGNOSTIC_FRAMEWORK_ID = "BFL-CROSS-001";

/** Combined cap on supporting + diagnostic frameworks per selection (README rule of thumb: 1 primary + 0-2 others). */
const MAX_RELATED_FRAMEWORKS = 2;

const PRIORITY_WEIGHT: Record<BusinessFramework["priority"], number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

export interface FrameworkSelectionInput {
  readonly userQuestion: string;
  /** SCREAMING_SNAKE_CASE trigger intent from the Intent Engine, e.g. "PROFITABILITY_DECLINE". */
  readonly detectedIntent?: string;
  readonly businessCategory?: BusinessCategory;
  /**
   * Canonical KPI names known to be available for this question (from the
   * KPI Library / Planning Engine). Omit if KPI availability has not been
   * checked yet — omitting suppresses the KPI-availability confidence
   * penalty rather than treating everything as missing.
   */
  readonly availableKpis?: readonly string[];
  readonly availableDimensions?: readonly string[];
  readonly industry?: string;
  readonly decisionContext?: string;
}

export interface MissingDataReport {
  readonly missingRequiredKpis: readonly string[];
  readonly missingRequiredDimensions: readonly string[];
}

export interface SelectedFrameworkRef {
  readonly framework: BusinessFramework;
  readonly reason: string;
}

export interface FrameworkSelectionResult {
  readonly primaryFramework: BusinessFramework;
  readonly supportingFrameworks: readonly SelectedFrameworkRef[];
  readonly diagnosticFrameworks: readonly SelectedFrameworkRef[];
  /** Ordered, human-readable explanation of every decision made during selection. */
  readonly selectionReason: readonly string[];
  /** 0 (no confidence) to 1 (exact, fully-provisioned match). */
  readonly confidence: number;
  readonly missingData: MissingDataReport;
  readonly matchedIntent?: string;
}

interface QuestionMatch {
  readonly framework: BusinessFramework;
  readonly score: number;
}

interface PrimaryResolution {
  readonly primary: BusinessFramework;
  readonly matchedIntent?: string;
  readonly baseConfidence: number;
  readonly triggerSupportingIds: readonly string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((token) => token.length > 2),
  );
}

function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Deterministic, explainable Framework Selector (Step 5 of the library
 * spec). Selection is entirely rule/configuration-driven — no LLM call is
 * made here. Precedence, highest to lowest:
 *
 *   1. Exact Trigger Intent match against Framework_Trigger_Map
 *   2. Business Category match, ranked by framework Priority then KPI overlap
 *   3. Free-text keyword overlap against each framework's Trigger Questions
 *   4. General-purpose diagnostic fallback (MECE Root Cause Tree)
 *
 * KPI availability, dimension availability, and industry applicability
 * never eliminate a candidate outright in v1.0 (the underlying data is too
 * sparse for that to be safe) — they lower `confidence` and populate
 * `missingData` so the Planning Engine can decide whether to ask for more
 * data before proceeding.
 */
export class FrameworkSelector {
  constructor(
    private readonly repository: FrameworkRepository,
    private readonly relationshipEngine: RelationshipEngine,
  ) {}

  select(input: FrameworkSelectionInput): FrameworkSelectionResult {
    const reasons: string[] = [];
    const { primary, matchedIntent, baseConfidence, triggerSupportingIds } = this.resolvePrimary(input, reasons);

    const missingData = this.computeMissingData(primary, input);
    const { supporting, diagnostic } = this.resolveRelated(primary, triggerSupportingIds, reasons);

    let confidence = baseConfidence;

    if (input.industry) {
      const industryMatches = this.repository
        .getFrameworksByIndustry(input.industry)
        .some((f) => f.frameworkId === primary.frameworkId);
      if (!industryMatches) {
        confidence -= 0.15;
        reasons.push(
          `Industry "${input.industry}" is not explicitly covered by Applicable Industries ("${primary.applicableIndustries}"); confidence reduced.`,
        );
      }
    }

    if (missingData.missingRequiredKpis.length > 0) {
      confidence -= Math.min(missingData.missingRequiredKpis.length * 0.1, 0.4);
      reasons.push(
        `Missing ${missingData.missingRequiredKpis.length} required KPI(s) for ${primary.frameworkId}: ${missingData.missingRequiredKpis.join(", ")}.`,
      );
    }

    if (missingData.missingRequiredDimensions.length > 0) {
      confidence -= Math.min(missingData.missingRequiredDimensions.length * 0.05, 0.2);
      reasons.push(
        `Missing ${missingData.missingRequiredDimensions.length} required dimension(s) for ${primary.frameworkId}: ${missingData.missingRequiredDimensions.join(", ")}.`,
      );
    }

    return {
      primaryFramework: primary,
      supportingFrameworks: supporting,
      diagnosticFrameworks: diagnostic,
      selectionReason: reasons,
      confidence: clamp(confidence, 0, 1),
      missingData,
      matchedIntent,
    };
  }

  private resolvePrimary(input: FrameworkSelectionInput, reasons: string[]): PrimaryResolution {
    const question = (input.userQuestion ?? "").trim();

    if (input.detectedIntent) {
      const triggerRows = this.repository.getTriggerMapEntriesByIntent(input.detectedIntent);
      const primaryId = triggerRows[0]?.primaryFrameworkId;
      const primary = primaryId ? this.repository.findFrameworkById(primaryId) : undefined;
      if (primary?.active) {
        reasons.push(
          `Trigger Intent "${input.detectedIntent}" matched Framework_Trigger_Map exactly -> ${primary.frameworkId} (${primary.frameworkName}).`,
        );
        return {
          primary,
          matchedIntent: input.detectedIntent,
          baseConfidence: 0.95,
          triggerSupportingIds: triggerRows[0]?.supportingFrameworkIds ?? [],
        };
      }
      reasons.push(
        `Trigger Intent "${input.detectedIntent}" was not recognized in Framework_Trigger_Map; falling back to category/question matching.`,
      );
    }

    if (input.businessCategory) {
      const candidates = this.repository.getFrameworksByCategory(input.businessCategory);
      if (candidates.length > 0) {
        const primary = this.rankByPriorityAndKpiOverlap(candidates, input.availableKpis ?? [])[0]!;
        reasons.push(
          `No exact intent match; selected the highest-priority framework in Business Category "${input.businessCategory}" -> ${primary.frameworkId} (${primary.frameworkName}).`,
        );
        return { primary, matchedIntent: undefined, baseConfidence: 0.7, triggerSupportingIds: [] };
      }
    }

    if (question.length > 0) {
      const matches = this.matchByQuestionText(question);
      if (matches.length > 0 && matches[0]!.score > 0) {
        const best = matches[0]!;
        reasons.push(
          `No intent or category provided; matched question text to ${best.framework.frameworkId} (${best.framework.frameworkName}) via keyword overlap with its Trigger Questions (similarity ${best.score.toFixed(2)}).`,
        );
        return {
          primary: best.framework,
          matchedIntent: undefined,
          baseConfidence: clamp(0.3 + best.score * 0.4, 0.3, 0.65),
          triggerSupportingIds: [],
        };
      }
    }

    const fallback = this.repository.getFrameworkById(GENERAL_DIAGNOSTIC_FRAMEWORK_ID);
    reasons.push(
      `No Trigger Intent, Business Category, or question keyword match was found; defaulting to the general-purpose diagnostic framework ${fallback.frameworkId} (${fallback.frameworkName}). Treat this as a low-confidence selection.`,
    );
    return { primary: fallback, matchedIntent: undefined, baseConfidence: 0.2, triggerSupportingIds: [] };
  }

  private rankByPriorityAndKpiOverlap(
    candidates: readonly BusinessFramework[],
    availableKpis: readonly string[],
  ): readonly BusinessFramework[] {
    const available = new Set(availableKpis.map((k) => k.toLowerCase()));
    const overlapCount = (framework: BusinessFramework): number =>
      framework.primaryKpis.filter((kpi) => available.has(kpi.toLowerCase())).length;

    return [...candidates].sort((a, b) => {
      const priorityDelta = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (priorityDelta !== 0) return priorityDelta;
      const overlapDelta = overlapCount(b) - overlapCount(a);
      if (overlapDelta !== 0) return overlapDelta;
      return a.frameworkId.localeCompare(b.frameworkId);
    });
  }

  private matchByQuestionText(question: string): readonly QuestionMatch[] {
    const questionTokens = tokenize(question);
    const matches: QuestionMatch[] = this.repository.getActiveFrameworks().map((framework) => {
      const bestQuestionScore = Math.max(
        0,
        ...framework.triggerQuestions.map((q) => jaccard(questionTokens, tokenize(q))),
      );
      const nameScore = jaccard(questionTokens, tokenize(framework.frameworkName)) * 0.5;
      const purposeScore = jaccard(questionTokens, tokenize(framework.purpose)) * 0.25;
      return { framework, score: Math.max(bestQuestionScore, nameScore, purposeScore) };
    });

    return matches
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score || a.framework.frameworkId.localeCompare(b.framework.frameworkId));
  }

  private computeMissingData(primary: BusinessFramework, input: FrameworkSelectionInput): MissingDataReport {
    const missingRequiredKpis =
      input.availableKpis === undefined ? [] : this.findMissingRequiredKpis(primary, input.availableKpis);

    const missingRequiredDimensions =
      input.availableDimensions === undefined
        ? []
        : this.findMissingRequiredDimensions(primary, input.availableDimensions);

    return { missingRequiredKpis, missingRequiredDimensions };
  }

  private findMissingRequiredKpis(primary: BusinessFramework, availableKpis: readonly string[]): string[] {
    const available = new Set(availableKpis.map((k) => k.toLowerCase()));
    return this.repository
      .getKpiRequirements(primary.frameworkId)
      .filter((row) => row.requirement === "Required" && !available.has(row.kpiName.toLowerCase()))
      .map((row) => row.kpiName);
  }

  private findMissingRequiredDimensions(primary: BusinessFramework, availableDimensions: readonly string[]): string[] {
    const available = new Set(availableDimensions.map((d) => d.toLowerCase()));
    return primary.requiredDimensions.filter((dimension) => !available.has(dimension.toLowerCase()));
  }

  private resolveRelated(
    primary: BusinessFramework,
    triggerSupportingIds: readonly string[],
    reasons: string[],
  ): { supporting: SelectedFrameworkRef[]; diagnostic: SelectedFrameworkRef[] } {
    const supporting: SelectedFrameworkRef[] = [];
    const diagnostic: SelectedFrameworkRef[] = [];
    const used = new Set<string>([primary.frameworkId]);
    const remainingSlots = () => MAX_RELATED_FRAMEWORKS - (supporting.length + diagnostic.length);

    for (const id of triggerSupportingIds) {
      if (remainingSlots() <= 0) break;
      if (used.has(id)) continue;
      const framework = this.repository.findFrameworkById(id);
      if (!framework?.active) continue;
      supporting.push({
        framework,
        reason: "Declared as a Supporting Framework ID for this Trigger Intent in Framework_Trigger_Map.",
      });
      used.add(id);
    }

    if (remainingSlots() > 0) {
      const related = this.relationshipEngine.getRelatedFrameworksByType(primary.frameworkId);
      for (const r of related.diagnostic) {
        if (remainingSlots() <= 0) break;
        if (used.has(r.framework.frameworkId)) continue;
        diagnostic.push({
          framework: r.framework,
          reason: `Diagnostic relationship from Framework_Relationships: ${r.relationship.usageCondition}`,
        });
        used.add(r.framework.frameworkId);
      }
    }

    if (supporting.length === 0 && diagnostic.length === 0) {
      reasons.push(
        `No Supporting or Diagnostic frameworks were attached (none configured for ${primary.frameworkId}, or the ${MAX_RELATED_FRAMEWORKS}-framework combination cap was already reached).`,
      );
    }

    return { supporting, diagnostic };
  }
}
