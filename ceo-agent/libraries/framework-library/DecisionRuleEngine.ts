import { DecisionRuleEvaluationError } from "./errors";

/**
 * Safe, structured Decision Rule evaluator (Step 8 of the library spec).
 *
 * This is a general-purpose primitive: it evaluates IF/THEN-style
 * conditions over a plain fact map using a fixed set of comparison
 * operators and AND/OR/NOT composition. There is no `eval`, no dynamic code
 * execution, and no arbitrary scripting — every condition is data, so it can
 * be authored, versioned, and validated the same way as the rest of the
 * library configuration.
 *
 * The v1.0 Framework_Master "Decision Rules" column is authored as prose
 * (e.g. "IF EBITDA Margin declines AND Revenue Growth is positive, THEN
 * investigate..."), not as structured conditions — deliberately: turning
 * ambiguous natural language into precise thresholds without real
 * configured cutoffs would fabricate false precision. That prose is exposed
 * verbatim to the LLM reasoning layer as structured *reasoning instructions*
 * via FrameworkExecutionContext (see Step 7) — the LLM interprets it, this
 * engine never executes it. This engine becomes directly useful once a
 * framework defines real structured rules (e.g. a v1.1 threshold set loaded
 * from configuration), and is fully testable today with synthetic rules.
 */

export type ComparisonOperator = "eq" | "neq" | "gt" | "gte" | "lt" | "lte";

export interface FactComparisonCondition {
  readonly type: "comparison";
  readonly fact: string;
  readonly operator: ComparisonOperator;
  readonly value: number | string | boolean;
}

export interface FactBooleanCondition {
  readonly type: "boolean";
  readonly fact: string;
  readonly equals: boolean;
}

export type LeafCondition = FactComparisonCondition | FactBooleanCondition;

export interface AndCondition {
  readonly type: "and";
  readonly conditions: readonly RuleCondition[];
}

export interface OrCondition {
  readonly type: "or";
  readonly conditions: readonly RuleCondition[];
}

export interface NotCondition {
  readonly type: "not";
  readonly condition: RuleCondition;
}

export type RuleCondition = LeafCondition | AndCondition | OrCondition | NotCondition;

export type FactValue = number | string | boolean | undefined;
export type FactMap = Readonly<Record<string, FactValue>>;

export interface DecisionRuleDefinition {
  readonly id: string;
  readonly description: string;
  readonly condition: RuleCondition;
  /** Human-readable signal to surface when the rule matches, e.g. "investigate Gross Margin, COGS, OPEX". */
  readonly signal: string;
}

export interface RuleEvaluationResult {
  readonly ruleId: string;
  readonly matched: boolean;
  readonly signal?: string;
  /** Facts the condition referenced that were absent from the supplied FactMap. A missing fact makes the rule not-match, never throws. */
  readonly missingFacts: readonly string[];
}

function evaluateLeaf(condition: LeafCondition, facts: FactMap, missingFacts: Set<string>): boolean {
  const value = facts[condition.fact];
  if (value === undefined) {
    missingFacts.add(condition.fact);
    return false;
  }

  if (condition.type === "boolean") {
    return Boolean(value) === condition.equals;
  }

  const { operator } = condition;
  if (operator === "eq") return value === condition.value;
  if (operator === "neq") return value !== condition.value;

  if (typeof value !== "number" || typeof condition.value !== "number") {
    throw new DecisionRuleEvaluationError(
      `Comparison operator "${operator}" on fact "${condition.fact}" requires numeric operands, got ${typeof value} and ${typeof condition.value}`,
    );
  }

  switch (operator) {
    case "gt":
      return value > condition.value;
    case "gte":
      return value >= condition.value;
    case "lt":
      return value < condition.value;
    case "lte":
      return value <= condition.value;
  }
}

/** Evaluates one structured condition tree against a fact map. Never throws for missing facts; throws {@link DecisionRuleEvaluationError} only for malformed comparisons. */
export function evaluateCondition(condition: RuleCondition, facts: FactMap, missingFacts: Set<string> = new Set()): boolean {
  switch (condition.type) {
    case "comparison":
    case "boolean":
      return evaluateLeaf(condition, facts, missingFacts);
    case "and":
      // eslint-disable-next-line no-case-declarations
      const andResults = condition.conditions.map((c) => evaluateCondition(c, facts, missingFacts));
      return andResults.every(Boolean);
    case "or":
      // eslint-disable-next-line no-case-declarations
      const orResults = condition.conditions.map((c) => evaluateCondition(c, facts, missingFacts));
      return orResults.some(Boolean);
    case "not":
      return !evaluateCondition(condition.condition, facts, missingFacts);
  }
}

/**
 * Evaluates a set of structured Decision Rules against one fact map,
 * returning a result per rule. This is the entry point callers should use;
 * {@link evaluateCondition} is exported for direct unit testing of
 * individual condition trees.
 */
export function evaluateRuleSet(
  rules: readonly DecisionRuleDefinition[],
  facts: FactMap,
): readonly RuleEvaluationResult[] {
  return rules.map((rule) => {
    const missingFacts = new Set<string>();
    const matched = evaluateCondition(rule.condition, facts, missingFacts);
    return {
      ruleId: rule.id,
      matched,
      signal: matched ? rule.signal : undefined,
      missingFacts: [...missingFacts],
    };
  });
}
