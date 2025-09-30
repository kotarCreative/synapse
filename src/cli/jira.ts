import { JiraAuth } from '../auth/jira-auth.ts';
import { cmd } from './cmd.ts';

export const JiraAuthCommand = cmd({
  command: "jira",
  describe: "manage Jira credentials",
  builder: (yargs) =>
    yargs.command(JiraAuthLoginCommand).command(JiraAuthLogoutCommand).command(JiraAuthStatusCommand).demandCommand(),
  async handler() {},
})

export const JiraAuthLoginCommand = cmd({
  command: "login",
  describe: "login to Jira",
  builder: (yargs) => yargs,
  async handler() {
    console.log('🔐 Jira Login');
    console.log('============');

    // Check if already logged in
    const existingCreds = await JiraAuth.getCredentials();
    if (existingCreds) {
      console.log('✅ Already logged in to Jira');
      const testConnection = await JiraAuth.testConnection(existingCreds);
      if (testConnection) {
        console.log('✅ Connection test successful');
        process.exit(0);
      } else {
        console.log('⚠️  Stored credentials may be invalid. Please re-enter them.');
      }
    }

    // Prompt for credentials
    const url = await promptInput('Jira URL (e.g., https://yourcompany.atlassian.net): ');
    const email = await promptInput('Jira Email: ');
    const token = await promptInput('Jira API Token: ', true); // Mask input for token

    if (!url || !email || !token) {
      console.error('❌ All fields are required');
      process.exit(1);
    }

    // Validate URL format
    try {
      new URL(url);
    } catch {
      console.error('❌ Invalid URL format');
      process.exit(1);
    }

    const credentials = { url, email, token };

    // Test connection
    console.log('🔍 Testing connection...');
    const isValid = await JiraAuth.testConnection(credentials);

    if (!isValid) {
      console.error('❌ Failed to connect to Jira. Please check your credentials.');
      process.exit(1);
    }

    // Store credentials
    await JiraAuth.storeCredentials(credentials);
    console.log('✅ Successfully logged in to Jira!');
    process.exit(0);
  }
});

export const JiraAuthLogoutCommand = cmd({
  command: "logout",
  describe: "logout from Jira",
  builder: (yargs) => yargs,
  async handler() {
    console.log('🚪 Jira Logout');
    console.log('==============');

    const credentials = await JiraAuth.getCredentials();
    if (!credentials) {
      console.log('❌ Not currently logged in to Jira');
      process.exit(1);
    }

    await JiraAuth.clearCredentials();
    console.log('✅ Successfully logged out of Jira');
    process.exit(0);
  }
});

// Helper function for prompting user input
async function promptInput(prompt: string, mask: boolean = false): Promise<string> {
  process.stdout.write(prompt);

  if (mask) {
    // For masked input, we'll use a simple approach
    // In a real implementation, you might want to use a more sophisticated input library
    const input = await new Promise<string>((resolve) => {
      process.stdin.setRawMode(true);
      let input = '';

      process.stdin.on('data', (chunk) => {
        const char = chunk.toString();

        if (char === '\r' || char === '\n') {
          process.stdin.setRawMode(false);
          process.stdout.write('\n');
          resolve(input);
          return;
        }

        if (char === '\u0003') { // Ctrl+C
          process.stdin.setRawMode(false);
          process.stdout.write('\n');
          process.exit(0);
        }

        if (char === '\u007f') { // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write('\b \b');
          }
        } else {
          input += char;
          process.stdout.write('*');
        }
      });
    });

    return input;
  } else {
    return new Promise((resolve) => {
      process.stdin.once('data', (chunk) => {
        resolve(chunk.toString().trim());
      });
    });
  }
}

export const JiraAuthStatusCommand = cmd({
  command: "status",
  describe: "check Jira authentication status",
  builder: (yargs) => yargs,
  async handler() {
    console.log('📊 Jira Status');
    console.log('=============');

    const credentials = await JiraAuth.getCredentials();
    if (!credentials) {
      console.log('❌ Not logged in to Jira. Run "synapse auth login" first.');
      process.exit(1);
    }

    console.log(`URL: ${credentials.url}`);
    console.log(`Email: ${credentials.email}`);
    console.log(`Token: ${credentials.token ? '✅ Set' : '❌ Not set'}`);

    // Test connection
    console.log('🔍 Testing connection...');
    const isValid = await JiraAuth.testConnection(credentials);
    if (isValid) {
      console.log('✅ Connection successful');
      process.exit(0);
    } else {
      console.log('❌ Connection failed');
      process.exit(1);
    }
  }
});