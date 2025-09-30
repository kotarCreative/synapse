import path from "path";
import { Global } from "../global";

export const AUTH_CONFIG_PATH = path.join(Global.Path.data, "auth.json");

export interface AuthConfig {
  jira?: import('./jira-auth').JiraCredentials;
}

/**
 * Generic auth config utilities
 */
export namespace Auth {
  /**
   * Get auth config from file
   */
  export async function get(): Promise<AuthConfig> {
    try {
      const file = Bun.file(AUTH_CONFIG_PATH);
      if (await file.exists()) {
        return await file.json();
      }
      return {};
    } catch (error) {
      console.warn('Failed to read auth config, starting fresh:', error);
      return {};
    }
  }

  /**
   * Set auth config to file
   */
  export async function set(config: AuthConfig): Promise<void> {
    try {
      await Bun.write(AUTH_CONFIG_PATH, JSON.stringify(config, null, 2));
    } catch (error) {
      console.error('❌ Failed to write auth config:', error);
      throw error;
    }
  }
}