import type { Tool } from "./index.ts";
import { $ } from "bun";

/**
 * Arguments for creating a git worktree
 */
export interface CreateWorkspaceArgs {
  /** Optional base path where the worktree should be created. Defaults to current directory */
  basePath?: string;
  /** Optional name for the worktree. Defaults to synapse-{hash} */
  worktreeName?: string;
  /** Optional base branch to create the worktree from. Defaults to HEAD */
  baseBranch?: string;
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

    // Create the worktree with the new branch
    // Use nothrow() to capture exit code and output instead of throwing
    // If baseBranch is specified, create worktree from that branch, otherwise use HEAD
    const result = args.baseBranch
      ? await $`git worktree add -b ${branchName} ${worktreePath} ${args.baseBranch} 2>&1`.quiet().nothrow()
      : await $`git worktree add -b ${branchName} ${worktreePath} 2>&1`.quiet().nothrow();

    if (result.exitCode !== 0) {
      const output = result.text();

      // Parse git error messages to provide actionable guidance
      // Check for branch conflict: "fatal: a branch named 'xxx' already exists"
      if (output.includes("branch named") && output.includes("already exists")) {
        throw new Error(
          `Branch '${branchName}' already exists.\n` +
          `  To resolve, either:\n` +
          `  • Delete the existing branch: git branch -D ${branchName}\n` +
          `  • Or remove the associated worktree first: git worktree remove <path> && git branch -D ${branchName}`
        );
      }

      // Check for folder conflict: "fatal: './path' already exists"
      if (output.includes("already exists") && output.includes(worktreePath)) {
        throw new Error(
          `Folder '${worktreePath}' already exists.\n` +
          `  To resolve, either:\n` +
          `  • Remove the existing folder: rm -rf ${worktreePath}\n` +
          `  • Or if it's a worktree, remove it properly: git worktree remove ${worktreePath}`
        );
      }

      // Generic "already exists" fallback (for cases like path with different formatting)
      if (output.includes("already exists")) {
        throw new Error(
          `Path or branch already exists.\n` +
          `  The workspace folder '${worktreePath}' or branch '${branchName}' may already exist.\n` +
          `  To resolve:\n` +
          `  • Remove existing folder: rm -rf ${worktreePath}\n` +
          `  • Remove existing branch: git branch -D ${branchName}\n` +
          `  • Or if it's a worktree: git worktree remove ${worktreePath} && git branch -D ${branchName}`
        );
      }

      if (output.includes("not a git repository")) {
        throw new Error(
          `Not a git repository.\n` +
          `  Run this command from inside a git repository.`
        );
      }

      if (output.includes("is a bare repository")) {
        throw new Error(
          `Cannot create worktree in a bare repository.\n` +
          `  Clone the repository first: git clone <url>`
        );
      }

      // Fall back to the original output
      throw new Error(`Failed to create workspace: ${output.trim() || `exit code ${result.exitCode}`}`);
    }

    return {
      worktreeName,
      branchName,
      worktreePath,
      hash,
    };
  },
};
