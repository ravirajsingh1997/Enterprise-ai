import {
  buildAnalysisContext,
  getFramework,
  listActiveFrameworks,
  listFrameworksByCategory,
  resetFrameworkLibraryServiceForTests,
  searchFrameworks,
  selectFrameworksForQuestion,
} from "../../../services/frameworkLibraryService";
import { resetFrameworkRepositoryForTests } from "../../../libraries/framework-library/FrameworkRepository";
import { FrameworkNotFoundError } from "../../../libraries/framework-library/errors";

afterEach(() => {
  resetFrameworkLibraryServiceForTests();
  resetFrameworkRepositoryForTests();
});

describe("frameworkLibraryService", () => {
  it("getFramework returns a known framework and throws for an unknown one", () => {
    expect(getFramework("BFL-PROF-001").frameworkName).toBe("Profitability Driver Tree");
    expect(() => getFramework("BFL-NOPE")).toThrow(FrameworkNotFoundError);
  });

  it("listActiveFrameworks returns all 37 bundled frameworks", () => {
    expect(listActiveFrameworks()).toHaveLength(37);
  });

  it("listFrameworksByCategory filters correctly", () => {
    const financialHealth = listFrameworksByCategory("Financial Health");
    expect(financialHealth).toHaveLength(4);
    expect(financialHealth.every((f) => f.category === "Financial Health")).toBe(true);
  });

  it("searchFrameworks finds frameworks by keyword", () => {
    const results = searchFrameworks("churn");
    expect(results.map((f) => f.frameworkId)).toContain("BFL-CUST-003");
  });

  it("selectFrameworksForQuestion delegates to the selector and returns an explainable result", () => {
    const result = selectFrameworksForQuestion({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    expect(result.primaryFramework.frameworkId).toBe("BFL-PROF-001");
    expect(result.selectionReason.length).toBeGreaterThan(0);
  });

  it("buildAnalysisContext produces a structured, LLM-ready context for the Profitability Driver Tree", () => {
    const context = buildAnalysisContext({
      userQuestion: "Why is our profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
      availableKpis: ["Revenue", "Gross Margin", "EBITDA Margin", "OPEX"],
    });

    expect(context.primaryFramework.frameworkId).toBe("BFL-PROF-001");
    expect(context.primaryFramework.decisionRules.length).toBeGreaterThan(0);
    expect(context.selectedKpis).toEqual(expect.arrayContaining(["Revenue", "Gross Margin", "EBITDA Margin", "OPEX"]));
    expect(context.missingData.missingRequiredKpis).toEqual([]);
    expect(context.libraryVersion).toBe("1.0.0");
    expect(context.confidence).toBeGreaterThan(0);
    // Supporting frameworks declared for this intent should be summarized too.
    const supportingIds = context.supportingFrameworks.map((f) => f.frameworkId);
    expect(supportingIds).toEqual(expect.arrayContaining(["BFL-CROSS-001", "BFL-PROF-003"]));
  });

  it("reuses the same selector/repository across calls until reset", () => {
    const a = selectFrameworksForQuestion({ userQuestion: "Why is our profitability declining?", detectedIntent: "PROFITABILITY_DECLINE" });
    const b = selectFrameworksForQuestion({ userQuestion: "Why is our profitability declining?", detectedIntent: "PROFITABILITY_DECLINE" });
    expect(a.primaryFramework).toBe(b.primaryFramework);
  });
});
