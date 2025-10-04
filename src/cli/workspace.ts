import { createWorkspaceTool } from "../tool/create-workspace.ts";
import { removeWorkspaceTool } from "../tool/remove-workspace.ts";
import { cmd } from "./cmd.ts";
import { styledLog, styledSection, colors } from "./utils.ts";

export const WorkspaceCommand = cmd({
  command: "workspace",
  describe: "manage development workspaces",
  builder: (yargs) =>
    yargs
      .command(WorkspaceCreateCommand)
      .command(WorkspaceRemoveCommand)
      .demandCommand(),
  async handler() {},
});

export const WorkspaceCreateCommand = cmd({
  command: "create",
  describe: "Create workspace",
  builder: (yargs) =>
    yargs
      .option("base-path", {
        alias: "b",
        describe: "Base path where the worktree should be created",
        type: "string",
      }),
  async handler(argv) {
    styledSection("Creating Workspace...");

    const { basePath } = argv;

    try {
      const result = await createWorkspaceTool.run({basePath});

      styledLog("Workspace created successfully!", "success");
      console.log(`${colors.primary}│${colors.reset}`);
      console.log(`${colors.primary}│${colors.reset} Workspace: ${result.worktreeName}`);
      console.log(`${colors.primary}│${colors.reset} Branch: ${result.branchName}`);
      console.log(`${colors.primary}│${colors.reset}`);

      process.exit(0);
    } catch (error) {
      styledLog(`Failed to create workspace: ${error}`, "error");
      process.exit(1);
    }
  },
});

export const WorkspaceRemoveCommand = cmd({
  command: "remove <workspace-name>",
  describe: "Remove workspace",
  builder: (yargs) =>
    yargs
      .positional("workspace-name", {
        describe: "Name of the workspace to remove (e.g., synapse-abc12345 or just abc12345)",
        type: "string",
        demandOption: true,
      })
      .option("force", {
        alias: "f",
        describe: "Force removal even if there are uncommitted changes",
        type: "boolean",
        default: false,
      })
      .option("keep-directory", {
        alias: "k",
        describe: "Keep the workspace directory after removing the worktree",
        type: "boolean",
        default: false,
      }),
  async handler(argv) {
    styledSection("Removing Workspace...");

    const { workspaceName, force, keepDirectory } = argv;

    try {
      const result = await removeWorkspaceTool.run({
        workspaceName,
        force,
        removeDirectory: !keepDirectory
      });

      styledLog("Workspace removed successfully!", "success");
      console.log(`${colors.primary}│${colors.reset}`);
      console.log(`${colors.primary}│${colors.reset} Workspace: ${result.worktreeName}`);
      console.log(`${colors.primary}│${colors.reset} Branch: ${result.branchName}`);
      console.log(`${colors.primary}│${colors.reset} Directory removed: ${result.directoryRemoved ? 'Yes' : 'No'}`);
      console.log(`${colors.primary}│${colors.reset}`);

      process.exit(0);
    } catch (error) {
      styledLog(`Failed to remove workspace: ${error}`, "error");
      process.exit(1);
    }
  },
});