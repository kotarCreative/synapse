import {
  createOpencodeClient,
  OpencodeClient,
  type Part,
  type TextPart,
  type Event,
} from "@opencode-ai/sdk";
import { createOpencodeServer } from "@opencode-ai/sdk/server";
import { $ } from "bun";
import { JiraAuth } from "../auth/jira-auth.ts";
import { createWorkspaceTool, type WorkspaceResult } from "../tool/create-workspace.ts";
import { fetchJiraWorkitemTool } from "../tool/jira-workitem.ts";
import {
  startDevServerTool,
  hasDevServerTool,
  getDevServerCommandTool,
  stopDevServer,
  detectProjectType,
  type DevServerResult,
  type ProjectType,
} from "../tool/dev-server.ts";
import { Config, type ValidatorCredentials, type ProjectAnalysis } from "../config/project-config.ts";
import { parseProjectAnalysis } from "../utils/project-analysis.ts";
import {
  buildDevServerSuccessContext,
  buildDevServerFailureContext,
  buildValidatorContext,
} from "../utils/fix-context.ts";
import { cmd } from "./cmd.ts";
import {
  styledTitleLog,
  styledSection,
  styledLog,
  promptInput,
  formatDescription,
  withRetry,
  createProgressTracker,
  type ProgressTracker,
} from "./utils.ts";

// =============================================================================
// Configuration
// =============================================================================

interface FixConfig {
  /** Model to use for plan generation */
  planModel: { providerID: string; modelID: string };
  /** Model to use for fix execution */
  fixModel: { providerID: string; modelID: string };
  /** Server hostname */
  hostname: string;
  /** Server port */
  port: number;
  /** Maximum wait time for agent responses in seconds */
  maxWaitTime: number;
  /** If true, only generate plan without executing */
  dryRun: boolean;
  /** Validator credentials for automated testing */
  validatorCredentials?: ValidatorCredentials;
  /** Validator login URL path */
  validatorLoginUrl?: string;
  /** Dev server URL (set at runtime after starting) */
  devServerUrl?: string;
  /** Base branch to create the fix worktree from */
  baseBranch?: string;
}

const DEFAULT_CONFIG: FixConfig = {
  planModel: {
    providerID: "github-copilot",
    modelID: "gpt-5.1-codex-mini",
  },
  fixModel: {
    providerID: "github-copilot",
    modelID: "grok-code-fast-1",
  },
  hostname: "127.0.0.1",
  port: 0, // Use 0 to let the system assign an available port
  maxWaitTime: 1800, // 30 minutes
  dryRun: false,
};

// =============================================================================
// Types
// =============================================================================

type OpencodeServer = Awaited<ReturnType<typeof createOpencodeServer>>;

interface SessionResult {
  success: boolean;
  messages: Array<{ info: unknown; parts: Part[] }>;
  textOutput: string | null;
}

// =============================================================================
// Commands
// =============================================================================

export const JiraCommand = cmd({
  command: "jira",
  describe: "manage Jira credentials and workitems",
  builder: (yargs) =>
    yargs
      .command(JiraAuthLoginCommand)
      .command(JiraAuthLogoutCommand)
      .command(JiraAuthStatusCommand)
      .command(JiraFetchWorkitemCommand)
      .command(JiraFixWorkItemCommand)
      .demandCommand(),
  async handler() {},
});

export const JiraAuthLoginCommand = cmd({
  command: "login",
  describe: "login to Jira",
  builder: (yargs) => yargs,
  async handler() {
    styledSection("Jira Login");

    // Check if already logged in
    const existingCreds = await JiraAuth.getCredentials();
    if (existingCreds) {
      styledTitleLog("Already logged in to Jira", "success");
      const testConnection = await JiraAuth.testConnection(existingCreds);
      if (testConnection) {
        styledTitleLog("Connection test successful", "success");
        process.exit(0);
      } else {
        styledTitleLog(
          "Stored credentials may be invalid. Please re-enter them.",
          "warning"
        );
      }
    }

    // Prompt for credentials
    const url = await promptInput(
      "Jira URL (e.g., https://yourcompany.atlassian.net): "
    );
    const email = await promptInput("Jira Email: ");
    const token = await promptInput("Jira API Token: ", true); // Mask input for token

    if (!url || !email || !token) {
      styledTitleLog("All fields are required", "error");
      process.exit(1);
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      styledTitleLog("Invalid URL format", "error");
      process.exit(1);
    }

    const credentials = { url, email, token };

    // Test connection
    styledTitleLog("Testing connection...", "info");
    const isValid = await JiraAuth.testConnection(credentials);

    if (!isValid) {
      styledTitleLog(
        "Failed to connect to Jira. Please check your credentials.",
        "error"
      );
      process.exit(1);
    }

    // Store credentials
    await JiraAuth.storeCredentials(credentials);
    styledTitleLog("Successfully logged in to Jira!", "success");
    process.exit(0);
  },
});

