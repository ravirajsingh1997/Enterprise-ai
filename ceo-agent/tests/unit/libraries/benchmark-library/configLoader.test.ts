import {
  buildBenchmarkLibraryConfiguration,
  loadBenchmarkLibraryConfiguration,
  type RawBenchmarkKpiMapRow,
  type RawBenchmarkRow,
  type RawBenchmarkRuleRow,
  type RawBenchmarkSourceRegistryRow,
} from "../../../../libraries/benchmark-library/configLoader";
import { BenchmarkConfigurationError } from "../../../../libraries/benchmark-library/errors";

/** Resolver stub: every KPI/Industry is "found" — used for schema-only tests that don't care about live resolution. */
const resolveAllKpiNames = () => true;
const resolveAllIndustries = () => true;
/** Resolver stubs: nothing is ever "found" — used to exercise the unresolved-reference warning path. */
const resolveNoKpiNames = () => false;
const resolveNoIndustries = () => false;

function validBenchmarkRow(overrides: Partial<RawBenchmarkRow> = {}): RawBenchmarkRow {
  return {
    "Benchmark ID": "BMK-TST-PROF-001",
    "Benchmark Name": "Test Industry EBITDA Margin Benchmark",
    "KPI Name": "EBITDA Margin",
    "Business Category": "Profitability",
    Industry: "Test Industry",
    "Sub-Industry": "All",
    "Benchmark Type": "External Industry",
    "Comparison Type": "Percentage",
    "Benchmark Scope": "Industry Peer Comparison",
    Geography: "Global",
    "Company Size": "Mid-Market / Enterprise",
    Unit: "%",
    "Low Performance": "< 8%",
    "Average Range": "8%–15%",
    "Good Performance": "15%–20%",
    "Best-in-Class": "> 20%",
    Direction: "Higher is Better",
    "Comparison Logic": "Compare actual EBITDA Margin with the applicable benchmark range.",
    "Interpretation Rule": "Below Low = Critical | Above Good = Strong",
    "Data Source Type": "External Research / Customer-Provided Benchmark",
    Source: "TO BE POPULATED FROM VALIDATED SOURCE",
    "Source Date": "TO BE POPULATED",
    "Valid From": "TO BE POPULATED",
    "Valid To": "TO BE POPULATED",
    "Confidence Level": "Medium",
    Priority: "High",
    Active: "Yes",
    Version: "1.0",
    ...overrides,
  };
}

function validKpiMapRow(overrides: Partial<RawBenchmarkKpiMapRow> = {}): RawBenchmarkKpiMapRow {
  return {
    "Benchmark ID": "BMK-TST-PROF-001",
    "KPI Name": "EBITDA Margin",
    "KPI Role": "Primary",
    "Required / Optional": "Required",
    "Source Library": "KPI Library",
    ...overrides,
  };
}

function validRuleRow(overrides: Partial<RawBenchmarkRuleRow> = {}): RawBenchmarkRuleRow {
  return {
    "Rule ID": "BMR-TST-PROF-001",
    "Benchmark ID": "BMK-TST-PROF-001",
    "Rule Type": "Performance Classification",
    Condition: "Actual value is below the applicable low-performance threshold",
    Classification: "Critical / Weak",
    "Business Interpretation": "Investigate root cause.",
    Priority: "High",
    Active: "Yes",
    ...overrides,
  };
}

function validSourceRow(overrides: Partial<RawBenchmarkSourceRegistryRow> = {}): RawBenchmarkSourceRegistryRow {
  return {
    "Source ID": "SRC-001",
    "Source Name": "TO BE POPULATED",
    "Source Type": "External Research",
    "Publisher / Provider": "TO BE POPULATED",
    Reference: "TO BE POPULATED",
    "Publication Date": "TO BE POPULATED",
    "Access Date": "TO BE POPULATED",
    Geography: "Global",
    "Industry Coverage": "Test Industry",
    "Reliability Level": "TO BE VALIDATED",
    Notes: "Do not use benchmark values in production until source is validated",
    Active: "Yes",
    ...overrides,
  };
}

function emptyRaw(overrides: Partial<{
  benchmarkRows: readonly RawBenchmarkRow[];
  kpiMapRows: readonly RawBenchmarkKpiMapRow[];
  ruleRows: readonly RawBenchmarkRuleRow[];
  sourceRegistryRows: readonly RawBenchmarkSourceRegistryRow[];
}> = {}) {
  return {
    benchmarkRows: [],
    kpiMapRows: [],
    ruleRows: [],
    sourceRegistryRows: [],
    ...overrides,
  };
}

