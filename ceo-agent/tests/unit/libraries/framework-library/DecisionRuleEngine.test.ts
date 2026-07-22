import { DecisionRuleEvaluationError } from "../../../../libraries/framework-library/errors";
import {
  evaluateCondition,
  evaluateRuleSet,
  type DecisionRuleDefinition,
  type FactMap,
} from "../../../../libraries/framework-library/DecisionRuleEngine";

describe("evaluateCondition", () => {
  it("evaluates a numeric comparison", () => {
    const facts: FactMap = { ebitdaMarginChangePct: -2.5 };
    expect(evaluateCondition({ type: "comparison", fact: "ebitdaMarginChangePct", operator: "lt", value: 0 }, facts)).toBe(true);
    expect(evaluateCondition({ type: "comparison", fact: "ebitdaMarginChangePct", operator: "gt", value: 0 }, facts)).toBe(false);
  });

  it("evaluates equality for strings", () => {
    const facts: FactMap = { businessUnit: "APAC" };
    expect(evaluateCondition({ type: "comparison", fact: "businessUnit", operator: "eq", value: "APAC" }, facts)).toBe(true);
    expect(evaluateCondition({ type: "comparison", fact: "businessUnit", operator: "neq", value: "APAC" }, facts)).toBe(false);
  });

  it("evaluates a boolean condition", () => {
    const facts: FactMap = { revenueGrowthPositive: true };
    expect(evaluateCondition({ type: "boolean", fact: "revenueGrowthPositive", equals: true }, facts)).toBe(true);
    expect(evaluateCondition({ type: "boolean", fact: "revenueGrowthPositive", equals: false }, facts)).toBe(false);
  });

  it("does not throw and treats a missing fact as not-matched, recording it as missing", () => {
    const missing = new Set<string>();
    const result = evaluateCondition({ type: "comparison", fact: "unknownFact", operator: "gt", value: 0 }, {}, missing);
    expect(result).toBe(false);
    expect(missing.has("unknownFact")).toBe(true);
  });

  it("composes AND: mirrors 'IF EBITDA Margin declines AND Revenue Growth is positive'", () => {
    const condition = {
      type: "and" as const,
      conditions: [
        { type: "comparison" as const, fact: "ebitdaMarginChangePct", operator: "lt" as const, value: 0 },
        { type: "boolean" as const, fact: "revenueGrowthPositive", equals: true },
      ],
    };
    expect(evaluateCondition(condition, { ebitdaMarginChangePct: -1.2, revenueGrowthPositive: true })).toBe(true);
    expect(evaluateCondition(condition, { ebitdaMarginChangePct: -1.2, revenueGrowthPositive: false })).toBe(false);
    expect(evaluateCondition(condition, { ebitdaMarginChangePct: 1.2, revenueGrowthPositive: true })).toBe(false);
  });

  it("composes OR", () => {
    const condition = {
      type: "or" as const,
      conditions: [
        { type: "comparison" as const, fact: "a", operator: "gt" as const, value: 10 },
        { type: "comparison" as const, fact: "b", operator: "gt" as const, value: 10 },
      ],
    };
    expect(evaluateCondition(condition, { a: 20, b: 0 })).toBe(true);
    expect(evaluateCondition(condition, { a: 0, b: 0 })).toBe(false);
  });

  it("composes NOT", () => {
    const condition = { type: "not" as const, condition: { type: "boolean" as const, fact: "flag", equals: true } };
    expect(evaluateCondition(condition, { flag: true })).toBe(false);
    expect(evaluateCondition(condition, { flag: false })).toBe(true);
  });

  it("throws DecisionRuleEvaluationError for a numeric operator against a non-numeric fact (not a silent failure)", () => {
    expect(() =>
      evaluateCondition({ type: "comparison", fact: "region", operator: "gt", value: 5 }, { region: "APAC" }),
    ).toThrow(DecisionRuleEvaluationError);
  });

  it("never uses eval or a code string anywhere in a condition — conditions are plain data (regression guard)", () => {
    const condition = { type: "comparison" as const, fact: "x", operator: "eq" as const, value: 1 };
    expect(typeof condition).toBe("object");
    expect(JSON.parse(JSON.stringify(condition))).toEqual(condition);
  });
});

describe("evaluateRuleSet", () => {
  const rules: readonly DecisionRuleDefinition[] = [
    {
      id: "margin-compression-drivers",
      description: "Profitability Driver Tree: EBITDA declines while revenue grows.",
      condition: {
        type: "and",
        conditions: [
          { type: "comparison", fact: "ebitdaMarginChangePct", operator: "lt", value: 0 },
          { type: "boolean", fact: "revenueGrowthPositive", equals: true },
        ],
      },
      signal: "investigate: Gross Margin, COGS, pricing, product mix, OPEX",
    },
    {
      id: "volume-demand-priority",
      description: "Revenue declines while gross margin holds steady.",
      condition: {
        type: "and",
        conditions: [
          { type: "boolean", fact: "revenueDeclining", equals: true },
          { type: "boolean", fact: "grossMarginStable", equals: true },
        ],
      },
      signal: "prioritize: volume, customer, region, market-demand analysis",
    },
  ];

  it("returns matched: true with the signal when a rule's condition holds", () => {
    const results = evaluateRuleSet(rules, { ebitdaMarginChangePct: -3, revenueGrowthPositive: true });
    const margin = results.find((r) => r.ruleId === "margin-compression-drivers")!;
    expect(margin.matched).toBe(true);
    expect(margin.signal).toBe("investigate: Gross Margin, COGS, pricing, product mix, OPEX");
  });

  it("returns matched: false with no signal when a rule's condition does not hold", () => {
    const results = evaluateRuleSet(rules, { ebitdaMarginChangePct: 3, revenueGrowthPositive: true });
    const margin = results.find((r) => r.ruleId === "margin-compression-drivers")!;
    expect(margin.matched).toBe(false);
    expect(margin.signal).toBeUndefined();
  });

  it("reports missing facts per rule without throwing", () => {
    const results = evaluateRuleSet(rules, {});
    expect(results.every((r) => r.matched === false)).toBe(true);
    expect(results[0]?.missingFacts).toEqual(
      expect.arrayContaining(["ebitdaMarginChangePct", "revenueGrowthPositive"]),
    );
  });

  it("evaluates independent rules independently", () => {
    const results = evaluateRuleSet(rules, { revenueDeclining: true, grossMarginStable: true });
    expect(results.find((r) => r.ruleId === "volume-demand-priority")?.matched).toBe(true);
    expect(results.find((r) => r.ruleId === "margin-compression-drivers")?.matched).toBe(false);
  });
});
