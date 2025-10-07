# OpenTUI Core Library - LLM Usage Guide

## Overview

OpenTUI Core is a TypeScript terminal user interface (TUI) library that provides:

- Component-based architecture with Yoga layout engine
- Native Zig rendering for high performance
- **Syntax highlighting with Tree-Sitter integration**
- **CodeRenderable for displaying highlighted source code**
- Animation system with easing functions
- 3D/WebGPU capabilities (optional)
- Event handling (mouse, keyboard, focus)
- Comprehensive text styling and formatting

## Quick Start

```typescript
import { CliRenderer, Box, Text, CodeRenderable, SyntaxStyle } from "@opentui/core"

const renderer = new CliRenderer()

const app = Box()
  .width("100%")
  .height("100%")
  .justifyContent("center")
  .alignItems("center")
  .child(Text("Hello World!").color("blue").backgroundColor("yellow"))

renderer.render(app)

// Example with syntax highlighted code
const codeTheme = new SyntaxStyle({
  keyword: { fg: "#FF7B72", bold: true },
  string: { fg: "#A5D6FF" },
  default: { fg: "#F0F6FC" }
})

const codeBlock = new CodeRenderable(renderer, {
  id: "code",
  content: 'const message = "Hello, World!";',
  filetype: "javascript",
  syntaxStyle: codeTheme
})
```

## Core Architecture

### 1. Renderable Base Class

All UI components extend `Renderable` which provides:

**Layout (Yoga-powered):**

```typescript
renderable
  .width(100) // number or "100%"
  .height(50)
  .padding(10) // all sides or {top, right, bottom, left}
  .margin(5)
  .flex(1)
  .flexDirection("row") // "row" | "column"
  .justifyContent("center") // "flex-start" | "center" | "flex-end" | "space-between" | "space-around"
  .alignItems("center") // "flex-start" | "center" | "flex-end" | "stretch"
  .position("absolute") // "relative" | "absolute" | "fixed"
  .top(10)
  .left(20) // positioning
```

**Styling:**

```typescript
renderable
  .color("red") // string or {r, g, b, a}
  .backgroundColor("blue")
  .border({ width: 1, style: "solid", color: "white" })
  .borderRadius(5)
```

**Event Handling:**

```typescript
renderable
  .onMouseDown((e) => console.log(e.button, e.x, e.y))
  .onMouseUp((e) => {
    /* ... */
  })
  .onMouseMove((e) => {
    /* ... */
  })
  .onKeyDown((e) => console.log(e.key, e.modifiers))
  .onFocus(() => {
    /* ... */
  })
  .onBlur(() => {
    /* ... */
  })
```

**Tree Management:**

```typescript
parent.child(childRenderable).children([child1, child2, child3])

// Remove children
parent.removeChild(child)
parent.removeAllChildren()
```

### 2. Core Renderables

#### CodeRenderable (Syntax Highlighted Code)

The primary component for displaying syntax-highlighted code:

```typescript
import { CodeRenderable, SyntaxStyle, parseColor } from "@opentui/core"

const codeBlock = new CodeRenderable(renderer, {
  id: "my-code",
  content: `function hello() {
    console.log("Hello World!");
  }`,
  filetype: "javascript",
  syntaxStyle: new SyntaxStyle({
    keyword: { fg: parseColor("#FF7B72"), bold: true },
    string: { fg: parseColor("#A5D6FF") },
    function: { fg: parseColor("#D2A8FF") },
    default: { fg: parseColor("#F0F6FC") }
  }),
  selectable: true,
  selectionBg: "#264F78"
})

// Dynamic updates
codeBlock.content = "const x = 42;"
codeBlock.filetype = "typescript"
```

#### Text

```typescript
Text("Hello World")
  .color("green")
  .fontSize(16)
  .fontWeight("bold") // "normal" | "bold"
  .textAlign("center") // "left" | "center" | "right"
  .textDecoration("underline") // "none" | "underline" | "strikethrough"
  .wordWrap("break-word") // "normal" | "break-all" | "break-word"
```

#### Box (Container)

```typescript
Box()
  .backgroundColor("gray")
  .padding(10)
  .children([Text("Item 1"), Text("Item 2"), Text("Item 3")])
```

