#!/usr/bin/env bun
import yargs from "yargs";
import { hideBin } from "yargs/helpers";
import { JiraAuthCommand } from "./src/cli/jira.ts";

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
cli = cli.command(JiraAuthCommand);

// Parse and execute
cli.parse();
