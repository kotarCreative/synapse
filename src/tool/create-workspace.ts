import type { Tool } from "./index.ts";
import { $ } from "bun";

/**
 * Arguments for creating a git worktree
 */
export interface CreateWorkspaceArgs {
  /** Optional base path where the worktree should be created. Defaults to current directory */
  basePath?: string;
    worktreeName?: string;
}

/**
 * Result of creating a git worktree
 */
export interface WorkspaceResult {
  /** The name of the created worktree directory */
  worktreeName: string;
  /** The name of the created branch */
  branchName: string;
  /** The full path to the created worktree */
  worktreePath: string;
  /** The 8-character hash used in both names */
  hash: string;
}

/**
 * Generates a random 8-character hash using lowercase letters and numbers
 */
function generateHash(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let hash = '';
  for (let i = 0; i < 8; i++) {
    hash += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return hash;
}

/**
 * Tool for creating a git worktree with synapse naming convention
 */
export const createWorkspaceTool: Tool<CreateWorkspaceArgs, WorkspaceResult> = {
  description: "Create a workspace for performing changes in isolation",

  async run(args: CreateWorkspaceArgs = {}): Promise<WorkspaceResult> {
    const hash = generateHash();
    const worktreeName = args.worktreeName || `synapse-${hash}`;
    const branchName = args.worktreeName ? `synapse/${args.worktreeName}` : `synapse/${hash}`;
    const basePath = args.basePath || process.cwd();
    const worktreePath = `${basePath}/${worktreeName}`;

    try {
      // Create the worktree with the new branch
      await $`git worktree add -b ${branchName} ${worktreePath} > /dev/null`;

      return {
        worktreeName,
        branchName,
        worktreePath,
        hash,
      };
    } catch (error) {
      throw new Error(`Failed to create workspace: ${error}`);
    }
  },
};
