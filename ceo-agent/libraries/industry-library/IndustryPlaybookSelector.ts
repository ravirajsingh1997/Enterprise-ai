import type { IndustryPlaybookRepository } from "./IndustryPlaybookRepository";
import type { IndustryPlaybook, PlaybookSelectionInput, PlaybookSelectionResult } from "./types";

const PRIORITY_WEIGHT: Record<IndustryPlaybook["priority"], number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

interface QuestionMatch {
  readonly playbook: IndustryPlaybook;
  readonly score: number;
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
 * Deterministic, explainable Industry Playbook Selector. Mirrors
 * libraries/framework-library/FrameworkSelector.ts's precedence model, scoped
 * to a single industry (industry is a required input — this library has no
 * cross-industry "general" playbook to fall back to). No LLM call is made
 * here. Precedence, highest to lowest:
 *
 *   1. Exact Trigger Intent match within the industry -> confidence 0.95
 *   2. Business Category match within the industry, ranked by playbook
 *      Priority then Playbook ID for determinism -> confidence 0.7
 *      (Risk & Governance has 2 playbooks per industry, so intent matching
 *      should be preferred whenever it is available.)
 *   3. Free-text keyword overlap (Jaccard) against the industry's active
 *      playbooks' Trigger Questions / name / purpose -> confidence 0.3-0.65
 *   4. Fallback: highest-priority active playbook in the industry ->
 *      confidence 0.2. Never throws for an unmatched question — only an
 *      unknown/empty industry throws (via the repository).
 *
 * Whenever the selected playbook's `frameworkReferenceStatus` is
 * "unresolved_reference", that is explicitly called out in
 * `selectionReason` so callers never silently follow a dangling Framework
 * ID.
 */
export class IndustryPlaybookSelector {
  constructor(private readonly repository: IndustryPlaybookRepository) {}

  select(input: PlaybookSelectionInput): PlaybookSelectionResult {
    const reasons: string[] = [];
    const industryPlaybooks = this.repository.requirePlaybooksByIndustry(input.industry);

    const { playbook, matchedIntent, baseConfidence } = this.resolvePlaybook(
      input,
      industryPlaybooks,
      reasons,
    );

    this.explainFrameworkReferenceStatus(playbook, reasons);

    return {
      playbook,
      matchedIntent,
      selectionReason: reasons,
      confidence: clamp(baseConfidence, 0, 1),
    };
  }

  private resolvePlaybook(
    input: PlaybookSelectionInput,
    industryPlaybooks: readonly IndustryPlaybook[],
    reasons: string[],
  ): { playbook: IndustryPlaybook; matchedIntent?: string; baseConfidence: number } {
    if (input.detectedIntent) {
      const matches = industryPlaybooks.filter((p) => p.triggerIntent === input.detectedIntent);
      if (matches.length > 0) {
        const playbook = this.rankByPriority(matches)[0]!;
        reasons.push(
          `Trigger Intent "${input.detectedIntent}" matched a playbook in industry "${input.industry}" exactly -> ${playbook.playbookId} (${playbook.playbookName}).`,
        );
        return { playbook, matchedIntent: input.detectedIntent, baseConfidence: 0.95 };
      }
      reasons.push(
        `Trigger Intent "${input.detectedIntent}" did not match any playbook in industry "${input.industry}"; falling back to category/question matching.`,
      );
    }

    if (input.businessCategory) {
      const matches = industryPlaybooks.filter((p) => p.businessCategory === input.businessCategory);
      if (matches.length > 0) {
        const playbook = this.rankByPriority(matches)[0]!;
        reasons.push(
          `No exact intent match; selected the highest-priority playbook in Business Category "${input.businessCategory}" for industry "${input.industry}" -> ${playbook.playbookId} (${playbook.playbookName}).` +
            (matches.length > 1
              ? ` Note: ${matches.length} playbooks share this category in this industry — a detectedIntent would disambiguate more precisely.`
              : ""),
        );
        return { playbook, matchedIntent: undefined, baseConfidence: 0.7 };
      }
    }

    const question = (input.userQuestion ?? "").trim();
    if (question.length > 0) {
      const matches = this.matchByQuestionText(question, industryPlaybooks);
      if (matches.length > 0 && matches[0]!.score > 0) {
        const best = matches[0]!;
        reasons.push(
          `No intent or category provided; matched question text to ${best.playbook.playbookId} (${best.playbook.playbookName}) via keyword overlap with its Trigger Questions (similarity ${best.score.toFixed(2)}).`,
        );
        return {
          playbook: best.playbook,
          matchedIntent: undefined,
          baseConfidence: clamp(0.3 + best.score * 0.4, 0.3, 0.65),
        };
      }
    }

    const fallback = this.rankByPriority(industryPlaybooks)[0]!;
    reasons.push(
      `No Trigger Intent, Business Category, or question keyword match was found for industry "${input.industry}"; defaulting to the highest-priority playbook ${fallback.playbookId} (${fallback.playbookName}). Treat this as a low-confidence selection.`,
    );
    return { playbook: fallback, matchedIntent: undefined, baseConfidence: 0.2 };
  }

  private rankByPriority(candidates: readonly IndustryPlaybook[]): readonly IndustryPlaybook[] {
    return [...candidates].sort((a, b) => {
      const priorityDelta = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (priorityDelta !== 0) return priorityDelta;
      return a.playbookId.localeCompare(b.playbookId);
    });
  }

  private matchByQuestionText(
    question: string,
    candidates: readonly IndustryPlaybook[],
  ): readonly QuestionMatch[] {
    const questionTokens = tokenize(question);
    const matches: QuestionMatch[] = candidates
      .filter((p) => p.active)
      .map((playbook) => {
        const bestQuestionScore = Math.max(
          0,
          ...playbook.triggerQuestions.map((q) => jaccard(questionTokens, tokenize(q))),
        );
        const nameScore = jaccard(questionTokens, tokenize(playbook.playbookName)) * 0.5;
        const purposeScore = jaccard(questionTokens, tokenize(playbook.purpose)) * 0.25;
        return { playbook, score: Math.max(bestQuestionScore, nameScore, purposeScore) };
      });

    return matches
      .filter((m) => m.score > 0)
      .sort((a, b) => b.score - a.score || a.playbook.playbookId.localeCompare(b.playbook.playbookId));
  }

  private explainFrameworkReferenceStatus(playbook: IndustryPlaybook, reasons: string[]): void {
    if (playbook.frameworkReferenceStatus !== "unresolved_reference") return;
    const fields = playbook.unresolvedFrameworkReferences
      .map((ref) => `${ref.field} "${ref.referencedId}"`)
      .join(", ");
    reasons.push(
      `WARNING: ${playbook.playbookId} has an unresolved Business Framework Library reference (${fields}). The playbook is still selectable, but the downstream framework lookup for that field will not resolve.`,
    );
  }
}
