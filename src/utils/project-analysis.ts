import type { ProjectAnalysis } from "../config/project-config.ts";
import type { ProjectType } from "../tool/dev-server.ts";

// =============================================================================
// Parsing & Validation
// =============================================================================

/**
 * Parse structured project analysis JSON from agent output.
 * The agent outputs a JSON block wrapped in triple backticks.
 * Returns null if parsing fails or the output is malformed.
 */
export function parseProjectAnalysis(textOutput: string): ProjectAnalysis | null {
  try {
    // Extract JSON from ```json ... ``` block
    const jsonMatch = textOutput.match(/```json\s*\n([\s\S]*?)\n\s*```/);
    if (!jsonMatch?.[1]) {
      // Try parsing the entire output as JSON (in case the agent omitted the code fence)
      try {
        const parsed = JSON.parse(textOutput.trim());
        return validateProjectAnalysis(parsed);
      } catch {
        return null;
      }
    }

    const parsed = JSON.parse(jsonMatch[1]);
    return validateProjectAnalysis(parsed);
  } catch {
    return null;
  }
}

/**
 * Validate that a parsed object conforms to the ProjectAnalysis interface.
 * Returns the typed object if valid, null otherwise.
 */
export function validateProjectAnalysis(obj: unknown): ProjectAnalysis | null {
  if (!obj || typeof obj !== "object") return null;

  const data = obj as Record<string, unknown>;

  // Validate required top-level fields
  if (!data.framework || typeof data.framework !== "object") return null;
  if (!data.routing || typeof data.routing !== "object") return null;
  if (!data.devServer || typeof data.devServer !== "object") return null;

  const framework = data.framework as Record<string, unknown>;
  const routing = data.routing as Record<string, unknown>;
  const devServer = data.devServer as Record<string, unknown>;

  // Validate framework
  if (typeof framework.type !== "string") return null;
  if (!["node", "python", "deno", "unknown"].includes(framework.runtime as string)) return null;

  // Validate routing
  if (typeof routing.pattern !== "string") return null;
  if (typeof routing.basePath !== "string") return null;
  if (!Array.isArray(routing.routes)) return null;

  // Validate devServer
  if (typeof devServer.command !== "string") return null;
  if (typeof devServer.port !== "number") return null;
  if (typeof devServer.url !== "string") return null;
  if (typeof devServer.packageManager !== "string") return null;

  // Validate optional auth field
  let auth: ProjectAnalysis["auth"] = undefined;
  if (data.auth && typeof data.auth === "object") {
    const authData = data.auth as Record<string, unknown>;
    if (authData.loginField === "email" || authData.loginField === "username") {
      auth = {
        loginUrl: typeof authData.loginUrl === "string" ? authData.loginUrl : undefined,
        loginField: authData.loginField,
        hasCsrf: typeof authData.hasCsrf === "boolean" ? authData.hasCsrf : false,
      };
    }
  }

  return {
    framework: {
      type: framework.type as string,
      runtime: framework.runtime as ProjectAnalysis["framework"]["runtime"],
      uiLibrary: typeof framework.uiLibrary === "string" ? framework.uiLibrary : undefined,
      styling: typeof framework.styling === "string" ? framework.styling : undefined,
      api: typeof framework.api === "string" ? framework.api : undefined,
      venvManager: typeof framework.venvManager === "string" &&
        ["poetry", "pipenv", "venv", "conda", "none"].includes(framework.venvManager as string)
        ? (framework.venvManager as ProjectAnalysis["framework"]["venvManager"])
        : undefined,
    },
    routing: {
      pattern: routing.pattern as string,
      basePath: routing.basePath as string,
      routes: (routing.routes as Array<Record<string, unknown>>).map((r) => ({
        path: String(r.path || ""),
        file: String(r.file || ""),
        description: typeof r.description === "string" ? r.description : undefined,
      })),
    },
    devServer: {
      command: devServer.command as string,
      port: devServer.port as number,
      url: devServer.url as string,
      packageManager: devServer.packageManager as string,
    },
    auth,
  };
}

// =============================================================================
// Framework & Setup Notes
// =============================================================================

