import { getFrameworkRepository, resetFrameworkRepositoryForTests } from "../../../../libraries/framework-library/FrameworkRepository";
import { RelationshipEngine } from "../../../../libraries/framework-library/RelationshipEngine";
import { FrameworkSelector } from "../../../../libraries/framework-library/FrameworkSelector";

function buildSelector(): FrameworkSelector {
  const repository = getFrameworkRepository();
  return new FrameworkSelector(repository, new RelationshipEngine(repository));
}

describe("FrameworkSelector — core selection rules", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("selects the framework declared for an exact Trigger Intent match, with high confidence", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-PROF-001");
    expect(result.matchedIntent).toBe("PROFITABILITY_DECLINE");
    expect(result.confidence).toBeGreaterThanOrEqual(0.9);
    expect(result.selectionReason[0]).toMatch(/matched Framework_Trigger_Map exactly/);
  });

  it("falls back to Business Category ranking when no intent is provided, breaking priority ties deterministically", () => {
    // Growth has two High-priority frameworks (BFL-GRO-001, BFL-GRO-002); with no KPI
    // signal to break the tie, selection must be deterministic (by Framework ID).
    const result = buildSelector().select({
      userQuestion: "Tell me about growth.",
      businessCategory: "Growth",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-GRO-001");
    expect(result.matchedIntent).toBeUndefined();
    expect(result.confidence).toBeCloseTo(0.7, 5);
  });

  it("ranks category candidates by KPI overlap when priorities tie", () => {
    const result = buildSelector().select({
      userQuestion: "How are we tracking against growth targets?",
      businessCategory: "Growth",
      availableKpis: ["Revenue vs Plan", "Pipeline Coverage"], // only meaningful for BFL-GRO-002
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-GRO-002");
  });

  it("falls back to free-text keyword matching against Trigger Questions when no intent or category is given", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-PROF-001");
    expect(result.confidence).toBeLessThan(0.95);
    expect(result.confidence).toBeGreaterThan(0);
  });

  it("defaults to the general-purpose diagnostic framework for an empty question with no intent or category", () => {
    const result = buildSelector().select({ userQuestion: "" });
    expect(result.primaryFramework.frameworkId).toBe("BFL-CROSS-001");
    expect(result.confidence).toBeLessThan(0.5);
    expect(result.selectionReason.some((r) => r.includes("defaulting to the general-purpose diagnostic framework"))).toBe(true);
  });

  it("does not throw on an unrecognized intent and produces a low-confidence fallback selection", () => {
    const result = buildSelector().select({
      userQuestion: "asdkjaslkdj random text with no match",
      detectedIntent: "NOT_A_REAL_INTENT",
    });
    expect(result.primaryFramework).toBeDefined();
    expect(result.matchedIntent).toBeUndefined();
    expect(result.confidence).toBeLessThan(0.5);
    expect(result.selectionReason[0]).toMatch(/was not recognized/);
  });
});

describe("FrameworkSelector — KPI and dimension availability", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("reports no missing KPIs and keeps full confidence when all required KPIs are available", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
      availableKpis: ["Revenue", "Gross Margin", "EBITDA Margin", "OPEX"],
    });
    expect(result.missingData.missingRequiredKpis).toEqual([]);
    expect(result.confidence).toBeGreaterThanOrEqual(0.9);
  });

  it("reports missing required KPIs and reduces confidence, without failing selection", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
      availableKpis: ["Revenue"],
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-PROF-001");
    expect(result.missingData.missingRequiredKpis).toEqual(
      expect.arrayContaining(["Gross Margin", "EBITDA Margin", "OPEX"]),
    );
    expect(result.confidence).toBeLessThan(0.9);
  });

  it("does not penalize confidence or report missing KPIs when availableKpis is simply not provided", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    expect(result.missingData.missingRequiredKpis).toEqual([]);
    expect(result.confidence).toBeCloseTo(0.95, 5);
  });

  it("reports missing required dimensions when availableDimensions is provided and incomplete", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
      availableDimensions: ["Time"],
    });
    expect(result.missingData.missingRequiredDimensions.length).toBeGreaterThan(0);
  });
});

