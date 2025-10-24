import {
  createOpencodeClient,
  OpencodeClient,
  type Part,
} from "@opencode-ai/sdk";
import { createOpencodeServer } from "@opencode-ai/sdk/server";
import { JiraAuth } from "../auth/jira-auth.ts";
import { createWorkspaceTool } from "../tool/create-workspace.ts";
import { fetchJiraWorkitemTool } from "../tool/jira-workitem.ts";
import { cmd } from "./cmd.ts";
import {
  styledTitleLog,
  styledSection,
  styledLog,
  promptInput,
  formatDescription,
} from "./utils.ts";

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
    yargs.positional("issueKey", {
      describe: "The Jira issue key (e.g., PROJ-123)",
      type: "string",
      demandOption: true,
    }),
  async handler(argv) {
    const { issueKey } = argv;
    styledSection(`Fixing workitem ${issueKey}`);

    let server: any = null;
    let originalCwd = process.cwd();

    try {
      // Fetch the workitem first
      styledSection(`Fetching workitem...`);
      const issue = await fetchJiraWorkitemTool.run({ issueKey });

      styledTitleLog(`Retrieved workitem ${issueKey}`, "success");
      styledLog("");
      // Create workspace and start server
      styledSection("Creating workspace...");
      const workspace = await createWorkspaceTool.run({});
      styledTitleLog(`Created workspace: ${workspace.worktreeName}`, "success");

      // Move into the new workspace
      process.chdir(workspace.worktreePath);

      // Start server in new workspace
      const hostname = "127.0.0.1";
      const port = 4096;
      styledLog("");
      styledSection(`Starting OpenCode server on ${hostname}:${port}...`);
      server = await createOpencodeServer({ hostname, port });

      const client = createOpencodeClient({
        baseUrl: server.url,
      });

      // Create a new session for the fix plan generation
      styledSection("Creating session...");
      const planSessionResponse = await client.session.create({
        body: {
          title: `Fix Plan for ${issueKey}`,
        },
      });

      const planSession = planSessionResponse.data;
      if (!planSession) {
        throw new Error("Failed to create session");
      }

      styledTitleLog(`Session Created: ${planSession.id}`, "success");
      styledLog("");

      // Extract issue information
      const summary = issue.fields.summary || "No summary available";
      const description = formatDescription(issue.fields.description);
      const issueType = issue.fields.issuetype?.name || "Unknown";

      let planPrompt = await Bun.file(
        new URL("../agent/plan-generator.md", import.meta.url)
      ).text();

      const issueData = `
      Create a fix plan using the following details:
      **Details**
      Summary: ${summary}
      Description: ${description}
      IssueType: ${issueType}
      `;

      planPrompt += issueData;

      // Send the injected content to the OpenCode session and wait for response
      styledSection("Generating fix plan...");
      await client.session.prompt({
        path: { id: planSession.id },
        body: {
          model: {
            providerID: "github-copilot",
            modelID: "claude-sonnet-4",
          },
          parts: [
            {
              type: "text",
              text: planPrompt,
            },
          ],
        },
      });

      // Wait for the agent to process and respond
      const planMessages = await waitForAgentResponse(
        client,
        planSession.id,
        1
      );

      if (!planMessages) {
        throw new Error("Failed to get agent response");
      }

      const latestPlanMessage = planMessages[planMessages.length - 1];
      const lastPlanPart = ((latestPlanMessage?.parts || []) as Part[]).pop();
      if (lastPlanPart && lastPlanPart.type === "step-finish") {
        // Check that the agent actually finished the task correctly
        const outputPart = latestPlanMessage.parts.pop();
        if (outputPart.text === "[synapse-plan-created]") {
          styledTitleLog("Fix plan created!", "success");
          styledLog("");
        } else {
          styledTitleLog("Error creating fix plan", "error");
          styledLog(
            `Last Agent output: ${outputPart.text.substring(0, 500) + "..."}`
          );
          process.exit(1);
        }
      }

      // Create a new session for the fix plan generation
      styledSection("Creating session...");
      const fixSessionResponse = await client.session.create({
        body: {
          title: `Fix Plan for ${issueKey}`,
        },
      });

      const fixSession = fixSessionResponse.data;
      if (!fixSession) {
        throw new Error("Failed to create session");
      }

      styledTitleLog(`Session Created: ${fixSession.id}`, "success");
      styledLog("");

      let fixPrompt = await Bun.file(
        new URL("../agent/plan-executor.md", import.meta.url)
      ).text();

      // Execute the plan using another prompt
      styledSection("Executing fix plan...");
      await client.session.prompt({
        path: { id: fixSession.id },
        body: {
          model: {
            providerID: "github-copilot",
            modelID: "grok-code-fast-1",
          },
          parts: [
            {
              type: "text",
              text: fixPrompt,
            },
          ],
        },
      });

      // Wait for the agent to process and respond
      const fixMessages = await waitForAgentResponse(client, fixSession.id, 1, 600);

      if (!fixMessages) {
        throw new Error("Failed to get agent response");
      }

      const latestFixMessage = fixMessages[fixMessages.length - 1];
      const lastFixPart = ((latestFixMessage?.parts || []) as Part[]).pop();
      if (lastFixPart && lastFixPart.type === "step-finish") {
        // Check that the agent actually finished the task correctly
        const outputPart = latestFixMessage.parts.pop();
        styledSection("Fix executed!", [outputPart.text]);
      }
    } catch (error) {
      styledTitleLog(
        `Failed to execute fix plan: ${
          error instanceof Error ? error.message : String(error)
        }`,
        "error"
      );
      process.exit(1);
    } finally {
      // Cleanup
      if (server) {
        server.close();
      }
      // Restore original working directory
      process.chdir(originalCwd);
    }
  },
});

/**
 * Helper function to wait for agent response by polling for new messages
 */
async function waitForAgentResponse(
  client: OpencodeClient,
  sessionId: string,
  initialMessageCount: number,
  maxWaitTime = 120, // 2 minutes
  pollInterval = 2 // 2 seconds
): Promise<any[]> {
  const maxWaitTimeMs = maxWaitTime * 1000;
  const pollIntervalMs = pollInterval * 1000;
  const startTime = Date.now();

  while (Date.now() - startTime < maxWaitTimeMs) {
    try {
      const messagesResponse = await client.session.messages({
        path: { id: sessionId },
      });

      const messages = messagesResponse.data;
      if (messages && messages.length > initialMessageCount) {
        return messages;
      }

      // Wait before polling again
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    } catch (error) {
      styledTitleLog(`Error polling for messages: ${error}`, "error");
      await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
    }
  }

  throw new Error(`Agent response timeout after ${maxWaitTime} seconds`);
}
