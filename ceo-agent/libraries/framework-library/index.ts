/**
 * CEO Agent Business Framework Library — public entry point.
 *
 * See docs/libraries/framework-library.md for architecture, the selection
 * flow, and how to add a new framework.
 */

export * from "./types";
export * from "./errors";
export { FRAMEWORK_LIBRARY_VERSION, loadFrameworkLibraryConfiguration } from "./configLoader";
export {
  FrameworkRepository,
  getFrameworkRepository,
  resetFrameworkRepositoryForTests,
} from "./FrameworkRepository";
export { RelationshipEngine } from "./RelationshipEngine";
export type { RelatedFrameworksByType, ResolvedRelationship } from "./RelationshipEngine";
export { FrameworkSelector } from "./FrameworkSelector";
export type {
  FrameworkSelectionInput,
  FrameworkSelectionResult,
  MissingDataReport,
  SelectedFrameworkRef,
} from "./FrameworkSelector";
export { buildFrameworkExecutionContext } from "./FrameworkExecutionContext";
export type { FrameworkExecutionContext, FrameworkContextSummary, FrameworkContextRole } from "./FrameworkExecutionContext";
export {
  evaluateCondition,
  evaluateRuleSet,
} from "./DecisionRuleEngine";
export type {
  ComparisonOperator,
  RuleCondition,
  LeafCondition,
  FactComparisonCondition,
  FactBooleanCondition,
  AndCondition,
  OrCondition,
  NotCondition,
  FactMap,
  FactValue,
  DecisionRuleDefinition,
  RuleEvaluationResult,
} from "./DecisionRuleEngine";
export { frameworkLibraryLogger } from "./logging";
export type { LogLevel, LogFields } from "./logging";
