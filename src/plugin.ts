/**
 * OpenCode plugin that registers Synapse tools for use by AI agents.
 *
 * This plugin is loaded by the `opencode serve` child process via the
 * `plugin` config field. Each tool wraps an existing Synapse tool from
 * `src/tool/` and returns JSON-serializable results.
 *
 * Note: `startDevServerTool` and `stopDevServer` are excluded because they
 * return stateful `Subprocess` objects that cannot be serialized and are
 * managed by the orchestrator (jira.ts), not by agents.
 */
import { tool, type Plugin } from "@opencode-ai/plugin";
import { fetchJiraWorkitemTool } from "./tool/jira-workitem.ts";
import { createWorkspaceTool } from "./tool/create-workspace.ts";
import { removeWorkspaceTool } from "./tool/remove-workspace.ts";
import { gitDiffBranchesTool } from "./tool/git-diff-branches.ts";
import { hasDevServerTool, getDevServerCommandTool } from "./tool/dev-server.ts";

export default (async (_ctx) => {
  return {
    tool: {
      synapse_fetch_jira_workitem: tool({
        description:
          "Fetch a Jira workitem by issue key. Returns the full issue object including summary, description, status, assignee, and all fields.",
        args: {
          issueKey: tool.schema
            .string()
            .describe('The Jira issue key (e.g., "PROJ-123")'),
        },
        async execute(args) {
          const result = await fetchJiraWorkitemTool.run({
            issueKey: args.issueKey,
          });
          return JSON.stringify(result, null, 2);
        },
      }),

      synapse_create_workspace: tool({
        description:
          "Create an isolated git worktree workspace for performing changes. Creates a new branch with synapse/ prefix and a worktree directory.",
        args: {
          basePath: tool.schema
            .string()
            .optional()
            .describe(
              "Base path where the worktree should be created. Defaults to current directory"
            ),
          worktreeName: tool.schema
            .string()
            .optional()
            .describe(
              "Name for the worktree. Defaults to synapse-{random-hash}"
            ),
          baseBranch: tool.schema
            .string()
            .optional()
            .describe(
              "Base branch to create the worktree from. Defaults to HEAD"
            ),
        },
        async execute(args) {
          const result = await createWorkspaceTool.run({
            basePath: args.basePath,
            worktreeName: args.worktreeName,
            baseBranch: args.baseBranch,
          });
          return JSON.stringify(result, null, 2);
        },
      }),

      synapse_remove_workspace: tool({
        description:
          "Remove a git worktree workspace and its associated branch. Cleans up both the worktree directory and the synapse/ branch.",
        args: {
          workspaceName: tool.schema
            .string()
            .describe(
              "The name of the workspace to remove (e.g., 'synapse-abc12345' or the issue key used during creation)"
            ),
          force: tool.schema
            .boolean()
            .optional()
            .describe(
              "Whether to force removal even if there are uncommitted changes. Defaults to false"
            ),
          removeDirectory: tool.schema
            .boolean()
            .optional()
            .describe(
              "Whether to remove the directory after removing the worktree. Defaults to true"
            ),
        },
        async execute(args) {
          const result = await removeWorkspaceTool.run({
            workspaceName: args.workspaceName,
            force: args.force,
            removeDirectory: args.removeDirectory,
          });
          return JSON.stringify(result, null, 2);
        },
      }),

      synapse_git_diff_branches: tool({
        description:
          "Get a unified diff between two git branches, or between a branch and the working tree. Useful for reviewing changes before committing or creating PRs.",
        args: {
          branch1: tool.schema
            .string()
            .describe("The first branch to compare"),
          branch2: tool.schema
            .string()
            .optional()
            .describe(
              "The second branch to compare. If omitted, compares branch1 against the working tree"
            ),
          path: tool.schema
            .string()
            .optional()
            .describe(
              "Optional path to limit the diff to specific files or directories"
            ),
        },
        async execute(args) {
          const result = await gitDiffBranchesTool.run({
            branch1: args.branch1,
            branch2: args.branch2,
            path: args.path,
          });
          return JSON.stringify(result, null, 2);
        },
      }),

      synapse_has_dev_server: tool({
        description:
          "Check if a dev server is available for the project. Returns true if a dev server command is configured in .synapse/config.json or can be auto-detected from package.json, deno.json, or manage.py.",
        args: {
          projectPath: tool.schema
            .string()
            .optional()
            .describe(
              "Path to the project directory. Defaults to current working directory"
            ),
        },
        async execute(args) {
          const result = await hasDevServerTool.run({
            projectPath: args.projectPath,
          });
          return JSON.stringify({ hasDevServer: result });
        },
      }),

      synapse_get_dev_server_command: tool({
        description:
          "Get the dev server command for a project. Merges config file settings (.synapse/config.json) with auto-detection from package.json scripts, deno.json tasks, or Django manage.py. Returns the command, config, and detected project type.",
        args: {
          projectPath: tool.schema
            .string()
            .optional()
            .describe(
              "Path to the project directory. Defaults to current working directory"
            ),
        },
        async execute(args) {
          const result = await getDevServerCommandTool.run({
            projectPath: args.projectPath,
          });
          return JSON.stringify(result, null, 2);
        },
      }),
    },
  };
}) satisfies Plugin;