export const JiraAuthLogoutCommand = cmd({
  command: "logout",
  describe: "logout from Jira",
  builder: (yargs) => yargs,
  async handler() {
    styledSection("Jira Logout");

    const credentials = await JiraAuth.getCredentials();
    if (!credentials) {
      styledTitleLog("Not currently logged in to Jira", "error");
      process.exit(1);
    }

    await JiraAuth.clearCredentials();
    styledTitleLog("Successfully logged out of Jira", "success");
    process.exit(0);
  },
});

export const JiraAuthStatusCommand = cmd({
  command: "status",
  describe: "check Jira authentication status",
  builder: (yargs) => yargs,
  async handler() {
    styledSection("Jira Status");

    const credentials = await JiraAuth.getCredentials();
    if (!credentials) {
      styledTitleLog(
        'Not logged in to Jira. Run "synapse jira login" first.',
        "error"
      );
      process.exit(1);
    }

    const statusLines = [
      `URL: ${credentials.url}`,
      `Email: ${credentials.email}`,
      `Token: ${credentials.token ? "Set" : "Not set"}`,
    ];
    styledSection("Credentials", statusLines);

    // Test connection
    styledTitleLog("Testing connection...", "info");
    const isValid = await JiraAuth.testConnection(credentials);
    if (isValid) {
      styledTitleLog("Connection successful", "success");
      process.exit(0);
    } else {
      styledTitleLog("Connection failed", "error");
      process.exit(1);
    }
  },
});

export const JiraFetchWorkitemCommand = cmd({
  command: "workitem <issueKey>",
  describe: "fetch a Jira workitem by issue key",
  builder: (yargs) =>
    yargs.positional("issueKey", {
      describe: "The Jira issue key (e.g., PROJ-123)",
      type: "string",
      demandOption: true,
    }),
  async handler(argv) {
    styledSection("Jira Fetch Workitem");

    const issueKey = argv.issueKey as string;

    try {
      styledSection(`Fetching workitem ${issueKey}...`);
      const workitem = await fetchJiraWorkitemTool.run({ issueKey });

      styledTitleLog("Workitem fetched successfully!", "success");
      styledLog(``);
      styledLog(`Key: ${workitem.key}`);
      styledLog(`ID: ${workitem.id}`);
      styledLog(`Summary: ${workitem.fields.summary}`);
      styledLog(`Status: ${workitem.fields.status?.name || "Unknown"}`);
      styledLog(
        `Assignee: ${workitem.fields.assignee?.displayName || "Unassigned"}`
      );
      styledLog(
        `Reporter: ${workitem.fields.reporter?.displayName || "Unknown"}`
      );
      styledLog(
        `Created: ${new Date(workitem.fields.created).toLocaleString()}`
      );
      styledLog(
        `Updated: ${new Date(workitem.fields.updated).toLocaleString()}`
      );

      if (workitem.fields.description) {
        const descriptionText = formatDescription(workitem.fields.description);
        styledLog(`${descriptionText}`);
      }

      process.exit(0);
    } catch (error) {
      styledTitleLog(`Failed to fetch workitem ${issueKey}: ${error}`, "error");
      process.exit(1);
    }
  },
});

