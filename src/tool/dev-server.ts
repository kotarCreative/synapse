import type { Subprocess } from "bun";
import type { Tool } from "./index.ts";
import { Config, type DevServerConfig } from "../config/project-config.ts";

// =============================================================================
// Types
// =============================================================================

/**
 * Detected project type for framework-aware behavior
 */
export type ProjectType = "node" | "python" | "deno" | "unknown";

/**
 * Detected Python virtual environment manager
 */
export type PythonVenvManager = "poetry" | "pipenv" | "venv" | "conda" | "none";

/**
 * Arguments for starting a dev server
 */
export interface StartDevServerArgs {
  /** Path to the project directory. Defaults to current working directory */
  projectPath?: string;
  /** Override the command to run */
  command?: string;
  /** Override the port to expect */
  port?: number;
  /** Custom pattern to wait for (regex string) */
  readyPattern?: string;
  /** Timeout in seconds to wait for server to be ready */
  timeout?: number;
  /** Run package install before starting the server. Defaults to true */
  install?: boolean;
}

/**
 * Result of starting a dev server
 */
export interface DevServerResult {
  /** The running subprocess */
  process: Subprocess;
  /** The URL where the dev server is accessible */
  url: string;
  /** The port the server is running on */
  port: number;
  /** The command used to start the server */
  command: string;
  /** The detected project type */
  projectType: ProjectType;
  /** The detected Python venv manager (only for python projects) */
  pythonVenvManager?: PythonVenvManager;
}

/**
 * Arguments for checking if a dev server is available
 */
export interface HasDevServerArgs {
  /** Path to the project directory. Defaults to current working directory */
  projectPath?: string;
}

/**
 * Arguments for getting the dev server command
 */
export interface GetDevServerCommandArgs {
  /** Path to the project directory. Defaults to current working directory */
  projectPath?: string;
}

/**
 * Result of getting the dev server command
 */
export interface GetDevServerCommandResult {
  /** The command to run */
  command: string;
  /** The merged config (project > global) */
  config: DevServerConfig;
  /** The detected project type */
  projectType: ProjectType;
  /** The detected Python venv manager (only for python projects) */
  pythonVenvManager?: PythonVenvManager;
}

interface PackageJson {
  scripts?: Record<string, string>;
  packageManager?: string;
}

interface DenoJson {
  tasks?: Record<string, string>;
}

// =============================================================================
// Constants
// =============================================================================

/** Common dev script names in order of preference (for package.json) */
const DEV_SCRIPT_NAMES = ["dev", "start", "serve", "develop"];

/** Common Deno task names in order of preference */
const DENO_TASK_NAMES = ["dev", "start", "serve"];

/** Common patterns that indicate the server is ready */
const READY_PATTERNS = [
  /ready in \d+/i, // Vite: "ready in 500ms"
  /Local:\s+http/i, // Vite/Next: "Local: http://localhost:3000"
  /started server on/i, // Next.js: "started server on"
  /listening on/i, // Generic: "listening on port 3000"
  /compiled successfully/i, // CRA: "Compiled successfully"
  /server running at/i, // Generic: "Server running at"
  /development server/i, // Generic: "Development server started"
  /http:\/\/localhost:\d+/i, // Any localhost URL
  /http:\/\/127\.0\.0\.1:\d+/i, // Any 127.0.0.1 URL
  /http:\/\/0\.0\.0\.0:\d+/i, // Django/Python binding on 0.0.0.0
  /starting development server/i, // Django: "Starting development server"
  /quit the server/i, // Django: "Quit the server with CONTROL-C"
  /watching for file changes/i, // Django: "Watching for file changes with StatReloader"
  /deno task/i, // Deno task runner output
];

/** Pattern to extract port from server output */
const PORT_PATTERNS = [
  /localhost:(\d+)/i,
  /127\.0\.0\.1:(\d+)/i,
  /0\.0\.0\.0:(\d+)/i, // Django often binds to 0.0.0.0
  /port\s+(\d+)/i,
  /:(\d+)\/?$/,
];

