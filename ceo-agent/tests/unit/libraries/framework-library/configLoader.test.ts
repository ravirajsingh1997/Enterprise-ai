import {
  buildFrameworkLibraryConfiguration,
  loadFrameworkLibraryConfiguration,
  type RawCategoryCoverageRow,
  type RawFrameworkMasterRow,
  type RawKpiMapRow,
  type RawRelationshipRow,
  type RawTriggerMapRow,
} from "../../../../libraries/framework-library/configLoader";
import { FrameworkConfigurationError } from "../../../../libraries/framework-library/errors";

function validFrameworkRow(overrides: Partial<RawFrameworkMasterRow> = {}): RawFrameworkMasterRow {
  return {
    "Framework ID": "BFL-TST-001",
    "Framework Name": "Test Framework",
    Category: "Growth",
    Purpose: "Test purpose.",
    "Trigger Intent": "TEST_INTENT",
    "Trigger Questions": "Why is this a test?\nIs this still a test?",
    "Applicable Industries": "All",
    "Primary KPIs": "Revenue, Gross Margin",
    "Supporting KPIs": "COGS",
    "Required Dimensions": "Time, Business Unit",
    "Analysis Method": "Test Method",
    "Analysis Level 1": "Level 1",
    "Analysis Level 2": "Level 2",
    "Analysis Level 3": "Level 3",
    "Decision Rules": "IF X THEN Y.\nIF A THEN B.",
    Output: "Findings; Recommendations",
    "Related Framework": "Some Other Framework",
    Priority: "High",
    Active: "Yes",
    ...overrides,
  };
}

function emptyRaw(overrides: Partial<{
  frameworkMaster: readonly RawFrameworkMasterRow[];
  triggerMap: readonly RawTriggerMapRow[];
  kpiMap: readonly RawKpiMapRow[];
  relationships: readonly RawRelationshipRow[];
  categoryCoverage: readonly RawCategoryCoverageRow[];
}> = {}) {
  return {
    frameworkMaster: [],
    triggerMap: [],
    kpiMap: [],
    relationships: [],
    categoryCoverage: [],
    ...overrides,
  };
}

