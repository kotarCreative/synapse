import path from "path";
import { xdgConfig } from "xdg-basedir";

// =============================================================================
// Types
// =============================================================================

/**
 * Validator credentials for browser-based testing
 */
export interface ValidatorCredentials {
  email: string;
  password: string;
}

/**
 * Validator configuration
 */
export interface ValidatorConfig {
  /** Login credentials for automated testing */
  credentials?: ValidatorCredentials;
  /** Override the default login URL (e.g., /login, /auth/signin) */
  loginUrl?: string;
}

/**
 * Project analysis result from the project analyzer subagent.
 * This is the structured output produced by analyzing the project's
 * framework, routing, dev server config, and auth patterns.
 */
export interface ProjectAnalysis {
  framework: {
    /** Specific framework identifier (e.g., "Next.js 14 (App Router)", "Django 5.0") */
    type: string;
    /** Runtime ecosystem */
    runtime: "node" | "python" | "deno" | "unknown";
    /** UI library if applicable (e.g., "React", "Vue", "Django Templates") */
    uiLibrary?: string;
    /** Styling approach (e.g., "Tailwind CSS", "CSS Modules") */
    styling?: string;
    /** API framework if applicable (e.g., "Django REST Framework", "tRPC") */
    api?: string;
    /** Python virtual environment manager (only for python runtime) */
    venvManager?: "poetry" | "pipenv" | "venv" | "conda" | "none";
  };
  routing: {
    /** Routing pattern (e.g., "file-system", "url-configuration", "client-side") */
    pattern: string;
    /** Base URL path */
    basePath: string;
    /** Discovered routes */
    routes: Array<{ path: string; file: string; description?: string }>;
  };
  devServer: {
    /** Command to start the dev server (e.g., "bun run dev") */
    command: string;
    /** Port the server runs on */
    port: number;
    /** Full URL (e.g., "http://localhost:3000") */
    url: string;
    /** Package manager used (e.g., "bun", "pip", "deno") */
    packageManager: string;
  };
  auth?: {
    /** Login page URL path (e.g., "/login", "/accounts/login/") */
    loginUrl?: string;
    /** Whether login uses "email" or "username" */
    loginField: "email" | "username";
    /** Whether CSRF protection is active on forms */
    hasCsrf: boolean;
  };
}

/**
 * Dev server configuration
 */
export interface DevServerConfig {
  /** Command to start the dev server (e.g., "bun run dev", "npm run dev") */
  command?: string;
  /** Port the dev server runs on (default: auto-detect from output or 3000) */
  port?: number;
  /** Text to wait for in stdout to know server is ready (default: common patterns) */
  readyPattern?: string;
  /** Timeout in seconds to wait for server to be ready (default: 60) */
  timeout?: number;
}

/**
 * Synapse configuration structure (shared between global and project config)
 */
export interface SynapseConfig {
  validator?: ValidatorConfig;
  devServer?: DevServerConfig;
}

// =============================================================================
// Paths
// =============================================================================

const APP_NAME = "synapse";

/**
 * Global config directory: ~/.config/synapse/ (or XDG equivalent)
 */
export const GLOBAL_CONFIG_DIR = path.join(xdgConfig!, APP_NAME);

/**
 * Global config file path: ~/.config/synapse/config.json
 */
export const GLOBAL_CONFIG_PATH = path.join(GLOBAL_CONFIG_DIR, "config.json");

/**
 * Project-local config path relative to project root
 */
export const PROJECT_CONFIG_PATH = ".synapse/config.json";

// =============================================================================
// Global Config
// =============================================================================

/**
 * Global configuration utilities (stored in ~/.config/synapse/)
 */
export namespace GlobalConfig {
  /**
   * Get global configuration
   */
  export async function get(): Promise<SynapseConfig> {
    try {
      const file = Bun.file(GLOBAL_CONFIG_PATH);
      if (await file.exists()) {
        return await file.json();
      }
      return {};
    } catch (error) {
      console.warn("Failed to read global config:", error);
      return {};
    }
  }

  /**
   * Set global configuration
   */
  export async function set(config: SynapseConfig): Promise<void> {
    // Ensure config directory exists
    const fs = await import("fs/promises");
    await fs.mkdir(GLOBAL_CONFIG_DIR, { recursive: true });
    await Bun.write(GLOBAL_CONFIG_PATH, JSON.stringify(config, null, 2));
  }

  /**
   * Get validator credentials from global config
   */
  export async function getValidatorCredentials(): Promise<ValidatorCredentials | null> {
    const config = await get();
    return config.validator?.credentials || null;
  }

  /**
   * Set validator credentials in global config
   */
  export async function setValidatorCredentials(
    credentials: ValidatorCredentials
  ): Promise<void> {
    const config = await get();
    config.validator = {
      ...config.validator,
      credentials,
    };
    await set(config);
  }

  /**
   * Get validator login URL from global config
   */
  export async function getValidatorLoginUrl(): Promise<string | null> {
    const config = await get();
    return config.validator?.loginUrl || null;
  }

  /**
   * Set validator login URL in global config
   */
  export async function setValidatorLoginUrl(loginUrl: string): Promise<void> {
    const config = await get();
    config.validator = {
      ...config.validator,
      loginUrl,
    };
    await set(config);
  }

  /**
   * Clear validator configuration from global config
   */
  export async function clearValidator(): Promise<void> {
    const config = await get();
    delete config.validator;
    await set(config);
  }

