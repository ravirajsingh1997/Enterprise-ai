import { getBenchmarkRepository, resetBenchmarkRepositoryForTests } from "../../../../libraries/benchmark-library/BenchmarkRepository";
import { BenchmarkInterpreter, parseThresholdBoundary } from "../../../../libraries/benchmark-library/BenchmarkInterpreter";

describe("parseThresholdBoundary", () => {
  it("parses a '<' percentage boundary", () => {
    expect(parseThresholdBoundary("< 8%")).toEqual({ operator: "<", value: 8 });
  });

  it("parses a '>' plain-number boundary", () => {
    expect(parseThresholdBoundary("> 90")).toEqual({ operator: ">", value: 90 });
  });

  it("parses a ratio 'x' suffix boundary", () => {
    expect(parseThresholdBoundary("< 0.5x")).toEqual({ operator: "<", value: 0.5 });
  });

  it("parses a unicode '≤' boundary", () => {
    expect(parseThresholdBoundary("≤ 0%")).toEqual({ operator: "≤", value: 0 });
  });

  it("returns undefined for a range (not a single boundary)", () => {
    expect(parseThresholdBoundary("8%–15%")).toBeUndefined();
  });

  it("returns undefined for free-text thresholds ('Below plan/prior period')", () => {
    expect(parseThresholdBoundary("Below plan/prior period")).toBeUndefined();
  });
});

describe("BenchmarkInterpreter (bundled data — higher-is-better)", () => {
  let interpreter: BenchmarkInterpreter;

  beforeEach(() => {
    resetBenchmarkRepositoryForTests();
    interpreter = new BenchmarkInterpreter(getBenchmarkRepository());
  });

  afterEach(() => {
    resetBenchmarkRepositoryForTests();
  });

  // BMK-MFG-PROF-001 (EBITDA Margin, Manufacturing): < 8% Critical | 8-15% Avg | 15-20% Good | > 20% Best, Higher is Better.
  it("classifies below the Low Performance threshold as Critical / Weak", () => {
    const result = interpreter.interpret("BMK-MFG-PROF-001", 5);
    expect(result.status).toBe("classified");
    expect(result.classification).toBe("Critical / Weak");
    expect(result.matchedRule?.ruleId).toBe("BMR-MFG-PROF-001");
  });

  it("classifies between the thresholds as Normal", () => {
    const result = interpreter.interpret("BMK-MFG-PROF-001", 12);
    expect(result.status).toBe("classified");
    expect(result.classification).toBe("Normal");
    expect(result.matchedRule).toBeUndefined();
  });

  it("classifies above the Best-in-Class threshold as Strong / Best-in-Class", () => {
    const result = interpreter.interpret("BMK-MFG-PROF-001", 25);
    expect(result.status).toBe("classified");
    expect(result.classification).toBe("Strong / Best-in-Class");
    expect(result.matchedRule?.ruleId).toBe("BMR-MFG-PROF-002");
  });

  it("treats the exact Low Performance boundary value as NOT triggering Critical (strict '<')", () => {
    const result = interpreter.interpret("BMK-MFG-PROF-001", 8);
    expect(result.classification).toBe("Normal");
  });
});

describe("BenchmarkInterpreter (bundled data — lower-is-better)", () => {
  let interpreter: BenchmarkInterpreter;

  beforeEach(() => {
    resetBenchmarkRepositoryForTests();
    interpreter = new BenchmarkInterpreter(getBenchmarkRepository());
  });

  afterEach(() => {
    resetBenchmarkRepositoryForTests();
  });

  // BMK-MFG-FIN-001 (Cash Conversion Cycle, Manufacturing): > 90 Critical | 60-90 Avg | 30-60 Good | < 30 Best, Lower is Better.
  it("classifies above the Low Performance threshold (worse, since lower is better) as Critical / Weak", () => {
    const result = interpreter.interpret("BMK-MFG-FIN-001", 120);
    expect(result.classification).toBe("Critical / Weak");
  });

  it("classifies below the Best-in-Class threshold (better, since lower is better) as Strong / Best-in-Class", () => {
    const result = interpreter.interpret("BMK-MFG-FIN-001", 20);
    expect(result.classification).toBe("Strong / Best-in-Class");
  });

  it("classifies a mid-range value as Normal", () => {
    const result = interpreter.interpret("BMK-MFG-FIN-001", 70);
    expect(result.classification).toBe("Normal");
  });
});

describe("BenchmarkInterpreter (Contextual direction — must not guess)", () => {
  let interpreter: BenchmarkInterpreter;

  beforeEach(() => {
    resetBenchmarkRepositoryForTests();
    interpreter = new BenchmarkInterpreter(getBenchmarkRepository());
  });

  afterEach(() => {
    resetBenchmarkRepositoryForTests();
  });

  it("returns insufficient_context for a benchmark with Direction 'Contextual', regardless of actual value", () => {
    const result = interpreter.interpret("BMK-PHM-FIN-001", 8);
    expect(result.status).toBe("insufficient_context");
    expect(result.classification).toBeUndefined();
    expect(result.reason).toContain("Contextual");
  });

  it("returns insufficient_context for a Contextual benchmark with non-numeric threshold text", () => {
    const result = interpreter.interpret("BMK-SAS-INV-001", 1);
    expect(result.status).toBe("insufficient_context");
  });
});

describe("BenchmarkInterpreter (missing benchmark)", () => {
  it("propagates BenchmarkNotFoundError from the repository for an unknown Benchmark ID", () => {
    resetBenchmarkRepositoryForTests();
    const interpreter = new BenchmarkInterpreter(getBenchmarkRepository());
    expect(() => interpreter.interpret("BMK-DOES-NOT-EXIST-999", 10)).toThrow();
    resetBenchmarkRepositoryForTests();
  });
});