#### StyledText (Rich Text)

```typescript
StyledText()
  .append("Normal text")
  .append("Bold text", { fontWeight: "bold", color: "red" })
  .append("Underlined", { textDecoration: "underline" })
```

#### TextInput

```typescript
TextInput()
  .placeholder("Enter text...")
  .onInput((value) => console.log("Input:", value))
  .onSubmit((value) => console.log("Submitted:", value))
  .password(true) // for password fields
```

#### ProgressBar

```typescript
ProgressBar()
  .value(75) // 0-100
  .max(100)
  .color("green")
  .backgroundColor("gray")
```

#### Code (Syntax Highlighted Code)

```typescript
import { CodeRenderable, SyntaxStyle } from "@opentui/core"

// Create syntax style theme
const syntaxStyle = new SyntaxStyle({
  keyword: { fg: parseColor("#FF7B72"), bold: true },
  string: { fg: parseColor("#A5D6FF") },
  comment: { fg: parseColor("#8B949E"), italic: true },
  number: { fg: parseColor("#79C0FF") },
  function: { fg: parseColor("#D2A8FF") },
  type: { fg: parseColor("#FFA657") },
  operator: { fg: parseColor("#FF7B72") },
  variable: { fg: parseColor("#FFA657") },
  property: { fg: parseColor("#79C0FF") },
  default: { fg: parseColor("#F0F6FC") }
})

// Create code display
const codeBlock = new CodeRenderable(renderer, {
  id: "code-display",
  content: `interface User {
    name: string;
    age: number;
    email?: string;
  }

  const user: User = {
    name: "Alice",
    age: 25,
    email: "alice@example.com"
  };`,
  filetype: "typescript", // or "javascript", "python", "rust", etc.
  syntaxStyle,
  backgroundColor: "#0D1117",
  selectable: true, // enable text selection
  selectionBg: "#264F78",
  selectionFg: "#FFFFFF"
})

// Update content and language dynamically
codeBlock.content = "console.log('Hello World!');"
codeBlock.filetype = "javascript"
codeBlock.syntaxStyle = newSyntaxStyle
```

### 3. CliRenderer

The main renderer manages the terminal interface:

```typescript
const renderer = new CliRenderer({
  fps: 60, // target framerate
  enableMouse: true, // mouse support
  enableKeyboard: true, // keyboard support
  width: 80, // terminal width (optional)
  height: 24, // terminal height (optional)
})

// Render UI tree
renderer.render(rootRenderable)

// Manual refresh
renderer.requestRender()

// Animation support
renderer.requestLive() // enable live updates
renderer.dropLive() // disable live updates

// Cleanup
renderer.destroy()
```

## Event System

### Mouse Events

```typescript
interface MouseEvent {
  x: number
  y: number
  button: "left" | "right" | "middle"
  modifiers: {
    shift: boolean
    ctrl: boolean
    alt: boolean
    meta: boolean
  }
}

renderable
  .onMouseDown((e: MouseEvent) => {})
  .onMouseUp((e: MouseEvent) => {})
  .onMouseMove((e: MouseEvent) => {})
```

### Keyboard Events

```typescript
interface KeyboardEvent {
  key: string // "Enter", "Escape", "ArrowUp", etc.
  char?: string // printable character
  modifiers: {
    shift: boolean
    ctrl: boolean
    alt: boolean
    meta: boolean
  }
}

renderable.onKeyDown((e: KeyboardEvent) => {}).onKeyUp((e: KeyboardEvent) => {})
```

### Focus Events

```typescript
renderable
  .focusable(true) // make focusable
  .focus() // programmatically focus
  .onFocus(() => {})
  .onBlur(() => {})
```

## Animation System

### Timeline-based Animations

```typescript
import { createTimeline, Timeline } from "@opentui/core"

// Create timeline
const timeline = createTimeline({
  duration: 2000, // 2 seconds
  loop: true, // loop animation
  autoplay: true, // start immediately
  onComplete: () => console.log("Animation done"),
})

// Animate properties
const box = Box().width(10).height(5)

timeline.add(box, {
  width: 50, // animate to width: 50
  height: 20, // animate to height: 20
  duration: 1000, // 1 second
  ease: "outBounce", // easing function
  onUpdate: (animation) => {
    console.log("Progress:", animation.progress)
  },
})

// Control timeline
timeline.play()
timeline.pause()
timeline.restart()
```

