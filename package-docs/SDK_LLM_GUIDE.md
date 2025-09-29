# OpenCode SDK Guide for LLMs

This guide provides comprehensive information for Language Learning Models (LLMs) on how to effectively use the OpenCode SDK library to interact with OpenCode's AI-powered software engineering platform.

## Overview

OpenCode provides SDKs in multiple languages to programmatically interact with AI agents for software development tasks. The SDKs are generated using Stainless and provide both client and server capabilities.

**Available SDKs:**

- JavaScript/TypeScript (`@opencode-ai/sdk`)
- Go (`github.com/sst/opencode-sdk-go`)
- Python (`opencode-ai`) - _Generated but not shown in examples_

## Architecture

OpenCode follows a client-server architecture where:

- **Server**: Runs locally via `opencode serve` command or spawned programmatically
- **Client**: Connects to server to interact with AI sessions, projects, and tools
- **Sessions**: Isolated conversation contexts with AI agents
- **Tools**: Extensible capabilities (file operations, shell commands, etc.)

## JavaScript/TypeScript SDK

### Installation

```bash
npm install @opencode-ai/sdk
```

### Core Concepts

#### 1. Server Management

The SDK can spawn and manage OpenCode servers:

```typescript
import { createOpencodeServer } from "@opencode-ai/sdk/server"

// Start a server programmatically
const server = await createOpencodeServer({
  hostname: "127.0.0.1",
  port: 4096,
  timeout: 5000,
  config: {
    // Optional config overrides
  },
})

console.log(`Server running at: ${server.url}`)

// Clean up when done
server.close()
```

#### 2. TUI (Terminal UI) Integration

```typescript
import { createOpencodeTui } from "@opencode-ai/sdk/server"

const tui = createOpencodeTui({
  project: "/path/to/project",
  model: "claude-3-5-sonnet-20241022",
  session: "session-id",
  agent: "general",
})

// Cleanup
tui.close()
```

#### 3. Client Operations

```typescript
import { createOpencodeClient } from "@opencode-ai/sdk/client"

const client = createOpencodeClient({
  baseUrl: "http://localhost:4096",
})

// Core operations
const projects = await client.project.list()
const currentProject = await client.project.current()
const config = await client.config.get()
```

### Session Management

Sessions are the primary way to interact with AI agents:

```typescript
// Create a new session
const session = await client.session.create({
  body: {
    name: "My AI Session",
    agent: "general",
    model: "claude-3-5-sonnet-20241022",
  },
})

// Send a prompt with mixed content
await client.session.prompt({
  path: { id: session.data.id },
  body: {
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
  path: { id: session.data.id },
})

// Get session details
const sessionDetails = await client.session.get({
  path: { id: session.data.id },
})
```

### File Operations

```typescript
// List files in directory
const files = await client.file.list({
  query: { path: "/path/to/directory" },
})

// Read file contents
const content = await client.file.read({
  query: { path: "/path/to/file.txt" },
})

// Get file status
const status = await client.file.status()
```

### Search and Discovery

```typescript
// Search for text in files
const textResults = await client.find.text({
  query: {
    query: "function.*export",
    include: "*.ts,*.js",
  },
})

// Find files by name
const fileResults = await client.find.files({
  query: {
    query: "test",
    type: "file",
  },
})

// Find symbols in workspace
const symbols = await client.find.symbols({
  query: { query: "MyClass" },
})
```

### Event Streaming

```typescript
// Subscribe to real-time events
const events = await client.event.subscribe()

// Handle server-sent events
for await (const event of events) {
  console.log("Event:", event)
}
```

### Batch Processing Example

```typescript
import { createOpencodeServer, createOpencodeClient } from "@opencode-ai/sdk"

const server = await createOpencodeServer()
const client = createOpencodeClient({ baseUrl: server.url })

// Process multiple files
const files = await Array.fromAsync(new Bun.Glob("src/**/*.ts").scan())

await Promise.all(
  files.map(async (file) => {
    const session = await client.session.create()

    await client.session.prompt({
      path: { id: session.data.id },
      body: {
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

## Go SDK

### Installation

```go
go get github.com/sst/opencode-sdk-go
```

### Basic Usage

```go
package main

