import type { DisplayLine } from './types.js';

/** Join display-line bodies for a closed index range (inclusive). */
export function formatSelectedDiffText(
  lines: readonly DisplayLine[],
  start: number,
  end: number,
): string {
  if (lines.length === 0) return '';
  const lo = Math.max(0, Math.min(start, end));
  const hi = Math.min(lines.length - 1, Math.max(start, end));
  if (lo > hi) return '';
  const parts: string[] = [];
  for (let i = lo; i <= hi; i++) {
    parts.push(lines[i]!.content);
  }
  return parts.join('\n');
}