export const JiraFixWorkItemCommand = cmd({
  command: "fix <issueKey>",
  describe: "Create a fix for a Jira workitem by issue key",
  builder: (yargs) =>
    yargs
      .positional("issueKey", {
        describe: "The Jira issue key (e.g., PROJ-123)",
        type: "string",
        demandOption: true,
      })
      .option("plan-model", {
        describe: "Model to use for plan generation (format: provider/model)",
        type: "string",
      })
      .option("fix-model", {
        describe: "Model to use for fix execution (format: provider/model)",
        type: "string",
      })
      .option("port", {
        describe: "Port for the OpenCode server (0 = auto-assign)",
        type: "number",
        default: DEFAULT_CONFIG.port,
      })
      .option("timeout", {
        describe: "Maximum wait time for agent responses in seconds",
        type: "number",
        default: DEFAULT_CONFIG.maxWaitTime,
      })
      .option("dry-run", {
        describe: "Generate plan only, don't execute it",
        type: "boolean",
        default: false,
      })
      .option("validator-email", {
        describe: "Override validator email for testing (overrides .synapse/config.json)",
        type: "string",
      })
      .option("validator-password", {
        describe: "Override validator password for testing (overrides .synapse/config.json)",
        type: "string",
      })
      .option("base-branch", {
        describe: "Base branch to create the fix worktree from (defaults to HEAD)",
        type: "string",
      }),
  async handler(argv) {
    const issueKey = argv.issueKey;
    if (!issueKey) {
      styledTitleLog("Issue key is required", "error");
      process.exit(1);
    }

    // Build configuration from defaults and CLI options
    const config = await buildConfig(argv);

    console.log("");
    styledTitleLog(`Fixing ${issueKey}`);
    console.log("");

    // Pre-load prompt templates in parallel while we set up
    const templatePromises = Promise.all([
      Bun.file(new URL("../agent/plan-generator.md", import.meta.url)).text(),
      Bun.file(new URL("../agent/plan-executor.md", import.meta.url)).text(),
      Bun.file(new URL("../agent/project-analyzer.md", import.meta.url)).text(),
    ]);

    // Set up abort controller for Ctrl+C handling
    const abortController = new AbortController();
    let server: OpencodeServer | null = null;
    let workspace: WorkspaceResult | null = null;
    let devServer: DevServerResult | null = null;
    const originalCwd = process.cwd();
    let cleanupDone = false;
    let isSuccessfulCompletion = false;

    // Create progress tracker for visual feedback
    const progress = createProgressTracker();

    const cleanup = async () => {
      if (cleanupDone) return;
      cleanupDone = true;

      progress.stop();
      console.log("");
      styledTitleLog("Cleaning up...", "info");

      // Stop dev server if running
      if (devServer) {
        try {
          styledLog("  Stopping dev server...");
          await stopDevServer(devServer);
        } catch {
          // Ignore errors during cleanup
        }
        devServer = null;
      }

      // Close server safely
      if (server) {
        try {
          server.close();
        } catch {
          // Ignore errors during cleanup
        }
        server = null;
      }

      // Remove worktree on failure (only if we created one and we're cleaning up due to error)
      if (workspace?.worktreePath && !isSuccessfulCompletion) {
        try {
          styledLog("  Removing worktree...");
          // First change back to original directory before removing worktree
          process.chdir(originalCwd);
          await $`git worktree remove ${workspace.worktreePath} --force`.quiet();
        } catch {
          // Ignore - worktree might not exist or already removed
        }
      }

      // Restore original working directory safely
      try {
        process.chdir(originalCwd);
      } catch {
        // Ignore errors during cleanup
      }
    };

    // Handle Ctrl+C
    const handleSignal = async () => {
      progress.stop();
      console.log("");
      styledTitleLog("Operation cancelled by user", "warning");
      abortController.abort();
      await cleanup();
      process.exit(130);
    };

    process.on("SIGINT", handleSignal);
    process.on("SIGTERM", handleSignal);

    try {
      // =======================================================================
      // Phase: Getting Context
      // =======================================================================
      progress.startSection("Getting Context");

      // Fetch the workitem (with retry for transient failures)
      progress.runItem("fetch-workitem", `Fetching workitem ${issueKey}`);
      const issue = await withRetry(
        async () => fetchJiraWorkitemTool.run({ issueKey }),
        {
          maxAttempts: 3,
          delayMs: 1000,
          onRetry: (_error, _attempt) => {
            // Silently retry - the spinner indicates progress
          },
        }
      );
      progress.completeItem("fetch-workitem");

      // Create workspace
      progress.runItem("create-workspace", "Creating workspace");
      workspace = await createWorkspaceTool.run({
        worktreeName: issueKey.toLowerCase(),
        baseBranch: config.baseBranch,
      });
      progress.completeItem("create-workspace");

      // Move into the new workspace
      process.chdir(workspace.worktreePath);

      // Start OpenCode server
      progress.runItem("start-server", "Starting OpenCode server");

      // Clear any server password for programmatic usage - we don't need auth for internal servers
      const originalPassword = process.env.OPENCODE_SERVER_PASSWORD;
      delete process.env.OPENCODE_SERVER_PASSWORD;

      // Resolve the plugin path as a file:// URL since the opencode server
      // treats plugin strings without the file:// protocol as npm packages
      // and attempts to install them via `bun add`.
      const pluginPath = new URL("../plugin.ts", import.meta.url).href;

      server = await createOpencodeServer({
        hostname: config.hostname,
        port: config.port,
        signal: abortController.signal,
        config: {
          // Register Synapse tools as agent-accessible tools via plugin
          plugin: [pluginPath],
          // Enable browser automation and testing MCPs
          mcp: {
            // Playwright MCP for browser automation (clicks, typing, screenshots)
            // See: https://github.com/microsoft/playwright-mcp
            playwright: {
              type: "local",
              command: ["npx", "@playwright/mcp@latest"],
              enabled: true,
            },
            // Chrome DevTools MCP for performance testing and debugging
            // See: https://github.com/anthropics/anthropic-quickstarts/tree/main/mcp-chrome-devtools
            "chrome-devtools": {
              type: "local",
              command: ["npx", "-y", "chrome-devtools-mcp@latest"],
              enabled: true,
            },
          },
        },
      });

      // Restore original password after server starts
      if (originalPassword !== undefined) {
        process.env.OPENCODE_SERVER_PASSWORD = originalPassword;
      }

      progress.completeItem("start-server");

      const client = createOpencodeClient({
        baseUrl: server.url,
      });

      // Get the pre-loaded templates
      const [planPromptTemplate, fixPromptTemplate, analyzerPromptTemplate] = await templatePromises;

      // Extract issue information
      const summary = issue.fields.summary || "No summary available";
      const description = formatDescription(issue.fields.description);
      const issueType = issue.fields.issuetype?.name || "Unknown";

      // =======================================================================
      // Phase: Project Analysis
      // =======================================================================
      progress.startSection("Analyzing Project");

      progress.runItem("create-analysis-session", "Creating analysis session");
      let projectAnalysis: ProjectAnalysis | null = null;

      try {
        const analysisResult = await runAgentSession(
          client,
          "Project Analysis",
          analyzerPromptTemplate,
          config.planModel,
          config.maxWaitTime,
          abortController.signal,
          progress,
          "create-analysis-session",
          "analyze-project"
        );

        if (analysisResult.success && analysisResult.textOutput) {
          projectAnalysis = parseProjectAnalysis(analysisResult.textOutput);
        }

        if (projectAnalysis) {
          progress.completeItem("analyze-project");
        } else {
          progress.failItem("analyze-project");
          styledTitleLog("Warning: Could not parse project analysis, falling back to auto-detection", "warning");
        }
      } catch (analysisError) {
        progress.failItem("analyze-project");
        const errorMessage = analysisError instanceof Error ? analysisError.message : String(analysisError);
        styledTitleLog(`Warning: Project analysis failed: ${errorMessage}`, "warning");
        styledLog("Falling back to auto-detection for framework and dev server configuration.");
      }

      // =======================================================================
      // Phase: Generating Fix Plan
      // =======================================================================
      progress.startSection("Generating Fix Plan");

      const issueData = `
      Create a fix plan using the following details:
      **Details**
      IssueKey: ${issueKey}
      Summary: ${summary}
      Description: ${description}
      IssueType: ${issueType}
      `;

      const planPrompt = planPromptTemplate + issueData + (projectAnalysis ? `
---
## Pre-computed Project Analysis

The following project analysis has been pre-computed. Use it as-is for your plan's "## Project Analysis" section. Do NOT re-analyze the project -- include this analysis verbatim in your output.

\`\`\`json
${JSON.stringify(projectAnalysis, null, 2)}
\`\`\`
` : "");

      progress.runItem("create-plan-session", "Creating agent session");
      const planResult = await runAgentSession(
        client,
        `Fix Plan for ${issueKey}`,
        planPrompt,
        config.planModel,
        config.maxWaitTime,
        abortController.signal,
        progress,
        "create-plan-session",
        "generate-plan"
      );

      if (!planResult.success) {
        progress.failItem("generate-plan");
        throw new Error("Failed to generate fix plan");
      }

      // Check for sentinel responses indicating issues
      if (planResult.textOutput?.includes("[synapse-insufficient-detail]")) {
        progress.failItem("generate-plan");
        progress.stop();
        console.log("");
        styledTitleLog("Insufficient details in the Jira issue to create a fix plan", "error");
        styledLog("The issue description may need more context about the problem or expected behavior.");
        process.exit(1);
      }

      // Check that the fix plan file was created
      const fixPlanPath = `.synapse/plans/${issueKey}.md`;
      const fixPlanExists = await Bun.file(fixPlanPath).exists();

      if (!fixPlanExists) {
        progress.failItem("generate-plan");
        progress.stop();
        console.log("");
        styledTitleLog("Error creating fix plan", "error");
        styledLog(`Fix plan file not found at ${fixPlanPath}`);
        styledLog(`Last Agent output: ${planResult.textOutput?.substring(0, 500) || "No output"}...`);
        process.exit(1);
      }

      // Read and verify the file has content (not just created empty)
      const fixPlanContent = await Bun.file(fixPlanPath).text();
      if (!fixPlanContent || fixPlanContent.trim().length === 0) {
        progress.failItem("generate-plan");
        progress.stop();
        console.log("");
        styledTitleLog("Error: Fix plan file is empty", "error");
        styledLog(`Last Agent output: ${planResult.textOutput?.substring(0, 500) || "No output"}...`);
        process.exit(1);
      }

      progress.completeItem("generate-plan");

      // Handle dry-run mode
      if (config.dryRun) {
        progress.stop();
        console.log("");
        styledSection("Dry run mode - plan generated but not executed");
        styledLog("");
        styledLog("Generated fix plan:");
        styledLog("");
        fixPlanContent.split("\n").forEach(line => styledLog(`  ${line}`));
        styledLog("");
        styledTitleLog("Dry run complete. Use without --dry-run to execute the plan.", "success");
        isSuccessfulCompletion = true;
        return;
      }

      // =======================================================================
      // Phase: Executing Fix Plan
      // =======================================================================
      progress.startSection("Executing Fix Plan");

      // Start dev server if the project has one configured
      let devServerContext = "";
      // Use analysis data for project type if available, otherwise fall back to auto-detection
      const projectType: ProjectType = projectAnalysis?.framework.runtime as ProjectType || await detectProjectType(workspace.worktreePath);
      const hasDevServer = await hasDevServerTool.run({ projectPath: workspace.worktreePath });
      if (hasDevServer) {
        progress.runItem("start-dev-server", "Starting dev server");
        try {
          // Use analysis data to configure the dev server if available
          const devServerOverrides: Record<string, string | number> = {};
          if (projectAnalysis?.devServer) {
            if (projectAnalysis.devServer.command) devServerOverrides.command = projectAnalysis.devServer.command;
            if (projectAnalysis.devServer.port) devServerOverrides.port = projectAnalysis.devServer.port;
          }

          devServer = await startDevServerTool.run({
            projectPath: workspace.worktreePath,
            ...devServerOverrides,
          });
          progress.completeItem("start-dev-server");

          devServerContext = buildDevServerSuccessContext({
            devServer,
            projectAnalysis,
            projectType,
          });
        } catch (devServerError) {
          progress.failItem("start-dev-server");
          const errorMessage = devServerError instanceof Error ? devServerError.message : String(devServerError);
          styledTitleLog(`Warning: Could not start dev server: ${errorMessage}`, "warning");

          // Get suggested config for the agent to try starting the server itself
          const serverConfig = await getDevServerCommandTool.run({ projectPath: workspace.worktreePath });

          devServerContext = buildDevServerFailureContext({
            errorMessage,
            projectAnalysis,
            projectType,
            suggestedCommand: projectAnalysis?.devServer.command || serverConfig?.command,
            suggestedPort: projectAnalysis?.devServer.port || serverConfig?.config.port,
          });
        }
      }

      // Build validator credentials context if available
      let validatorCtx = "";
      if (config.validatorCredentials) {
        validatorCtx = buildValidatorContext({
          credentials: config.validatorCredentials,
          projectAnalysis,
          projectType,
          loginUrl: config.validatorLoginUrl,
        });
      }

      // Pass the fix plan content directly to the executor
      // This avoids race conditions with the agent trying to find the file
      const fixPrompt = `${fixPromptTemplate}
${devServerContext}
${validatorCtx}
---
## Fix Plan Content

The fix plan is provided below. Execute this plan step by step:

${fixPlanContent}
`;

      progress.runItem("create-fix-session", "Creating agent session");
      const fixResult = await runAgentSession(
        client,
        `Fix Execution for ${issueKey}`,
        fixPrompt,
        config.fixModel,
        config.maxWaitTime,
        abortController.signal,
        progress,
        "create-fix-session",
        "execute-plan"
      );

      if (!fixResult.success) {
        progress.failItem("execute-plan");
        throw new Error("Failed to execute fix plan");
      }

      // Check for validation sentinel responses
      if (fixResult.textOutput?.includes("[synapse-validation-failed]")) {
        progress.failItem("execute-plan");
        progress.stop();
        console.log("");
        styledTitleLog("Validation failed after multiple retry attempts", "error");
        if (fixResult.textOutput) {
          styledLog(fixResult.textOutput);
        }
        process.exit(1);
      }

      if (fixResult.textOutput?.includes("[synapse-validation-inconclusive]")) {
        progress.completeItem("execute-plan");
        progress.stop();
        console.log("");
        styledTitleLog("Fix applied but validation could not be confirmed", "warning");
        styledLog("");
        styledLog("The code changes have been made and committed, but the validator");
        styledLog("could not access the dev server to confirm the fix works.");
        styledLog("");
        styledLog("Manual testing is required to verify the fix.");
        if (fixResult.textOutput) {
          styledLog("");
          styledLog(fixResult.textOutput);
        }
        // Still mark as successful since code was applied, but user knows manual testing is needed
        isSuccessfulCompletion = true;
        return;
      }

      progress.completeItem("execute-plan");
      progress.stop();

      console.log("");
      styledTitleLog("Fix completed successfully!", "success");
      if (fixResult.textOutput) {
        styledLog(fixResult.textOutput);
      }
      isSuccessfulCompletion = true;
    } catch (error) {
      if (abortController.signal.aborted) {
        // Already handled by signal handler
        return;
      }

      // Cleanup before exiting on error
      await cleanup();

      // Remove signal handlers
      process.off("SIGINT", handleSignal);
      process.off("SIGTERM", handleSignal);

      styledTitleLog(
        `Failed to execute fix plan: ${
          error instanceof Error ? error.message : String(error)
        }`,
        "error"
      );
      process.exit(1);
    } finally {
      // Remove signal handlers
      process.off("SIGINT", handleSignal);
      process.off("SIGTERM", handleSignal);

      await cleanup();
    }
  },
});

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Build configuration from CLI arguments and defaults
 */
