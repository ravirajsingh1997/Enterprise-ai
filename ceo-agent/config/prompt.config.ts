export interface PromptConfig {
  systemPromptPath: string;
  defaultWorkspacePromptDir: string;
  versioningEnabled: boolean;
}

export const promptConfig: PromptConfig = {
  systemPromptPath: "prompts/system/system-prompt.md",
  defaultWorkspacePromptDir: "prompts",
  versioningEnabled: true,
};
