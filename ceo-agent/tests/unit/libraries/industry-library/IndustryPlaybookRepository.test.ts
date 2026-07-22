import { buildIndustryLibraryConfiguration } from "../../../../libraries/industry-library/configLoader";
import {
  IndustryPlaybookRepository,
  getIndustryPlaybookRepository,
  resetIndustryPlaybookRepositoryForTests,
} from "../../../../libraries/industry-library/IndustryPlaybookRepository";
import { PlaybookNotFoundError, UnknownIndustryError } from "../../../../libraries/industry-library/errors";
import type { RawIndustryPlaybookRow } from "../../../../libraries/industry-library/configLoader";

const resolveAllFrameworkIds = () => true;

function playbookRow(overrides: Partial<RawIndustryPlaybookRow> = {}): RawIndustryPlaybookRow {
  return {
    playbookId: "IPL-TST-PROF-001",
    playbookName: "Test Industry Profitability Diagnostic",
    industry: "Test Industry",
    subIndustry: "All",
    businessCategory: "Profitability",
    purpose: "Test purpose about margin decline.",
    triggerIntent: "TEST_PROFIT_DECLINE",
    triggerQuestions: ["Why is profitability declining in a test?"],
    primaryFrameworkId: "BFL-PROF-001",
    supportingFrameworkIds: [],
    primaryKPIs: ["Revenue"],
    industrySpecificKPIs: ["Test KPI"],
    requiredDimensions: ["Time"],
    industryDrivers: ["Test driver"],
    analysisSteps: ["Step one"],
    diagnosticRules: ["If X then Y"],
    dataRequirements: ["Test data"],
    expectedOutput: ["Test output"],
    relatedDecisionPlaybooks: ["Test Playbook"],
    relatedRiskAreas: ["Test risk"],
    priority: "High",
    active: true,
    version: "1.0",
    frameworkReferenceStatus: "valid",
    unresolvedFrameworkReferences: [],
    ...overrides,
  };
}

function buildFixtureRepository(): IndustryPlaybookRepository {
  const config = buildIndustryLibraryConfiguration(
    {
      playbookMaster: [
        playbookRow(),
        playbookRow({
          playbookId: "IPL-TST-GRW-001",
          playbookName: "Test Industry Growth Diagnostic",
          businessCategory: "Growth",
          triggerIntent: "TEST_GROWTH_SLOWDOWN",
          active: false,
        }),
        playbookRow({
          playbookId: "IPL-OTH-PROF-001",
          playbookName: "Other Industry Profitability Diagnostic",
          industry: "Other Industry",
        }),
      ],
      triggerMap: [],
      kpiMap: [
        { playbookId: "IPL-TST-PROF-001", kpiName: "Revenue", kpiRole: "Primary", requirement: "Required", sourceLibrary: "KPI Library" },
      ],
      driverMap: [
        { playbookId: "IPL-TST-PROF-001", industry: "Test Industry", businessCategory: "Profitability", driver: "Test driver", driverType: "Test Driver" },
      ],
      coverage: [
        {
          industry: "Test Industry",
          totalPlaybooks: 2,
          activePlaybooks: 1,
          businessCategories: [
            { category: "Profitability", playbookCount: 1 },
            { category: "Growth", playbookCount: 1 },
          ],
          playbookIds: ["IPL-TST-PROF-001", "IPL-TST-GRW-001"],
        },
      ],
    },
    resolveAllFrameworkIds,
  );
  return new IndustryPlaybookRepository(config);
}

describe("IndustryPlaybookRepository (fixture data)", () => {
  it("getPlaybookById returns a known playbook and throws for an unknown one", () => {
    const repo = buildFixtureRepository();
    expect(repo.getPlaybookById("IPL-TST-PROF-001").playbookName).toBe("Test Industry Profitability Diagnostic");
    expect(() => repo.getPlaybookById("IPL-NOPE")).toThrow(PlaybookNotFoundError);
  });

  it("findPlaybookById returns undefined instead of throwing", () => {
    const repo = buildFixtureRepository();
    expect(repo.findPlaybookById("IPL-NOPE")).toBeUndefined();
  });

  it("getActivePlaybooks excludes inactive playbooks", () => {
    const repo = buildFixtureRepository();
    const active = repo.getActivePlaybooks();
    expect(active.map((p) => p.playbookId)).not.toContain("IPL-TST-GRW-001");
  });

  it("getPlaybooksByIndustry is case-insensitive and scoped to that industry", () => {
    const repo = buildFixtureRepository();
    const results = repo.getPlaybooksByIndustry("test industry");
    expect(results.map((p) => p.playbookId)).toEqual(["IPL-TST-PROF-001"]);
  });

  it("requirePlaybooksByIndustry throws UnknownIndustryError for an industry with no active playbooks", () => {
    const repo = buildFixtureRepository();
    expect(() => repo.requirePlaybooksByIndustry("Nonexistent Industry")).toThrow(UnknownIndustryError);
  });

  it("getPlaybooksByIndustryAndCategory filters by both dimensions", () => {
    const repo = buildFixtureRepository();
    expect(repo.getPlaybooksByIndustryAndCategory("Test Industry", "Profitability")).toHaveLength(1);
    expect(repo.getPlaybooksByIndustryAndCategory("Other Industry", "Growth")).toHaveLength(0);
  });

  it("getKpiRequirements and getDrivers scope rows to the given playbook", () => {
    const repo = buildFixtureRepository();
    expect(repo.getKpiRequirements("IPL-TST-PROF-001")).toHaveLength(1);
    expect(repo.getDrivers("IPL-TST-PROF-001")).toHaveLength(1);
  });

  it("getCoverage optionally filters by industry", () => {
    const repo = buildFixtureRepository();
    expect(repo.getCoverage()).toHaveLength(1);
    expect(repo.getCoverage("Test Industry")).toHaveLength(1);
    expect(repo.getCoverage("Other Industry")).toHaveLength(0);
  });

  it("searchPlaybooks matches on purpose text and can be scoped to an industry", () => {
    const repo = buildFixtureRepository();
    const results = repo.searchPlaybooks("margin decline");
    expect(results.map((p) => p.playbookId)).toEqual(
      expect.arrayContaining(["IPL-TST-PROF-001", "IPL-OTH-PROF-001"]),
    );
    const scoped = repo.searchPlaybooks("margin decline", "Other Industry");
    expect(scoped.map((p) => p.playbookId)).toEqual(["IPL-OTH-PROF-001"]);
  });

  it("loadWarnings passes through the configuration's warnings", () => {
    const repo = buildFixtureRepository();
    expect(repo.loadWarnings).toEqual([]);
  });
});

describe("getIndustryPlaybookRepository (bundled singleton)", () => {
  afterEach(() => {
    resetIndustryPlaybookRepositoryForTests();
  });

  it("loads the real bundled configuration and caches it across calls", () => {
    const first = getIndustryPlaybookRepository();
    const second = getIndustryPlaybookRepository();
    expect(first).toBe(second);
    expect(first.getAllPlaybooks()).toHaveLength(96);
  });

  it("exposes the 8 documented unresolved-reference warnings from the bundled data", () => {
    const repo = getIndustryPlaybookRepository();
    expect(repo.loadWarnings).toHaveLength(8);
  });
});
