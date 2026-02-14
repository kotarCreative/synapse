import * as React from "react";
import { useState, useEffect } from "react";
import { createRoot, useKeyboard } from "@opentui/react";
import { RGBA, type SelectOption, createCliRenderer } from "@opentui/core";
import { DiffViewer } from "./diff-viewer";
import { parsePatch } from "diff";
import { relative, join } from "node:path";
import { gitDiffBranchesTool } from "../tool/git-diff-branches";

function Sidebar({
  worktrees,
  selectedWorktree,
  setSelectedWorktree,
  currentFocus,
}: {
  worktrees: string[];
  selectedWorktree: string | null;
  setSelectedWorktree: (w: string | null) => void;
  currentFocus: "sidebar" | "main";
}) {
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
              name: worktree === "." ? "Current" : worktree,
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
  onRevertFile,
  width = "75%",
}: {
  parsedFiles: any[];
  currentFocus: "sidebar" | "main";
  onRevertFile?: (filePath: string) => void;
  width?: number | "auto" | `${number}%`;
}) {
  return (
    <box
      style={{
        width,
        height: "100%",
        backgroundColor: "#1C0E1F",
      }}
    >
      {parsedFiles.length > 0 ? (
        <DiffViewer
          focused={currentFocus === "main"}
          parsedFiles={parsedFiles}
          onRevertFile={onRevertFile}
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
      {selectedWorktree && selectedWorktree !== "." && (
        <box style={{ marginLeft: "auto" }}>
          <text fg={RGBA.fromInts(150, 200, 255, 255)}>{selectedWorktree}</text>
        </box>
      )}
    </box>
  );
}

export function TwoColumnLayout() {
  const [selectedWorktree, setSelectedWorktree] = useState<string | null>(".");
  const [parsedFiles, setParsedFiles] = useState<any[]>([]);
  const [currentFocus, setCurrentFocus] = useState<"sidebar" | "main">(
    "sidebar",
  );
  const [worktrees, setWorktrees] = useState<string[]>([]);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    try {
      const result = Bun.spawnSync(["git", "worktree", "list"], {
        cwd: process.cwd(),
        stdio: ["ignore", "pipe", "ignore"],
      });
      if (result.success) {
        const output = result.stdout.toString().trim();
        const lines = output.split("\n");
        const list = lines
          .map((line) => line.trim().split(/\s+/)[0])
          .filter(
            (path): path is string => path !== undefined && path.length > 0,
          )
          .map((w) => {
            const rel = relative(process.cwd(), w);
            return rel === "" ? "." : rel;
          })
          .filter((w) => w === "." || !w.startsWith(".."));
        setWorktrees(list);
        if (list.length === 1) {
          setCurrentFocus("main");
        }
      }
    } catch {
      // Git not available or not a git repo
    }
  }, []);

  useKeyboard((key) => {
    if (key.name === "tab") {
      setCurrentFocus((prev) => (prev === "sidebar" ? "main" : "sidebar"));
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
        const branchResult = Bun.spawnSync(["git", "branch", "--show-current"], {
          cwd: worktreePath,
          stdio: ["ignore", "pipe", "ignore"],
        });
        if (!branchResult.success) {
          throw new Error("Failed to get current branch");
        }
        const branch = branchResult.stdout.toString().trim();
        const diffResult = await gitDiffBranchesTool.run({
          branch1: "dev",
          branch2: branch,
        });
        const parsed = parsePatch(diffResult.diff);
        setParsedFiles(parsed);
      } catch (error) {
        console.error("Error fetching diff:", error);
        setParsedFiles([]);
      }
    };
    fetchDiff();
  }, [selectedWorktree, refreshToken]);

  const handleRevertFile = async (filePath: string) => {
    const worktreePath = selectedWorktree
      ? join(process.cwd(), selectedWorktree)
      : process.cwd();
    try {
      await Bun.$`git restore -- ${filePath}`.cwd(worktreePath);
      setRefreshToken((prev) => prev + 1);
    } catch (error) {
      console.error(`Failed to revert ${filePath}:`, error);
    }
  };

  const showSidebar = worktrees.length > 1;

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
        {showSidebar && (
          <Sidebar
            worktrees={worktrees}
            selectedWorktree={selectedWorktree}
            setSelectedWorktree={setSelectedWorktree}
            currentFocus={currentFocus}
          />
        )}
        <MainContent
          parsedFiles={parsedFiles}
          currentFocus={currentFocus}
          width={showSidebar ? "75%" : "100%"}
          onRevertFile={handleRevertFile}
        />
      </box>
      <Footer selectedWorktree={selectedWorktree} />
    </box>
  );
}

// Render the 2-column layout
const renderer = await createCliRenderer();
const root = createRoot(renderer);
root.render(<TwoColumnLayout />);
