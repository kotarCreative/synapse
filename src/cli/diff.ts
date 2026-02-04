import { cmd } from "./cmd.ts";

export const DiffCommand = cmd({
  command: "diff",
  describe: "open the diff viewer",
  async handler() {
    await import("../tui/index.tsx");
  },
});
