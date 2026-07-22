import {
  getBenchmark,
  getBenchmarkLibraryLoadWarnings,
  getSourceForIndustry,
  listBenchmarksByCategory,
  listBenchmarksByIndustry,
  listBenchmarksByKpi,
  resetBenchmarkLibraryServiceForTests,
  searchBenchmarks,
  selectAndInterpret,
  selectBenchmark,
} from "../../../services/benchmarkLibraryService";
import { resetBenchmarkRepositoryForTests } from "../../../libraries/benchmark-library/BenchmarkRepository";
import { BenchmarkNotFoundError } from "../../../libraries/benchmark-library/errors";

afterEach(() => {
  resetBenchmarkLibraryServiceForTests();
  resetBenchmarkRepositoryForTests();
});

describe("benchmarkLibraryService", () => {
  it("getBenchmark returns a known benchmark and throws for an unknown one", () => {
    expect(getBenchmark("BMK-MFG-PROF-001").benchmarkName).toBe("Manufacturing EBITDA Margin Benchmark");
    expect(() => getBenchmark("BMK-NOPE")).toThrow(BenchmarkNotFoundError);
  });

  it("listBenchmarksByIndustry returns exactly 8 benchmarks for Manufacturing", () => {
    expect(listBenchmarksByIndustry("Manufacturing")).toHaveLength(8);
  });

  it("listBenchmarksByKpi finds benchmarks across industries", () => {
    const results = listBenchmarksByKpi("EBITDA Margin");
    expect(results.length).toBeGreaterThanOrEqual(2);
  });

  it("listBenchmarksByCategory filters by Business Category", () => {
    const results = listBenchmarksByCategory("Profitability");
    expect(results.every((b) => b.businessCategory === "Profitability")).toBe(true);
  });

  it("searchBenchmarks finds benchmarks by keyword", () => {
    const results = searchBenchmarks("ebitda");
    expect(results.map((b) => b.benchmarkId)).toContain("BMK-MFG-PROF-001");
  });

  it("getSourceForIndustry resolves the per-industry provenance entry", () => {
    const source = getSourceForIndustry("Manufacturing");
    expect(source?.provenanceStatus).toBe("placeholder");
  });

  it("selectBenchmark delegates to the selector and returns an explainable result", () => {
    const result = selectBenchmark({ kpiName: "EBITDA Margin", industry: "Manufacturing" });
    expect(result.benchmark?.benchmarkId).toBe("BMK-MFG-PROF-001");
    expect(result.confidence).toBeCloseTo(0.95);
    expect(result.selectionReason.length).toBeGreaterThan(0);
  });

  it("selectAndInterpret classifies the actual value against the selected benchmark in one call", () => {
    const { selection, interpretation } = selectAndInterpret({ kpiName: "EBITDA Margin", industry: "Manufacturing" }, 25);
    expect(selection.benchmark?.benchmarkId).toBe("BMK-MFG-PROF-001");
    expect(interpretation?.classification).toBe("Strong / Best-in-Class");
  });

  it("selectAndInterpret returns no interpretation when no benchmark was selected", () => {
    const { selection, interpretation } = selectAndInterpret(
      { kpiName: "Totally Fabricated KPI Name", industry: "Manufacturing" },
      10,
    );
    expect(selection.benchmark).toBeUndefined();
    expect(interpretation).toBeUndefined();
  });

  it("getBenchmarkLibraryLoadWarnings surfaces the 48 known Source-Library-mislabel warnings", () => {
    expect(getBenchmarkLibraryLoadWarnings()).toHaveLength(48);
  });
});