/**
 * Build framework-specific notes for the dev server context when the server started successfully.
 */
export function buildFrameworkNotes(analysis: ProjectAnalysis | null, projectType: ProjectType): string {
  const notes: string[] = [];

  if (analysis) {
    // Use rich analysis data for framework-specific notes
    const runtime = analysis.framework.runtime;
    const frameworkType = analysis.framework.type.toLowerCase();

    if (runtime === "python" || frameworkType.includes("django")) {
      const venvNote = analysis.framework.venvManager && analysis.framework.venvManager !== "none"
        ? `\n- **Virtual Environment:** Managed by \`${analysis.framework.venvManager}\`. All Python commands should be run through it.`
        : "";
      notes.push(`
**Django/Python Notes:**
- The server may return a "DisallowedHost" error page for localhost - this is normal Django behavior. Add the host to ALLOWED_HOSTS if needed.
- Django admin login uses \`username\` field, not \`email\`.
- Django has CSRF protection - forms require CSRF tokens. Browser automation handles this automatically.
- Use \`python manage.py createsuperuser\` to create test users if needed.${venvNote}`);
    }

    if (analysis.auth?.loginUrl) {
      notes.push(`- **Login URL:** ${analysis.auth.loginUrl}`);
    }
  } else if (projectType === "python") {
    // Fallback: use coarse project type
    notes.push(`
**Django/Python Notes:**
- The server may return a "DisallowedHost" error page for localhost - this is normal Django behavior. Add the host to ALLOWED_HOSTS if needed.
- Django admin login uses \`username\` field, not \`email\`.
- Django has CSRF protection - forms require CSRF tokens. Browser automation handles this automatically.
- Use \`python manage.py createsuperuser\` to create test users if needed.`);
  }

  return notes.join("\n");
}

/**
 * Build setup notes for the dev server context when the server failed to start.
 */
export function buildSetupNotes(analysis: ProjectAnalysis | null, projectType: ProjectType): string {
  if (analysis) {
    const runtime = analysis.framework.runtime;
    const frameworkType = analysis.framework.type.toLowerCase();

    if (runtime === "python" || frameworkType.includes("django")) {
      const venvManager = analysis.framework.venvManager;
      let venvSetupStep: string;
      if (venvManager === "poetry") {
        venvSetupStep = "1. Run `poetry install` to ensure the virtual environment is set up and all dependencies are installed";
      } else if (venvManager === "pipenv") {
        venvSetupStep = "1. Run `pipenv install` to ensure the virtual environment is set up and all dependencies are installed";
      } else if (venvManager === "venv") {
        venvSetupStep = "1. Activate the virtual environment: `source .venv/bin/activate` (or equivalent), then run `pip install -r requirements.txt`";
      } else if (venvManager === "conda") {
        venvSetupStep = "1. Activate the conda environment and run `conda env update --file environment.yml`";
      } else {
        venvSetupStep = "1. Ensure you are in a virtual environment if required";
      }

      const runPrefix = venvManager === "poetry" ? "poetry run " :
        venvManager === "pipenv" ? "pipenv run " :
        venvManager === "conda" ? "conda run --no-capture-output " : "";

      return `
**Django/Python Setup:**
${venvSetupStep}
2. Run \`${runPrefix}python manage.py migrate\` if database is not set up
3. Start with: \`${analysis.devServer.command}\`
4. Expected port: ${analysis.devServer.port}`;
    }

    if (runtime === "deno") {
      return `
**Deno Setup:**
1. Check deno.json or deno.jsonc for task definitions
2. Start with: \`${analysis.devServer.command}\`
3. Expected port: ${analysis.devServer.port}`;
    }

    return "";
  }

  // Fallback: use coarse project type
  if (projectType === "python") {
    return `
**Django/Python Setup:**
1. Ensure you are in a virtual environment if required
2. Run \`python manage.py migrate\` if database is not set up
3. Start with: \`python manage.py runserver\`
4. Django default port is 8000 (not 3000)`;
  }

  if (projectType === "deno") {
    return `
**Deno Setup:**
1. Check deno.json or deno.jsonc for task definitions
2. Start with: \`deno task dev\` or \`deno task start\``;
  }

  return "";
}
