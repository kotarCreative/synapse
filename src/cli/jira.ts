import { JiraAuth } from "../auth/jira-auth.ts";
import { fetchJiraWorkitemTool } from "../tool/jira-workitem.ts";
import { cmd } from "./cmd.ts";

// Styling utilities
const colors = {
  primary: "\x1b[35m", // Magenta
  success: "\x1b[32m", // Green
  error: "\x1b[31m", // Red
  warning: "\x1b[33m", // Yellow
  info: "\x1b[36m", // Cyan
  reset: "\x1b[0m",
};

function styledLog(message: string, color: keyof typeof colors = "primary") {
  console.log(`${colors[color]}◆${colors.reset} ${message}`);
}

function styledSection(title: string, content: string[] = []) {
  styledLog(title);
  console.log(`${colors.primary}│${colors.reset}`);
  content.forEach((line) => {
    console.log(`${colors.primary}│${colors.reset} ${line}`);
  });
  if (content.length > 0) {
    console.log(`${colors.primary}│${colors.reset}`);
  }
}

// Helper function to extract plain text from Jira description
function formatDescription(description: any): string {
  if (!description) return '';

  // If it's already a string, return it
  if (typeof description === 'string') return description;

  // If it's an object with content (Atlassian Document Format)
  if (description.content && Array.isArray(description.content)) {
    return description.content
      .map((block: any) => {
        if (block.type === 'paragraph' && block.content) {
          return block.content
            .map((textBlock: any) => textBlock.text || '')
            .join('');
        }
        return '';
      })
      .filter((text: string) => text.trim())
      .join('\n');
  }

  // Fallback: try to get text property
  if (description.text) return description.text;

  // Last resort: convert to string
  return String(description);
}

export const JiraCommand = cmd({
  command: "jira",
  describe: "manage Jira credentials and workitems",
  builder: (yargs) =>
    yargs
      .command(JiraAuthLoginCommand)
      .command(JiraAuthLogoutCommand)
      .command(JiraAuthStatusCommand)
      .command(JiraFetchWorkitemCommand)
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
      styledLog("Already logged in to Jira", "success");
      const testConnection = await JiraAuth.testConnection(existingCreds);
      if (testConnection) {
        styledLog("Connection test successful", "success");
        process.exit(0);
      } else {
        styledLog(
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
      styledLog("All fields are required", "error");
      process.exit(1);
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      styledLog("Invalid URL format", "error");
      process.exit(1);
    }

    const credentials = { url, email, token };

    // Test connection
    styledLog("Testing connection...", "info");
    const isValid = await JiraAuth.testConnection(credentials);

    if (!isValid) {
      styledLog(
        "Failed to connect to Jira. Please check your credentials.",
        "error"
      );
      process.exit(1);
    }

    // Store credentials
    await JiraAuth.storeCredentials(credentials);
    styledLog("Successfully logged in to Jira!", "success");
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
      styledLog("Not currently logged in to Jira", "error");
      process.exit(1);
    }

    await JiraAuth.clearCredentials();
    styledLog("Successfully logged out of Jira", "success");
    process.exit(0);
  },
});

// Helper function for prompting user input
async function promptInput(
  prompt: string,
  mask: boolean = false
): Promise<string> {
  // Style the prompt to match other output messages
  process.stdout.write(`${colors.primary}◆${colors.reset} ${prompt}`);

  if (mask) {
    // For masked input, we'll use a simple approach
    // In a real implementation, you might want to use a more sophisticated input library
    const input = await new Promise<string>((resolve) => {
      process.stdin.setRawMode(true);
      let input = "";

      process.stdin.on("data", (chunk) => {
        const char = chunk.toString();

        if (char === "\r" || char === "\n") {
          process.stdin.setRawMode(false);
          process.stdout.write(`${colors.primary}│${colors.reset}\n`);
          resolve(input);
          return;
        }

        if (char === "\u0003") {
          // Ctrl+C
          process.stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(0);
        }

        if (char === "\u007f") {
          // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else {
          input += char;
          process.stdout.write("*");
        }
      });
    });

    return input;
  } else {
    return new Promise((resolve) => {
      process.stdin.once("data", (chunk) => {
        const input = chunk.toString().trim();
        process.stdout.write(`${colors.primary}│${colors.reset}\n`);
        resolve(input);
      });
    });
  }
}

export const JiraAuthStatusCommand = cmd({
  command: "status",
  describe: "check Jira authentication status",
  builder: (yargs) => yargs,
  async handler() {
    styledSection("Jira Status");

    const credentials = await JiraAuth.getCredentials();
    if (!credentials) {
      styledLog(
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
    styledLog("Testing connection...", "info");
    const isValid = await JiraAuth.testConnection(credentials);
    if (isValid) {
      styledLog("Connection successful", "success");
      process.exit(0);
    } else {
      styledLog("Connection failed", "error");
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

      styledLog("Workitem fetched successfully!", "success");
      console.log(`${colors.primary}│${colors.reset}`);
      console.log(`${colors.primary}│${colors.reset} Key: ${workitem.key}`);
      console.log(`${colors.primary}│${colors.reset} ID: ${workitem.id}`);
      console.log(
        `${colors.primary}│${colors.reset} Summary: ${workitem.fields.summary}`
      );
      console.log(
        `${colors.primary}│${colors.reset} Status: ${
          workitem.fields.status?.name || "Unknown"
        }`
      );
      console.log(
        `${colors.primary}│${colors.reset} Assignee: ${
          workitem.fields.assignee?.displayName || "Unassigned"
        }`
      );
      console.log(
        `${colors.primary}│${colors.reset} Reporter: ${
          workitem.fields.reporter?.displayName || "Unknown"
        }`
      );
      console.log(
        `${colors.primary}│${colors.reset} Created: ${new Date(
          workitem.fields.created
        ).toLocaleString()}`
      );
      console.log(
        `${colors.primary}│${colors.reset} Updated: ${new Date(
          workitem.fields.updated
        ).toLocaleString()}`
      );

      if (workitem.fields.description) {
        const descriptionText = formatDescription(workitem.fields.description);
        console.log(
          `${colors.primary}│${colors.reset} ${descriptionText}`
        );
      }

      process.exit(0);
    } catch (error) {
      styledLog(`Failed to fetch workitem ${issueKey}: ${error}`, "error");
      process.exit(1);
    }
  },
});
