# OpenCode SDK Guide for LLMs

This guide provides comprehensive information for Language Learning Models (LLMs) on how to effectively use the OpenCode SDK library to interact with OpenCode's AI-powered software engineering platform.

## Overview

OpenCode is an AI coding agent built for the terminal that provides SDKs to programmatically interact with AI agents for software development tasks. The SDK provides both client and server capabilities with type-safe APIs.

**Primary SDK:**

- JavaScript/TypeScript (`@opencode-ai/sdk`) - Type-safe client for interacting with OpenCode server

**Installation:**
```bash
npm install @opencode-ai/sdk
```

**Latest Version:** 0.14.x (actively maintained)

## Architecture

OpenCode follows a client-server architecture where:

- **Server**: Runs locally via `opencode serve` command or spawned programmatically using `createOpencodeServer()`
- **Client**: Type-safe client created with `createOpencodeClient()` to interact with AI sessions, projects, and tools
- **Sessions**: Isolated conversation contexts with AI agents that can be created, managed, and deleted
- **Agents**: Specialized AI agents (general, plan-generator, etc.) with different capabilities
- **Tools**: Extensible capabilities including file operations, shell commands, search, and custom integrations

## JavaScript/TypeScript SDK

### Installation

```bash
npm install @opencode-ai/sdk
```

### Core Concepts

#### 1. Server Management

The SDK can spawn and manage OpenCode servers:

```typescript
import { createOpencodeServer } from "@opencode-ai/sdk"

// Start a server programmatically
const server = await createOpencodeServer({
  hostname: "127.0.0.1",
  port: 4096,
  timeout: 5000,
  config: {
    // Optional config overrides
    model: "anthropic/claude-3-5-sonnet-20241022",
  },
})

console.log(`Server running at: ${server.url}`)

// Clean up when done
server.close()
```

**Server Configuration Options:**
- `hostname`: Server hostname (default: "127.0.0.1")
- `port`: Server port (default: 4096)
- `signal`: AbortSignal for cancellation
- `timeout`: Timeout in ms for server start (default: 5000)
- `config`: Runtime configuration object that overrides `opencode.json`

#### 2. Client Creation

Create a type-safe client to interact with the OpenCode server:

```typescript
import { createOpencodeClient } from "@opencode-ai/sdk"

const client = createOpencodeClient({
  baseUrl: "http://localhost:4096",
  responseStyle: "data", // or "fields"
})

// Client configuration options:
// - baseUrl: URL of the server (default: "http://localhost:4096")
// - fetch: Custom fetch implementation (default: globalThis.fetch)
// - parseAs: Response parsing method (default: "auto")
// - responseStyle: Return style "data" or "fields" (default: "fields")
// - throwOnError: Throw errors instead of return (default: false)
```

#### 3. Core Operations

```typescript
// Project operations
const projects = await client.project.list()
const currentProject = await client.project.current()

// Configuration
const config = await client.config.get()
const { providers, default: defaults } = await client.config.providers()

// Path information
const pathInfo = await client.path.get()

// Available agents
const agents = await client.app.agents()
```

### Session Management

Sessions are the primary way to interact with AI agents:

```typescript
// Create a new session
const session = await client.session.create({
  body: {
    title: "My AI Session", // Note: use 'title' not 'name'
    agent: "general", // Available agents: general, plan-generator, etc.
  },
})

// Send a prompt with model specification and mixed content
await client.session.prompt({
  path: { id: session.id },
  body: {
    model: {
      providerID: "anthropic", // or "openai", "github-copilot", etc.
      modelID: "claude-3-5-sonnet-20241022",
    },
    agent: "general", // Can specify agent per prompt
    parts: [
      {
        type: "file",
        mime: "text/plain",
        url: "file:///path/to/file.ts",
      },
      {
        type: "text",
        text: "Analyze this file and suggest improvements",
      },
    ],
  },
})

// List messages in session
const messages = await client.session.messages({
  path: { id: session.id },
})

// Get session details
const sessionDetails = await client.session.get({
  path: { id: session.id },
})

// Additional session operations
await client.session.delete({ path: { id: session.id } })
await client.session.abort({ path: { id: session.id } }) // Abort running operations
await client.session.share({ path: { id: session.id } }) // Share session
await client.session.unshare({ path: { id: session.id } }) // Unshare session
```

