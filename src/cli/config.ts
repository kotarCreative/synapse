import { cmd } from "./cmd.ts";
import {
  styledTitleLog,
  styledSection,
  styledLog,
  promptInput,
  colors,
} from "./utils.ts";
import {
  ProjectConfig,
  GlobalConfig,
  Config,
  GLOBAL_CONFIG_PATH,
} from "../config/project-config.ts";

// =============================================================================
// Config Command
// =============================================================================

export const ConfigCommand = cmd({
  command: "config",
  describe: "manage synapse configuration (global and project-local)",
  builder: (yargs) =>
    yargs
      .command(ConfigValidatorCommand)
      .command(ConfigShowCommand)
      .command(ConfigInitCommand)
      .demandCommand(),
  async handler() {},
});

// =============================================================================
// Config Show Command
// =============================================================================

export const ConfigShowCommand = cmd({
  command: "show",
  describe: "show current configuration (merged global + project)",
  builder: (yargs) =>
    yargs.option("global", {
      describe: "Show only global configuration",
      type: "boolean",
      default: false,
    }),
  async handler(argv) {
    const showGlobal = argv.global as boolean;

    if (showGlobal) {
      styledSection("Global Configuration");
      styledLog(`Path: ${GLOBAL_CONFIG_PATH}`);
      styledLog("");

      const globalExists = await GlobalConfig.exists();
      if (!globalExists) {
        styledTitleLog("No global configuration found.", "warning");
        process.exit(0);
      }

      const config = await GlobalConfig.get();
      displayValidatorConfig(config.validator, "global");
    } else {
      // Show merged config with source indicators
      styledSection("Effective Configuration");
      styledLog("(Project config takes precedence over global config)");
      styledLog("");

      const projectExists = await ProjectConfig.exists();
      const globalExists = await GlobalConfig.exists();

      styledLog(`Global config: ${globalExists ? GLOBAL_CONFIG_PATH : "Not found"}`);
      styledLog(`Project config: ${projectExists ? ".synapse/config.json" : "Not found"}`);
      styledLog("");

      const config = await Config.get();
      
      if (!config.validator) {
        styledLog("Validator: Not configured");
        styledLog("");
        styledLog('Run "synapse config validator set" to configure credentials.');
      } else {
        // Show where each value comes from
        const projectConfig = await ProjectConfig.get();

        styledLog("Validator:");
        if (config.validator.credentials) {
          const source = projectConfig.validator?.credentials ? "project" : "global";
          styledLog(`  Email: ${config.validator.credentials.email} (from ${source})`);
          styledLog(`  Password: ${"*".repeat(8)} (from ${source})`);
        } else {
          styledLog("  Credentials: Not configured");
        }
        if (config.validator.loginUrl) {
          const source = projectConfig.validator?.loginUrl ? "project" : "global";
          styledLog(`  Login URL: ${config.validator.loginUrl} (from ${source})`);
        }
      }
    }

    process.exit(0);
  },
});

function displayValidatorConfig(
  validator: { credentials?: { email: string; password: string }; loginUrl?: string } | undefined,
  _scope: "global" | "project"
): void {
  if (!validator) {
    styledLog("Validator: Not configured");
    return;
  }

  styledLog("Validator:");
  if (validator.credentials) {
    styledLog(`  Email: ${validator.credentials.email}`);
    styledLog(`  Password: ${"*".repeat(8)} (hidden)`);
  } else {
    styledLog("  Credentials: Not configured");
  }
  if (validator.loginUrl) {
    styledLog(`  Login URL: ${validator.loginUrl}`);
  }
}

// =============================================================================
// Config Init Command
// =============================================================================

export const ConfigInitCommand = cmd({
  command: "init",
  describe: "initialize configuration file",
  builder: (yargs) =>
    yargs.option("global", {
      describe: "Initialize global configuration instead of project-local",
      type: "boolean",
      default: false,
    }),
  async handler(argv) {
    const isGlobal = argv.global as boolean;

    if (isGlobal) {
      styledSection("Initialize Global Configuration");

      const configExists = await GlobalConfig.exists();
      if (configExists) {
        styledTitleLog(`Configuration already exists at ${GLOBAL_CONFIG_PATH}`, "info");
        styledLog('Use "synapse config validator set --global" to update validator credentials.');
        process.exit(0);
      }

      await GlobalConfig.set({});
      styledTitleLog(`Created ${GLOBAL_CONFIG_PATH}`, "success");
      styledLog('Use "synapse config validator set --global" to configure validator credentials.');
    } else {
      styledSection("Initialize Project Configuration");

      const configExists = await ProjectConfig.exists();
      if (configExists) {
        styledTitleLog("Configuration already exists at .synapse/config.json", "info");
        styledLog('Use "synapse config validator set" to update validator credentials.');
        process.exit(0);
      }

      await ProjectConfig.set({});
      styledTitleLog("Created .synapse/config.json", "success");
      styledLog('Use "synapse config validator set" to configure validator credentials.');
      styledLog("");
      styledLog(`${colors.warning}Important:${colors.reset} Make sure .synapse/config.json is in your .gitignore`);
    }

    process.exit(0);
  },
});

// =============================================================================
// Config Validator Command
// =============================================================================