/** Default port if we can't detect one */
const DEFAULT_PORT = 3000;

/** Maximum number of HTTP readiness probe retries */
const HTTP_PROBE_MAX_RETRIES = 10;

/** Delay between HTTP readiness probe retries in ms */
const HTTP_PROBE_RETRY_DELAY_MS = 500;

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Detect the project type by examining project files
 */
export async function detectProjectType(projectPath: string): Promise<ProjectType> {
  // Check for Python/Django indicators
  const pythonFiles = [
    "manage.py",        // Django
    "requirements.txt", // Python
    "Pipfile",          // Pipenv
    "pyproject.toml",   // Modern Python
    "setup.py",         // Python package
  ];

  for (const file of pythonFiles) {
    if (await Bun.file(`${projectPath}/${file}`).exists()) {
      return "python";
    }
  }

  // Check for Deno indicators
  const denoFiles = [
    "deno.json",
    "deno.jsonc",
    "deno.lock",
  ];

  for (const file of denoFiles) {
    if (await Bun.file(`${projectPath}/${file}`).exists()) {
      return "deno";
    }
  }

  // Check for Node.js indicators
  if (await Bun.file(`${projectPath}/package.json`).exists()) {
    return "node";
  }

  return "unknown";
}

/**
 * Detect the Python virtual environment manager for a project.
 * Checks for poetry, pipenv, conda, and standard venv in order of specificity.
 */
export async function detectPythonVenvManager(projectPath: string): Promise<PythonVenvManager> {
  // Check for Poetry (pyproject.toml with [tool.poetry] section or poetry.lock)
  if (await Bun.file(`${projectPath}/poetry.lock`).exists()) {
    return "poetry";
  }
  if (await Bun.file(`${projectPath}/pyproject.toml`).exists()) {
    try {
      const content = await Bun.file(`${projectPath}/pyproject.toml`).text();
      if (content.includes("[tool.poetry]")) {
        return "poetry";
      }
    } catch {
      // Ignore read errors
    }
  }

  // Check for Pipenv (Pipfile or Pipfile.lock)
  if (
    await Bun.file(`${projectPath}/Pipfile`).exists() ||
    await Bun.file(`${projectPath}/Pipfile.lock`).exists()
  ) {
    return "pipenv";
  }

  // Check for Conda (environment.yml or conda env directory)
  if (
    await Bun.file(`${projectPath}/environment.yml`).exists() ||
    await Bun.file(`${projectPath}/environment.yaml`).exists()
  ) {
    return "conda";
  }

  // Check for standard venv/virtualenv (common directory names)
  const venvDirs = [".venv", "venv", "env", ".env"];
  for (const dir of venvDirs) {
    // Check for the activate script which confirms it's a valid venv
    if (await Bun.file(`${projectPath}/${dir}/bin/activate`).exists()) {
      return "venv";
    }
    // Windows check
    if (await Bun.file(`${projectPath}/${dir}/Scripts/activate`).exists()) {
      return "venv";
    }
  }

  return "none";
}

/**
 * Ensure the Python virtual environment exists and is set up.
 * For poetry: runs `poetry install` which creates the venv if needed.
 * For pipenv: runs `pipenv install` which creates the venv if needed.
 * For venv: creates the venv if it doesn't exist, then installs deps.
 * For conda: assumes the env exists and installs deps.
 */