### File Operations

```typescript
// Read file contents
const content = await client.file.read({
  query: { path: "/path/to/file.txt" },
})
// Returns: { type: "raw" | "patch", content: string }

// Get status for tracked files
const status = await client.file.status({ query: { path: "/specific/path" } })
// Returns: File[] with status information
```

### Search and Discovery

```typescript
// Search for text in files using regex patterns
const textResults = await client.find.text({
  query: {
    pattern: "function.*export", // Regex pattern
    include: "*.ts,*.js", // Optional file filter
  },
})
// Returns: Array of match objects with path, lines, line_number, absolute_offset, submatches

// Find files by name pattern
const fileResults = await client.find.files({
  query: {
    query: "*.ts", // File pattern or name
  },
})
// Returns: string[] (array of file paths)

// Find symbols in workspace
const symbols = await client.find.symbols({
  query: { query: "MyClass" },
})
// Returns: Symbol[] with symbol information
```

### TUI (Terminal UI) Control

```typescript
// Control the Terminal UI programmatically
await client.tui.appendPrompt({ body: { text: "Add this to prompt" } })
await client.tui.submitPrompt()
await client.tui.clearPrompt()
await client.tui.executeCommand({ body: { command: "/help" } })
await client.tui.showToast({ body: { message: "Task completed", variant: "success" } })

// Open UI dialogs
await client.tui.openHelp()
await client.tui.openSessions()
await client.tui.openThemes()
await client.tui.openModels()
```

### Event Streaming

```typescript
// Subscribe to real-time server-sent events
const events = await client.event.subscribe()

// Handle streaming events
for await (const event of events.stream) {
  console.log("Event:", event.type, event.properties)
}
```

### Authentication

```typescript
// Set provider credentials programmatically
await client.auth.set({
  path: { id: "anthropic" }, // or "openai", "github-copilot", etc.
  body: { type: "api", key: "your-api-key" },
})
```

### Batch Processing Example

```typescript
import { createOpencodeServer, createOpencodeClient } from "@opencode-ai/sdk"

const server = await createOpencodeServer({
  hostname: "127.0.0.1",
  port: 4096,
})
const client = createOpencodeClient({ 
  baseUrl: server.url,
  responseStyle: "data" 
})

// Process multiple files
const files = await client.find.files({ query: { query: "src/**/*.ts" } })

await Promise.all(
  files.map(async (file) => {
    const session = await client.session.create({
      body: { title: `Test generation for ${file}` }
    })

    await client.session.promise({
      path: { id: session.id },
      body: {
        model: {
          providerID: "anthropic",
          modelID: "claude-3-5-sonnet-20241022"
        },
        parts: [
          {
            type: "file",
            mime: "text/plain",
            url: `file://${file}`,
          },
          {
            type: "text",
            text: "Write comprehensive tests for this file",
          },
        ],
      },
    })
  }),
)

server.close()
```

### Real-World Integration Example

```typescript
// Example: JIRA workitem processing
import { createOpencodeServer, createOpencodeClient, type Session } from "@opencode-ai/sdk"

async function processJiraIssue(issueKey: string, issueData: any) {
  const server = await createOpencodeServer({ hostname: "127.0.0.1", port: 4096 })
  const client = createOpencodeClient({
    baseUrl: server.url,
    responseStyle: "data",
  })

  try {
    // Create session for fix plan generation
    const session = await client.session.create({
      body: {
        title: `Fix Plan for ${issueKey}`,
      },
    }) as unknown as Session

    const issuePrompt = `
    Create a fix plan using the following details:
    **Details**
    Summary: ${issueData.summary}
    Description: ${issueData.description}
    IssueType: ${issueData.issueType}
    `

    // Generate fix plan using specialized agent
    const response = await client.session.prompt({
      path: { id: session.id },
      body: {
        agent: "plan-generator",
        model: {
          providerID: "github-copilot",
          modelID: "claude-sonnet-4",
        },
        parts: [{ type: "text", text: issuePrompt }],
      },
    })

    // Retrieve generated messages
    const messages = await client.session.messages({
      path: { id: session.id },
    })

    return { session, messages: messages.data }
  } finally {
    server.close()
  }
}
```

## TypeScript Type Definitions

The SDK includes comprehensive TypeScript definitions:

```typescript
import type { 
  Session, 
  Message, 
  Part, 
  TextPart,
  FilePart,
  Agent,
  Config,
  Project,
  Symbol
} from "@opencode-ai/sdk"

