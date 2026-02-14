// =============================================================================
// Progress Tracker
// =============================================================================

const spinnerFrames = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export interface ProgressItem {
  id: string;
  label: string;
  status: "pending" | "running" | "completed" | "failed";
  indent?: number;
}

export interface ProgressSection {
  title: string;
  items: ProgressItem[];
}

/**
 * Progress tracker for showing animated loading states with sections and sub-items
 */
export class ProgressTracker {
  private sections: ProgressSection[] = [];
  private currentSectionIndex = -1;
  private spinnerIndex = 0;
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private renderedLineCount = 0;

  /**
   * Start a new section with a header
   */
  startSection(title: string): void {
    // Complete any items still running in previous section
    if (this.currentSectionIndex >= 0) {
      const prevSection = this.sections[this.currentSectionIndex];
      if (prevSection) {
        for (const item of prevSection.items) {
          if (item.status === "running") {
            item.status = "completed";
          }
        }
      }
    }

    this.sections.push({ title, items: [] });
    this.currentSectionIndex = this.sections.length - 1;
    // Don't render here - wait until items are added
  }

  /**
   * Add an item to the current section (does not render)
   */
  private addItemInternal(id: string, label: string, indent = 0): void {
    if (this.currentSectionIndex < 0) {
      this.startSection("Progress");
    }
    const section = this.sections[this.currentSectionIndex];
    if (section) {
      section.items.push({ id, label, status: "pending", indent });
    }
  }

  /**
   * Add an item to the current section
   */
  addItem(id: string, label: string, indent = 0): void {
    this.addItemInternal(id, label, indent);
    this.render();
  }

  /**
   * Start an item (shows spinner)
   */
  startItem(id: string): void {
    const item = this.findItem(id);
    if (item) {
      item.status = "running";
      this.startSpinner();
      this.render();
    }
  }

  /**
   * Complete an item (shows checkmark)
   */
  completeItem(id: string): void {
    const item = this.findItem(id);
    if (item) {
      item.status = "completed";
      this.render();
      this.checkStopSpinner();
    }
  }

  /**
   * Fail an item (shows X)
   */
  failItem(id: string): void {
    const item = this.findItem(id);
    if (item) {
      item.status = "failed";
      this.render();
      this.checkStopSpinner();
    }
  }

  /**
   * Add and immediately start an item (renders only once)
   */
  runItem(id: string, label: string, indent = 0): void {
    this.addItemInternal(id, label, indent);
    const item = this.findItem(id);
    if (item) {
      item.status = "running";
      this.startSpinner();
    }
    this.render();
  }

