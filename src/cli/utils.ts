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
  console.log(`${colors[color]}◆${colors.reset} ${message}`);
}

export function styledSection(title: string, content: string[] = []) {
  styledLog(title);
  console.log(`${colors.primary}│${colors.reset}`);
  content.forEach((line) => {
    console.log(`${colors.primary}│${colors.reset} ${line}`);
  });
  if (content.length > 0) {
    console.log(`${colors.primary}│${colors.reset}`);
  }
}