// Session type
interface Session {
  id: string
  title: string
  agent?: string
  shared: boolean
  // ... other properties
}

// Message parts for rich content
interface TextPart {
  type: "text"
  text: string
}

interface FilePart {
  type: "file"
  mime: string
  url: string
}

// Agent configuration
interface Agent {
  id: string
  name: string
  description: string
  // ... other properties
}
```

All types are auto-generated from the server's OpenAPI specification and available in the [types file](https://github.com/sst/opencode/blob/dev/packages/sdk/js/src/gen/types.gen.ts).

## Common Patterns and Best Practices

### 1. Session Lifecycle Management

```typescript
import { createOpencodeClient, type Session } from "@opencode-ai/sdk"

class SessionManager {
  private client: ReturnType<typeof createOpencodeClient>

  constructor(baseUrl: string) {
    this.client = createOpencodeClient({ 
      baseUrl,
      responseStyle: "data"
    })
  }

  async createTaskSession(title: string, agent = "general"): Promise<Session> {
    return this.client.session.create({
      body: { title, agent },
    }) as unknown as Session
  }

  async sendPrompt(sessionId: string, text: string, model = {
    providerID: "anthropic",
    modelID: "claude-3-5-sonnet-20241022"
  }) {
    return this.client.session.prompt({
      path: { id: sessionId },
      body: {
        model,
        parts: [{ type: "text", text }],
      },
    })
  }

  async cleanup(sessionId: string) {
    await this.client.session.delete({
      path: { id: sessionId },
    })
  }
}
```

### 2. Multi-part Messages

Rich message composition with mixed content types:

```typescript
import type { TextPart, FilePart } from "@opencode-ai/sdk"

const parts: (TextPart | FilePart)[] = [
  { type: "text", text: "Please analyze these files:" },
  { type: "file", mime: "text/plain", url: "file:///src/main.ts" },
  { type: "file", mime: "text/plain", url: "file:///src/utils.ts" },
  { type: "text", text: "Focus on potential performance issues." },
]

await client.session.prompt({
  path: { id: sessionId },
  body: { 
    model: {
      providerID: "anthropic",
      modelID: "claude-3-5-sonnet-20241022"
    },
    parts 
  },
})
```

### 3. Event-Driven Processing

Monitor real-time events from the OpenCode server:

```typescript
async function monitorSession(sessionId: string) {
  const events = await client.event.subscribe()

  for await (const event of events.stream) {
    if (event.type === "session_message" && event.properties?.sessionId === sessionId) {
      console.log(`Session ${sessionId}: ${event.properties.content}`)
    }
  }
}

// Alternative: Process events with error handling
async function robustEventMonitoring() {
  try {
    const events = await client.event.subscribe()
    for await (const event of events.stream) {
      console.log("Event received:", event.type, event.properties)
    }
  } catch (error) {
    console.error("Event stream error:", error)
    // Implement reconnection logic
  }
}
```

### 4. Error Handling Strategies

Robust error handling with retry logic:

```typescript
import { createOpencodeClient } from "@opencode-ai/sdk"

async function robustSessionOperation(
  client: ReturnType<typeof createOpencodeClient>, 
  operation: () => Promise<any>
) {
  const maxRetries = 3
  let lastError: Error

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation()
    } catch (error) {
      lastError = error as Error
      console.warn(`Attempt ${i + 1} failed: ${lastError.message}`)
      
      if (i < maxRetries - 1) {
        const delay = 1000 * (i + 1) // Exponential backoff
        await new Promise((resolve) => setTimeout(resolve, delay))
      }
    }
  }

  throw new Error(`Operation failed after ${maxRetries} retries: ${lastError!.message}`)
}

