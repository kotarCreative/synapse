import type { Tool } from "./index.ts";
import { $ } from "bun";

/**
 * Arguments for getting a diff between two branches
 */
export interface GitDiffBranchesArgs {
  /** The first branch to compare */
  branch1: string;
  /** The second branch to compare */
  branch2?: string;
  /** Optional path to limit the diff to specific files/directories */
  path?: string;
}

/**
 * Result of getting a diff between two branches
 */
export interface GitDiffBranchesResult {
  /** The diff output as a string */
  diff: string;
  /** Whether there are any differences */
  hasChanges: boolean;
}

/**
 * Tool for getting a diff between two git branches
 */
export const gitDiffBranchesTool: Tool<GitDiffBranchesArgs, GitDiffBranchesResult> = {
  description: "Get a diff between two git branches or changes in a branch relative to a base",

  async run(args: GitDiffBranchesArgs): Promise<GitDiffBranchesResult> {
    try {
      const pathArg = args.path ? ` -- ${args.path}` : "";
      const command = args.branch2 
        ? `git diff ${args.branch1}..${args.branch2}${pathArg}`
        : `git diff ${args.branch1}${pathArg}`;

      const result = await $`${{ raw: command }}`.quiet();

      const diff = result.stdout.toString();
      const hasChanges = diff.trim().length > 0;

      return {
        diff,
        hasChanges,
      };
    } catch (error) {
      throw new Error(`Failed to get diff between branches: ${error}`);
    }
  },
};