async function ensurePythonVenv(
  projectPath: string,
  venvManager: PythonVenvManager,
): Promise<void> {
  switch (venvManager) {
    case "poetry": {
      // poetry install creates the venv if it doesn't exist and installs all deps
      const proc = Bun.spawn(["poetry", "install", "--no-interaction"], {
        cwd: projectPath,
        stdout: "pipe",
        stderr: "pipe",
        env: process.env,
      });
      const exitCode = await proc.exited;
      if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        throw new Error(
          `poetry install failed with code ${exitCode}\n${stderr.slice(-1000)}`
        );
      }
      break;
    }

    case "pipenv": {
      // pipenv install creates the venv if it doesn't exist and installs all deps
      const proc = Bun.spawn(["pipenv", "install"], {
        cwd: projectPath,
        stdout: "pipe",
        stderr: "pipe",
        env: process.env,
      });
      const exitCode = await proc.exited;
      if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        throw new Error(
          `pipenv install failed with code ${exitCode}\n${stderr.slice(-1000)}`
        );
      }
      break;
    }

    case "venv": {
      // Find the venv directory
      const venvDirs = [".venv", "venv", "env", ".env"];
      let venvPath: string | null = null;
      for (const dir of venvDirs) {
        if (
          await Bun.file(`${projectPath}/${dir}/bin/activate`).exists() ||
          await Bun.file(`${projectPath}/${dir}/Scripts/activate`).exists()
        ) {
          venvPath = `${projectPath}/${dir}`;
          break;
        }
      }

      if (!venvPath) {
        // Create a new venv
        venvPath = `${projectPath}/.venv`;
        const createProc = Bun.spawn(["python3", "-m", "venv", venvPath], {
          cwd: projectPath,
          stdout: "pipe",
          stderr: "pipe",
          env: process.env,
        });
        const createExitCode = await createProc.exited;
        if (createExitCode !== 0) {
          const stderr = await new Response(createProc.stderr).text();
          throw new Error(
            `Failed to create venv with code ${createExitCode}\n${stderr.slice(-1000)}`
          );
        }
      }

      // Install dependencies using the venv's pip
      const pipPath = await Bun.file(`${venvPath}/bin/pip`).exists()
        ? `${venvPath}/bin/pip`
        : `${venvPath}/Scripts/pip`;

      let installArgs: string[];
      if (await Bun.file(`${projectPath}/requirements.txt`).exists()) {
        installArgs = [pipPath, "install", "-r", "requirements.txt"];
      } else if (await Bun.file(`${projectPath}/pyproject.toml`).exists()) {
        installArgs = [pipPath, "install", "-e", "."];
      } else {
        // No recognizable dependency file, skip
        return;
      }

      const installProc = Bun.spawn(installArgs, {
        cwd: projectPath,
        stdout: "pipe",
        stderr: "pipe",
        env: process.env,
      });
      const installExitCode = await installProc.exited;
      if (installExitCode !== 0) {
        const stderr = await new Response(installProc.stderr).text();
        throw new Error(
          `pip install failed with code ${installExitCode}\n${stderr.slice(-1000)}`
        );
      }
      break;
    }

    case "conda": {
      // For conda, install from environment.yml
      const envFile = await Bun.file(`${projectPath}/environment.yml`).exists()
        ? "environment.yml"
        : "environment.yaml";

      const proc = Bun.spawn(["conda", "env", "update", "--file", envFile, "--prune"], {
        cwd: projectPath,
        stdout: "pipe",
        stderr: "pipe",
        env: process.env,
      });
      const exitCode = await proc.exited;
      if (exitCode !== 0) {
        const stderr = await new Response(proc.stderr).text();
        throw new Error(
          `conda env update failed with code ${exitCode}\n${stderr.slice(-1000)}`
        );
      }
      break;
    }

    case "none":
      // No venv manager detected, fall through to legacy install
      break;
  }
}

/**
 * Find the bin path for a standard venv in the project directory.
 * Returns the path to the bin/ (or Scripts/ on Windows) directory if found.
 */
async function findVenvBinPath(projectPath: string): Promise<string | null> {
  const venvDirs = [".venv", "venv", "env", ".env"];
  for (const dir of venvDirs) {
    const binPath = `${projectPath}/${dir}/bin`;
    if (await Bun.file(`${binPath}/python`).exists()) {
      return binPath;
    }
    const winBinPath = `${projectPath}/${dir}/Scripts`;
    if (await Bun.file(`${winBinPath}/python.exe`).exists()) {
      return winBinPath;
    }
  }
  return null;
}

/**
 * Run dependency install based on detected project type
 */