// Usage example
async function safeSessionCreation() {
  const client = createOpencodeClient({ baseUrl: "http://localhost:4096" })
  
  return robustSessionOperation(client, async () => {
    return client.session.create({
      body: { title: "Robust Session" }
    })
  })
}
```

## API Resources Overview

### Core Resources

| Resource | Methods | Description |
|----------|---------|-------------|
| **Project** | `list()`, `current()` | Workspace and project management |
| **Session** | `create()`, `get()`, `list()`, `delete()`, `update()` | AI conversation contexts |
| **Config** | `get()`, `providers()` | Runtime configuration and provider info |
| **Path** | `get()` | Current working directory information |
| **App** | `log()`, `agents()` | Application lifecycle and available agents |

### File System Operations

| Resource | Methods | Description |
|----------|---------|-------------|
| **File** | `read()`, `status()` | File content reading and status tracking |
| **Find** | `text()`, `files()`, `symbols()` | Search operations across the workspace |

### AI Interactions

| Resource | Methods | Description |
|----------|---------|-------------|
| **Session** | `prompt()`, `command()`, `shell()` | Send AI prompts and execute commands |
| **Session** | `messages()`, `message()` | Retrieve conversation history |
| **Session** | `abort()`, `share()`, `unshare()` | Control session state and visibility |
| **Session** | `revert()`, `unrevert()` | Undo/redo conversation operations |

### UI Control

| Resource | Methods | Description |
|----------|---------|-------------|
| **TUI** | `appendPrompt()`, `submitPrompt()`, `clearPrompt()` | Control prompt input |
| **TUI** | `openHelp()`, `openSessions()`, `openModels()` | Open UI dialogs |
| **TUI** | `executeCommand()`, `showToast()` | Execute commands and show notifications |

### Event Streaming

| Resource | Methods | Description |
|----------|---------|-------------|
| **Event** | `subscribe()` | Real-time server-sent events stream |

### Authentication

| Resource | Methods | Description |
|----------|---------|-------------|
| **Auth** | `set()` | Configure provider API credentials |

## Configuration

### Environment Variables

- `OPENCODE_BASE_URL` - Server endpoint (default: "http://localhost:4096")
- `OPENCODE_CONFIG_CONTENT` - JSON config overrides for server initialization

### Server Configuration

```typescript
import { createOpencodeServer } from "@opencode-ai/sdk"

// Basic server configuration
const server = await createOpencodeServer({
  hostname: "127.0.0.1",
  port: 4096,
  timeout: 5000,
  config: {
    // Runtime configuration overrides
    model: "anthropic/claude-3-5-sonnet-20241022",
    agent: "general",
    maxTokens: 4096,
    temperature: 0.1,
  },
})
```

### Client Configuration

```typescript
import { createOpencodeClient } from "@opencode-ai/sdk"

const client = createOpencodeClient({
  baseUrl: "http://localhost:4096",
  responseStyle: "data", // "data" | "fields"
  throwOnError: false,
  parseAs: "auto", // Response parsing method
  fetch: globalThis.fetch, // Custom fetch implementation
})
```

### Model and Provider Configuration

```typescript
// Configure providers programmatically
await client.auth.set({
  path: { id: "anthropic" },
  body: { type: "api", key: process.env.ANTHROPIC_API_KEY },
})

await client.auth.set({
  path: { id: "openai" },
  body: { type: "api", key: process.env.OPENAI_API_KEY },
})

// Use different models per session
const response = await client.session.prompt({
  path: { id: sessionId },
  body: {
    model: {
      providerID: "anthropic", // "openai", "github-copilot", etc.
      modelID: "claude-3-5-sonnet-20241022",
    },
    parts: [{ type: "text", text: "Hello!" }],
  },
})
```

## Integration Examples

### CI/CD Pipeline Integration

```typescript
// GitHub Actions / CI pipeline code review
import { createOpencodeServer, createOpencodeClient, type Session } from "@opencode-ai/sdk"