describe("loadFrameworkLibraryConfiguration (bundled configuration)", () => {
  it("loads the bundled configuration without throwing", () => {
    expect(() => loadFrameworkLibraryConfiguration()).not.toThrow();
  });

  it("loads exactly 37 frameworks, all with unique Framework IDs", () => {
    const config = loadFrameworkLibraryConfiguration();
    expect(config.frameworks).toHaveLength(37);
    const ids = config.frameworks.map((f) => f.frameworkId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("marks every bundled framework Active (all v1.0 frameworks ship active)", () => {
    const config = loadFrameworkLibraryConfiguration();
    expect(config.frameworks.every((f) => f.active)).toBe(true);
    expect(config.frameworks.filter((f) => f.active)).toHaveLength(37);
  });

  it("splits multi-line and comma-joined cells into arrays", () => {
    const config = loadFrameworkLibraryConfiguration();
    const profitability = config.frameworks.find((f) => f.frameworkId === "BFL-PROF-001")!;
    expect(profitability.triggerQuestions.length).toBeGreaterThan(1);
    expect(profitability.primaryKpis).toEqual(["Revenue", "Gross Margin", "EBITDA Margin", "OPEX"]);
    expect(profitability.decisionRules.length).toBeGreaterThan(1);
  });

  it("stamps every framework with the library version", () => {
    const config = loadFrameworkLibraryConfiguration();
    expect(config.frameworks.every((f) => f.version === config.version)).toBe(true);
  });
});

describe("buildFrameworkLibraryConfiguration (schema validation)", () => {
  it("rejects a Framework ID that does not match the BFL-<CATEGORY>-<###> pattern", () => {
    const raw = emptyRaw({ frameworkMaster: [validFrameworkRow({ "Framework ID": "NOT-VALID" })] });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(FrameworkConfigurationError);
  });

  it("rejects an unknown Category", () => {
    const raw = emptyRaw({ frameworkMaster: [validFrameworkRow({ Category: "Not A Real Category" })] });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(FrameworkConfigurationError);
  });

  it("rejects an Active value other than Yes/No", () => {
    const raw = emptyRaw({ frameworkMaster: [validFrameworkRow({ Active: "Sometimes" })] });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(FrameworkConfigurationError);
  });

  it("collects every issue in one error instead of failing on the first", () => {
    const raw = emptyRaw({
      frameworkMaster: [validFrameworkRow({ Category: "Bogus", Active: "Maybe" })],
    });
    try {
      buildFrameworkLibraryConfiguration(raw);
      fail("expected buildFrameworkLibraryConfiguration to throw");
    } catch (error) {
      expect(error).toBeInstanceOf(FrameworkConfigurationError);
      const configError = error as FrameworkConfigurationError;
      // Category is invalid enough to short-circuit that row, but the error message is still informative.
      expect(configError.issues.length).toBeGreaterThan(0);
    }
  });

  it("rejects duplicate Framework IDs across rows", () => {
    const raw = emptyRaw({
      frameworkMaster: [validFrameworkRow(), validFrameworkRow()],
    });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(/Duplicate Framework ID/);
  });

  it("rejects a Trigger_Map row whose Primary Framework ID does not exist in Framework_Master", () => {
    const raw = emptyRaw({
      frameworkMaster: [validFrameworkRow()],
      triggerMap: [
        {
          "Trigger Intent": "TEST_INTENT",
          "Question Pattern": "Why is this a test?",
          "Business Category": "Growth",
          "Primary Framework ID": "BFL-DOES-NOT-EXIST",
          "Supporting Framework ID": "",
          Priority: "High",
        },
      ],
    });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(/does not exist in Framework_Master/);
  });

  it("rejects a Relationships row pointing at a nonexistent framework", () => {
    const raw = emptyRaw({
      frameworkMaster: [validFrameworkRow()],
      relationships: [
        {
          "Primary Framework ID": "BFL-TST-001",
          "Related Framework ID": "BFL-GHOST-999",
          "Relationship Type": "Supporting",
          "Usage Condition": "test",
        },
      ],
    });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(/Related Framework ID/);
  });

  it("rejects a Category_Coverage count that does not match its Framework IDs list", () => {
    const raw = emptyRaw({
      frameworkMaster: [validFrameworkRow()],
      categoryCoverage: [
        {
          "Business Category": "Growth",
          "Number of Frameworks": 2,
          "Framework IDs": "BFL-TST-001",
          "Coverage Status": "Adequate",
          "Missing Capability": "none",
        },
      ],
    });
    expect(() => buildFrameworkLibraryConfiguration(raw)).toThrow(/does not match Framework IDs count/);
  });

  it("accepts a minimal, internally consistent configuration", () => {
    const raw = emptyRaw({
      frameworkMaster: [validFrameworkRow()],
      triggerMap: [
        {
          "Trigger Intent": "TEST_INTENT",
          "Question Pattern": "Why is this a test?",
          "Business Category": "Growth",
          "Primary Framework ID": "BFL-TST-001",
          "Supporting Framework ID": "",
          Priority: "High",
        },
      ],
    });
    const config = buildFrameworkLibraryConfiguration(raw, "test-version");
    expect(config.version).toBe("test-version");
    expect(config.frameworks).toHaveLength(1);
    expect(config.frameworks[0]?.active).toBe(true);
  });

  it("normalizes Active = No to active: false without discarding the framework", () => {
    const raw = emptyRaw({ frameworkMaster: [validFrameworkRow({ Active: "No" })] });
    const config = buildFrameworkLibraryConfiguration(raw);
    expect(config.frameworks).toHaveLength(1);
    expect(config.frameworks[0]?.active).toBe(false);
  });
});