async function buildConfig(argv: {
  planModel?: string;
  fixModel?: string;
  port?: number;
  timeout?: number;
  dryRun?: boolean;
  validatorEmail?: string;
  validatorPassword?: string;
  baseBranch?: string;
}): Promise<FixConfig> {
  const config: FixConfig = { ...DEFAULT_CONFIG };

  if (argv.planModel) {
    const [providerID, modelID] = argv.planModel.split("/");
    if (providerID && modelID) {
      config.planModel = { providerID, modelID };
    }
  }

  if (argv.fixModel) {
    const [providerID, modelID] = argv.fixModel.split("/");
    if (providerID && modelID) {
      config.fixModel = { providerID, modelID };
    }
  }

  if (argv.port !== undefined) {
    config.port = argv.port;
  }

  if (argv.timeout !== undefined) {
    config.maxWaitTime = argv.timeout;
  }

  if (argv.dryRun !== undefined) {
    config.dryRun = argv.dryRun;
  }

  // Load validator credentials - CLI args take precedence over config (project > global)
  if (argv.validatorEmail && argv.validatorPassword) {
    config.validatorCredentials = {
      email: argv.validatorEmail,
      password: argv.validatorPassword,
    };
  } else {
    // Try to load from merged config (project > global)
    const validatorCredentials = await Config.getValidatorCredentials();
    if (validatorCredentials) {
      config.validatorCredentials = validatorCredentials;
    }
  }

  // Always load the login URL from config if not already set
  // (needed even when credentials come from CLI args)
  const validatorLoginUrl = await Config.getValidatorLoginUrl();
  if (validatorLoginUrl) {
    config.validatorLoginUrl = validatorLoginUrl;
  }

  // Set base branch if provided
  if (argv.baseBranch) {
    config.baseBranch = argv.baseBranch;
  }

  return config;
}