  /**
   * Stop the progress tracker
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    // Final render to show completed state
    this.render();
  }

  private findItem(id: string): ProgressItem | undefined {
    for (const section of this.sections) {
      const item = section.items.find((i) => i.id === id);
      if (item) return item;
    }
    return undefined;
  }

  private hasRunningItems(): boolean {
    for (const section of this.sections) {
      if (section.items.some((i) => i.status === "running")) {
        return true;
      }
    }
    return false;
  }

  private startSpinner(): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => {
      this.spinnerIndex = (this.spinnerIndex + 1) % spinnerFrames.length;
      this.render();
    }, 80);
  }

  private checkStopSpinner(): void {
    if (!this.hasRunningItems() && this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  private render(): void {
    // Clear previously rendered lines by moving cursor up and clearing to end of screen
    if (this.renderedLineCount > 0) {
      // Move cursor up by the number of lines we previously rendered
      process.stdout.write(`\x1b[${this.renderedLineCount}A`);
      // Clear from cursor to end of screen
      process.stdout.write("\x1b[J");
    }

    const lines: string[] = [];
    const spinner = spinnerFrames[this.spinnerIndex];

    for (let sectionIdx = 0; sectionIdx < this.sections.length; sectionIdx++) {
      const section = this.sections[sectionIdx]!;
      
      // Add blank line between sections (not before first)
      if (sectionIdx > 0) {
        lines.push("");
      }
      
      // Section header
      lines.push(`${colors.primary}◆${colors.reset} ${section.title}`);

      // Section items
      for (const item of section.items) {
        const indentStr = "  ".repeat(1 + (item.indent || 0));
        let statusIcon: string;
        let statusColor: string;

        switch (item.status) {
          case "pending":
            statusIcon = "○";
            statusColor = colors.info;
            break;
          case "running":
            statusIcon = spinner || "⠋";
            statusColor = colors.info;
            break;
          case "completed":
            statusIcon = "✓";
            statusColor = colors.success;
            break;
          case "failed":
            statusIcon = "✗";
            statusColor = colors.error;
            break;
        }

        lines.push(`${colors.primary}│${colors.reset}${indentStr}${statusColor}${statusIcon}${colors.reset} ${item.label}`);
      }
    }

    // Add empty line at end for visual spacing
    if (lines.length > 0) {
      lines.push(`${colors.primary}│${colors.reset}`);
    }

    // Write all lines
    for (const line of lines) {
      process.stdout.write(line + "\n");
    }

    this.renderedLineCount = lines.length;
  }
}

/**
 * Create a new progress tracker instance
 */
export function createProgressTracker(): ProgressTracker {
  return new ProgressTracker();
}

// =============================================================================
// Retry Utility
// =============================================================================

export interface RetryOptions {
  /** Maximum number of retry attempts (default: 3) */
  maxAttempts?: number;
  /** Initial delay in milliseconds (default: 1000) */
  delayMs?: number;
  /** Backoff multiplier for each retry (default: 2) */
  backoffFactor?: number;
  /** Maximum delay in milliseconds (default: 30000) */
  maxDelayMs?: number;
  /** Optional function to determine if an error is retryable */
  isRetryable?: (error: unknown) => boolean;
  /** Optional callback for retry events */
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void;
}

/**
 * Execute a function with exponential backoff retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    delayMs = 1000,
    backoffFactor = 2,
    maxDelayMs = 30000,
    isRetryable = () => true,
    onRetry,
  } = options;

  let lastError: unknown;
  let currentDelay = delayMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;

      // Check if we've exhausted attempts or error is not retryable
      if (attempt === maxAttempts || !isRetryable(error)) {
        throw error;
      }

      // Notify about retry
      onRetry?.(error, attempt, currentDelay);

      // Wait before retrying
      await new Promise((resolve) => setTimeout(resolve, currentDelay));

      // Calculate next delay with exponential backoff, capped at maxDelayMs
      currentDelay = Math.min(currentDelay * backoffFactor, maxDelayMs);
    }
  }

  // This should never be reached, but TypeScript needs it
  throw lastError;
}

// =============================================================================
// Styling utilities
// =============================================================================

export const colors = {
  primary: "\x1b[35m", // Magenta
  success: "\x1b[32m", // Green
  error: "\x1b[31m", // Red
  warning: "\x1b[33m", // Yellow
  info: "\x1b[36m", // Cyan
  reset: "\x1b[0m",
};

export function styledLog(message: string, color: keyof typeof colors = "primary") {
  console.log(`${colors[color]}│${colors.reset} ${message}`)
}
export function styledTitleLog(message: string, color: keyof typeof colors = "primary") {
  console.log(`${colors[color]}◆${colors.reset} ${message}`);
}

export function styledSection(title: string, content: string[] = []) {
  styledTitleLog(title);
  console.log(`${colors.primary}│${colors.reset}`);
  content.forEach((line) => {
    console.log(`${colors.primary}│${colors.reset} ${line}`);
  });
  if (content.length > 0) {
    console.log(`${colors.primary}│${colors.reset}`);
  }
}

// Helper function for prompting user input
export async function promptInput(
  prompt: string,
  mask: boolean = false
): Promise<string> {
  // Style the prompt to match other output messages
  process.stdout.write(`${colors.primary}◆${colors.reset} ${prompt}`);

  if (mask) {
    // For masked input, we'll use a simple approach
    // In a real implementation, you might want to use a more sophisticated input library
    const input = await new Promise<string>((resolve) => {
      process.stdin.setRawMode(true);
      let input = "";

      process.stdin.on("data", (chunk) => {
        const char = chunk.toString();

        if (char === "\r" || char === "\n") {
          process.stdin.setRawMode(false);
          process.stdout.write(`${colors.primary}│${colors.reset}\n`);
          resolve(input);
          return;
        }

        if (char === "\u0003") {
          // Ctrl+C
          process.stdin.setRawMode(false);
          process.stdout.write("\n");
          process.exit(0);
        }

        if (char === "\u007f") {
          // Backspace
          if (input.length > 0) {
            input = input.slice(0, -1);
            process.stdout.write("\b \b");
          }
        } else {
          input += char;
          process.stdout.write("*");
        }
      });
    });

    return input;
  } else {
    return new Promise((resolve) => {
      process.stdin.once("data", (chunk) => {
        const input = chunk.toString().trim();
        process.stdout.write(`${colors.primary}│${colors.reset}\n`);
        resolve(input);
      });
    });
  }
}

/**
 * JIRA Utils
 */
export function formatDescription(description: any): string {
  if (!description) return "";

  // If it's already a string, return it
  if (typeof description === "string") return description;

  // If it's an object with content (Atlassian Document Format)
  if (description.content && Array.isArray(description.content)) {
    return description.content
      .map((block: any) => {
        if (block.type === "paragraph" && block.content) {
          return block.content
            .map((textBlock: any) => textBlock.text || "")
            .join("");
        }
        return "";
      })
      .filter((text: string) => text.trim())
      .join("\n");
  }

  // Fallback: try to get text property
  if (description.text) return description.text;

  // Last resort: convert to string
  return String(description);
}