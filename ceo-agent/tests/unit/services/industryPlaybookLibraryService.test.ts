import {
  getIndustryCoverage,
  getIndustryLibraryLoadWarnings,
  getPlaybook,
  listActivePlaybooks,
  listPlaybooksByIndustry,
  resetIndustryPlaybookLibraryServiceForTests,
  searchPlaybooks,
  selectPlaybookForQuestion,
} from "../../../services/industryPlaybookLibraryService";
import { resetIndustryPlaybookRepositoryForTests } from "../../../libraries/industry-library/IndustryPlaybookRepository";
import { PlaybookNotFoundError } from "../../../libraries/industry-library/errors";

afterEach(() => {
  resetIndustryPlaybookLibraryServiceForTests();
  resetIndustryPlaybookRepositoryForTests();
});

describe("industryPlaybookLibraryService", () => {
  it("getPlaybook returns a known playbook and throws for an unknown one", () => {
    expect(getPlaybook("IPL-MFG-PROF-001").playbookName).toBe("Manufacturing Profitability Diagnostic");
    expect(() => getPlaybook("IPL-NOPE")).toThrow(PlaybookNotFoundError);
  });

  it("listActivePlaybooks returns all 96 bundled playbooks", () => {
    expect(listActivePlaybooks()).toHaveLength(96);
  });

  it("listPlaybooksByIndustry filters to exactly 8 playbooks per industry", () => {
    const manufacturing = listPlaybooksByIndustry("Manufacturing");
    expect(manufacturing).toHaveLength(8);
    expect(manufacturing.every((p) => p.industry === "Manufacturing")).toBe(true);
  });

  it("searchPlaybooks finds playbooks by keyword, optionally scoped to an industry", () => {
    const results = searchPlaybooks("supply chain");
    expect(results.map((p) => p.playbookId)).toContain("IPL-MFG-SC-001");
    const scoped = searchPlaybooks("supply chain", "Consumer Goods / FMCG");
    expect(scoped.every((p) => p.industry === "Consumer Goods / FMCG")).toBe(true);
  });

  it("getIndustryCoverage returns coverage for all 12 industries, or one when filtered", () => {
    expect(getIndustryCoverage()).toHaveLength(12);
    expect(getIndustryCoverage("Healthcare")).toHaveLength(1);
  });

  it("getIndustryLibraryLoadWarnings surfaces the 8 documented unresolved framework references", () => {
    expect(getIndustryLibraryLoadWarnings()).toHaveLength(8);
  });

  it("selectPlaybookForQuestion delegates to the selector and returns an explainable result", () => {
    const result = selectPlaybookForQuestion({
      industry: "Manufacturing",
      userQuestion: "Why is profitability declining?",
      detectedIntent: "PROFITABILITY_DECLINE",
    });
    expect(result.playbook.playbookId).toBe("IPL-MFG-PROF-001");
    expect(result.selectionReason.length).toBeGreaterThan(0);
  });

  it("reuses the same selector/repository across calls until reset", () => {
    const a = selectPlaybookForQuestion({ industry: "Manufacturing", detectedIntent: "PROFITABILITY_DECLINE" });
    const b = selectPlaybookForQuestion({ industry: "Manufacturing", detectedIntent: "PROFITABILITY_DECLINE" });
    expect(a.playbook).toBe(b.playbook);
  });
});