### Available Easing Functions

- `linear` - constant speed
- `inQuad`, `outQuad`, `inOutQuad` - quadratic
- `inExpo`, `outExpo` - exponential
- `inOutSine` - sine wave
- `outBounce`, `inBounce` - bouncing
- `outElastic` - elastic/spring
- `inCirc`, `outCirc`, `inOutCirc` - circular
- `inBack`, `outBack`, `inOutBack` - overshoot

### Complex Timeline Operations

```typescript
timeline
  .add(target1, { x: 100, duration: 1000 }, 0) // start at 0ms
  .add(target2, { y: 50, duration: 500 }, 500) // start at 500ms
  .call(() => console.log("Halfway!"), 1000) // callback at 1000ms
  .add(target3, { opacity: 0, duration: 750 }, 1250) // start at 1250ms

// Loop animations
timeline.add(box, {
  x: 100,
  duration: 1000,
  loop: 3, // loop 3 times
  alternate: true, // reverse on alternate loops
  loopDelay: 200, // 200ms delay between loops
})

// One-time animations
timeline.once(element, { scale: 1.2, duration: 300 })
```

## Code Rendering & Syntax Highlighting

### Tree-Sitter Integration

OpenTUI Core includes powerful syntax highlighting powered by Tree-Sitter parsers:

```typescript
import { CodeRenderable, SyntaxStyle, parseColor } from "@opentui/core"

// GitHub Dark theme example
const githubDarkTheme = new SyntaxStyle({
  keyword: { fg: parseColor("#FF7B72"), bold: true },
  string: { fg: parseColor("#A5D6FF") },
  comment: { fg: parseColor("#8B949E"), italic: true },
  number: { fg: parseColor("#79C0FF") },
  function: { fg: parseColor("#D2A8FF") },
  type: { fg: parseColor("#FFA657") },
  operator: { fg: parseColor("#FF7B72") },
  variable: { fg: parseColor("#FFA657") },
  property: { fg: parseColor("#79C0FF") },
  bracket: { fg: parseColor("#F0F6FC") },
  punctuation: { fg: parseColor("#F0F6FC") },
  default: { fg: parseColor("#F0F6FC") }
})
```

### Supported Languages

The CodeRenderable supports syntax highlighting for:
- **TypeScript** (`"typescript"`)
- **JavaScript** (`"javascript"`)
- **Python** (`"python"`)
- **Rust** (`"rust"`)
- **Go** (`"go"`)
- **C/C++** (`"c"`, `"cpp"`)
- **JSON** (`"json"`)
- **HTML** (`"html"`)
- **CSS** (`"css"`)
- **Bash** (`"bash"`)
- And many more...

### Creating Custom Themes

```typescript
// From theme tokens (VS Code compatible)
import { SyntaxStyle, type ThemeTokenStyle } from "@opentui/core"

const themeTokens: ThemeTokenStyle[] = [
  {
    scope: ["keyword", "storage"],
    style: {
      foreground: "#FF7B72",
      bold: true
    }
  },
  {
    scope: ["string"],
    style: {
      foreground: "#A5D6FF"
    }
  },
  {
    scope: ["comment"],
    style: {
      foreground: "#8B949E",
      italic: true
    }
  }
]

const customTheme = SyntaxStyle.fromTheme(themeTokens)

// Or create directly
const directTheme = new SyntaxStyle({
  keyword: { fg: parseColor("#FF7B72"), bold: true },
  string: { fg: parseColor("#A5D6FF") },
  comment: { fg: parseColor("#8B949E"), italic: true, dim: true },
  number: { fg: parseColor("#79C0FF") },
  function: { fg: parseColor("#D2A8FF"), italic: true },
  type: { fg: parseColor("#FFA657"), bold: true },
  default: { fg: parseColor("#F0F6FC") }
})
```

### Async Highlighting

CodeRenderable performs syntax highlighting asynchronously to maintain UI responsiveness:

