import {
  BenchmarkRepository,
  getBenchmarkRepository,
  resetBenchmarkRepositoryForTests,
} from "../../../../libraries/benchmark-library/BenchmarkRepository";
import { BenchmarkNotFoundError } from "../../../../libraries/benchmark-library/errors";

describe("BenchmarkRepository (bundled data)", () => {
  let repo: BenchmarkRepository;

  beforeEach(() => {
    resetBenchmarkRepositoryForTests();
    repo = getBenchmarkRepository();
  });

  afterEach(() => {
    resetBenchmarkRepositoryForTests();
  });

  it("getBenchmarkById returns the benchmark for a known ID", () => {
    const benchmark = repo.getBenchmarkById("BMK-MFG-PROF-001");
    expect(benchmark.benchmarkName).toBe("Manufacturing EBITDA Margin Benchmark");
    expect(benchmark.kpiName).toBe("EBITDA Margin");
  });

  it("getBenchmarkById throws BenchmarkNotFoundError for an unknown ID", () => {
    expect(() => repo.getBenchmarkById("BMK-DOES-NOT-EXIST-999")).toThrow(BenchmarkNotFoundError);
  });

  it("findBenchmarkById returns undefined (does not throw) for an unknown ID", () => {
    expect(repo.findBenchmarkById("BMK-DOES-NOT-EXIST-999")).toBeUndefined();
  });

  it("getBenchmarksByKpi finds all benchmarks for a KPI across industries", () => {
    const results = repo.getBenchmarksByKpi("EBITDA Margin");
    expect(results.length).toBeGreaterThanOrEqual(2);
    expect(results.every((b) => b.kpiName === "EBITDA Margin")).toBe(true);
  });

  it("getBenchmarksByIndustry returns exactly 8 benchmarks for Manufacturing", () => {
    const results = repo.getBenchmarksByIndustry("Manufacturing");
    expect(results).toHaveLength(8);
  });

  it("getBenchmarksByKpiAndIndustry narrows to exactly one benchmark", () => {
    const results = repo.getBenchmarksByKpiAndIndustry("EBITDA Margin", "Manufacturing");
    expect(results).toHaveLength(1);
    expect(results[0]?.benchmarkId).toBe("BMK-MFG-PROF-001");
  });

  it("getBenchmarksByBusinessCategory filters by category", () => {
    const results = repo.getBenchmarksByBusinessCategory("Risk & Governance");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((b) => b.businessCategory === "Risk & Governance")).toBe(true);
  });

  it("getBenchmarksByComparisonType filters by comparison type", () => {
    const results = repo.getBenchmarksByComparisonType("Ratio");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((b) => b.comparisonType === "Ratio")).toBe(true);
  });

  it("getRulesForBenchmark returns exactly 2 active rules for a known benchmark", () => {
    const rules = repo.getRulesForBenchmark("BMK-MFG-PROF-001");
    expect(rules).toHaveLength(2);
    expect(rules.map((r) => r.classification).sort()).toEqual(["Critical / Weak", "Strong / Best-in-Class"]);
  });

  it("getKpiMapEntry returns the 1:1 mapping row for a benchmark", () => {
    const entry = repo.getKpiMapEntry("BMK-MFG-PROF-001");
    expect(entry?.kpiName).toBe("EBITDA Margin");
    expect(entry?.sourceLibrary).toBe("KPI Library");
  });

  it("getSourceForIndustry resolves the per-industry Source Registry entry (join by Industry, no Source ID on Benchmark_Master)", () => {
    const source = repo.getSourceForIndustry("Manufacturing");
    expect(source?.industryCoverage).toBe("Manufacturing");
    expect(source?.provenanceStatus).toBe("placeholder");
  });

  it("getSourceForIndustry returns undefined for an industry with no registry coverage", () => {
    expect(repo.getSourceForIndustry("Not A Real Industry")).toBeUndefined();
  });

  it("searchBenchmarks matches case-insensitively across name/KPI/industry/category", () => {
    const results = repo.searchBenchmarks("ebitda");
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((b) => b.kpiName.toLowerCase().includes("ebitda"))).toBe(true);
  });

  it("searchBenchmarks returns an empty array for an empty query", () => {
    expect(repo.searchBenchmarks("   ")).toEqual([]);
  });

  it("loadWarnings surfaces exactly the 48 known Source-Library-mislabel warnings and nothing else", () => {
    expect(repo.loadWarnings).toHaveLength(48);
    expect(repo.loadWarnings.every((w) => w.includes("was not found in the declared Source Library"))).toBe(true);
  });
});