async function runInstall(projectPath: string, projectType: ProjectType): Promise<void> {
  switch (projectType) {
    case "python": {
      const venvManager = await detectPythonVenvManager(projectPath);
      if (venvManager !== "none") {
        // Use the venv-aware install which handles creating/activating the venv
        await ensurePythonVenv(projectPath, venvManager);
      } else {
        // Fall back to legacy pip install
        await runPythonInstall(projectPath);
      }
      break;
    }
    case "deno":
      // Deno auto-fetches dependencies, no explicit install needed
      break;
    case "node":
      await runPackageInstall(projectPath);
      break;
    case "unknown":
      // Try Node.js install as fallback if package.json exists
      if (await Bun.file(`${projectPath}/package.json`).exists()) {
        await runPackageInstall(projectPath);
      }
      break;
  }
}

/**
 * Run package install for Node.js projects using the detected package manager
 */
async function runPackageInstall(projectPath: string): Promise<void> {
  const packageManager = await detectPackageManager(projectPath);
  const installCommand = `${packageManager} install`;

  const proc = Bun.spawn(installCommand.split(" "), {
    cwd: projectPath,
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });

  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(
      `Package install failed with code ${exitCode}\n${stderr.slice(-1000)}`
    );
  }
}

/**
 * Run pip install for Python projects (legacy fallback when no venv manager is detected).
 * Prefer ensurePythonVenv() for projects with a known venv manager.
 */
async function runPythonInstall(projectPath: string): Promise<void> {
  // Determine the install command based on what's available
  let installArgs: string[];

  if (await Bun.file(`${projectPath}/requirements.txt`).exists()) {
    installArgs = ["pip", "install", "-r", "requirements.txt"];
  } else if (await Bun.file(`${projectPath}/Pipfile`).exists()) {
    installArgs = ["pipenv", "install"];
  } else if (await Bun.file(`${projectPath}/pyproject.toml`).exists()) {
    installArgs = ["pip", "install", "-e", "."];
  } else {
    // No recognizable dependency file, skip install
    return;
  }

  const proc = Bun.spawn(installArgs, {
    cwd: projectPath,
    stdout: "pipe",
    stderr: "pipe",
    env: process.env,
  });

  const exitCode = await proc.exited;

  if (exitCode !== 0) {
    const stderr = await new Response(proc.stderr).text();
    throw new Error(
      `Python install failed with code ${exitCode}\n${stderr.slice(-1000)}`
    );
  }
}

/**
 * Detect the package manager being used in a Node.js project
 */
async function detectPackageManager(projectPath: string): Promise<string> {
  // Check for lock files
  const lockFiles = [
    { file: "bun.lockb", manager: "bun" },
    { file: "bun.lock", manager: "bun" },
    { file: "pnpm-lock.yaml", manager: "pnpm" },
    { file: "yarn.lock", manager: "yarn" },
    { file: "package-lock.json", manager: "npm" },
  ];

  for (const { file, manager } of lockFiles) {
    const lockPath = `${projectPath}/${file}`;
    if (await Bun.file(lockPath).exists()) {
      return manager;
    }
  }

  // Check packageManager field in package.json
  try {
    const pkgJson: PackageJson = await Bun.file(
      `${projectPath}/package.json`
    ).json();
    if (pkgJson.packageManager) {
      const match = pkgJson.packageManager.match(/^(bun|pnpm|yarn|npm)@/);
      if (match && match[1]) {
        return match[1];
      }
    }
  } catch {
    // Ignore errors reading package.json
  }

  // Default to bun since this project uses bun
  return "bun";
}

/**
 * Detect the dev server command from package.json (Node.js projects)
 */
async function detectNodeDevCommand(projectPath: string): Promise<string | null> {
  const pkgJsonPath = `${projectPath}/package.json`;

  try {
    const pkgJson: PackageJson = await Bun.file(pkgJsonPath).json();

    if (!pkgJson.scripts) {
      return null;
    }

    // Find the first matching dev script
    for (const scriptName of DEV_SCRIPT_NAMES) {
      if (pkgJson.scripts[scriptName]) {
        const packageManager = await detectPackageManager(projectPath);
        return `${packageManager} run ${scriptName}`;
      }
    }

    return null;
  } catch {
    // package.json doesn't exist or is invalid
    return null;
  }
}

