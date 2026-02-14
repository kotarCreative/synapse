import type { ProjectAnalysis } from "../config/project-config.ts";
import type { DevServerResult, ProjectType } from "../tool/dev-server.ts";
import { buildFrameworkNotes, buildSetupNotes } from "./project-analysis.ts";

// =============================================================================
// Types
// =============================================================================

export interface DevServerSuccessContext {
  devServer: DevServerResult;
  projectAnalysis: ProjectAnalysis | null;
  projectType: ProjectType;
}

export interface DevServerFailureContext {
  errorMessage: string;
  projectAnalysis: ProjectAnalysis | null;
  projectType: ProjectType;
  suggestedCommand?: string;
  suggestedPort?: number;
}

export interface ValidatorContextArgs {
  credentials: { email: string; password: string };
  projectAnalysis: ProjectAnalysis | null;
  projectType: ProjectType;
  loginUrl?: string;
}

// =============================================================================
// Dev Server Context
// =============================================================================

/**
 * Build the dev server context block for the fix executor prompt
 * when the server started successfully.
 */
export function buildDevServerSuccessContext(ctx: DevServerSuccessContext): string {
  const frameworkNotes = buildFrameworkNotes(ctx.projectAnalysis, ctx.projectType);

  return `
---
## Dev Server

A development server has been started and is running at:
- **URL:** ${ctx.devServer.url}
- **Port:** ${ctx.devServer.port}
- **Command:** ${ctx.devServer.command}
- **Framework:** ${ctx.projectAnalysis?.framework.type || ctx.projectType}
- **HTTP Verified:** Yes (the server was confirmed to be accepting HTTP connections)

Use this URL for all browser-based validation. The server will remain running throughout the fix execution.
Do NOT start your own dev server - use the one provided above.
${frameworkNotes}`;
}

/**
 * Build the dev server context block for the fix executor prompt
 * when the server failed to start automatically.
 */
export function buildDevServerFailureContext(ctx: DevServerFailureContext): string {
  const frameworkLabel = ctx.projectAnalysis?.framework.type || ctx.projectType;
  const setupNotes = buildSetupNotes(ctx.projectAnalysis, ctx.projectType);

  return `
---
## Dev Server (Failed to Start Automatically)

The dev server failed to start automatically. Error: ${ctx.errorMessage}

**Framework:** ${frameworkLabel}
You will need to start the dev server manually for browser-based validation.
${ctx.suggestedCommand ? `- **Suggested command:** ${ctx.suggestedCommand}` : "- Check package.json for available dev scripts (e.g., 'dev', 'start')"}
${ctx.suggestedPort ? `- **Expected port:** ${ctx.suggestedPort}` : "- Check framework defaults for the expected port"}

**Important:** After starting the dev server, wait for it to be fully ready and verify it responds to HTTP requests before navigating to it.
${setupNotes}
Start the dev server before attempting any browser-based validation.
`;
}

// =============================================================================
// Validator Context
// =============================================================================

/**
 * Build the validator credentials context block for the fix executor prompt.
 */
export function buildValidatorContext(args: ValidatorContextArgs): string {
  // Use analysis data for login field detection, fall back to runtime-based heuristic
  const loginField = args.projectAnalysis?.auth?.loginField || (args.projectType === "python" ? "username" : "email");
  const loginFieldHint = loginField === "username"
    ? `- **Login field:** This project uses a \`username\` field for login. Try the email value as the username, or use just the part before @ if that fails.`
    : `- **Login field:** Look for an email or username input field on the login page.`;
  const loginUrl = args.projectAnalysis?.auth?.loginUrl || args.loginUrl;
  const hasCsrf = args.projectAnalysis?.auth?.hasCsrf ?? args.projectType === "python";

  return `
---
## Validator Credentials

Test user credentials are available for browser-based validation:
- **Email:** ${args.credentials.email}
- **Password:** ${args.credentials.password}
${loginUrl ? `- **Login URL:** ${loginUrl}` : ""}
${loginFieldHint}
${hasCsrf ? `- **CSRF Protection:** Active on forms. Browser automation handles this via cookies, but if you get CSRF errors, reload the page before retrying.` : ""}

Use these credentials when the validation steps require logging in to the application.

### Login Tips
- Always use \`browser_snapshot\` first to identify the correct form field names/refs before typing
- If login fails, check the snapshot for error messages (wrong credentials, CSRF issues, etc.)
- Some frameworks redirect to a different URL after login - use \`browser_wait_for\` to wait for the redirect
`;
}
