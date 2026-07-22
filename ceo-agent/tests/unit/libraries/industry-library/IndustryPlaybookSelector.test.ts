import { buildIndustryLibraryConfiguration } from "../../../../libraries/industry-library/configLoader";
import { IndustryPlaybookRepository, getIndustryPlaybookRepository, resetIndustryPlaybookRepositoryForTests } from "../../../../libraries/industry-library/IndustryPlaybookRepository";
import { IndustryPlaybookSelector } from "../../../../libraries/industry-library/IndustryPlaybookSelector";
import { UnknownIndustryError } from "../../../../libraries/industry-library/errors";

/**
 * These tests exercise the selector against the REAL bundled configuration
 * (via the singleton repository) because Step 7 of the task specifies exact
 * required test cases by real playbook ID — a synthetic fixture would not
 * prove those IDs are actually reachable.
 */
describe("IndustryPlaybookSelector (bundled data — required business-acceptance cases)", () => {
  let selector: IndustryPlaybookSelector;

  beforeEach(() => {
    resetIndustryPlaybookRepositoryForTests();
    selector = new IndustryPlaybookSelector(getIndustryPlaybookRepository());
  });

  afterEach(() => {
    resetIndustryPlaybookRepositoryForTests();
  });

  it("Manufacturing + PROFITABILITY_DECLINE -> IPL-MFG-PROF-001", () => {
    const result = selector.select({ industry: "Manufacturing", detectedIntent: "PROFITABILITY_DECLINE" });
    expect(result.playbook.playbookId).toBe("IPL-MFG-PROF-001");
    expect(result.matchedIntent).toBe("PROFITABILITY_DECLINE");
    expect(result.confidence).toBeCloseTo(0.95);
  });

  it("Technology & SaaS + PROFITABILITY_DECLINE -> IPL-SAS-PROF-001", () => {
    const result = selector.select({ industry: "Technology & SaaS", detectedIntent: "PROFITABILITY_DECLINE" });
    expect(result.playbook.playbookId).toBe("IPL-SAS-PROF-001");
  });

  it("Retail & E-commerce + GROWTH_SLOWDOWN -> IPL-RET-GRW-001", () => {
    const result = selector.select({ industry: "Retail & E-commerce", detectedIntent: "GROWTH_SLOWDOWN" });
    expect(result.playbook.playbookId).toBe("IPL-RET-GRW-001");
  });

  it("Construction & Engineering + PROFITABILITY_DECLINE -> IPL-CNE-PROF-001", () => {
    const result = selector.select({ industry: "Construction & Engineering", detectedIntent: "PROFITABILITY_DECLINE" });
    expect(result.playbook.playbookId).toBe("IPL-CNE-PROF-001");
  });

  describe("Banking & Financial Services has 2 Risk & Governance playbooks — intent disambiguates them", () => {
    it("businessCategory alone (no intent) deterministically picks the higher-priority one: IPL-BNK-RSK-001 (High) over IPL-BNK-CAR-001 (Medium)", () => {
      const result = selector.select({ industry: "Banking & Financial Services", businessCategory: "Risk & Governance" });
      expect(result.playbook.playbookId).toBe("IPL-BNK-RSK-001");
      expect(result.selectionReason.some((r) => r.includes("2 playbooks share this category"))).toBe(true);
    });

    it('detectedIntent "CAPITAL_COMPLIANCE_RISK" selects the capital-adequacy playbook: IPL-BNK-CAR-001', () => {
      const result = selector.select({ industry: "Banking & Financial Services", detectedIntent: "CAPITAL_COMPLIANCE_RISK" });
      expect(result.playbook.playbookId).toBe("IPL-BNK-CAR-001");
    });

    it('detectedIntent "ENTERPRISE_RISK_ASSESSMENT" selects the enterprise-risk playbook: IPL-BNK-RSK-001', () => {
      const result = selector.select({ industry: "Banking & Financial Services", detectedIntent: "ENTERPRISE_RISK_ASSESSMENT" });
      expect(result.playbook.playbookId).toBe("IPL-BNK-RSK-001");
    });
  });

  describe("IPL-MFG-GRW-001 unresolved framework reference", () => {
    it("is still selectable via Manufacturing + GROWTH_SLOWDOWN", () => {
      const result = selector.select({ industry: "Manufacturing", detectedIntent: "GROWTH_SLOWDOWN" });
      expect(result.playbook.playbookId).toBe("IPL-MFG-GRW-001");
    });

    it("has frameworkReferenceStatus unresolved_reference and a selectionReason WARNING naming the dangling BFL IDs", () => {
      const result = selector.select({ industry: "Manufacturing", detectedIntent: "GROWTH_SLOWDOWN" });
      expect(result.playbook.frameworkReferenceStatus).toBe("unresolved_reference");
      const warning = result.selectionReason.find((r) => r.startsWith("WARNING:"));
      expect(warning).toBeDefined();
      expect(warning).toContain("IPL-MFG-GRW-001");
      expect(warning).toContain("BFL-GRW-001");
      expect(warning).toContain("BFL-GRW-002");
    });
  });

  it("throws UnknownIndustryError for an industry with no configured playbooks", () => {
    expect(() => selector.select({ industry: "Not A Real Industry" })).toThrow(UnknownIndustryError);
  });
});

