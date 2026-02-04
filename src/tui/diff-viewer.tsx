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
  const [collapsed, setCollapsed] = React.useState<boolean[]>(
    parsedFiles.map(() => true),
  );
  const [selectedIndex, setSelectedIndex] = React.useState(0);
  const [prevIndex, setPrevIndex] = React.useState(0);
  const scrollboxRef = React.useRef<ScrollBoxRenderable>(null);

  const toggleCollapse = (index: number) => {
    setCollapsed((prev) => prev.map((c, i) => (i === index ? !c : c)));
  };

  const heights = React.useMemo(() => {
    return parsedFiles.map((file, idx) => {
      let h = 2; // title height
      if (!collapsed[idx]) {
        h += file.hunks.reduce((sum, hunk) => sum + hunk.lines.length, 0);
      }
      return h;
    });
  }, [parsedFiles, collapsed]);

  React.useEffect(() => {
    if (
      !scrollboxRef.current ||
      selectedIndex < 0 ||
      selectedIndex >= heights.length
    )
      return;

    if (selectedIndex == 0) {
      scrollboxRef.current.scrollTo(0);
      return;
    }
    const y = heights
      .slice(0, selectedIndex)
      .reduce((sum, h) => sum + h + 1, 0);
    let itemHeight = heights[selectedIndex]!;
    if (selectedIndex < prevIndex) {
      itemHeight = -itemHeight;
    }
    scrollboxRef.current.scrollBy(itemHeight);
  }, [selectedIndex, heights]);

  React.useEffect(() => {
    setPrevIndex(selectedIndex);
  }, [selectedIndex]);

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
      } else if (key.name === "return") {
        toggleCollapse(selectedIndex);
      }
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
        ref={scrollboxRef}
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
            const isNewFile = numAdditions > 0 && numRemovals === 0;
            const isDeleted = numRemovals > 0 && numAdditions === 0;
            const titleText = `${isNewFile ? "Created" : isDeleted ? "Deleted" : "Updated"} ${(file.newFileName || file.oldFileName || "").replace(/^[ab]\//, "")}`;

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
                    backgroundColor:
                      idx === selectedIndex
                        ? RGBA.fromInts(100, 100, 100, 255)
                        : RGBA.fromInts(50, 50, 50, 255),
                    padding: 1,
                  }}
                  onMouse={(event) => {
                    if (event.type === "down") {
                      if (selectedIndex === idx) {
                        toggleCollapse(idx);
                      } else {
                        setSelectedIndex(idx);
                      }
                    }
                  }}
                >
                  <box style={{ flexDirection: "row" }}>
                    <text>
                      {collapsed[idx] ? "▶ " : "▼ "}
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
