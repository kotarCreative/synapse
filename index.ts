#!/usr/bin/env bun
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { JiraCommand } from "./src/cli/jira.ts";
import { WorkspaceCommand } from "./src/cli/workspace.ts";
import { DiffCommand } from "./src/cli/diff.ts";
import { ConfigCommand } from "./src/cli/config.ts";

// Define the CLI with yargs
let cli = yargs(hideBin(process.argv))
  .scriptName("synapse")
  .usage("Usage: $0 <command> [options]")
  .demandCommand(1, "You need at least one command before moving on")
  .help("h")
  .alias("h", "help")
  .version("1.0.0")
  .strict();

// Register commands
cli = cli.command(JiraCommand).command(WorkspaceCommand).command(DiffCommand).command(ConfigCommand);

// Parse and execute
cli.parse();