describe("IndustryPlaybookSelector (fixture data — precedence mechanics)", () => {
  const resolveAllFrameworkIds = () => true;

  function buildFixtureSelector(): IndustryPlaybookSelector {
    const config = buildIndustryLibraryConfiguration(
      {
        playbookMaster: [
          {
            playbookId: "IPL-TST-PROF-001",
            playbookName: "Test Profitability Diagnostic",
            industry: "Test Industry",
            subIndustry: "All",
            businessCategory: "Profitability",
            purpose: "Diagnose margin decline in a test.",
            triggerIntent: "TEST_PROFIT_DECLINE",
            triggerQuestions: ["Why is profitability declining?"],
            primaryFrameworkId: "BFL-PROF-001",
            supportingFrameworkIds: [],
            primaryKPIs: ["Revenue"],
            industrySpecificKPIs: [],
            requiredDimensions: [],
            industryDrivers: [],
            analysisSteps: [],
            diagnosticRules: [],
            dataRequirements: [],
            expectedOutput: [],
            relatedDecisionPlaybooks: [],
            relatedRiskAreas: [],
            priority: "Low",
            active: true,
            version: "1.0",
            frameworkReferenceStatus: "valid",
            unresolvedFrameworkReferences: [],
          },
          {
            playbookId: "IPL-TST-GRW-001",
            playbookName: "Test Growth Diagnostic",
            industry: "Test Industry",
            subIndustry: "All",
            businessCategory: "Growth",
            purpose: "Diagnose growth deceleration in a test.",
            triggerIntent: "TEST_GROWTH_SLOWDOWN",
            triggerQuestions: ["Why is growth slowing?"],
            primaryFrameworkId: "BFL-GRO-001",
            supportingFrameworkIds: [],
            primaryKPIs: ["Revenue Growth"],
            industrySpecificKPIs: [],
            requiredDimensions: [],
            industryDrivers: [],
            analysisSteps: [],
            diagnosticRules: [],
            dataRequirements: [],
            expectedOutput: [],
            relatedDecisionPlaybooks: [],
            relatedRiskAreas: [],
            priority: "High",
            active: true,
            version: "1.0",
            frameworkReferenceStatus: "valid",
            unresolvedFrameworkReferences: [],
          },
        ],
        triggerMap: [],
        kpiMap: [],
        driverMap: [],
        coverage: [],
      },
      resolveAllFrameworkIds,
    );
    return new IndustryPlaybookSelector(new IndustryPlaybookRepository(config));
  }

  it("falls back to keyword matching when no intent or category is given", () => {
    const selector = buildFixtureSelector();
    const result = selector.select({ industry: "Test Industry", userQuestion: "Why is growth slowing this quarter?" });
    expect(result.playbook.playbookId).toBe("IPL-TST-GRW-001");
    expect(result.confidence).toBeGreaterThan(0.3);
    expect(result.confidence).toBeLessThan(0.95);
  });

  it("falls back to the highest-priority playbook in the industry when nothing else matches", () => {
    const selector = buildFixtureSelector();
    const result = selector.select({ industry: "Test Industry" });
    expect(result.playbook.playbookId).toBe("IPL-TST-GRW-001"); // priority High beats Low
    expect(result.confidence).toBeCloseTo(0.2);
  });
});