/**
 * Run an agent session with the given prompt and wait for completion
 */
async function runAgentSession(
  client: OpencodeClient,
  title: string,
  prompt: string,
  model: { providerID: string; modelID: string },
  maxWaitTime: number,
  signal?: AbortSignal,
  progress?: ProgressTracker,
  sessionItemId?: string,
  workItemId?: string
): Promise<SessionResult> {
  // Create a new session (with retry for transient failures)
  // Note: The SDK defaults to ThrowOnError=false, returning { data, error }
  // instead of throwing on HTTP errors. We must check for errors inside the
  // retry callback so that transient HTTP failures (e.g. 400/500) are retried.
  const session = await withRetry(
    async () => {
      const result = await client.session.create({ body: { title } });
      if (result.data) {
        return result.data;
      }
      const errorDetail = result.error
        ? JSON.stringify(result.error)
        : "unknown error";
      throw new Error(`Failed to create session: ${errorDetail}`);
    },
    {
      maxAttempts: 3,
      delayMs: 500,
      onRetry: (_error, _attempt) => {
        // Silent retry - spinner shows activity
      },
    }
  );

  // Complete session creation item and start work item
  if (progress && sessionItemId) {
    progress.completeItem(sessionItemId);
  }
  if (progress && workItemId) {
    progress.runItem(workItemId, "Agent working...");
  }

  // Track any errors from the prompt
  let promptError: Error | null = null;

  // Start the prompt - capture errors for later handling
  // The promise is kept for side effects (error tracking) but we don't await it directly
  const _promptPromise = client.session.prompt({
    path: { id: session.id },
    body: {
      model,
      parts: [{ type: "text", text: prompt }],
    },
  }).catch((err) => {
    promptError = err instanceof Error ? err : new Error(String(err));
    // Don't re-throw - let waitForSessionCompletion detect the error state
  });

  // Wait for the agent to complete (via SSE or polling)
  await waitForSessionCompletion(client, session.id, maxWaitTime, signal, progress, workItemId);

  // Check if prompt had an error that wasn't caught via completion detection
  if (promptError) {
    // Verify the session actually completed - if not, throw the error
    const messagesResponse = await client.session.messages({
      path: { id: session.id },
    });
    const messages = messagesResponse.data;
    const lastMessage = messages?.[messages.length - 1];
    const info = lastMessage?.info as Record<string, unknown> | undefined;
    const time = info?.time as { completed?: number } | undefined;

    if (!time?.completed) {
      throw promptError;
    }
  }

  // Get the messages after the agent completes
  const messagesResponse = await client.session.messages({
    path: { id: session.id },
  });

  const messages = messagesResponse.data;
  if (!messages || messages.length === 0) {
    return { success: false, messages: [], textOutput: null };
  }

  // Extract the last text output
  const textOutput = extractLastTextOutput(messages);

  return {
    success: true,
    messages,
    textOutput,
  };
}

