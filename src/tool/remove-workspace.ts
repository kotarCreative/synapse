import type { Tool } from "./index.ts";
import { $ } from "bun";

/**
 * Arguments for removing a git worktree workspace
 */
export interface RemoveWorkspaceArgs {
  /** The name of the workspace to remove (e.g., 'synapse-abc12345') or just the hash (e.g., 'abc12345') */
  workspaceName: string;
  /** Whether to force removal even if there are uncommitted changes. Defaults to false */
  force?: boolean;
  /** Whether to remove the directory after removing the worktree. Defaults to true */
  removeDirectory?: boolean;
}

/**
 * Result of removing a git worktree workspace
 */
export interface RemoveWorkspaceResult {
  /** The name of the removed worktree directory */
  worktreeName: string;
  /** The name of the removed branch */
  branchName: string;
  /** The path that was removed */
  worktreePath: string;
  /** Whether the directory was also removed */
  directoryRemoved: boolean;
}

/**
 * Tool for removing a git worktree workspace with synapse naming convention
 */
export const removeWorkspaceTool: Tool<RemoveWorkspaceArgs, RemoveWorkspaceResult> = {
  description: "Remove a git worktree workspace and its associated branch",

  async run(args: RemoveWorkspaceArgs): Promise<RemoveWorkspaceResult> {
    const { workspaceName, force = false, removeDirectory = true } = args;

    // Determine the full workspace name and branch name
    let worktreeName: string;
    let branchName: string;
    let hash: string;

    if (workspaceName.startsWith('synapse-')) {
      // Full workspace name provided
      worktreeName = workspaceName;
      hash = workspaceName.replace('synapse-', '');
      branchName = `synapse/${hash}`;
    } else {
      // Just hash provided
      hash = workspaceName;
      worktreeName = `synapse-${hash}`;
      branchName = `synapse/${hash}`;
    }

    // Get the worktree path
    const worktreePath = `${process.cwd()}/${worktreeName}`;

    try {
      // Check if worktree exists
      const worktreeList = await $`git worktree list --porcelain`.text();
      const worktreeExists = worktreeList.includes(worktreePath);

      if (!worktreeExists) {
        throw new Error(`Workspace '${worktreeName}' does not exist`);
      }

      // Remove the worktree
      const forceFlag = force ? '--force' : '';
      await $`git worktree remove ${forceFlag} ${worktreePath}`;

      // Remove the branch
      try {
        await $`git branch -D ${branchName}`;
      } catch (branchError) {
        // Branch might not exist or already deleted, continue
        console.warn(`Warning: Could not delete branch ${branchName}: ${branchError}`);
      }

      // Optionally remove the directory
      let directoryRemoved = false;
      if (removeDirectory) {
        try {
          await $`rm -rf ${worktreePath}`;
          directoryRemoved = true;
        } catch (dirError) {
          console.warn(`Warning: Could not remove directory ${worktreePath}: ${dirError}`);
        }
      }

      return {
        worktreeName,
        branchName,
        worktreePath,
        directoryRemoved,
      };
    } catch (error) {
      throw new Error(`Failed to remove workspace: ${error}`);
    }
  },
};