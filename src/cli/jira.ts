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
import { cmd } from "./cmd.ts";
import {
  styledTitleLog,
  styledSection,
  styledLog,
  promptInput,
  formatDescription,
  withRetry,
  colors,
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
}

const DEFAULT_CONFIG: FixConfig = {
  planModel: {
    providerID: "github-copilot",
    modelID: "claude-opus-4.5",
  },
  fixModel: {
    providerID: "github-copilot",
    modelID: "gpt-5.2-codex",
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
      }),
  async handler(argv) {
    const issueKey = argv.issueKey;
    if (!issueKey) {
      styledTitleLog("Issue key is required", "error");
      process.exit(1);
    }

    // Build configuration from defaults and CLI options
    const config = buildConfig(argv);

    styledSection(`Fixing workitem ${issueKey}`);

    // Pre-load prompt templates in parallel while we set up
    const templatePromises = Promise.all([
      Bun.file(new URL("../agent/plan-generator.md", import.meta.url)).text(),
      Bun.file(new URL("../agent/plan-executor.md", import.meta.url)).text(),
    ]);

    // Set up abort controller for Ctrl+C handling
    const abortController = new AbortController();
    let server: OpencodeServer | null = null;
    let workspace: WorkspaceResult | null = null;
    const originalCwd = process.cwd();
    let cleanupDone = false;
    let isSuccessfulCompletion = false;

    const cleanup = async () => {
      if (cleanupDone) return;
      cleanupDone = true;

      styledLog("");
      styledTitleLog("Cleaning up...", "info");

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
      styledLog("");
      styledTitleLog("Operation cancelled by user", "warning");
      abortController.abort();
      await cleanup();
      process.exit(130);
    };

    process.on("SIGINT", handleSignal);
    process.on("SIGTERM", handleSignal);

    try {
      // Fetch the workitem first (with retry for transient failures)
      styledSection(`Fetching workitem...`);
      const issue = await withRetry(
        async () => fetchJiraWorkitemTool.run({ issueKey }),
        {
          maxAttempts: 3,
          delayMs: 1000,
          onRetry: (error, attempt, delay) => {
            styledLog(
              `  Retry ${attempt}/3 after ${delay}ms: ${error instanceof Error ? error.message : String(error)}`,
              "warning"
            );
          },
        }
      );

      styledTitleLog(`Retrieved workitem ${issueKey}`, "success");
      styledLog("");

      // Create workspace and start server
      styledSection("Creating workspace...");
      workspace = await createWorkspaceTool.run({
        worktreeName: issueKey.toLowerCase(),
      });
      styledTitleLog(`Created workspace: ${workspace.worktreeName}`, "success");

      // Move into the new workspace
      process.chdir(workspace.worktreePath);

      // Start server in new workspace
      styledLog("");
      const portMsg = config.port === 0 ? "auto-assigned port" : `port ${config.port}`;
      styledSection(`Starting OpenCode server on ${config.hostname} (${portMsg})...`);

      // Clear any server password for programmatic usage - we don't need auth for internal servers
      const originalPassword = process.env.OPENCODE_SERVER_PASSWORD;
      delete process.env.OPENCODE_SERVER_PASSWORD;

      server = await createOpencodeServer({
        hostname: config.hostname,
        port: config.port,
        signal: abortController.signal,
      });

      // Restore original password after server starts
      if (originalPassword !== undefined) {
        process.env.OPENCODE_SERVER_PASSWORD = originalPassword;
      }

      styledTitleLog(`Server started at ${server.url}`, "success");

      const client = createOpencodeClient({
        baseUrl: server.url,
      });

      // Get the pre-loaded templates
      const [planPromptTemplate, fixPromptTemplate] = await templatePromises;

      // Extract issue information
      const summary = issue.fields.summary || "No summary available";
      const description = formatDescription(issue.fields.description);
      const issueType = issue.fields.issuetype?.name || "Unknown";

      // =======================================================================
      // Phase 1: Generate fix plan
      // =======================================================================
      const issueData = `
      Create a fix plan using the following details:
      **Details**
      IssueKey: ${issueKey}
      Summary: ${summary}
      Description: ${description}
      IssueType: ${issueType}
      `;

      const planPrompt = planPromptTemplate + issueData;

      styledSection("Generating fix plan...");
      const planResult = await runAgentSession(
        client,
        `Fix Plan for ${issueKey}`,
        planPrompt,
        config.planModel,
        config.maxWaitTime,
        abortController.signal
      );

      if (!planResult.success) {
        throw new Error("Failed to generate fix plan");
      }

      // Check for sentinel responses indicating issues
      if (planResult.textOutput?.includes("[synapse-insufficient-detail]")) {
        styledTitleLog("Insufficient details in the Jira issue to create a fix plan", "error");
        styledLog("The issue description may need more context about the problem or expected behavior.");
        process.exit(1);
      }

      // Check that the fix plan file was created
      const fixPlanPath = `.synapse/plans/${issueKey}.md`;
      const fixPlanExists = await Bun.file(fixPlanPath).exists();

      if (!fixPlanExists) {
        styledTitleLog("Error creating fix plan", "error");
        styledLog(`Fix plan file not found at ${fixPlanPath}`);
        styledLog(`Last Agent output: ${planResult.textOutput?.substring(0, 500) || "No output"}...`);
        process.exit(1);
      }

      // Read and verify the file has content (not just created empty)
      const fixPlanContent = await Bun.file(fixPlanPath).text();
      if (!fixPlanContent || fixPlanContent.trim().length === 0) {
        styledTitleLog("Error: Fix plan file is empty", "error");
        styledLog(`Last Agent output: ${planResult.textOutput?.substring(0, 500) || "No output"}...`);
        process.exit(1);
      }

      styledTitleLog("Fix plan created!", "success");
      styledLog("");

      // Handle dry-run mode
      if (config.dryRun) {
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
      // Phase 2: Execute fix plan
      // =======================================================================
      // Pass the fix plan content directly to the executor
      // This avoids race conditions with the agent trying to find the file
      const fixPrompt = `${fixPromptTemplate}

---
## Fix Plan Content

The fix plan is provided below. Execute this plan step by step:

${fixPlanContent}
`;

      styledSection("Executing fix plan...");
      const fixResult = await runAgentSession(
        client,
        `Fix Execution for ${issueKey}`,
        fixPrompt,
        config.fixModel,
        config.maxWaitTime,
        abortController.signal
      );

      if (!fixResult.success) {
        throw new Error("Failed to execute fix plan");
      }

      isSuccessfulCompletion = true;
      styledSection("Fix executed!", [fixResult.textOutput || "Complete"]);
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
function buildConfig(argv: {
  planModel?: string;
  fixModel?: string;
  port?: number;
  timeout?: number;
  dryRun?: boolean;
}): FixConfig {
  const config = { ...DEFAULT_CONFIG };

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
  signal?: AbortSignal
): Promise<SessionResult> {
  // Create a new session (with retry for transient failures)
  styledSection("Creating session...");
  const sessionResponse = await withRetry(
    async () => client.session.create({ body: { title } }),
    {
      maxAttempts: 3,
      delayMs: 500,
      onRetry: (_error, attempt) => {
        styledLog(`  Retrying session creation (${attempt}/3)...`, "warning");
      },
    }
  );

  const session = sessionResponse.data;
  if (!session) {
    throw new Error("Failed to create session");
  }

  styledTitleLog(`Session Created: ${session.id}`, "success");
  styledLog("");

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
  await waitForSessionCompletion(client, session.id, maxWaitTime, signal);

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
  signal?: AbortSignal
): Promise<void> {
  const maxWaitTimeMs = maxWaitTime * 1000;
  const startTime = Date.now();
  let lastProgressLineLength = 0;

  return new Promise<void>((resolve, reject) => {
    let pollIntervalId: ReturnType<typeof setInterval> | null = null;
    let progressIntervalId: ReturnType<typeof setInterval> | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | null = null;
    let completed = false;

     const clearProgressLine = () => {
       if (lastProgressLineLength === 0) return;
       process.stdout.write(`\r${" ".repeat(lastProgressLineLength)}\r`);
       lastProgressLineLength = 0;
     };

     const writeProgressLine = (message: string) => {
       const line = `${colors.primary}│${colors.reset} ${message}`;
       const clear =
         lastProgressLineLength > line.length
           ? " ".repeat(lastProgressLineLength - line.length)
           : "";
       process.stdout.write(`\r${line}${clear}`);
       lastProgressLineLength = line.length;
     };

    const cleanup = () => {
      if (pollIntervalId) clearInterval(pollIntervalId);
      if (progressIntervalId) clearInterval(progressIntervalId);
      if (timeoutId) clearTimeout(timeoutId);
    };

    const complete = (error?: Error) => {
      if (completed) return;
      completed = true;
      cleanup();
      clearProgressLine();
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

    // Set up progress indicator
    const progressFrames = ["[ ]", "[=]", "[#]", "[=]"];
    let progressFrameIndex = 0;

    const renderProgress = () => {
      if (completed) return;
      const elapsed = Date.now() - startTime;
      const elapsedMinutes = Math.floor(elapsed / 60000);
      const elapsedSeconds = Math.floor((elapsed % 60000) / 1000);
      const frame = progressFrames[progressFrameIndex];
      writeProgressLine(
        `${frame} Still working... (${elapsedMinutes}m ${elapsedSeconds}s elapsed)`
      );
      progressFrameIndex = (progressFrameIndex + 1) % progressFrames.length;
    };

    renderProgress();
    progressIntervalId = setInterval(renderProgress, 120);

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
              clearProgressLine();
              styledLog("  SSE connection lost, using polling...", "warning");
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