describe("FrameworkSelector — industry applicability", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("reduces confidence when the given industry is not covered by Applicable Industries", () => {
    const result = buildSelector().select({
      userQuestion: "Which businesses should we invest in, hold, or divest?",
      detectedIntent: "PORTFOLIO_REVIEW", // BFL-MKT-002, Applicable Industries: Multi-BU / Diversified Enterprises
      industry: "Healthcare",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-MKT-002");
    expect(result.confidence).toBeLessThan(0.95);
    expect(result.selectionReason.some((r) => r.includes('Industry "Healthcare"'))).toBe(true);
  });

  it("does not penalize confidence when the industry matches Applicable Industries", () => {
    const result = buildSelector().select({
      userQuestion: "Which businesses should we invest in, hold, or divest?",
      detectedIntent: "PORTFOLIO_REVIEW",
      industry: "Diversified Enterprises",
    });
    expect(result.confidence).toBeCloseTo(0.95, 5);
  });

  it("never penalizes a framework whose Applicable Industries is 'All'", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
      industry: "Any Industry Whatsoever",
    });
    expect(result.confidence).toBeCloseTo(0.95, 5);
  });
});

describe("FrameworkSelector — supporting/diagnostic frameworks and the combined cap", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("attaches the Trigger_Map-declared supporting frameworks for a matched intent", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    const supportingIds = result.supportingFrameworks.map((s) => s.framework.frameworkId);
    expect(supportingIds).toEqual(expect.arrayContaining(["BFL-CROSS-001", "BFL-PROF-003"]));
  });

  it("never returns more than 2 combined supporting + diagnostic frameworks", () => {
    const result = buildSelector().select({
      userQuestion: "Are we executing our strategy across all dimensions, not just financials?",
      detectedIntent: "STRATEGY_EXECUTION_TRACKING", // 2 declared supporting IDs, plus more relationships exist
    });
    expect(result.supportingFrameworks.length + result.diagnosticFrameworks.length).toBeLessThanOrEqual(2);
  });

  it("never includes the primary framework among its own supporting/diagnostic list", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    const allRelatedIds = [
      ...result.supportingFrameworks.map((s) => s.framework.frameworkId),
      ...result.diagnosticFrameworks.map((s) => s.framework.frameworkId),
    ];
    expect(allRelatedIds).not.toContain(result.primaryFramework.frameworkId);
  });

  it("fills remaining slots with Diagnostic relationships when Trigger_Map declares no/fewer supporting frameworks", () => {
    const result = buildSelector().select({
      userQuestion: "Why did our cash balance change?",
      detectedIntent: "LIQUIDITY_CONCERN", // supporting: BFL-FIN-001, BFL-FIN-004 (2 already) — sanity check cap holds
    });
    expect(result.supportingFrameworks.length + result.diagnosticFrameworks.length).toBeLessThanOrEqual(2);
  });
});

describe("FrameworkSelector — realistic CEO questions (business acceptance cases)", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("Case 1: 'Why is our profitability declining?' -> Profitability Driver Tree", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    expect(result.primaryFramework.frameworkName).toBe("Profitability Driver Tree");
  });

  it("Case 2: 'Should we enter the German market?' -> Market Attractiveness, with PESTEL/Porter's supporting", () => {
    const result = buildSelector().select({
      userQuestion: "Should we enter the German market?",
      detectedIntent: "MARKET_ENTRY_DECISION",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-MKT-004");
    expect(result.primaryFramework.frameworkName).toMatch(/Market Attractiveness/);
    const supportingIds = result.supportingFrameworks.map((s) => s.framework.frameworkId);
    expect(supportingIds).toEqual(expect.arrayContaining(["BFL-MKT-001", "BFL-MKT-003"])); // Porter's Five Forces, PESTEL
  });

  it("Case 3: 'Why is our cash position deteriorating despite revenue growth?' -> Cash Flow Bridge", () => {
    const result = buildSelector().select({
      userQuestion: "Why is our cash position deteriorating despite revenue growth?",
      detectedIntent: "LIQUIDITY_CONCERN",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-FIN-002");
    expect(result.primaryFramework.frameworkName).toBe("Cash Flow Bridge");
  });

  it("Case 4: 'Which business units should receive more investment?' -> Capital Allocation Framework", () => {
    const result = buildSelector().select({
      userQuestion: "Which business units should receive more investment?",
      detectedIntent: "CAPITAL_ALLOCATION_DECISION",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-INV-002");
    expect(result.primaryFramework.frameworkName).toBe("Capital Allocation Framework");
  });

  it("Case 5: 'What are the biggest strategic risks facing the company?' -> Enterprise Risk Assessment", () => {
    const result = buildSelector().select({
      userQuestion: "What are the biggest strategic risks facing the company?",
      detectedIntent: "ENTERPRISE_RISK_REVIEW",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-RISK-002");
    expect(result.primaryFramework.frameworkName).toBe("Enterprise Risk Assessment");
  });
});