/**
 * Detect the dev server command for Django/Python projects.
 * Wraps the command with the appropriate venv runner if a venv manager is detected.
 */
async function detectPythonDevCommand(projectPath: string): Promise<string | null> {
  // Check for Django manage.py
  if (!(await Bun.file(`${projectPath}/manage.py`).exists())) {
    return null;
  }

  const venvManager = await detectPythonVenvManager(projectPath);
  const baseCommand = "python manage.py runserver";

  switch (venvManager) {
    case "poetry":
      return `poetry run ${baseCommand}`;
    case "pipenv":
      return `pipenv run ${baseCommand}`;
    case "venv": {
      // Find the venv directory and use its Python directly
      const venvDirs = [".venv", "venv", "env", ".env"];
      for (const dir of venvDirs) {
        const pythonPath = `${projectPath}/${dir}/bin/python`;
        if (await Bun.file(pythonPath).exists()) {
          return `${dir}/bin/python manage.py runserver`;
        }
        // Windows fallback
        const winPythonPath = `${projectPath}/${dir}/Scripts/python.exe`;
        if (await Bun.file(winPythonPath).exists()) {
          return `${dir}/Scripts/python.exe manage.py runserver`;
        }
      }
      // Venv detected but couldn't find Python binary, fall back to system python
      return baseCommand;
    }
    case "conda":
      // conda run handles activation
      return `conda run --no-capture-output ${baseCommand}`;
    case "none":
    default:
      return baseCommand;
  }
}

/**
 * Detect the dev server command for Deno projects
 */
async function detectDenoDevCommand(projectPath: string): Promise<string | null> {
  // Check deno.json or deno.jsonc for tasks
  for (const configFile of ["deno.json", "deno.jsonc"]) {
    const configPath = `${projectPath}/${configFile}`;
    try {
      const denoConfig: DenoJson = await Bun.file(configPath).json();

      if (denoConfig.tasks) {
        for (const taskName of DENO_TASK_NAMES) {
          if (denoConfig.tasks[taskName]) {
            return `deno task ${taskName}`;
          }
        }
      }
    } catch {
      // Config file doesn't exist or is invalid
    }
  }

  return null;
}

/**
 * Auto-detect the dev server command based on project type
 */
async function detectDevCommand(projectPath: string, projectType: ProjectType): Promise<string | null> {
  switch (projectType) {
    case "python":
      return detectPythonDevCommand(projectPath);
    case "deno":
      return detectDenoDevCommand(projectPath);
    case "node":
      return detectNodeDevCommand(projectPath);
    case "unknown": {
      // Try each detection strategy in order
      const nodeCmd = await detectNodeDevCommand(projectPath);
      if (nodeCmd) return nodeCmd;
      const pythonCmd = await detectPythonDevCommand(projectPath);
      if (pythonCmd) return pythonCmd;
      const denoCmd = await detectDenoDevCommand(projectPath);
      if (denoCmd) return denoCmd;
      return null;
    }
  }
}

/**
 * Perform an HTTP readiness probe to confirm the server is actually accepting connections.
 * This is the critical step that prevents the agent from getting a URL that isn't responding.
 */
async function httpReadinessProbe(url: string, maxRetries: number = HTTP_PROBE_MAX_RETRIES): Promise<boolean> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(2000),
        redirect: "follow",
      });
      // Any HTTP response (even 4xx/5xx) means the server is accepting connections.
      // Django returns 400 for disallowed hosts, React returns 200, etc.
      // We just need to know the TCP connection succeeded and HTTP is responding.
      if (response.status < 600) {
        return true;
      }
    } catch {
      // Connection refused, timeout, etc. - server not ready yet
    }

    if (attempt < maxRetries - 1) {
      await new Promise((resolve) => setTimeout(resolve, HTTP_PROBE_RETRY_DELAY_MS));
    }
  }

  return false;
}

// =============================================================================
// Tools
// =============================================================================

/**
 * Tool for getting the dev server command for a project
 */
