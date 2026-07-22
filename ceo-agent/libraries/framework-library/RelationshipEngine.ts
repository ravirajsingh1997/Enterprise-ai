import type { FrameworkRepository } from "./FrameworkRepository";
import type { BusinessFramework, FrameworkRelationship, RelationshipType } from "./types";

export interface ResolvedRelationship {
  readonly relationship: FrameworkRelationship;
  readonly framework: BusinessFramework;
}

export interface RelatedFrameworksByType {
  readonly supporting: readonly ResolvedRelationship[];
  readonly diagnostic: readonly ResolvedRelationship[];
  readonly alternative: readonly ResolvedRelationship[];
  readonly strategicFollowUp: readonly ResolvedRelationship[];
}

/**
 * Resolves Framework_Relationships (Step 9) into concrete frameworks so the
 * Selector can offer Supporting / Diagnostic / Alternative / Strategic
 * Follow-up options without the caller re-implementing graph lookups.
 *
 * This is deliberately a thin, deterministic lookup over configuration data
 * — it does not infer relationships from free text (see
 * BusinessFramework.relatedFrameworkNotes for why: that column uses informal
 * names that don't reliably map 1:1 to Framework Name).
 */
export class RelationshipEngine {
  constructor(private readonly repository: FrameworkRepository) {}

  /** Raw relationship rows for a framework, optionally filtered by type. */
  getRelationships(frameworkId: string, type?: RelationshipType): readonly FrameworkRelationship[] {
    const rows = this.repository.getRelationshipsFor(frameworkId);
    return type ? rows.filter((r) => r.relationshipType === type) : rows;
  }

  /** Relationships resolved to their target BusinessFramework, grouped by type. */
  getRelatedFrameworksByType(frameworkId: string): RelatedFrameworksByType {
    const rows = this.repository.getRelationshipsFor(frameworkId);
    const resolved = rows
      .map((relationship) => this.resolve(relationship))
      .filter((r): r is ResolvedRelationship => r !== undefined);

    return {
      supporting: resolved.filter((r) => r.relationship.relationshipType === "Supporting"),
      diagnostic: resolved.filter((r) => r.relationship.relationshipType === "Diagnostic"),
      alternative: resolved.filter((r) => r.relationship.relationshipType === "Alternative"),
      strategicFollowUp: resolved.filter((r) => r.relationship.relationshipType === "Strategic Follow-up"),
    };
  }

  private resolve(relationship: FrameworkRelationship): ResolvedRelationship | undefined {
    const framework = this.repository.findFrameworkById(relationship.relatedFrameworkId);
    if (!framework || !framework.active) return undefined;
    return { relationship, framework };
  }
}
