import {
  useKeyboard,
  useOnResize,
  useRenderer,
  useTerminalDimensions,
} from "@opentui/react";
import { RGBA } from "@opentui/core";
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
  const [collapsed, setCollapsed] = React.useState<boolean[]>(
    parsedFiles.map(() => true),
  );

  const toggleCollapse = (index: number) => {
    setCollapsed((prev) => prev.map((c, i) => (i === index ? !c : c)));
  };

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
  });

  return (
    <box
      key={String(useSplitView)}
      style={{
        flexDirection: "column",
        height: "100%",
        backgroundColor: focused ? "#150A18" : "transparent",
      }}
    >
      <scrollbox
        scrollAcceleration={new MacOSScrollAccel()}
        style={{
          flexGrow: 1,
          padding: 1,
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
        focused={focused}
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
            const isNewFile = numAdditions > 0 && numRemovals === 0;
            const isDeleted = numRemovals > 0 && numAdditions === 0;
            const titleText = `${isNewFile ? "Created" : isDeleted ? "Deleted" : "Updated"} ${(file.newFileName || file.oldFileName || "").replace(/^[ab]\//, "")}${numAdditions > 0 || numRemovals > 0 ? " with " : ""}${numAdditions > 0 ? `${numAdditions} ${numAdditions > 1 ? "additions" : "addition"}` : ""}${numAdditions > 0 && numRemovals > 0 ? " and " : ""}${numRemovals > 0 ? `${numRemovals} ${numRemovals > 1 ? "removals" : "removal"}` : ""}`;

            return (
              <box
                key={idx}
                style={{
                  flexDirection: "column",
                  marginBottom: idx < parsedFiles.length - 1 ? 1 : 0,
                }}
              >
                <box
                  style={{
                    backgroundColor: RGBA.fromInts(50, 50, 50, 255),
                    padding: 1,
                  }}
                  onMouse={(event) => {
                    if (event.type === "down") toggleCollapse(idx);
                  }}
                >
                  <text>
                    {collapsed[idx] ? "▶ " : "▼ "}
                    {titleText}
                  </text>
                </box>
                {!collapsed[idx] && (
                  <>
                    <FileEditPreview
                      hunks={file.hunks}
                      paddingLeft={0}
                      splitView={useSplitView}
                      filePath={(
                        file.newFileName ||
                        file.oldFileName ||
                        ""
                      ).replace(/^[ab]\//, "")}
                    />
                  </>
                )}
              </box>
            );
          })}
        </box>
      </scrollbox>
    </box>
  );
}
