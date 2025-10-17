import {
  addDefaultParsers,
  ASCIIFont,
  Box,
  createCliRenderer,
  getTreeSitterClient,
  Text,
  TextAttributes,
} from "@opentui/core";
import { GitDiff, ScrollBox } from "./constructs";

/**
 * Initialize the tree-sitter functionality
 */
addDefaultParsers([
  {
    filetype: "typescript",
    wasm: "https://github.com/tree-sitter/tree-sitter-typescript/releases/download/v0.23.2/tree-sitter-typescript.wasm",
    queries: {
      highlights: [
        // Base ECMAScript/JavaScript queries
        "https://raw.githubusercontent.com/nvim-treesitter/nvim-treesitter/master/queries/ecma/highlights.scm",
        // TypeScript-specific queries
        "https://raw.githubusercontent.com/nvim-treesitter/nvim-treesitter/master/queries/typescript/highlights.scm",
      ],
    },
  },
]);

const client = getTreeSitterClient();
await client.initialize();

const renderer = await createCliRenderer({ exitOnCtrlC: true });
renderer.console.show();
renderer.root.add(
  Box(
    { alignItems: "center", justifyContent: "center", flexGrow: 1 },
    Box(
      { justifyContent: "center", alignItems: "flex-end" },
      ASCIIFont({ font: "tiny", text: "OpenTUI" }),
      Text({ content: "What will you build?", attributes: TextAttributes.DIM })
    ),
    ScrollBox(
      { scrollY: true, flexShrink: 1 },
      GitDiff({
        branch1: "dev",
        treeSitterClient: client,
        filetype: "typescript",
      }),
      GitDiff({
        branch1: "dev",
        treeSitterClient: client,
        filetype: "typescript",
        showAdditions: false,
      })
    )
  )
);
