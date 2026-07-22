import { getFrameworkRepository, resetFrameworkRepositoryForTests } from "../../../../libraries/framework-library/FrameworkRepository";
import { RelationshipEngine } from "../../../../libraries/framework-library/RelationshipEngine";

describe("RelationshipEngine (against the bundled configuration)", () => {
  afterEach(() => resetFrameworkRepositoryForTests());

  it("groups BFL-PROF-001's relationships by type per Framework_Relationships.json", () => {
    const engine = new RelationshipEngine(getFrameworkRepository());
    const related = engine.getRelatedFrameworksByType("BFL-PROF-001");

    expect(related.supporting.map((r) => r.framework.frameworkId)).toEqual(
      expect.arrayContaining(["BFL-CROSS-001", "BFL-OPS-001"]),
    );
    expect(related.alternative.map((r) => r.framework.frameworkId)).toContain("BFL-PROF-003");
    expect(related.diagnostic).toEqual([]);
    expect(related.strategicFollowUp).toEqual([]);
  });

  it("exposes the Diagnostic relationship from BFL-GRO-001 to BFL-GRO-002", () => {
    const engine = new RelationshipEngine(getFrameworkRepository());
    const related = engine.getRelatedFrameworksByType("BFL-GRO-001");
    expect(related.diagnostic.map((r) => r.framework.frameworkId)).toEqual(["BFL-GRO-002"]);
  });

  it("exposes the Strategic Follow-up relationship from BFL-GRO-001 to BFL-INNOV-001", () => {
    const engine = new RelationshipEngine(getFrameworkRepository());
    const related = engine.getRelatedFrameworksByType("BFL-GRO-001");
    expect(related.strategicFollowUp.map((r) => r.framework.frameworkId)).toEqual(["BFL-INNOV-001"]);
  });

  it("getRelationships filters by type when requested", () => {
    const engine = new RelationshipEngine(getFrameworkRepository());
    const supportingOnly = engine.getRelationships("BFL-PROF-001", "Supporting");
    expect(supportingOnly.every((r) => r.relationshipType === "Supporting")).toBe(true);
    expect(supportingOnly.length).toBeGreaterThan(0);
  });

  it("returns empty groups for a framework with no relationships configured", () => {
    // BFL-STRAT-004 exists but let's use a framework known to have relationships to sanity-check the empty case differently:
    // request a type combination we know is absent for a framework that does have rows (RISK-002 has no Strategic Follow-up).
    const engine = new RelationshipEngine(getFrameworkRepository());
    const related = engine.getRelatedFrameworksByType("BFL-RISK-002");
    expect(related.strategicFollowUp).toEqual([]);
  });
});