import (
    "context"
    "fmt"
    "github.com/sst/opencode-sdk-go"
)

func main() {
    client := opencode.NewClient()

    // List sessions
    sessions, err := client.Session.List(context.TODO(), opencode.SessionListParams{})
    if err != nil {
        panic(err.Error())
    }
    fmt.Printf("%+v\n", sessions)
}
```

### Field Types and Parameter Handling

Go SDK uses generic Field types to distinguish zero values from null/omitted fields:

```go
// Using helper functions for field construction
params := opencode.SessionCreateParams{
    Name: opencode.F("My Session"),
    Agent: opencode.F("general"),

    // Explicitly send null
    Description: opencode.Null[string](),

    // Complex nested objects
    Config: opencode.F(opencode.SessionConfig{
        Model: opencode.F("claude-3-5-sonnet-20241022"),
        MaxTokens: opencode.Int(4096),
    }),
}
```

### Error Handling

```go
sessions, err := client.Session.List(context.TODO(), opencode.SessionListParams{})
if err != nil {
    var apierr *opencode.Error
    if errors.As(err, &apierr) {
        fmt.Printf("Status: %d\n", apierr.StatusCode)
        fmt.Printf("Request: %s\n", apierr.DumpRequest(true))
        fmt.Printf("Response: %s\n", apierr.DumpResponse(true))
    }
    return err
}
```

### Request Options and Middleware

```go
// Client-level options
client := opencode.NewClient(
    option.WithHeader("X-Custom-Header", "value"),
    option.WithMaxRetries(3),
)

// Request-level options
sessions, err := client.Session.List(
    context.TODO(),
    opencode.SessionListParams{},
    option.WithTimeout(30*time.Second),
    option.WithHeader("X-Request-Header", "value"),
)
```

### File Uploads

```go
// File upload example
file, err := os.Open("document.pdf")
if err != nil {
    return err
}
defer file.Close()

result, err := client.Session.Prompt(context.TODO(), opencode.SessionPromptParams{
    ID: opencode.F("session-id"),
    Parts: opencode.F([]opencode.Part{
        {
            Type: opencode.F("file"),
            File: opencode.FileParam(file, "document.pdf", "application/pdf"),
        },
        {
            Type: opencode.F("text"),
            Text: opencode.F("Analyze this document"),
        },
    }),
})
```

## Common Patterns and Best Practices

### 1. Session Lifecycle Management

**JavaScript:**

```typescript
class SessionManager {
  private client: OpencodeClient

  constructor(baseUrl: string) {
    this.client = createOpencodeClient({ baseUrl })
  }

  async createTaskSession(name: string, agent = "general") {
    return this.client.session.create({
      body: { name, agent },
    })
  }

  async cleanup(sessionId: string) {
    await this.client.session.delete({
      path: { id: sessionId },
    })
  }
}
```

**Go:**

```go
type SessionManager struct {
    client *opencode.Client
}

func NewSessionManager() *SessionManager {
    return &SessionManager{
        client: opencode.NewClient(),
    }
}

func (s *SessionManager) CreateTaskSession(ctx context.Context, name, agent string) (*opencode.Session, error) {
    return s.client.Session.Create(ctx, opencode.SessionCreateParams{
        Name:  opencode.F(name),
        Agent: opencode.F(agent),
    })
}
```

### 2. Multi-part Messages

Both SDKs support rich message composition:

**JavaScript:**

```typescript
const parts = [
  { type: "text", text: "Please analyze these files:" },
  { type: "file", mime: "text/plain", url: "file:///src/main.ts" },
  { type: "file", mime: "text/plain", url: "file:///src/utils.ts" },
  { type: "text", text: "Focus on potential performance issues." },
]

