/**
 * CEO Agent Industry Playbook Library — public entry point.
 *
 * See docs/libraries/industry-library.md for architecture, the selection
 * flow, and how to add a new industry or playbook.
 */

export * from "./types";
export * from "./errors";
export { INDUSTRY_LIBRARY_VERSION, loadIndustryLibraryConfiguration } from "./configLoader";
export type { FrameworkIdResolver } from "./configLoader";
export {
  IndustryPlaybookRepository,
  getIndustryPlaybookRepository,
  resetIndustryPlaybookRepositoryForTests,
} from "./IndustryPlaybookRepository";
export { IndustryPlaybookSelector } from "./IndustryPlaybookSelector";
export { industryLibraryLogger } from "./logging";
export type { LogLevel, LogFields } from "./logging";
