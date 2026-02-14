/**
 * Generic tool interface that defines a tool with description, arguments, and run method
 */
export interface Tool<TArgs = Record<string, any>, TReturn = any> {
  /** Description of what the tool does */
  description: string;

  /** Function that executes the tool with the provided arguments */
  run: (args: TArgs) => Promise<TReturn> | TReturn;
}

/**
 * Utility type to extract the arguments type from a Tool
 */
export type ToolArgs<T> = T extends Tool<infer TArgs, any> ? TArgs : never;

/**
 * Utility type to extract the return type from a Tool
 */
export type ToolReturn<T> = T extends Tool<any, infer TReturn> ? TReturn : never;

// Export Jira tools
export { fetchJiraWorkitemTool, type FetchJiraWorkitemArgs } from "./jira-workitem.ts";

// Export Git tools
export { createWorkspaceTool, type CreateWorkspaceArgs, type WorkspaceResult } from "./create-workspace.ts";
export { removeWorkspaceTool, type RemoveWorkspaceArgs, type RemoveWorkspaceResult } from "./remove-workspace.ts";
export { gitDiffBranchesTool, type GitDiffBranchesArgs, type GitDiffBranchesResult } from "./git-diff-branches.ts";

// Export Dev Server tools
export {
  startDevServerTool,
  getDevServerCommandTool,
  hasDevServerTool,
  stopDevServer,
  detectProjectType,
  detectPythonVenvManager,
  type StartDevServerArgs,
  type DevServerResult,
  type HasDevServerArgs,
  type GetDevServerCommandArgs,
  type GetDevServerCommandResult,
  type ProjectType,
  type PythonVenvManager,
} from "./dev-server.ts";