await client.session.prompt({
  path: { id: sessionId },
  body: { parts },
})
```

### 3. Event-Driven Processing

**JavaScript with Streaming:**

```typescript
async function monitorSession(sessionId: string) {
  const events = await client.event.subscribe()

  for await (const event of events) {
    if (event.type === "message" && event.sessionId === sessionId) {
      console.log(`Session ${sessionId}: ${event.data}`)
    }
  }
}
```

### 4. Error Handling Strategies

**JavaScript:**

```typescript
async function robustSessionOperation(client: OpencodeClient, operation: () => Promise<any>) {
  const maxRetries = 3
  let lastError: Error

  for (let i = 0; i < maxRetries; i++) {
    try {
      return await operation()
    } catch (error) {
      lastError = error as Error
      if (i < maxRetries - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * (i + 1)))
      }
    }
  }

  throw lastError!
}
```

**Go:**

```go
func robustSessionOperation(ctx context.Context, client *opencode.Client, op func() error) error {
    maxRetries := 3

    for i := 0; i < maxRetries; i++ {
        err := op()
        if err == nil {
            return nil
        }

        var apiErr *opencode.Error
        if errors.As(err, &apiErr) && apiErr.StatusCode >= 500 {
            time.Sleep(time.Duration(i+1) * time.Second)
            continue
        }

        return err
    }

    return fmt.Errorf("operation failed after %d retries", maxRetries)
}
```

## API Resources Overview

### Core Resources

- **Project**: Workspace and project management
- **Session**: AI conversation contexts
- **Config**: Runtime configuration
- **Tool**: Available AI tools and capabilities
- **Path**: Current working directory info

### File System

- **File**: File operations (read, list, status)
- **Find**: Search operations (text, files, symbols)

### AI Interaction

- **App**: Application lifecycle and agents
- **Event**: Real-time event streaming
- **Tui**: Terminal UI integration

### Session Operations

- `create()` - Start new AI conversation
- `prompt()` - Send message to AI
- `messages()` - Retrieve conversation history
- `abort()` - Stop running operations
- `share()` / `unshare()` - Control session visibility
- `revert()` / `unrevert()` - Undo/redo operations

## Configuration

### Environment Variables

- `OPENCODE_BASE_URL` - Server endpoint (default: localhost)
- `OPENCODE_CONFIG_CONTENT` - JSON config overrides

### Common Configuration Options

```typescript
// JavaScript
const config = {
  model: "claude-3-5-sonnet-20241022",
  agent: "general",
  maxTokens: 4096,
  temperature: 0.1,
}

const server = await createOpencodeServer({ config })
```

```go
// Go
client := opencode.NewClient(
    option.WithBaseURL("http://localhost:4096"),
    option.WithMaxRetries(2),
    option.WithRequestTimeout(30 * time.Second),
)
```

## Integration Examples

### CI/CD Pipeline Integration

**JavaScript:**

```typescript
// GitHub Actions / CI pipeline
async function runCodeReview(prFiles: string[]) {
  const server = await createOpencodeServer()
  const client = createOpencodeClient({ baseUrl: server.url })

  const session = await client.session.create({
    body: {
      name: "PR Review",
      agent: "general",
    },
  })

  const parts = [
    { type: "text", text: "Review these changed files for issues:" },
    ...prFiles.map((file) => ({
      type: "file" as const,
      mime: "text/plain",
      url: `file://${file}`,
    })),
  ]

  await client.session.prompt({
    path: { id: session.data.id },
    body: { parts },
  })

  const messages = await client.session.messages({
    path: { id: session.data.id },
  })

  server.close()
  return messages.data
}
```

### Development Tool Integration

**TypeScript:**

```typescript
class CodeAssistant {
  private client: OpencodeClient
  private sessionId: string

  async analyzeCodebase(rootPath: string) {
    const files = await this.client.find.files({
      query: { query: "*.ts", type: "file" },
    })

    // Process files in batches
    const batchSize = 5
    for (let i = 0; i < files.data.length; i += batchSize) {
      const batch = files.data.slice(i, i + batchSize)
      await this.analyzeBatch(batch)
    }
  }

  private async analyzeBatch(files: any[]) {
    const parts = [
      { type: "text", text: "Analyze these files for patterns and issues:" },
      ...files.map((file) => ({
        type: "file" as const,
        mime: "text/plain",
        url: file.url,
      })),
    ]

    await this.client.session.prompt({
      path: { id: this.sessionId },
      body: { parts },
    })
  }
}
```

This guide provides LLMs with the comprehensive knowledge needed to effectively utilize OpenCode SDKs for AI-powered software development tasks across multiple programming languages.