```typescript
const codeBlock = new CodeRenderable(renderer, {
  id: "async-code",
  content: largeCodeFile, // Large file won't block UI
  filetype: "typescript",
  syntaxStyle: theme
})

// Text appears immediately as fallback
// Highlighting applies when Tree-Sitter parsing completes
// Multiple content changes are batched efficiently
```

### Code Selection & Interaction

```typescript
const interactiveCode = new CodeRenderable(renderer, {
  id: "interactive-code",
  content: sourceCode,
  filetype: "javascript",
  syntaxStyle: theme,
  selectable: true, // Enable text selection
  selectionBg: "#264F78", // Selection background
  selectionFg: "#FFFFFF", // Selection text color
  focusable: true // Allow keyboard focus
})

// Handle selection events
interactiveCode.onSelectionChange((start, end, selectedText) => {
  console.log(`Selected: ${selectedText}`)
})
```

### Performance Features

- **Lazy highlighting**: Syntax highlighting runs asynchronously
- **Fallback rendering**: Plain text displays immediately while highlighting loads
- **Batched updates**: Multiple rapid content changes are efficiently batched
- **Memory efficient**: Tree-Sitter parsers are reused across components
- **Caching**: Parsed syntax trees are cached for repeated content

## Advanced Features

### 3D/WebGPU (Optional)

```typescript
import { WGPURenderer, Canvas } from "@opentui/core/3d"

// Requires WebGPU support
const canvas = Canvas().width(400).height(300)

const wgpuRenderer = new WGPURenderer(canvas)
// 3D rendering capabilities...
```

### Buffer Management

```typescript
import { TextBuffer } from "@opentui/core"

const buffer = new TextBuffer(80, 24) // width x height
buffer.write(10, 5, "Hello", { color: "red" })
buffer.clear()
buffer.getLine(0) // get specific line
```

### Testing Utilities

```typescript
import { createTestRenderer } from "@opentui/core/testing"

const renderer = createTestRenderer()
renderer.render(component)
const output = renderer.getOutput() // for testing
```

## Color System

Colors can be specified as:

- **Named colors**: `"red"`, `"blue"`, `"green"`, `"yellow"`, `"cyan"`, `"magenta"`, `"white"`, `"black"`, `"gray"`
- **Hex codes**: `"#ff0000"`, `"#00ff00"`, `"#FF7B72"`
- **RGB objects**: `{r: 255, g: 0, b: 0, a?: 1}`
- **HSL**: `"hsl(0, 100%, 50%)"`

### parseColor Utility

For syntax highlighting and advanced color usage, use the `parseColor` helper:

```typescript
import { parseColor } from "@opentui/core"

// Convert color strings to RGBA objects
const redColor = parseColor("#FF7B72")     // Hex
const blueColor = parseColor("blue")       // Named color
const rgbColor = parseColor("rgb(255, 0, 0)") // RGB string

// Use in syntax styles
const syntaxStyle = new SyntaxStyle({
  keyword: { fg: parseColor("#FF7B72"), bold: true },
  string: { fg: parseColor("#A5D6FF") },
  comment: { fg: parseColor("#8B949E"), italic: true }
})
```

## Layout System (Yoga)

OpenTUI uses Facebook's Yoga layout engine for flexible layouts:

```typescript
// Flexbox container
const container = Box()
  .flexDirection("row") // or "column"
  .justifyContent("space-between")
  .alignItems("center")
  .flexWrap("wrap") // or "nowrap"

// Flex items
const item = Box()
  .flex(1) // grow factor
  .flexShrink(0) // shrink factor
  .flexBasis(100) // base size
  .alignSelf("stretch") // override container alignItems
```

## Common Patterns

### Input Forms

```typescript
const form = Box()
  .flexDirection("column")
  .padding(2)
  .children([
    Text("Enter your name:").marginBottom(1),
    TextInput()
      .placeholder("Name...")
      .onSubmit((value) => {
        console.log("Name:", value)
      })
      .marginBottom(2),

    Text("Enter password:").marginBottom(1),
    TextInput()
      .placeholder("Password...")
      .password(true)
      .onSubmit((value) => {
        console.log("Password entered")
      }),
  ])
```

