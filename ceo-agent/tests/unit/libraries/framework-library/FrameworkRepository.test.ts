import { buildFrameworkLibraryConfiguration } from "../../../../libraries/framework-library/configLoader";
import { FrameworkNotFoundError } from "../../../../libraries/framework-library/errors";
import {
  FrameworkRepository,
  getFrameworkRepository,
  resetFrameworkRepositoryForTests,
} from "../../../../libraries/framework-library/FrameworkRepository";

function baseRow(overrides: Record<string, unknown> = {}) {
  return {
    "Framework ID": "BFL-TST-001",
    "Framework Name": "Test Framework One",
    Category: "Growth",
    Purpose: "Purpose one.",
    "Trigger Intent": "TEST_INTENT_ONE",
    "Trigger Questions": "Why is one slowing?",
    "Applicable Industries": "All",
    "Primary KPIs": "Revenue Growth (YoY)",
    "Supporting KPIs": "",
    "Required Dimensions": "Time",
    "Analysis Method": "Method",
    "Analysis Level 1": "L1",
    "Analysis Level 2": "L2",
    "Analysis Level 3": "L3",
    "Decision Rules": "IF X THEN Y.",
    Output: "Output",
    "Related Framework": "",
    Priority: "High",
    Active: "Yes",
    ...overrides,
  };
}

function buildTestRepository(): FrameworkRepository {
  const config = buildFrameworkLibraryConfiguration(
    {
      frameworkMaster: [
        baseRow(),
        baseRow({
          "Framework ID": "BFL-TST-002",
          "Framework Name": "Test Framework Two (Inactive)",
          Category: "Growth",
          "Trigger Intent": "TEST_INTENT_TWO",
          Active: "No",
        }),
        baseRow({
          "Framework ID": "BFL-TST-003",
          "Framework Name": "Manufacturing-Only Framework",
          Category: "Operational Excellence",
          Purpose: "Purpose three.",
          "Trigger Intent": "TEST_INTENT_THREE",
          "Trigger Questions": "Where is the bottleneck?",
          "Applicable Industries": "All, most relevant for manufacturing and asset-heavy industries",
        }),
      ],
      triggerMap: [
        {
          "Trigger Intent": "TEST_INTENT_ONE",
          "Question Pattern": "Why is one slowing?",
          "Business Category": "Growth",
          "Primary Framework ID": "BFL-TST-001",
          "Supporting Framework ID": "",
          Priority: "High",
        },
      ],
      kpiMap: [
        { "Framework ID": "BFL-TST-001", "KPI Name": "Revenue Growth (YoY)", "KPI Role": "Primary", "Required / Optional": "Required" },
      ],
      relationships: [
        { "Primary Framework ID": "BFL-TST-001", "Related Framework ID": "BFL-TST-003", "Relationship Type": "Supporting", "Usage Condition": "test" },
      ],
      categoryCoverage: [
        { "Business Category": "Growth", "Number of Frameworks": 2, "Framework IDs": "BFL-TST-001, BFL-TST-002", "Coverage Status": "Adequate", "Missing Capability": "none" },
      ],
    },
    "test",
  );
  return new FrameworkRepository(config);
}

describe("FrameworkRepository", () => {
  it("getFrameworkById returns the framework", () => {
    const repo = buildTestRepository();
    expect(repo.getFrameworkById("BFL-TST-001").frameworkName).toBe("Test Framework One");
  });

  it("getFrameworkById throws FrameworkNotFoundError for an unknown ID", () => {
    const repo = buildTestRepository();
    expect(() => repo.getFrameworkById("BFL-NOPE-999")).toThrow(FrameworkNotFoundError);
  });

  it("findFrameworkById returns undefined instead of throwing for an unknown ID", () => {
    const repo = buildTestRepository();
    expect(repo.findFrameworkById("BFL-NOPE-999")).toBeUndefined();
  });

  it("getActiveFrameworks excludes inactive frameworks", () => {
    const repo = buildTestRepository();
    const active = repo.getActiveFrameworks();
    expect(active.map((f) => f.frameworkId)).toEqual(["BFL-TST-001", "BFL-TST-003"]);
  });

  it("getFrameworksByCategory only returns active frameworks in that category", () => {
    const repo = buildTestRepository();
    const growth = repo.getFrameworksByCategory("Growth");
    expect(growth.map((f) => f.frameworkId)).toEqual(["BFL-TST-001"]);
  });

  it("getFrameworksByIntent matches exact Trigger Intent", () => {
    const repo = buildTestRepository();
    expect(repo.getFrameworksByIntent("TEST_INTENT_ONE").map((f) => f.frameworkId)).toEqual(["BFL-TST-001"]);
    expect(repo.getFrameworksByIntent("NO_SUCH_INTENT")).toEqual([]);
  });

  it("getFrameworksByIndustry treats 'All' as applicable to every industry", () => {
    const repo = buildTestRepository();
    const forHealthcare = repo.getFrameworksByIndustry("Healthcare");
    expect(forHealthcare.map((f) => f.frameworkId)).toContain("BFL-TST-001");
  });

  it("getFrameworksByIndustry matches a specific industry substring", () => {
    const repo = buildTestRepository();
    const manufacturing = repo.getFrameworksByIndustry("manufacturing");
    expect(manufacturing.map((f) => f.frameworkId)).toContain("BFL-TST-003");
  });

  it("getKpiRequirements returns the declared KPI rows for a framework", () => {
    const repo = buildTestRepository();
    const rows = repo.getKpiRequirements("BFL-TST-001");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.kpiName).toBe("Revenue Growth (YoY)");
  });

  it("getRelationshipsFor returns relationships where the framework is primary", () => {
    const repo = buildTestRepository();
    const rows = repo.getRelationshipsFor("BFL-TST-001");
    expect(rows).toHaveLength(1);
    expect(rows[0]?.relatedFrameworkId).toBe("BFL-TST-003");
  });

  it("getCategoryCoverage filters by category when provided", () => {
    const repo = buildTestRepository();
    expect(repo.getCategoryCoverage("Growth")).toHaveLength(1);
    expect(repo.getCategoryCoverage("Risk & Governance")).toHaveLength(0);
    expect(repo.getCategoryCoverage()).toHaveLength(1);
  });

  it("searchFrameworks matches on name, purpose, category, and trigger questions (active only)", () => {
    const repo = buildTestRepository();
    expect(repo.searchFrameworks("Manufacturing-Only").map((f) => f.frameworkId)).toEqual(["BFL-TST-003"]);
    expect(repo.searchFrameworks("slowing").map((f) => f.frameworkId)).toEqual(["BFL-TST-001"]);
    // Framework Two is inactive and must never surface from search.
    expect(repo.searchFrameworks("Test Framework Two")).toEqual([]);
    expect(repo.searchFrameworks("")).toEqual([]);
  });
});

describe("getFrameworkRepository (singleton over bundled configuration)", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("returns the same instance across calls until reset", () => {
    const first = getFrameworkRepository();
    const second = getFrameworkRepository();
    expect(first).toBe(second);
  });

  it("returns a fresh instance after resetFrameworkRepositoryForTests", () => {
    const first = getFrameworkRepository();
    resetFrameworkRepositoryForTests();
    const second = getFrameworkRepository();
    expect(first).not.toBe(second);
  });

  it("exposes the bundled 37 frameworks", () => {
    expect(getFrameworkRepository().getAllFrameworks()).toHaveLength(37);
  });
});
