import {
  useKeyboard,
  useOnResize,
  useRenderer,
  useTerminalDimensions,
} from "@opentui/react";
import { RGBA, ScrollBoxRenderable } from "@opentui/core";
import * as React from "react";
import { FileEditPreview } from "./diff";
import { MacOSScrollAccel } from "@opentui/core";

interface AppProps {
  parsedFiles: Array<{
    oldFileName?: string;
    newFileName?: string;
    hunks: any[];
  }>;
  focused?: boolean;
}

export function DiffViewer({ parsedFiles, focused = false }: AppProps) {
  const { width: initialWidth } = useTerminalDimensions();
  const [width, setWidth] = React.useState(initialWidth);
  const [selectedIndex, setSelectedIndex] = React.useState(0);

  useOnResize(
    React.useCallback((newWidth: number) => {
      setWidth(newWidth);
    }, []),
  );
  const useSplitView = width >= 100;

  const renderer = useRenderer();

  useKeyboard((key) => {
    if (key.name === "z" && key.ctrl) {
      renderer.console.toggle();
    }
    if (focused) {
      if (key.name === "up") {
        setSelectedIndex((prev) =>
          prev > 0 ? prev - 1 : parsedFiles.length - 1,
        );
      } else if (key.name === "down") {
        setSelectedIndex((prev) =>
          prev < parsedFiles.length - 1 ? prev + 1 : 0,
        );
      }
    }
  });

  const selectedFile = parsedFiles[selectedIndex];
  const selectedCounts = React.useMemo(() => {
    if (!selectedFile) return { additions: 0, removals: 0 };
    const additions = selectedFile.hunks.reduce(
      (count, hunk) =>
        count + hunk.lines.filter((_) => _.startsWith("+")).length,
      0,
    );
    const removals = selectedFile.hunks.reduce(
      (count, hunk) =>
        count + hunk.lines.filter((_) => _.startsWith("-")).length,
      0,
    );
    return { additions, removals };
  }, [selectedFile]);

  const selectedTitle = React.useMemo(() => {
    if (!selectedFile) return "";
    const isNewFile =
      selectedCounts.additions > 0 && selectedCounts.removals === 0;
    const isDeleted =
      selectedCounts.removals > 0 && selectedCounts.additions === 0;
    const titleText = `${isNewFile ? "Created" : isDeleted ? "Deleted" : "Updated"} ${(selectedFile.newFileName || selectedFile.oldFileName || "").replace(/^[ab]\//, "")}`;
    return titleText.trim();
  }, [selectedFile, selectedCounts]);

  const formatSidebarTitle = (file: AppProps["parsedFiles"][number]) => {
    const primaryPath = file.newFileName || file.oldFileName || "";
    const rawPath =
      primaryPath === "dev/null"
        ? file.oldFileName || ""
        : primaryPath;
    const cleanedPath = rawPath.replace(/^[ab]\//, "");
    if (!cleanedPath) return "";
    const parts = cleanedPath.split("/");
    return parts[parts.length - 1] || "";
  };

  return (
    <box
      key={String(useSplitView)}
      style={{
        flexDirection: "row",
        height: "100%",
        backgroundColor: focused ? "#150A18" : "transparent",
      }}
    >
      <box
        style={{
          width: 36,
          backgroundColor: RGBA.fromInts(18, 18, 22, 255),
        }}
      >
        <box
          style={{
            paddingLeft: 1,
            paddingRight: 1,
            paddingTop: 1,
            paddingBottom: 1,
            backgroundColor: RGBA.fromInts(24, 24, 30, 255),
          }}
        >
          <text fg={RGBA.fromInts(170, 170, 180, 255)}>
            Changed Files
          </text>
        </box>
        <scrollbox
          scrollAcceleration={new MacOSScrollAccel()}
          style={{
            flexGrow: 1,
            paddingLeft: 1,
            paddingRight: 1,
            paddingTop: 1,
            paddingBottom: 1,
            rootOptions: {
              backgroundColor: "transparent",
              border: false,
            },
            scrollbarOptions: {
              showArrows: false,
              trackOptions: {
                foregroundColor: "#4a4a4a",
                backgroundColor: "transparent",
              },
            },
          }}
          focused={false}
        >
          <box style={{ flexDirection: "column" }}>
          {parsedFiles.map((file, idx) => {
            const numAdditions = file.hunks.reduce(
              (count, hunk) =>
                count + hunk.lines.filter((_) => _.startsWith("+")).length,
              0,
            );
            const numRemovals = file.hunks.reduce(
              (count, hunk) =>
                count + hunk.lines.filter((_) => _.startsWith("-")).length,
              0,
            );
            const titleText = formatSidebarTitle(file);

            return (
              <box
                key={idx}
                style={{
                  flexDirection: "column",
                  marginBottom: idx < parsedFiles.length - 1 ? 0 : 0,
                }}
              >
                <box
                  style={{
                    backgroundColor:
                      idx === selectedIndex
                        ? RGBA.fromInts(62, 62, 80, 255)
                        : RGBA.fromInts(30, 30, 36, 255),
                    paddingLeft: 1,
                    paddingRight: 1,
                    paddingTop: 1,
                    paddingBottom: 1,
                  }}
                  onMouse={(event) => {
                    if (event.type === "down") {
                      setSelectedIndex(idx);
                    }
                  }}
                >
                  <box style={{ flexDirection: "row" }}>
                    <box
                      style={{
                        width: 1,
                        backgroundColor:
                          idx === selectedIndex
                            ? RGBA.fromInts(150, 150, 180, 255)
                            : RGBA.fromInts(45, 45, 55, 255),
                      }}
                    />
                    <box style={{ flexDirection: "row", paddingLeft: 1 }}>
                      <text fg={RGBA.fromInts(210, 210, 220, 255)}>
                        {titleText}
                      </text>
                      {numAdditions > 0 && (
                        <text fg={RGBA.fromInts(0, 200, 0, 255)}>
                          {" "}
                          +{numAdditions}
                        </text>
                      )}
                      {numRemovals > 0 && (
                        <text fg={RGBA.fromInts(200, 0, 0, 255)}>
                          {" "}
                          -{numRemovals}
                        </text>
                      )}
                    </box>
                  </box>
                </box>
              </box>
            );
          })}
          </box>
        </scrollbox>
      </box>
      <box
        style={{
          width: 1,
          backgroundColor: RGBA.fromInts(70, 70, 80, 255),
        }}
      />
      <box
        style={{
          flexGrow: 1,
          flexDirection: "column",
          padding: 1,
        }}
      >
        <box
          style={{
            backgroundColor: RGBA.fromInts(30, 30, 30, 255),
            padding: 1,
            marginBottom: 1,
          }}
        >
          <box style={{ flexDirection: "row" }}>
            <text>{selectedTitle}</text>
            {selectedCounts.additions > 0 && (
              <text fg={RGBA.fromInts(0, 200, 0, 255)}>
                {" "}
                +{selectedCounts.additions}
              </text>
            )}
            {selectedCounts.removals > 0 && (
              <text fg={RGBA.fromInts(200, 0, 0, 255)}>
                {" "}
                -{selectedCounts.removals}
              </text>
            )}
          </box>
        </box>
        <scrollbox
          scrollAcceleration={new MacOSScrollAccel()}
          style={{
            flexGrow: 1,
            rootOptions: {
              backgroundColor: "transparent",
              border: false,
            },
            scrollbarOptions: {
              showArrows: false,
              trackOptions: {
                foregroundColor: "#4a4a4a",
                backgroundColor: "transparent",
              },
            },
          }}
          focused={false}
        >
          {selectedFile ? (
            <FileEditPreview
              hunks={selectedFile.hunks}
              paddingLeft={0}
              splitView={useSplitView}
              filePath={(
                selectedFile.newFileName ||
                selectedFile.oldFileName ||
                ""
              ).replace(/^[ab]\//, "")}
            />
          ) : null}
        </scrollbox>
      </box>
    </box>
  );
}