  /**
   * Check if global config exists
   */
  export async function exists(): Promise<boolean> {
    const file = Bun.file(GLOBAL_CONFIG_PATH);
    return await file.exists();
  }

  /**
   * Get the config file path
   */
  export function getConfigPath(): string {
    return GLOBAL_CONFIG_PATH;
  }
}

// =============================================================================
// Project Config
// =============================================================================

/**
 * Project-local configuration utilities (stored in .synapse/config.json)
 */
export namespace ProjectConfig {
  /**
   * Get the full path to the config file for a project
   */
  export function getConfigPath(projectPath?: string): string {
    const basePath = projectPath || process.cwd();
    return path.join(basePath, PROJECT_CONFIG_PATH);
  }

  /**
   * Get project configuration from .synapse/config.json
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function get(projectPath?: string): Promise<SynapseConfig> {
    const configPath = getConfigPath(projectPath);

    try {
      const file = Bun.file(configPath);
      if (await file.exists()) {
        return await file.json();
      }
      return {};
    } catch (error) {
      // If file exists but is invalid JSON, warn but don't throw
      console.warn("Failed to read project config:", error);
      return {};
    }
  }

  /**
   * Set project configuration to .synapse/config.json
   * @param config - Configuration to save
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function set(
    config: SynapseConfig,
    projectPath?: string
  ): Promise<void> {
    const configPath = getConfigPath(projectPath);

    // Ensure .synapse directory exists
    const dirPath = path.dirname(configPath);
    const fs = await import("fs/promises");
    await fs.mkdir(dirPath, { recursive: true });

    await Bun.write(configPath, JSON.stringify(config, null, 2));
  }

  /**
   * Get validator credentials from project config
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function getValidatorCredentials(
    projectPath?: string
  ): Promise<ValidatorCredentials | null> {
    const config = await get(projectPath);
    return config.validator?.credentials || null;
  }

  /**
   * Set validator credentials in project config
   * @param credentials - Credentials to store
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function setValidatorCredentials(
    credentials: ValidatorCredentials,
    projectPath?: string
  ): Promise<void> {
    const config = await get(projectPath);
    config.validator = {
      ...config.validator,
      credentials,
    };
    await set(config, projectPath);
  }

  /**
   * Get validator login URL from project config
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function getValidatorLoginUrl(
    projectPath?: string
  ): Promise<string | null> {
    const config = await get(projectPath);
    return config.validator?.loginUrl || null;
  }

  /**
   * Set validator login URL in project config
   * @param loginUrl - Login URL to store
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function setValidatorLoginUrl(
    loginUrl: string,
    projectPath?: string
  ): Promise<void> {
    const config = await get(projectPath);
    config.validator = {
      ...config.validator,
      loginUrl,
    };
    await set(config, projectPath);
  }

  /**
   * Clear validator configuration from project config
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function clearValidator(projectPath?: string): Promise<void> {
    const config = await get(projectPath);
    delete config.validator;
    await set(config, projectPath);
  }

  /**
   * Check if project config exists
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function exists(projectPath?: string): Promise<boolean> {
    const configPath = getConfigPath(projectPath);
    const file = Bun.file(configPath);
    return await file.exists();
  }
}

// =============================================================================
// Merged Config (Project > Global)
// =============================================================================

/**
 * Configuration utilities that merge project and global config.
 * Project config takes precedence over global config.
 */
export namespace Config {
  /**
   * Get merged configuration (project config overrides global config)
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function get(projectPath?: string): Promise<SynapseConfig> {
    const [globalConfig, projectConfig] = await Promise.all([
      GlobalConfig.get(),
      ProjectConfig.get(projectPath),
    ]);

    // Deep merge with project taking precedence
    return {
      validator: {
        ...globalConfig.validator,
        ...projectConfig.validator,
        // If project has credentials, use them entirely (don't merge email from global + password from project)
        credentials:
          projectConfig.validator?.credentials ||
          globalConfig.validator?.credentials,
      },
      devServer: {
        ...globalConfig.devServer,
        ...projectConfig.devServer,
      },
    };
  }

  /**
   * Get validator credentials (project > global)
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function getValidatorCredentials(
    projectPath?: string
  ): Promise<ValidatorCredentials | null> {
    // Check project first
    const projectCreds = await ProjectConfig.getValidatorCredentials(projectPath);
    if (projectCreds) {
      return projectCreds;
    }

    // Fall back to global
    return GlobalConfig.getValidatorCredentials();
  }

  /**
   * Get validator login URL (project > global)
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function getValidatorLoginUrl(
    projectPath?: string
  ): Promise<string | null> {
    // Check project first
    const projectUrl = await ProjectConfig.getValidatorLoginUrl(projectPath);
    if (projectUrl) {
      return projectUrl;
    }

    // Fall back to global
    return GlobalConfig.getValidatorLoginUrl();
  }

  /**
   * Get full validator config (project > global)
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function getValidatorConfig(
    projectPath?: string
  ): Promise<ValidatorConfig | null> {
    const config = await get(projectPath);
    return config.validator || null;
  }

  /**
   * Get dev server config (project > global)
   * @param projectPath - Optional path to project root, defaults to cwd
   */
  export async function getDevServerConfig(
    projectPath?: string
  ): Promise<DevServerConfig | null> {
    const config = await get(projectPath);
    return config.devServer || null;
  }
}
