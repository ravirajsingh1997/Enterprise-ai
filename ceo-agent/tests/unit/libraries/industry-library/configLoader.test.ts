import {
  buildIndustryLibraryConfiguration,
  loadIndustryLibraryConfiguration,
  type RawIndustryCoverageRow,
  type RawIndustryDriverRow,
  type RawIndustryPlaybookRow,
  type RawPlaybookKpiMapRow,
  type RawPlaybookTriggerMapRow,
} from "../../../../libraries/industry-library/configLoader";
import { IndustryLibraryConfigurationError } from "../../../../libraries/industry-library/errors";

/** Resolver stub: every ID is "found" — used for schema-only tests that don't care about framework resolution. */
const resolveAllFrameworkIds = () => true;
/** Resolver stub: no ID is ever "found" — used to exercise the unresolved-reference warning path. */
const resolveNoFrameworkIds = () => false;

function validPlaybookRow(overrides: Partial<RawIndustryPlaybookRow> = {}): RawIndustryPlaybookRow {
  return {
    playbookId: "IPL-TST-PROF-001",
    playbookName: "Test Industry Profitability Diagnostic",
    industry: "Test Industry",
    subIndustry: "All",
    businessCategory: "Profitability",
    purpose: "Test purpose.",
    triggerIntent: "TEST_INTENT",
    triggerQuestions: ["Why is this a test?"],
    primaryFrameworkId: "BFL-PROF-001",
    supportingFrameworkIds: ["BFL-CROSS-001"],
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

function emptyRaw(overrides: Partial<{
  playbookMaster: readonly RawIndustryPlaybookRow[];
  triggerMap: readonly RawPlaybookTriggerMapRow[];
  kpiMap: readonly RawPlaybookKpiMapRow[];
  driverMap: readonly RawIndustryDriverRow[];
  coverage: readonly RawIndustryCoverageRow[];
}> = {}) {
  return {
    playbookMaster: [],
    triggerMap: [],
    kpiMap: [],
    driverMap: [],
    coverage: [],
    ...overrides,
  };
}

describe("loadIndustryLibraryConfiguration (bundled configuration)", () => {
  it("loads the bundled configuration without throwing", () => {
    expect(() => loadIndustryLibraryConfiguration()).not.toThrow();
  });

  it("loads exactly 96 playbooks, all with unique Playbook IDs", () => {
    const config = loadIndustryLibraryConfiguration();
    expect(config.playbooks).toHaveLength(96);
    const ids = config.playbooks.map((p) => p.playbookId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("marks every bundled playbook active", () => {
    const config = loadIndustryLibraryConfiguration();
    expect(config.playbooks.every((p) => p.active)).toBe(true);
  });

  it("covers exactly 12 industries with 8 playbooks each", () => {
    const config = loadIndustryLibraryConfiguration();
    const byIndustry = new Map<string, number>();
    for (const p of config.playbooks) {
      byIndustry.set(p.industry, (byIndustry.get(p.industry) ?? 0) + 1);
    }
    expect(byIndustry.size).toBe(12);
    expect([...byIndustry.values()].every((count) => count === 8)).toBe(true);
  });

  it("stamps every playbook with the library version", () => {
    const config = loadIndustryLibraryConfiguration();
    expect(config.playbooks.every((p) => p.version === config.version)).toBe(true);
  });

  it("flags exactly the 4 known Manufacturing playbooks with unresolved_reference, recomputed live against the Business Framework Library", () => {
    const config = loadIndustryLibraryConfiguration();
    const unresolved = config.playbooks.filter((p) => p.frameworkReferenceStatus === "unresolved_reference");
    expect(unresolved.map((p) => p.playbookId).sort()).toEqual([
      "IPL-MFG-CUS-001",
      "IPL-MFG-GRW-001",
      "IPL-MFG-RSK-001",
      "IPL-MFG-SC-001",
    ]);
  });

  it("surfaces exactly 8 unresolved-reference warnings (one per affected field) without failing the load", () => {
    const config = loadIndustryLibraryConfiguration();
    expect(config.loadWarnings).toHaveLength(8);
    expect(config.loadWarnings.every((w) => w.includes("was not found in the Business Framework Library"))).toBe(true);
  });

  it("IPL-MFG-GRW-001 specifically lists BFL-GRW-001 (primary) and BFL-GRW-002 (supporting) as unresolved", () => {
    const config = loadIndustryLibraryConfiguration();
    const playbook = config.playbooks.find((p) => p.playbookId === "IPL-MFG-GRW-001")!;
    expect(playbook.frameworkReferenceStatus).toBe("unresolved_reference");
    expect(playbook.unresolvedFrameworkReferences).toEqual([
      { field: "Primary Framework ID", referencedId: "BFL-GRW-001" },
      { field: "Supporting Framework IDs", referencedId: "BFL-GRW-002" },
    ]);
  });

  it("every non-Manufacturing-flagged playbook resolves cleanly against the live Business Framework Library", () => {
    const config = loadIndustryLibraryConfiguration();
    const stillValid = config.playbooks.filter((p) => p.frameworkReferenceStatus === "valid");
    expect(stillValid).toHaveLength(92);
  });
});

describe("buildIndustryLibraryConfiguration (schema validation)", () => {
  it("rejects a Playbook ID that does not match the IPL-<INDUSTRY>-<CATEGORY>-<###> pattern", () => {
    const raw = emptyRaw({ playbookMaster: [validPlaybookRow({ playbookId: "NOT-VALID" })] });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      IndustryLibraryConfigurationError,
    );
  });

  it("rejects an unknown businessCategory", () => {
    const raw = emptyRaw({ playbookMaster: [validPlaybookRow({ businessCategory: "Not A Real Category" })] });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      IndustryLibraryConfigurationError,
    );
  });

  it("rejects duplicate Playbook IDs across rows", () => {
    const raw = emptyRaw({ playbookMaster: [validPlaybookRow(), validPlaybookRow()] });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(/Duplicate Playbook ID/);
  });

  it("rejects a Trigger_Map row whose primaryPlaybookId does not exist in Industry_Playbook_Master", () => {
    const raw = emptyRaw({
      playbookMaster: [validPlaybookRow()],
      triggerMap: [
        {
          triggerIntent: "TEST_INTENT",
          questionPattern: "Why is this a test?",
          industry: "Test Industry",
          businessCategory: "Profitability",
          primaryPlaybookId: "IPL-DOES-NOT-EXIST",
          priority: "High",
        },
      ],
    });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      /does not exist in Industry_Playbook_Master/,
    );
  });

  it("rejects a KPI_Map row pointing at a nonexistent playbook", () => {
    const raw = emptyRaw({
      playbookMaster: [validPlaybookRow()],
      kpiMap: [
        {
          playbookId: "IPL-GHOST-999",
          kpiName: "Revenue",
          kpiRole: "Primary",
          requirement: "Required",
          sourceLibrary: "KPI Library",
        },
      ],
    });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      /Industry_Playbook_KPI_Map: playbookId/,
    );
  });

  it("rejects a Driver_Map row pointing at a nonexistent playbook", () => {
    const raw = emptyRaw({
      playbookMaster: [validPlaybookRow()],
      driverMap: [
        {
          playbookId: "IPL-GHOST-999",
          industry: "Test Industry",
          businessCategory: "Profitability",
          driver: "Test driver",
          driverType: "Test Driver",
        },
      ],
    });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      /Industry_Driver_Map: playbookId/,
    );
  });

  it("rejects a Coverage row whose totalPlaybooks does not match its playbookIds count", () => {
    const raw = emptyRaw({
      playbookMaster: [validPlaybookRow()],
      coverage: [
        {
          industry: "Test Industry",
          totalPlaybooks: 2,
          activePlaybooks: 2,
          businessCategories: [{ category: "Profitability", playbookCount: 1 }],
          playbookIds: ["IPL-TST-PROF-001"],
        },
      ],
    });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      /does not match playbookIds count/,
    );
  });

  it("rejects a Coverage row referencing a nonexistent playbook", () => {
    const raw = emptyRaw({
      playbookMaster: [validPlaybookRow()],
      coverage: [
        {
          industry: "Test Industry",
          totalPlaybooks: 1,
          activePlaybooks: 1,
          businessCategories: [{ category: "Profitability", playbookCount: 1 }],
          playbookIds: ["IPL-GHOST-999"],
        },
      ],
    });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds)).toThrow(
      /Industry_Coverage: playbookId/,
    );
  });

  it("accepts a minimal, internally consistent configuration", () => {
    const raw = emptyRaw({
      playbookMaster: [validPlaybookRow()],
      triggerMap: [
        {
          triggerIntent: "TEST_INTENT",
          questionPattern: "Why is this a test?",
          industry: "Test Industry",
          businessCategory: "Profitability",
          primaryPlaybookId: "IPL-TST-PROF-001",
          priority: "High",
        },
      ],
    });
    const config = buildIndustryLibraryConfiguration(raw, resolveAllFrameworkIds, "test-version");
    expect(config.version).toBe("test-version");
    expect(config.playbooks).toHaveLength(1);
    expect(config.playbooks[0]?.frameworkReferenceStatus).toBe("valid");
    expect(config.loadWarnings).toEqual([]);
  });

  it("does NOT trust the raw frameworkReferenceStatus/unresolvedFrameworkReferences fields — always recomputes live", () => {
    // Source row claims "valid" with no unresolved refs, but the injected resolver says nothing resolves.
    const raw = emptyRaw({
      playbookMaster: [
        validPlaybookRow({
          frameworkReferenceStatus: "valid",
          unresolvedFrameworkReferences: [],
        }),
      ],
    });
    const config = buildIndustryLibraryConfiguration(raw, resolveNoFrameworkIds);
    expect(config.playbooks[0]?.frameworkReferenceStatus).toBe("unresolved_reference");
    expect(config.playbooks[0]?.unresolvedFrameworkReferences).toHaveLength(2); // primary + 1 supporting
    expect(config.loadWarnings).toHaveLength(2);
  });

  it("an unresolved framework reference is a WARNING, not a fatal error — the library still loads", () => {
    const raw = emptyRaw({ playbookMaster: [validPlaybookRow()] });
    expect(() => buildIndustryLibraryConfiguration(raw, resolveNoFrameworkIds)).not.toThrow();
  });
});