export const getDevServerCommandTool: Tool<GetDevServerCommandArgs, GetDevServerCommandResult | null> = {
  description: "Get the dev server command for a project, merging config file settings with auto-detection from package.json, deno.json, or manage.py",

  async run(args: GetDevServerCommandArgs = {}): Promise<GetDevServerCommandResult | null> {
    const projectPath = args.projectPath || process.cwd();
    const projectType = await detectProjectType(projectPath);
    const pythonVenvManager = projectType === "python"
      ? await detectPythonVenvManager(projectPath)
      : undefined;

    // Get config from .synapse/config.json (merged with global)
    const config = (await Config.getDevServerConfig(projectPath)) || {};

    // If command is explicitly configured, use it
    if (config.command) {
      return { command: config.command, config, projectType, pythonVenvManager };
    }

    // Otherwise, try to auto-detect based on project type
    const detectedCommand = await detectDevCommand(projectPath, projectType);

    if (!detectedCommand) {
      return null;
    }

    return { command: detectedCommand, config, projectType, pythonVenvManager };
  },
};

/**
 * Tool for checking if a dev server is available for a project
 */
export const hasDevServerTool: Tool<HasDevServerArgs, boolean> = {
  description: "Check if a dev server is available for the project (either configured or detectable from package.json, deno.json, or manage.py)",

  async run(args: HasDevServerArgs = {}): Promise<boolean> {
    const result = await getDevServerCommandTool.run(args);
    return result !== null;
  },
};

/**
 * Tool for starting a dev server and waiting for it to be ready.
 * After the log-based ready detection fires, performs an HTTP readiness probe
 * to confirm the server is actually accepting connections.
 */