export const ConfigValidatorCommand = cmd({
  command: "validator",
  describe: "manage validator credentials for automated testing",
  builder: (yargs) =>
    yargs
      .command(ConfigValidatorSetCommand)
      .command(ConfigValidatorShowCommand)
      .command(ConfigValidatorClearCommand)
      .demandCommand(),
  async handler() {},
});

export const ConfigValidatorSetCommand = cmd({
  command: "set",
  describe: "set validator credentials for automated testing",
  builder: (yargs) =>
    yargs
      .option("global", {
        describe: "Store in global config (~/.config/synapse/) instead of project-local",
        type: "boolean",
        default: false,
      })
      .option("email", {
        describe: "Test user email",
        type: "string",
      })
      .option("password", {
        describe: "Test user password",
        type: "string",
      })
      .option("login-url", {
        describe: "Login URL path (e.g., /login, /auth/signin)",
        type: "string",
      }),
  async handler(argv) {
    const isGlobal = argv.global as boolean;
    const scope = isGlobal ? "Global" : "Project";

    styledSection(`Set ${scope} Validator Credentials`);

    let email = argv.email as string | undefined;
    let password = argv.password as string | undefined;
    const loginUrl = argv["login-url"] as string | undefined;

    // Prompt for missing values interactively
    if (!email) {
      email = await promptInput("Test user email: ");
    }

    if (!password) {
      password = await promptInput("Test user password: ", true);
    }

    if (!email || !password) {
      styledTitleLog("Email and password are required", "error");
      process.exit(1);
    }

    // Validate email format (basic check)
    if (!email.includes("@")) {
      styledTitleLog("Invalid email format", "error");
      process.exit(1);
    }

    // Update config based on scope
    if (isGlobal) {
      await GlobalConfig.setValidatorCredentials({ email, password });
      if (loginUrl) {
        await GlobalConfig.setValidatorLoginUrl(loginUrl);
      }
      styledTitleLog(`Validator credentials saved to ${GLOBAL_CONFIG_PATH}`, "success");
    } else {
      await ProjectConfig.setValidatorCredentials({ email, password });
      if (loginUrl) {
        await ProjectConfig.setValidatorLoginUrl(loginUrl);
      }
      styledTitleLog("Validator credentials saved to .synapse/config.json", "success");
      styledLog("");
      styledLog(`${colors.warning}Important:${colors.reset} Make sure .synapse/config.json is in your .gitignore`);
    }

    process.exit(0);
  },
});

export const ConfigValidatorShowCommand = cmd({
  command: "show",
  describe: "show validator configuration",
  builder: (yargs) =>
    yargs.option("global", {
      describe: "Show only global validator configuration",
      type: "boolean",
      default: false,
    }),
  async handler(argv) {
    const showGlobal = argv.global as boolean;

    if (showGlobal) {
      styledSection("Global Validator Configuration");

      const config = await GlobalConfig.get();
      if (!config.validator?.credentials) {
        styledTitleLog(
          'Global validator not configured. Run "synapse config validator set --global" first.',
          "warning"
        );
        process.exit(1);
      }

      displayValidatorConfig(config.validator, "global");
    } else {
      styledSection("Effective Validator Configuration");
      styledLog("(Project config takes precedence over global config)");
      styledLog("");

      const credentials = await Config.getValidatorCredentials();
      const loginUrl = await Config.getValidatorLoginUrl();

      if (!credentials) {
        styledTitleLog(
          'Validator not configured. Run "synapse config validator set" first.',
          "warning"
        );
        process.exit(1);
      }

      // Show where the config comes from
      const projectCreds = await ProjectConfig.getValidatorCredentials();
      const source = projectCreds ? "project" : "global";

      styledLog(`Email: ${credentials.email} (from ${source})`);
      styledLog(`Password: ${"*".repeat(8)} (from ${source})`);
      if (loginUrl) {
        const projectUrl = await ProjectConfig.getValidatorLoginUrl();
        const urlSource = projectUrl ? "project" : "global";
        styledLog(`Login URL: ${loginUrl} (from ${urlSource})`);
      } else {
        styledLog("Login URL: Not set (will use default)");
      }
    }

    process.exit(0);
  },
});

export const ConfigValidatorClearCommand = cmd({
  command: "clear",
  describe: "clear validator credentials",
  builder: (yargs) =>
    yargs.option("global", {
      describe: "Clear global validator configuration",
      type: "boolean",
      default: false,
    }),
  async handler(argv) {
    const isGlobal = argv.global as boolean;
    const scope = isGlobal ? "Global" : "Project";

    styledSection(`Clear ${scope} Validator Credentials`);

    if (isGlobal) {
      const config = await GlobalConfig.get();
      if (!config.validator?.credentials) {
        styledTitleLog("No global validator credentials to clear", "info");
        process.exit(0);
      }

      await GlobalConfig.clearValidator();
      styledTitleLog("Global validator credentials cleared", "success");
    } else {
      const config = await ProjectConfig.get();
      if (!config.validator?.credentials) {
        styledTitleLog("No project validator credentials to clear", "info");
        process.exit(0);
      }

      await ProjectConfig.clearValidator();
      styledTitleLog("Project validator credentials cleared", "success");
    }

    process.exit(0);
  },
});
