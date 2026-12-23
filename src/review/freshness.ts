import type { DisplayLine } from '../diff/types.js';
import { resolveLineTarget } from './store.js';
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
  if (target.line === comment.line) return true;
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

export function classifyCommentFreshness(
  comment: ReviewComment,
  lines: readonly DisplayLine[],
): CommentFreshness {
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