export const startDevServerTool: Tool<StartDevServerArgs, DevServerResult> = {
  description: "Start the dev server for a project and wait for it to be ready (with HTTP readiness probe)",

  async run(args: StartDevServerArgs = {}): Promise<DevServerResult> {
    const projectPath = args.projectPath || process.cwd();
    const projectType = await detectProjectType(projectPath);
    const pythonVenvManager = projectType === "python"
      ? await detectPythonVenvManager(projectPath)
      : undefined;
    const shouldInstall = args.install !== false; // Default to true

    // Run dependency install based on project type
    if (shouldInstall) {
      await runInstall(projectPath, projectType);
    }

    // Get the command and config
    const serverConfig = await getDevServerCommandTool.run({ projectPath });

    const command = args.command || serverConfig?.command;
    if (!command) {
      throw new Error(
        "No dev server command found. Configure devServer.command in .synapse/config.json, " +
        "or add a 'dev' script to package.json (Node.js), deno.json (Deno), or manage.py (Django)"
      );
    }

    const config = serverConfig?.config || {};
    const timeoutMs = (args.timeout || config.timeout || 60) * 1000;
    const expectedPort = args.port || config.port;

    // Build the ready pattern
    let readyRegex: RegExp;
    if (args.readyPattern || config.readyPattern) {
      readyRegex = new RegExp(args.readyPattern || config.readyPattern!, "i");
    } else {
      // Combine all default patterns
      readyRegex = new RegExp(
        READY_PATTERNS.map((p) => p.source).join("|"),
        "i"
      );
    }

    // Build environment variables, potentially adding venv bin to PATH
    const spawnEnv: Record<string, string | undefined> = {
      ...process.env,
      // Force color output in case the terminal detection fails
      FORCE_COLOR: "1",
      // For Django: ensure it doesn't prompt for input
      PYTHONUNBUFFERED: "1",
    };

    // For venv-managed projects, prepend the venv bin to PATH so the correct
    // Python interpreter and installed packages are found
    if (pythonVenvManager === "venv") {
      const venvBinPath = await findVenvBinPath(projectPath);
      if (venvBinPath) {
        spawnEnv.PATH = `${venvBinPath}:${process.env.PATH}`;
        spawnEnv.VIRTUAL_ENV = venvBinPath.replace(/\/bin$/, "").replace(/\/Scripts$/, "");
      }
    }

    // Start the process
    // Use shell spawning for commands that need PATH resolution (poetry run, pipenv run, etc.)
    const needsShell = command.startsWith("poetry ") ||
      command.startsWith("pipenv ") ||
      command.startsWith("conda ");

    const proc = needsShell
      ? Bun.spawn(["sh", "-c", command], {
          cwd: projectPath,
          stdout: "pipe",
          stderr: "pipe",
          env: spawnEnv,
        })
      : Bun.spawn(command.split(" "), {
          cwd: projectPath,
          stdout: "pipe",
          stderr: "pipe",
          env: spawnEnv,
        });

    let detectedPort: number | null = null;
    let isReady = false;
    let output = "";

    // Function to process output and detect ready state
    const processOutput = (data: string) => {
      output += data;

      // Try to detect port from output (check all accumulated output, not just new data)
      if (!detectedPort) {
        for (const pattern of PORT_PATTERNS) {
          const match = data.match(pattern);
          if (match && match[1]) {
            detectedPort = parseInt(match[1], 10);
            break;
          }
        }
      }

      // Check if server is ready
      if (readyRegex.test(data)) {
        isReady = true;
      }
    };

    // Read stdout and stderr concurrently
    const readStream = async (
      stream: ReadableStream<Uint8Array> | null,
    ) => {
      if (!stream) return;
      const reader = stream.getReader();
      const decoder = new TextDecoder();

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          processOutput(decoder.decode(value));
        }
      } catch {
        // Stream closed or errored
      }
    };

    // Start reading streams (don't await - they run in background)
    readStream(proc.stdout);
    readStream(proc.stderr);

    // Wait for the server to be ready with timeout (log-based detection)
    const startTime = Date.now();

    await new Promise<void>((resolve, reject) => {
      const checkReady = () => {
        // Check if process died
        if (proc.exitCode !== null) {
          reject(
            new Error(
              `Dev server process exited with code ${proc.exitCode}\nOutput: ${output.slice(-1000)}`
            )
          );
          return;
        }

        // Check if ready
        if (isReady) {
          resolve();
          return;
        }

        // Check timeout
        if (Date.now() - startTime > timeoutMs) {
          proc.kill();
          reject(
            new Error(
              `Dev server did not become ready within ${timeoutMs / 1000} seconds.\nOutput: ${output.slice(-1000)}`
            )
          );
          return;
        }

        // Check again in 100ms
        setTimeout(checkReady, 100);
      };

      checkReady();
    });

    // Determine the port and URL
    const port = expectedPort || detectedPort || DEFAULT_PORT;
    const url = `http://localhost:${port}`;

    // Phase 2: HTTP readiness probe - confirm the server is actually accepting connections
    // This is critical because log output can appear before the HTTP listener is fully ready
    const remaining = timeoutMs - (Date.now() - startTime);
    const maxProbeRetries = Math.min(
      HTTP_PROBE_MAX_RETRIES,
      Math.max(1, Math.floor(remaining / HTTP_PROBE_RETRY_DELAY_MS))
    );

    const isAccepting = await httpReadinessProbe(url, maxProbeRetries);
    if (!isAccepting) {
      // Check if process died during probe
      if (proc.exitCode !== null) {
        throw new Error(
          `Dev server process exited during readiness probe with code ${proc.exitCode}\nOutput: ${output.slice(-1000)}`
        );
      }
      throw new Error(
        `Dev server log indicates ready but HTTP probe failed after ${maxProbeRetries} attempts at ${url}\n` +
        `The server may be binding to a different port or interface.\nOutput: ${output.slice(-1000)}`
      );
    }

    return {
      process: proc,
      url,
      port,
      command,
      projectType,
      pythonVenvManager,
    };
  },
};

/**
 * Stop a running dev server
 */
export async function stopDevServer(server: DevServerResult): Promise<void> {
  if (server.process.exitCode === null) {
    server.process.kill();

    // Wait for the process to actually exit (with timeout)
    const timeout = 5000;
    const startTime = Date.now();

    while (server.process.exitCode === null) {
      if (Date.now() - startTime > timeout) {
        // Force kill if it doesn't stop gracefully
        server.process.kill("SIGKILL");
        break;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}
