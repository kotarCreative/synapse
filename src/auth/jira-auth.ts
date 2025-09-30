import { Version3Client } from "jira.js";
import { Auth } from "./index.ts";

export interface JiraCredentials {
  url: string;
  email: string;
  token: string;
}

export namespace JiraAuth {
  /**
   * Store Jira credentials in global config file
   */
  export async function storeCredentials(
    credentials: JiraCredentials
  ): Promise<void> {
    try {
      const config = await Auth.get();
      config.jira = credentials;
      await Auth.set(config);
      console.log("✅ Jira credentials stored successfully");
    } catch (error) {
      console.error("❌ Failed to store Jira credentials:", error);
      throw error;
    }
  }

  /**
   * Retrieve Jira credentials from global config file
   */
  export async function getCredentials(): Promise<JiraCredentials | null> {
    try {
      const config = await Auth.get();
      return config.jira || null;
    } catch (error) {
      console.error("❌ Failed to retrieve Jira credentials:", error);
      return null;
    }
  }

  /**
   * Test Jira connection with stored credentials
   */
  export async function testConnection(
    credentials: JiraCredentials
  ): Promise<boolean> {
    try {
      const client = new Version3Client({
        host: credentials.url,
        authentication: {
          basic: {
            email: credentials.email,
            apiToken: credentials.token,
          },
        },
      });

      // Test connection by getting current user
      await client.myself.getCurrentUser();
      return true;
    } catch (error) {
      console.error("❌ Jira connection test failed:", error);
      return false;
    }
  }

  /**
   * Clear stored Jira credentials
   */
  export async function clearCredentials(): Promise<void> {
    try {
      const config = await Auth.get();
      delete config.jira;
      await Auth.set(config);
      console.log("✅ Jira credentials cleared");
    } catch (error) {
      console.error("❌ Failed to clear Jira credentials:", error);
      throw error;
    }
  }

  /**
   * Create Jira client with stored credentials
   */
  export async function createClient(): Promise<Version3Client | null> {
    const credentials = await getCredentials();
    if (!credentials) {
      console.error(
        '❌ No Jira credentials found. Please run "synapse jira login" first.'
      );
      return null;
    }

    return new Version3Client({
      host: credentials.url,
      authentication: {
        basic: {
          email: credentials.email,
          apiToken: credentials.token,
        },
      },
    });
  }
}
