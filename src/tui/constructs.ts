import { h, ScrollBoxRenderable, type ScrollBoxOptions, type VChild } from "@opentui/core";
import { GitDiffRenderable, type GitDiffOptions } from "./git-diff-renderable";

export function GitDiff(props?: GitDiffOptions, ...children: VChild[]) {
  return h(GitDiffRenderable, props || {}, ...children);
}

export function ScrollBox(props?: ScrollBoxOptions, ...children: VChild[]) {
  return h(ScrollBoxRenderable, props || {}, ...children);
}