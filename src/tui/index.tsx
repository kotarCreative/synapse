import * as React from "react";
import { render } from "@opentui/react";
import { RGBA } from "@opentui/core";
import { DiffViewer } from "./diff-viewer";
import { parsePatch } from "diff";

function Sidebar() {
  return (
    <box
      style={{
        width: "25%",
        height: "100%",
        paddingLeft: 1,
        paddingRight: 1,
      }}
    >
      <text>Sidebar Content</text>
    </box>
  );
}

function MainContent() {
  let parsedFiles: any[] = [];
  try {
    const result = Bun.spawnSync(["git", "diff"], {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (result.success) {
      const diffText = result.stdout.toString();
      parsedFiles = parsePatch(diffText);
    }
  } catch {
    // Not a git repo or git not available
  }

  return (
    <box
      style={{
        width: "75%",
        height: "100%",
        backgroundColor: "#1C0E1F",
      }}
    >
      {parsedFiles.length > 0 ? (
        <DiffViewer parsedFiles={parsedFiles} />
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

function Footer() {
  const currentDir = process.cwd();
  const homeDir = process.env.HOME || "";
  const displayDir = currentDir.startsWith(homeDir)
    ? currentDir.replace(homeDir, "~")
    : currentDir;

  // Get current git branch
  let gitBranch = "";
  try {
    const result = Bun.spawnSync(["git", "rev-parse", "--abbrev-ref", "HEAD"], {
      cwd: currentDir,
      stdio: ["ignore", "pipe", "ignore"],
    });
    if (result.success) {
      gitBranch = result.stdout.toString().trim();
    }
  } catch {
    // Git not available or not a git repo
    gitBranch = "git not initialized";
  }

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
      {gitBranch && (
        <box style={{ marginLeft: "auto" }}>
          <text fg={RGBA.fromInts(150, 200, 255, 255)}>{gitBranch}</text>
        </box>
      )}
    </box>
  );
}

export function TwoColumnLayout() {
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
        <Sidebar />
        <MainContent />
      </box>
      <Footer />
    </box>
  );
}

// Render the 2-column layout
await render(<TwoColumnLayout />);