describe("loadBenchmarkLibraryConfiguration (bundled configuration)", () => {
  it("loads the bundled configuration without throwing", () => {
    expect(() => loadBenchmarkLibraryConfiguration()).not.toThrow();
  });

  it("loads exactly 96 benchmarks, all with unique Benchmark IDs", () => {
    const config = loadBenchmarkLibraryConfiguration();
    expect(config.benchmarks).toHaveLength(96);
    const ids = config.benchmarks.map((b) => b.benchmarkId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("loads exactly 192 rules and 12 source registry entries", () => {
    const config = loadBenchmarkLibraryConfiguration();
    expect(config.rules).toHaveLength(192);
    expect(config.sourceRegistry).toHaveLength(12);
  });

  it("marks every bundled benchmark active", () => {
    const config = loadBenchmarkLibraryConfiguration();
    expect(config.benchmarks.every((b) => b.active)).toBe(true);
  });

  it("covers exactly 12 industries with 8 benchmarks each", () => {
    const config = loadBenchmarkLibraryConfiguration();
    const byIndustry = new Map<string, number>();
    for (const b of config.benchmarks) {
      byIndustry.set(b.industry, (byIndustry.get(b.industry) ?? 0) + 1);
    }
    expect(byIndustry.size).toBe(12);
    expect([...byIndustry.values()].every((count) => count === 8)).toBe(true);
  });

  it("resolves every benchmark's Industry live against the Industry Playbook Library (0 unresolved)", () => {
    const config = loadBenchmarkLibraryConfiguration();
    expect(config.benchmarks.every((b) => b.industryReferenceStatus === "valid")).toBe(true);
  });

  it("surfaces exactly 48 unresolved KPI-reference warnings — Source Library mislabeled as 'KPI Library' for names that only exist in the Industry Playbook Library", () => {
    const config = loadBenchmarkLibraryConfiguration();
    const kpiWarnings = config.loadWarnings.filter((w) => w.includes("was not found in the declared Source Library"));
    expect(kpiWarnings).toHaveLength(48);
    expect(config.kpiMap.filter((e) => e.kpiReferenceStatus === "unresolved_reference")).toHaveLength(48);
  });

  it("every Benchmark_KPI_Map / Benchmark_Rules / Benchmark_Source_Registry reference resolves with no missing-coverage warnings", () => {
    const config = loadBenchmarkLibraryConfiguration();
    const missingCoverage = config.loadWarnings.filter(
      (w) =>
        w.includes("no Benchmark_KPI_Map entry") ||
        w.includes("no Benchmark_Rules entries") ||
        w.includes("no Benchmark_Source_Registry entry"),
    );
    expect(missingCoverage).toEqual([]);
  });

  it("stamps every benchmark with the library version", () => {
    const config = loadBenchmarkLibraryConfiguration();
    expect(config.benchmarks.every((b) => b.version === config.version)).toBe(true);
  });

  it("every source registry entry has provenanceStatus 'placeholder' in v1.0 (no source has been validated yet)", () => {
    const config = loadBenchmarkLibraryConfiguration();
    expect(config.sourceRegistry.every((s) => s.provenanceStatus === "placeholder")).toBe(true);
  });
});

describe("buildBenchmarkLibraryConfiguration (schema validation)", () => {
  it("rejects a Benchmark ID that does not match the BMK-<INDUSTRY>-<CATEGORY>-<###> pattern", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow({ "Benchmark ID": "NOT-VALID" })] });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      BenchmarkConfigurationError,
    );
  });

  it("rejects an unknown Business Category", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow({ "Business Category": "Not A Real Category" })] });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      BenchmarkConfigurationError,
    );
  });

  it("rejects an unknown Comparison Type", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow({ "Comparison Type": "Not A Real Type" })] });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      BenchmarkConfigurationError,
    );
  });

  it("rejects an unknown Direction", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow({ Direction: "Sideways" })] });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      BenchmarkConfigurationError,
    );
  });

  it("rejects duplicate Benchmark IDs across rows", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow(), validBenchmarkRow()] });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      /Duplicate Benchmark ID/,
    );
  });

  it("rejects duplicate Rule IDs across rows", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      ruleRows: [validRuleRow(), validRuleRow({ Classification: "Strong / Best-in-Class" })],
    });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      /Duplicate Rule ID/,
    );
  });

  it("rejects duplicate Source IDs across rows", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      sourceRegistryRows: [validSourceRow(), validSourceRow({ "Industry Coverage": "Other Industry" })],
    });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      /Duplicate Source ID/,
    );
  });

  it("rejects a Benchmark_KPI_Map row pointing at a nonexistent Benchmark ID", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      kpiMapRows: [validKpiMapRow({ "Benchmark ID": "BMK-GHOST-999" })],
    });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      /Benchmark_KPI_Map: Benchmark ID/,
    );
  });

  it("rejects a Benchmark_Rules row pointing at a nonexistent Benchmark ID", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      ruleRows: [validRuleRow({ "Benchmark ID": "BMK-GHOST-999" })],
    });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      /Benchmark_Rules: Benchmark ID/,
    );
  });

  it("rejects an unknown Source Library tag in Benchmark_KPI_Map", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      kpiMapRows: [validKpiMapRow({ "Source Library": "Some Other Library" })],
    });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries)).toThrow(
      /unknown Source Library/,
    );
  });

  it("accepts a minimal, internally consistent configuration", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      kpiMapRows: [validKpiMapRow()],
      ruleRows: [validRuleRow()],
      sourceRegistryRows: [validSourceRow()],
    });
    const config = buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries, "test-version");
    expect(config.version).toBe("test-version");
    expect(config.benchmarks).toHaveLength(1);
    expect(config.benchmarks[0]?.industryReferenceStatus).toBe("valid");
    expect(config.kpiMap[0]?.kpiReferenceStatus).toBe("valid");
    expect(config.loadWarnings).toEqual([]);
  });

  it("does NOT trust static data — recomputes kpiReferenceStatus live even when the KPI Name looks plausible", () => {
    const raw = emptyRaw({
      benchmarkRows: [validBenchmarkRow()],
      kpiMapRows: [validKpiMapRow()],
    });
    const config = buildBenchmarkLibraryConfiguration(raw, resolveNoKpiNames, resolveAllIndustries);
    expect(config.kpiMap[0]?.kpiReferenceStatus).toBe("unresolved_reference");
    expect(config.loadWarnings.some((w) => w.includes('KPI Name "EBITDA Margin"'))).toBe(true);
  });

  it("does NOT trust static data — recomputes industryReferenceStatus live", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow()] });
    const config = buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveNoIndustries);
    expect(config.benchmarks[0]?.industryReferenceStatus).toBe("unresolved_reference");
    expect(config.loadWarnings.some((w) => w.includes('Industry "Test Industry"'))).toBe(true);
  });

  it("an unresolved KPI/Industry reference is a WARNING, not a fatal error — the library still loads", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow()], kpiMapRows: [validKpiMapRow()] });
    expect(() => buildBenchmarkLibraryConfiguration(raw, resolveNoKpiNames, resolveNoIndustries)).not.toThrow();
  });

  it("flags a benchmark with no Benchmark_KPI_Map / Benchmark_Rules / Source_Registry coverage as a warning, not fatal", () => {
    const raw = emptyRaw({ benchmarkRows: [validBenchmarkRow()] });
    const config = buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries);
    expect(config.loadWarnings).toEqual(
      expect.arrayContaining([
        expect.stringContaining("no Benchmark_KPI_Map entry"),
        expect.stringContaining("no Benchmark_Rules entries"),
        expect.stringContaining("no Benchmark_Source_Registry entry"),
      ]),
    );
  });

  it("computes provenanceStatus 'placeholder' for a Source Registry row whose identifying fields are all 'TO BE POPULATED'", () => {
    const raw = emptyRaw({ sourceRegistryRows: [validSourceRow()] });
    const config = buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries);
    expect(config.sourceRegistry[0]?.provenanceStatus).toBe("placeholder");
  });

  it("computes provenanceStatus 'validated' for a fully populated, high-reliability Source Registry row", () => {
    const raw = emptyRaw({
      sourceRegistryRows: [
        validSourceRow({
          "Source Name": "Acme Industry Benchmarks 2026",
          "Publisher / Provider": "Acme Research",
          Reference: "https://example.com/report",
          "Publication Date": "2026-01-15",
          "Access Date": "2026-01-20",
          "Reliability Level": "High",
        }),
      ],
    });
    const config = buildBenchmarkLibraryConfiguration(raw, resolveAllKpiNames, resolveAllIndustries);
    expect(config.sourceRegistry[0]?.provenanceStatus).toBe("validated");
  });
});
