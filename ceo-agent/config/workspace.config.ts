export interface WorkspaceConfig {
  enabledWorkspaces: string[];
  defaultWorkspace: string;
}

export const workspaceConfig: WorkspaceConfig = {
  enabledWorkspaces: [
    "research",
    "analysis",
    "strategy",
    "decision",
    "risk",
    "executive-brief",
    "board-report",
    "automation",
  ],
  defaultWorkspace: "executive-brief",
};
