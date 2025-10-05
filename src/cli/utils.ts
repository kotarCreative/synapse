// Styling utilities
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