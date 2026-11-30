import { Box, Text } from 'ink';
import type { DisplayLine } from '../diff/types.js';
import type { Theme } from '../theme.js';
import {
  buildScrollMarks,
  viewportThumbRange,
  type ScrollMark,
} from './scrollBar.js';

type Props = {
  lines: DisplayLine[];
  scrollOffset: number;
  viewportHeight: number;
  /** Total visual rows (soft-wrapped). Defaults to `lines.length`. */
  totalRows?: number;
  height: number;
  theme: Theme;
};

type ThumbRole = 'none' | 'body' | 'top' | 'bottom';

function markColor(mark: ScrollMark, theme: Theme, inThumb: boolean): string {
  switch (mark) {
    case 'add':
      return theme.addedFg;
    case 'delete':
      return theme.removedFg;
    case 'both':
      return 'yellow';
    default:
      return inThumb ? theme.borderFg : theme.dimFg;
  }
}

function markChar(mark: ScrollMark, role: ThumbRole): string {
  if (role === 'top') return '▄';
  if (role === 'bottom') return '▀';
  if (role === 'body') return '█';
  if (mark === 'none') return '│';
  return '▐';
}

function thumbRole(
  row: number,
  thumb: ReturnType<typeof viewportThumbRange>,
): ThumbRole {
  if (row < thumb.start || row >= thumb.end) return 'none';
  if (row === thumb.start && thumb.topPartial) return 'top';
  if (row === thumb.end - 1 && thumb.bottomPartial) return 'bottom';
  return 'body';
}

export function DiffScrollBar({
  lines,
  scrollOffset,
  viewportHeight,
  totalRows = lines.length,
  height,
  theme,
}: Props) {
  const trackHeight = Math.max(1, height);
  const marks = buildScrollMarks(lines, trackHeight);
  const thumb = viewportThumbRange(
    scrollOffset,
    viewportHeight,
    totalRows,
    trackHeight,
  );

  return (
    <Box flexDirection="column" height={height} width={1}>
      {marks.map((mark, row) => {
        const role = thumbRole(row, thumb);
        const inThumb = role !== 'none';
        return (
          <Text
            key={row}
            color={markColor(mark, theme, inThumb)}
            dimColor={mark === 'none' && !inThumb}
          >
            {markChar(mark, role)}
          </Text>
        );
      })}
    </Box>
  );
}
