import { getBenchmarkRepository, resetBenchmarkRepositoryForTests } from "../../../../libraries/benchmark-library/BenchmarkRepository";
import { BenchmarkSelector } from "../../../../libraries/benchmark-library/BenchmarkSelector";

describe("BenchmarkSelector (bundled data)", () => {
  let selector: BenchmarkSelector;

  beforeEach(() => {
    resetBenchmarkRepositoryForTests();
    selector = new BenchmarkSelector(getBenchmarkRepository());
  });

  afterEach(() => {
    resetBenchmarkRepositoryForTests();
  });

  it("selects the exact KPI + Industry match with confidence 0.95", () => {
    const result = selector.select({ kpiName: "EBITDA Margin", industry: "Manufacturing" });
    expect(result.benchmark?.benchmarkId).toBe("BMK-MFG-PROF-001");
    expect(result.confidence).toBeCloseTo(0.95);
    expect(result.selectionReason.some((r) => r.includes("matched Industry"))).toBe(true);
  });

  it("surfaces a placeholder-source WARNING for every selection (v1.0 has no validated sources yet)", () => {
    const result = selector.select({ kpiName: "EBITDA Margin", industry: "Manufacturing" });
    expect(result.source?.provenanceStatus).toBe("placeholder");
    expect(result.selectionReason.some((r) => r.startsWith("WARNING:") && r.includes("PLACEHOLDER"))).toBe(true);
  });

  it("surfaces a KPI-reference WARNING when the benchmark's KPI Name was not found in its declared Source Library", () => {
    // BMK-MFG-FIN-001 (Cash Conversion Cycle) is one of the 48 known mislabeled Source Library rows.
    const result = selector.select({ kpiName: "Cash Conversion Cycle", industry: "Manufacturing" });
    expect(result.benchmark?.benchmarkId).toBe("BMK-MFG-FIN-001");
    const warning = result.selectionReason.find((r) => r.includes("was not found in its declared"));
    expect(warning).toBeDefined();
    expect(warning).toContain("KPI Library");
  });

  it("does not select a cross-industry benchmark as a silent substitute when the exact Industry has none", () => {
    // "Bed Occupancy Rate" only exists for Healthcare — Manufacturing has no such benchmark.
    const result = selector.select({ kpiName: "Bed Occupancy Rate", industry: "Manufacturing" });
    expect(result.benchmark).toBeUndefined();
    expect(result.rejectedCandidates.length).toBeGreaterThan(0);
    expect(result.selectionReason.some((r) => r.includes("cross-industry benchmark is not a valid substitute"))).toBe(
      true,
    );
  });

  it("returns no benchmark and does not fabricate one for a KPI absent from the entire library", () => {
    const result = selector.select({ kpiName: "Totally Fabricated KPI Name", industry: "Manufacturing" });
    expect(result.benchmark).toBeUndefined();
    expect(result.candidates).toEqual([]);
    expect(result.confidence).toBe(0);
    expect(result.selectionReason.some((r) => r.includes("Do not fabricate"))).toBe(true);
  });

  it("returns confidence 0 and an explanatory reason when kpiName is missing", () => {
    const result = selector.select({ kpiName: "", industry: "Manufacturing" });
    expect(result.benchmark).toBeUndefined();
    expect(result.confidence).toBe(0);
    expect(result.selectionReason[0]).toContain("No KPI Name was provided");
  });

  it("returns confidence 0 and an explanatory reason when industry is missing", () => {
    const result = selector.select({ kpiName: "EBITDA Margin", industry: "" });
    expect(result.benchmark).toBeUndefined();
    expect(result.confidence).toBe(0);
    expect(result.selectionReason[0]).toContain("No Industry was provided");
  });

  it("resolves an Industry-Playbook-Library-tagged KPI reference cleanly, with no KPI-reference WARNING", () => {
    // BMK-MFG-OPS-001's KPI Map row tags "Throughput" as Source Library "Industry Playbook Library" and
    // resolves cleanly — contrast with the 48 mislabeled "KPI Library" rows to prove the resolver branches
    // on the declared Source Library tag correctly, not just always warning.
    const result = selector.select({ kpiName: "Throughput", industry: "Manufacturing" });
    expect(result.benchmark?.benchmarkId).toBe("BMK-MFG-OPS-001");
    expect(result.selectionReason.some((r) => r.includes("was not found in its declared"))).toBe(false);
  });
});