/**
 * Wait for session completion using Server-Sent Events (SSE) with polling fallback.
 *
 * The SDK provides an event stream that emits:
 * - session.idle: Agent has completed its work
 * - session.error: Agent encountered an error
 *
 * Falls back to polling if SSE connection fails.
 */
async function waitForSessionCompletion(
  client: OpencodeClient,
  sessionId: string,
  maxWaitTime: number,
  signal?: AbortSignal,
  _progress?: ProgressTracker,
  _workItemId?: string
): Promise<void> {
  const maxWaitTimeMs = maxWaitTime * 1000;

  return new Promise<void>((resolve, reject) => {
    let pollIntervalId: ReturnType<typeof setInterval> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let completed = false;

    const cleanup = () => {
      if (pollIntervalId) clearInterval(pollIntervalId);
      if (timeoutId) clearTimeout(timeoutId);
    };

    const complete = (error?: Error) => {
      if (completed) return;
      completed = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };

    // Set up abort handler
    if (signal) {
      if (signal.aborted) {
        complete(new Error("Operation was cancelled"));
        return;
      }
      signal.addEventListener("abort", () => {
        complete(new Error("Operation was cancelled"));
      });
    }

    // Set up timeout
    timeoutId = setTimeout(() => {
      complete(new Error(`Agent response timeout after ${maxWaitTime} seconds`));
    }, maxWaitTimeMs);

    // Polling function (used as fallback or primary method)
    const poll = async () => {
      if (completed) return;

      try {
        const messagesResponse = await client.session.messages({
          path: { id: sessionId },
        });

        const messages = messagesResponse.data;

        if (messages && messages.length > 0) {
          const lastMessage = messages[messages.length - 1];
          if (!lastMessage) return;

          const info = lastMessage.info as Record<string, unknown>;

          if (info.role === "assistant") {
            const time = info.time as { created: number; completed?: number } | undefined;

            if (time?.completed) {
              complete();
              return;
            }

            if (info.error) {
              const error = info.error as { name: string; data: { message?: string } };
              complete(new Error(`Agent error: ${error.name} - ${error.data?.message || "Unknown error"}`));
              return;
            }
          }
        }
      } catch (err) {
        if (err instanceof Error && err.message === "Operation was cancelled") {
          complete(err);
        }
        // Ignore other polling errors and continue
      }
    };

    const startPolling = () => {
      if (pollIntervalId) return; // Already polling

      const pollIntervalMs = 2000;

      // Initial poll after a short delay
      setTimeout(poll, 500);
      pollIntervalId = setInterval(poll, pollIntervalMs);
    };

    // Try to use SSE for real-time completion detection
    const trySSE = async () => {
      try {
        const eventResult = await client.event.subscribe({
          onSseEvent: (event) => {
            if (completed) return;

            const data = event.data as Event;

            if (data.type === "session.idle") {
              const props = data.properties as { sessionID?: string };
              if (props.sessionID === sessionId) {
                complete();
              }
            } else if (data.type === "session.error") {
              const props = data.properties as { info?: { id?: string; error?: { name?: string; data?: { message?: string } } } };
              if (props.info?.id === sessionId) {
                const error = props.info?.error;
                complete(new Error(`Agent error: ${error?.name || "Unknown"} - ${error?.data?.message || "Unknown error"}`));
              }
            }
          },
          onSseError: () => {
            // SSE failed - fall back to polling
            if (!completed) {
              startPolling();
            }
          },
          sseMaxRetryAttempts: 2,
        });

        // Read from the stream to keep it alive
        if (eventResult?.stream) {
          (async () => {
            try {
              for await (const _ of eventResult.stream) {
                if (completed) break;
              }
            } catch {
              // Stream closed or errored - start polling if not already done
              if (!completed && !pollIntervalId) {
                startPolling();
              }
            }
          })();
        }
      } catch {
        // SSE not available or failed to start, use polling
        startPolling();
      }
    };

    // Start SSE (will fall back to polling if needed)
    trySSE();

    // Also start polling as a safety net after a delay
    // This ensures we don't miss completion if SSE has issues
    setTimeout(() => {
      if (!completed && !pollIntervalId) {
        startPolling();
      }
    }, 3000);
  });
}

/**
 * Extract the last text output from session messages
 */
function extractLastTextOutput(
  messages: Array<{ info: unknown; parts: Part[] }>
): string | null {
  const latestMessage = messages[messages.length - 1];
  if (!latestMessage) return null;

  const parts = latestMessage.parts || [];
  const lastPart = parts[parts.length - 1];

  // Only extract text if the session finished properly
  if (!lastPart || lastPart.type !== "step-finish") {
    return null;
  }

  // Find all text parts and get the last one
  const textParts = parts.filter(
    (p): p is TextPart => p.type === "text"
  );
  const lastTextPart = textParts[textParts.length - 1];

  return lastTextPart?.text ?? null;
}