### Progress Indicators

```typescript
let progress = 0

const progressBar = ProgressBar().value(progress).width("100%").height(3)

const timeline = createTimeline()
timeline.add(progressBar, {
  value: 100,
  duration: 5000,
  ease: "linear",
  onUpdate: (animation) => {
    // Progress updates automatically
  },
})
```

### Modal Dialogs

```typescript
const modal = Box()
  .position("absolute")
  .top("50%")
  .left("50%")
  .transform("translate(-50%, -50%)")
  .width(60)
  .height(20)
  .backgroundColor("white")
  .border({ width: 1, style: "solid", color: "black" })
  .padding(2)
  .child(Text("This is a modal dialog").textAlign("center"))
```

## Performance Tips

1. **Minimize re-renders**: Only call `renderer.requestRender()` when UI changes
2. **Use object pooling**: Reuse renderable instances when possible
3. **Batch updates**: Make multiple changes before rendering
4. **Optimize animations**: Use `requestLive()` only during active animations
5. **Text caching**: StyledText automatically caches formatted output

## Error Handling

```typescript
try {
  renderer.render(app)
} catch (error) {
  console.error("Render error:", error)
}

// Handle renderer lifecycle
renderer.onError((error) => {
  console.error("Renderer error:", error)
})
```

## Integration Examples

### CLI Application

```typescript
#!/usr/bin/env bun

import { CliRenderer, Box, Text, TextInput } from "@opentui/core"

const renderer = new CliRenderer()
let inputValue = ""

const app = Box()
  .width("100%")
  .height("100%")
  .flexDirection("column")
  .children([
    Text(`Input: ${inputValue}`).marginBottom(1),
    TextInput()
      .placeholder("Type something...")
      .onInput((value) => {
        inputValue = value
        renderer.requestRender()
      }),
  ])

renderer.render(app)
```

### Interactive Dashboard

```typescript
const dashboard = Box()
  .flexDirection("row")
  .width("100%")
  .height("100%")
  .children([
    // Sidebar
    Box().width(20).backgroundColor("gray").padding(1).child(Text("Menu")),

    // Main content
    Box()
      .flex(1)
      .padding(2)
      .children([
        Text("Dashboard").fontSize(18).marginBottom(2),
        ProgressBar().value(75).marginBottom(1),
        Text("Status: Running").color("green"),
      ]),
  ])
```

### Code Editor with Syntax Highlighting

```typescript
import { CodeRenderable, SyntaxStyle, parseColor } from "@opentui/core"

// Create GitHub-like dark theme
const codeTheme = new SyntaxStyle({
  keyword: { fg: parseColor("#FF7B72"), bold: true },
  string: { fg: parseColor("#A5D6FF") },
  comment: { fg: parseColor("#8B949E"), italic: true },
  function: { fg: parseColor("#D2A8FF") },
  type: { fg: parseColor("#FFA657") },
  default: { fg: parseColor("#F0F6FC") }
})

const codeEditor = Box()
  .flexDirection("column")
  .width("100%")
  .height("100%")
  .children([
    // Header with file info
    Box()
      .backgroundColor("#21262D")
      .border({ width: 1, style: "solid", color: "#30363D" })
      .padding(1)
      .child(Text("main.ts").color("#F0F6FC").fontWeight("bold")),
    
    // Code content with syntax highlighting
    Box()
      .flex(1)
      .backgroundColor("#0D1117")
      .child(
        new CodeRenderable(renderer, {
          id: "editor-code",
          content: `interface User {
  name: string;
  age: number;
  email?: string;
}

function createUser(name: string, age: number): User {
  return { name, age };
}

const users: User[] = [
  createUser("Alice", 25),
  createUser("Bob", 30)
];

console.log(\`Total users: \${users.length}\`);`,
          filetype: "typescript",
          syntaxStyle: codeTheme,
          selectable: true,
          selectionBg: "#264F78",
          selectionFg: "#FFFFFF"
        })
      ),
  ])
```

This guide covers the essential APIs and patterns for building terminal UIs with OpenTUI Core. The library emphasizes performance, flexibility, and developer experience through its TypeScript-first approach and comprehensive feature set.
