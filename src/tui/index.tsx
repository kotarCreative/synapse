import * as React from "react";
import { useState, useEffect } from "react";
import { render, useKeyboard } from "@opentui/react";
import { RGBA, type SelectOption } from "@opentui/core";
import { DiffViewer } from "./diff-viewer";
import { parsePatch } from "diff";
import { relative, join } from "node:path";
import { gitDiffBranchesTool } from "../tool/git-diff-branches";

function Sidebar({
  selectedWorktree,
  setSelectedWorktree,
  currentFocus,
}: {
  selectedWorktree: string | null;
  setSelectedWorktree: (w: string | null) => void;
  currentFocus: "sidebar" | "main";
}) {
  // Get all worktrees
  let worktrees: string[] = [];
  try {
    const result = Bun.spawnSync(["git", "worktree", "list"], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (result.success) {
      const output = result.stdout.toString().trim();
      const lines = output.split("\n");
      worktrees = lines
        .map((line) => line.trim().split(/\s+/)[0])
        .filter((path): path is string => path !== undefined && path.length > 0)
        .filter((w) => w !== process.cwd())
        .map((w) => relative(process.cwd(), w));
    }
  } catch {
    // Git not available or not a git repo
  }

  return (
    <box
      style={{
        width: "25%",
        height: "100%",
        flexDirection: "column",
        backgroundColor: "#1C0E1F",
      }}
    >
      <box
        style={{
          padding: 1,
          backgroundColor:
            currentFocus === "sidebar" ? "#150A18" : "transparent",
        }}
      >
        <text style={{ fg: RGBA.fromInts(150, 200, 255, 255) }}>Worktrees</text>
      </box>
      {worktrees.length > 0 ? (
        <select
          options={worktrees.map(
            (worktree): SelectOption => ({
              name: worktree,
              value: worktree,
              description: "",
            }),
          )}
          focused={currentFocus === "sidebar"}
          onChange={(_, option) => setSelectedWorktree(option?.value || null)}
          backgroundColor="transparent"
          textColor="#ffffff"
          focusedBackgroundColor="#150A18"
          focusedTextColor="#ffffff"
          selectedBackgroundColor="#312136"
          selectedTextColor="#ffffff"
          descriptionColor="#888888"
          selectedDescriptionColor="#666666"
          wrapSelection
          style={{ height: "100%" }}
        />
      ) : (
        <box
          style={{
            alignItems: "center",
            height: "100%",
            justifyContent: "center",
          }}
        >
          <text fg={RGBA.fromInts(136, 136, 136, 255)}>No worktrees found</text>
        </box>
      )}
    </box>
  );
}

function MainContent({
  parsedFiles,
  currentFocus,
}: {
  parsedFiles: any[];
  currentFocus: "sidebar" | "main";
}) {
  return (
    <box
      style={{
        width: "75%",
        height: "100%",
        backgroundColor: "#1C0E1F",
      }}
    >
      {parsedFiles.length > 0 ? (
        <DiffViewer
          focused={currentFocus === "main"}
          parsedFiles={parsedFiles}
        />
      ) : (
        <box
          style={{
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            height: "100%",
          }}
        >
          <text style={{ marginBottom: 1 }}>👻</text>
          <text fg={RGBA.fromInts(136, 136, 136, 255)}>No changes to view</text>
        </box>
      )}
    </box>
  );
}

function Footer({ selectedWorktree }: { selectedWorktree: string | null }) {
  const currentDir = process.cwd();
  const homeDir = process.env.HOME || "";
  const displayDir = currentDir.startsWith(homeDir)
    ? currentDir.replace(homeDir, "~")
    : currentDir;

  return (
    <box
      style={{
        width: "100%",
        paddingLeft: 1,
        paddingRight: 1,
        flexDirection: "row",
        backgroundColor: RGBA.fromInts(49, 33, 54, 255),
      }}
    >
      <text>synapse</text>
      <text fg={RGBA.fromInts(180, 180, 180, 255)}> {displayDir}</text>
      {selectedWorktree && (
        <box style={{ marginLeft: "auto" }}>
          <text fg={RGBA.fromInts(150, 200, 255, 255)}>{selectedWorktree}</text>
        </box>
      )}
    </box>
  );
}

export function TwoColumnLayout() {
  const [selectedWorktree, setSelectedWorktree] = useState<string | null>(null);
  const [parsedFiles, setParsedFiles] = useState<any[]>([]);
  const [currentFocus, setCurrentFocus] = useState<"sidebar" | "main">(
    "sidebar",
  );

  useKeyboard((key) => {
    if (key.name === "tab") {
      setCurrentFocus(currentFocus === "sidebar" ? "main" : "sidebar");
    }
  });

  useEffect(() => {
    const fetchDiff = async () => {
      if (!selectedWorktree) {
        setParsedFiles([]);
        return;
      }
      const worktreePath = join(process.cwd(), selectedWorktree);
      try {
        const branchResult = Bun.spawnSync(
          ["git", "branch", "--show-current"],
          {
            cwd: worktreePath,
            stdio: ["ignore", "pipe", "ignore"],
          },
        );
        if (!branchResult.success) {
          throw new Error("Failed to get current branch");
        }
        const branch = branchResult.stdout.toString().trim();
        const diffResult = await gitDiffBranchesTool.run({
          branch1: branch,
          branch2: "dev",
        });
        const parsed = parsePatch(diffResult.diff);
        setParsedFiles(parsed);
      } catch (error) {
        console.error("Error fetching diff:", error);
        setParsedFiles([]);
      }
    };
    fetchDiff();
  }, [selectedWorktree]);

  return (
    <box
      style={{
        width: "100%",
        height: "100%",
        flexDirection: "column",
      }}
    >
      <box
        style={{
          flexGrow: 1,
          flexDirection: "row",
        }}
      >
        <Sidebar
          selectedWorktree={selectedWorktree}
          setSelectedWorktree={setSelectedWorktree}
          currentFocus={currentFocus}
        />
        <MainContent parsedFiles={parsedFiles} currentFocus={currentFocus} />
      </box>
      <Footer selectedWorktree={selectedWorktree} />
    </box>
  );
}

// Render the 2-column layout
await render(<TwoColumnLayout />);
