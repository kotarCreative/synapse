# Agent Guidelines for Synapse

## Build & Test Commands
- **Run:** `bun run start` or `bun run src/index.ts`
- **Lint:** `bun run lint` (uses oxlint)
- **Fix lint:** `bun run lint:fix`  
- **Format:** `bun run format`
- **Test:** `bun test` (single test: `bun test <file>`)
- **Install deps:** `bun install`

## Code Style & Conventions
- **Runtime:** Use Bun instead of Node.js (`bun <file>` not `node <file>`)
- **Package manager:** Use `bun` commands, not npm/yarn/pnpm
- **TypeScript:** Strict mode enabled, ES modules only (`"type": "module"`)
- **Imports:** Use named imports where possible, preserve .ts extensions
- **Testing:** Use `import { test, expect } from "bun:test"`
- **File handling:** Prefer `Bun.file()` over `node:fs`
- **Server:** Use `Bun.serve()` with routes, not Express
- **Database:** Use `bun:sqlite`, `Bun.redis`, `Bun.sql` - not external packages
- **Commands:** Use `Bun.$\`command\`` instead of execa
- **Environment:** Bun loads .env automatically - don't use dotenv
- **Frontend:** HTML imports with Bun bundler, not Vite
- **WebSocket:** Use built-in WebSocket API

## Project Structure

### Overview
Synapse is a TUI application for managing AI agents that automatically complete JIRA workitems using multiple LLMs. It uses git worktrees to isolate tasks and leverages OpenCode servers for agent management.

### Directory Tree
```
synapse/
├── index.ts              # CLI entry point (yargs commands)
├── src/
│   ├── agent/            # AI agent prompt templates (.md files)
│   ├── auth/             # Authentication modules (Jira credentials)
│   ├── cli/              # CLI command implementations
│   ├── config/           # Configuration management
│   ├── global/           # Global path utilities (XDG paths)
│   ├── tool/             # Reusable tool abstractions
│   └── tui/              # Terminal UI components (React-based)
├── package-docs/         # LLM documentation for libraries
├── utils/                # Legacy utility scripts
└── .opencode/            # OpenCode integration config
```

### Entry Points
- **CLI:** `index.ts` - Registers yargs commands, run with `bun run cli`
- **TUI:** `src/tui/index.tsx` - React TUI app, run with `bun run start`

---

### `/src/tool/` - Reusable Tool Abstractions

Contains modular, self-contained tools that perform specific operations. Each tool follows the `Tool<TArgs, TReturn>` interface pattern.

**Pattern:**
```typescript
export const myTool: Tool<MyArgs, MyResult> = {
  description: "What this tool does",
  async run(args: MyArgs): Promise<MyResult> {
    // Implementation
  },
};
```

**Files:**
| File | Purpose |
|------|---------|
| `index.ts` | Exports all tools and defines the `Tool` interface |
| `create-workspace.ts` | Creates isolated git worktrees (`synapse-{hash}`) |
| `remove-workspace.ts` | Removes git worktrees and associated branches |
| `dev-server.ts` | Auto-detects and starts dev servers from package.json |
| `git-diff-branches.ts` | Gets unified diff between git branches |
| `jira-workitem.ts` | Fetches Jira issues by key |

**When to use:** Create a new tool when you have a reusable operation that:
- Can be invoked programmatically from multiple places (CLI, TUI, agents)
- Has well-defined inputs and outputs
- Is self-contained and doesn't require UI interaction

---

### `/src/cli/` - CLI Command Implementations

Defines all CLI commands using yargs. Each file exports command modules registered in `index.ts`.

**Pattern:**
```typescript
export const MyCommand = cmd({
  command: "my-command <arg>",
  describe: "Description",
  builder: (yargs) => yargs.positional(...).option(...),
  async handler(argv) { ... },
});
```

**Files:**
| File | Purpose |
|------|---------|
| `cmd.ts` | Helper to wrap yargs `CommandModule` with proper typing |
| `config.ts` | `synapse config` - Manage global/project configuration |
| `diff.ts` | `synapse diff` - Launch the TUI diff viewer |
| `jira.ts` | `synapse jira` - Auth, workitems, automated fixing |
| `workspace.ts` | `synapse workspace` - Create/remove git worktrees |
| `utils.ts` | Shared utilities (colors, logging, prompts, progress) |

**Key Commands:**
- `synapse jira login/logout/status` - Manage Jira credentials
- `synapse jira workitem <key>` - Fetch and display a Jira issue
- `synapse jira fix <key>` - Main feature: Auto-fix Jira issue using AI
- `synapse workspace create/remove` - Manage git worktrees
- `synapse config init/show` - Configuration management
- `synapse diff` - Launch the TUI diff viewer

**When to use:** Create a new CLI command when you need:
- A user-facing command invoked from terminal
- To orchestrate multiple tools together
- To provide interactive prompts or progress output

---

### `/src/tui/` - Terminal UI Components

React-based terminal UI components using `@opentui/core` and `@opentui/react`.

**Pattern:**
```tsx
<box style={{ flexDirection: "column", padding: 1 }}>
  <text fg={RGBA.fromInts(255, 255, 255, 255)}>Hello</text>
</box>
```

**Files:**
| File | Purpose |
|------|---------|
| `index.tsx` | Main TUI entry - two-column layout with sidebar + diff viewer |
| `diff-viewer.tsx` | Scrollable file list and diff preview panel |
| `diff.tsx` | Syntax-highlighted diff rendering with split-view |
| `highlight.tsx` | Standalone syntax highlighting component |
| `theme.tsx` | Theme constants for colors |

**Primitives:** `<box>`, `<text>`, `<scrollbox>`, `<select>`
**Features:** Keyboard navigation, mouse support, scrolling, syntax highlighting

**When to use:** Create a new TUI component when you need:
- Rich, interactive terminal interfaces
- Real-time updates and state management
- Complex layouts with scrolling/navigation

---

### `/src/agent/` - AI Agent Prompt Templates

Markdown prompt templates defining AI agent behaviors for automated workflows.

**Files:**
| File | Purpose |
|------|---------|
| `plan-generator.md` | Generates fix plans from Jira issue descriptions |
| `plan-executor.md` | Executes fix plans with browser-based validation |

**Workflow:**
1. **Plan Generator** analyzes Jira issue → creates `.synapse/plans/{issueKey}.md`
2. **Plan Executor** executes plan step-by-step with Playwright validation

---

### `/src/auth/` - Authentication Management

Handles storage and retrieval of credentials in `~/.local/share/synapse/auth.json`.

**Files:**
| File | Purpose |
|------|---------|
| `index.ts` | Generic auth config utilities |
| `jira-auth.ts` | Jira-specific auth (store, retrieve, test, clear) |

---

### `/src/config/` - Configuration Management

Manages global (`~/.config/synapse/config.json`) and project-local (`.synapse/config.json`) configuration with automatic merging.

**Namespaces:**
- `GlobalConfig` - Global config operations
- `ProjectConfig` - Project-local config operations  
- `Config` - Merged config (project takes precedence)

---

### `/package-docs/` - Library Documentation

LLM-friendly documentation for dependencies:
- `OPENTUI_CORE_LLM_GUIDE.md` - Guide for @opentui/core
- `SDK_LLM_GUIDE.md` - Guide for @opencode-ai/sdk
