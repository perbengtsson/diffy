import type { DisplayLine } from '../diff/types.js';
import { commentEndLine, resolveLineTarget } from './store.js';
import type { ReviewComment } from './types.js';

/**
 * How a comment relates to the current diff display for its file:
 * - ok: side+line still present and snippet matches (or snippet empty)
 * - outdated: line still at that number but text/side changed (edits)
 * - moved: side+line gone, snippet found at a different line number
 * - missing: neither side+line nor snippet found (or file not in diff)
 */
export type CommentFreshness = 'ok' | 'outdated' | 'moved' | 'missing';

/** True when a display target shares the comment's line number (incl. otherLine). */
function sameLineNumber(
  comment: ReviewComment,
  target: { line: number; otherLine?: number },
): boolean {
  const end = commentEndLine(comment);
  if (target.line >= comment.line && target.line <= end) return true;
  if (comment.otherLine !== undefined && target.line === comment.otherLine) {
    return true;
  }
  if (target.otherLine !== undefined && target.otherLine === comment.line) {
    return true;
  }
  if (
    comment.otherLine !== undefined &&
    target.otherLine !== undefined &&
    target.otherLine === comment.otherLine
  ) {
    return true;
  }
  return false;
}

/** Rebuild the display-range snippet for a ranged comment (start..end anchors). */
function rangeSnippetFromDisplay(
  comment: ReviewComment,
  lines: readonly DisplayLine[],
): string | null {
  const endLine = commentEndLine(comment);
  let startIdx = -1;
  let endIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const target = resolveLineTarget(lines[i]!);
    if (!target || target.side !== comment.side) continue;
    if (target.line === comment.line && startIdx < 0) startIdx = i;
    if (target.line === endLine) endIdx = i;
  }
  if (startIdx < 0) return null;
  if (endIdx < 0) endIdx = startIdx;
  const lo = Math.min(startIdx, endIdx);
  const hi = Math.max(startIdx, endIdx);
  return lines
    .slice(lo, hi + 1)
    .map((l) => l.content)
    .join('\n');
}

export function classifyCommentFreshness(
  comment: ReviewComment,
  lines: readonly DisplayLine[],
): CommentFreshness {
  const endLine = commentEndLine(comment);
  const isRange = endLine !== comment.line;

  if (isRange) {
    const rebuilt = rangeSnippetFromDisplay(comment, lines);
    if (rebuilt !== null) {
      if (!comment.snippet || rebuilt === comment.snippet) return 'ok';
      return 'outdated';
    }
  }

  let anchorSnippet: string | null = null;
  let sameLineHit = false;
  let snippetAtOtherLine = false;

  for (const line of lines) {
    const target = resolveLineTarget(line);
    if (!target) continue;

    if (target.side === comment.side && target.line === comment.line) {
      anchorSnippet = target.snippet;
      continue;
    }

    if (sameLineNumber(comment, target)) {
      // Side flipped or content replaced at the same line — an edit, not a move.
      sameLineHit = true;
      continue;
    }

    if (comment.snippet && target.snippet === comment.snippet) {
      snippetAtOtherLine = true;
    }
  }

  if (anchorSnippet !== null) {
    if (!comment.snippet || anchorSnippet === comment.snippet) return 'ok';
    // Multi-line snippet vs single-line anchor: still treat as ok when start exists
    // and we already handled true ranges above.
    if (isRange) return 'ok';
    return 'outdated';
  }

  if (sameLineHit) return 'outdated';
  if (snippetAtOtherLine) return 'moved';
  return 'missing';
}

/** Short gutter marker for overview rows (one cell; space when ok). */
export function freshnessMarker(freshness: CommentFreshness): string {
  switch (freshness) {
    case 'outdated':
      return '!';
    case 'moved':
      return '~';
    case 'missing':
      return '?';
    default:
      return ' ';
  }
}

/** Human label for status hints / notices. */
export function freshnessLabel(freshness: CommentFreshness): string {
  switch (freshness) {
    case 'outdated':
      return 'outdated';
    case 'moved':
      return 'moved';
    case 'missing':
      return 'missing';
    default:
      return 'ok';
  }
}