async function runCodeReview(prFiles: string[]) {
  const server = await createOpencodeServer({ port: 4096 })
  const client = createOpencodeClient({ 
    baseUrl: server.url,
    responseStyle: "data"
  })

  try {
    const session = await client.session.create({
      body: {
        title: "PR Review",
        agent: "general",
      },
    }) as unknown as Session

    const parts = [
      { type: "text", text: "Review these changed files for issues:" },
      ...prFiles.map((file) => ({
        type: "file" as const,
        mime: "text/plain",
        url: `file://${file}`,
      })),
    ]

    await client.session.prompt({
      path: { id: session.id },
      body: { 
        model: {
          providerID: "anthropic",
          modelID: "claude-3-5-sonnet-20241022"
        },
        parts 
      },
    })

    const messages = await client.session.messages({
      path: { id: session.id },
    })

    return messages
  } finally {
    server.close()
  }
}
```

### Development Tool Integration

```typescript
import { createOpencodeClient, type Session } from "@opencode-ai/sdk"

class CodeAssistant {
  private client: ReturnType<typeof createOpencodeClient>
  private sessionId: string

  constructor(baseUrl: string = "http://localhost:4096") {
    this.client = createOpencodeClient({ 
      baseUrl,
      responseStyle: "data"
    })
  }

  async initialize(title: string = "Code Analysis") {
    const session = await this.client.session.create({
      body: { title, agent: "general" }
    }) as unknown as Session
    
    this.sessionId = session.id
    return session
  }

  async analyzeCodebase(pattern: string = "*.ts") {
    const files = await this.client.find.files({
      query: { query: pattern },
    })

    // Process files in batches to avoid overwhelming the model
    const batchSize = 5
    const results = []

    for (let i = 0; i < files.length; i += batchSize) {
      const batch = files.slice(i, i + batchSize)
      const result = await this.analyzeBatch(batch)
      results.push(result)
    }

    return results
  }

  private async analyzeBatch(filePaths: string[]) {
    const parts = [
      { type: "text", text: "Analyze these files for patterns, issues, and improvement opportunities:" },
      ...filePaths.map((filePath) => ({
        type: "file" as const,
        mime: "text/plain",
        url: `file://${filePath}`,
      })),
    ]

    return this.client.session.prompt({
      path: { id: this.sessionId },
      body: { 
        model: {
          providerID: "anthropic",
          modelID: "claude-3-5-sonnet-20241022"
        },
        parts 
      },
    })
  }

  async getAnalysisResults() {
    return this.client.session.messages({
      path: { id: this.sessionId },
    })
  }
}

// Usage
const assistant = new CodeAssistant()
await assistant.initialize("Codebase Analysis")
await assistant.analyzeCodebase("src/**/*.ts")
const results = await assistant.getAnalysisResults()
```

## Version Compatibility

- **Current SDK Version**: 0.14.x
- **OpenCode Server Compatibility**: Requires OpenCode server 0.14.x or compatible
- **Node.js**: Requires Node.js 18+ or Bun runtime
- **TypeScript**: Full TypeScript support with comprehensive type definitions

## Migration Notes

When upgrading from earlier versions:

- Session creation now uses `title` instead of `name` in the body
- Response style configuration has changed - use `responseStyle: "data"` for cleaner API responses
- Model specification now requires `providerID` and `modelID` structure
- Event subscription returns a stream object with additional metadata

## Resources

- **Documentation**: [https://opencode.ai/docs/sdk](https://opencode.ai/docs/sdk)
- **GitHub Repository**: [https://github.com/sst/opencode](https://github.com/sst/opencode)
- **NPM Package**: [@opencode-ai/sdk](https://www.npmjs.com/package/@opencode-ai/sdk)
- **Type Definitions**: [Generated Types](https://github.com/sst/opencode/blob/dev/packages/sdk/js/src/gen/types.gen.ts)

This guide provides LLMs with comprehensive knowledge needed to effectively utilize the OpenCode SDK for AI-powered software development tasks, including real-world integration patterns and best practices.
