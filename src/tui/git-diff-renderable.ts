import {
  Renderable,
  getTreeSitterClient,
  type RenderContext,
  SyntaxStyle,
  TreeSitterClient,
  type TextBufferOptions,
  TextBufferRenderable,
  treeSitterToStyledText,
  StyledText,
  RGBA,
} from "@opentui/core";
import { parsePatch, type StructuredPatch } from "diff";
import { gitDiffBranchesTool } from "../tool";

export interface GitDiffOptions extends TextBufferOptions {
  branch1?: string;
  branch2?: string;
  path?: string;
  filetype?: string;
  syntaxStyle?: SyntaxStyle;
  showAdditions?: boolean;
  treeSitterClient?: TreeSitterClient;
}

export class GitDiffRenderable extends TextBufferRenderable {
  private _branch1: string;
  private _branch2: string;
  private _path?: string;
  private _baseDiff: string = "";
  private _fileDiffs: StructuredPatch[] = [];
  private _filetype?: string;
  private _syntaxStyle: SyntaxStyle;
  private _showAdditions: boolean;
  private _isHighlighting: boolean = false;
  private _treeSitterClient: TreeSitterClient;
  private _pendingRehighlight: boolean = false;

  protected _defaultGitOptions = {
    branch1: "main",
    branch2: "",
    syntaxStyle: new SyntaxStyle({
      default: { fg: RGBA.fromInts(255, 255, 255, 255) }, // white
      keyword: { fg: RGBA.fromInts(255, 100, 100, 255), bold: true }, // red bold
      string: { fg: RGBA.fromInts(100, 255, 100, 255) }, // green
      number: { fg: RGBA.fromInts(100, 100, 255, 255) }, // blue
      function: { fg: RGBA.fromInts(255, 255, 100, 255), italic: true }, // yellow italic
      comment: { fg: RGBA.fromInts(128, 128, 128, 255), italic: true }, // gray italic
      variable: { fg: RGBA.fromInts(200, 200, 255, 255) }, // light blue
      type: { fg: RGBA.fromInts(255, 200, 100, 255) }, // orange
    }),
    showAdditions: true,
  } satisfies Partial<GitDiffOptions>;

  constructor(ctx: RenderContext, options: GitDiffOptions) {
    super(ctx, options);
    this._branch1 = options.branch1 ?? this._defaultGitOptions.branch1;
    this._branch2 = options.branch2 ?? this._defaultGitOptions.branch2;
    this._path = options.path;
    this._filetype = options.filetype;
    this._syntaxStyle =
      options.syntaxStyle ?? this._defaultGitOptions.syntaxStyle;
    this._showAdditions =
      options.showAdditions ?? this._defaultGitOptions.showAdditions;
    this._treeSitterClient = options.treeSitterClient ?? getTreeSitterClient();

    // Get the diff of the 2 branches
    this._getDiff();
  }

  private async updateContent(structuredPatch: StructuredPatch): Promise<void> {
    const content = this.extractContentFromPatch(structuredPatch);

    if (content.length === 0) return;
    if (this._isHighlighting) {
      this._pendingRehighlight = true;
      return;
    }

    if (!this._filetype) {
      this.fallback(content);
      return;
    }

    this.fallback(content);

    this._isHighlighting = true;

    try {
      const styledText = await treeSitterToStyledText(
        content,
        this._filetype,
        this._syntaxStyle,
        this._treeSitterClient
      );
      if (this.isDestroyed) return;
      this.textBuffer.setStyledText(styledText);
      this.updateTextInfo();
    } catch (error) {
      console.warn(
        "Code highlighting failed, falling back to plain text:",
        error
      );
      this.fallback(content);
    } finally {
      this._isHighlighting = false;

      // if (this._pendingRehighlight) {
      //   this._pendingRehighlight = false;
      //   process.nextTick(() => this.updateContent(this._content));
      // }
    }
  }

  private async updateContentForAllFiles(): Promise<void> {
    const content = this.extractContentFromAllPatches();

    if (content.length === 0) return;
    if (this._isHighlighting) {
      this._pendingRehighlight = true;
      return;
    }

    if (!this._filetype) {
      this.fallback(content);
      return;
    }

    this.fallback(content);

    this._isHighlighting = true;

    try {
      const styledText = await treeSitterToStyledText(
        content,
        this._filetype,
        this._syntaxStyle,
        this._treeSitterClient
      );
      if (this.isDestroyed) return;
      this.textBuffer.setStyledText(styledText);
      this.updateTextInfo();
    } catch (error) {
      console.error(
        "Code highlighting failed, falling back to plain text:",
        error
      );
      this.fallback(content);
    } finally {
      this._isHighlighting = false;

      // if (this._pendingRehighlight) {
      //   this._pendingRehighlight = false;
      //   process.nextTick(() => this.updateContentForAllFiles(showAdditions));
      // }
    }
  }

  private extractContentFromPatch(structuredPatch: StructuredPatch): string {
    const showAdditions = this._showAdditions;
    const lines: string[] = [];

    // Add file header
    const filePath = showAdditions
      ? structuredPatch.newFileName
      : structuredPatch.oldFileName;
    const fileName = filePath?.split("/").pop() || filePath || "unknown";
    const changeType = showAdditions ? "additions" : "subtractions";
    lines.push(`${fileName}`);
    lines.push("");

    structuredPatch.hunks.forEach((hunk) => {
      let currentLineNumber = showAdditions ? hunk.newStart : hunk.oldStart;

      hunk.lines.forEach((line) => {
        if (showAdditions && line.startsWith("+")) {
          lines.push(
            `${currentLineNumber.toString().padStart(4, " ")}: ${line.slice(1)}`
          );
          currentLineNumber++;
        } else if (!showAdditions && line.startsWith("-")) {
          lines.push(
            `${currentLineNumber.toString().padStart(4, " ")}: ${line.slice(1)}`
          );
          currentLineNumber++;
        } else if (line.startsWith(" ")) {
          // Context line - increment counter but don't include in output
          currentLineNumber++;
        }
      });
    });

    return lines.join("\n");
  }

  private extractContentFromAllPatches(): string {
    const allLines: string[] = [];

    this._fileDiffs.forEach((patch, index) => {
      if (index > 0) {
        allLines.push(""); // Add blank line between files
      }

      const patchContent = this.extractContentFromPatch(patch);
      allLines.push(patchContent);
    });

    return allLines.join("\n");
  }

  private fallback(content: string): void {
    const fallbackStyledText = this.createFallbackStyledText(content);
    if (this.isDestroyed) return;
    this.textBuffer.setStyledText(fallbackStyledText);
    this.updateTextInfo();
  }

  private createFallbackStyledText(content: string): StyledText {
    const chunks = [
      {
        __isChunk: true as const,
        text: content,
        fg: this._defaultFg,
        bg: this._defaultBg,
        attributes: this._defaultAttributes,
      },
    ];
    return new StyledText(chunks);
  }

  private async _getDiff() {
    const results = await gitDiffBranchesTool.run({
      branch1: this._branch1,
      branch2: this._branch2,
      path: this._path,
    });

    if (results.hasChanges) {
      this._baseDiff = results.diff;
      this._parseDiff();
    } else {
      this._baseDiff;
    }
  }

  /**
   * Parses the baseDiff into grouped hunks by file. Each hunk contains any additions and subtractions
   * for a single file separated by hunk.
   */
  private _parseDiff() {
    this._fileDiffs = parsePatch(this._baseDiff);

    // Display all files' additions by default
    if (this._fileDiffs.length > 0) {
      this.updateContentForAllFiles();
    }
  }
}
