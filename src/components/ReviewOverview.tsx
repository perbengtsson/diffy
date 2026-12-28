import { Box, Text } from 'ink';
import {
  freshnessLabel,
  freshnessMarker,
  type CommentFreshness,
} from '../review/freshness.js';
import type { ReviewComment } from '../review/types.js';
import type { Theme } from '../theme.js';

type Props = {
  comments: ReviewComment[];
  selectedIndex: number;
  height: number;
  width: number;
  theme: Theme;
  branch: string;
  date: string;
  /** Freshness by comment id; missing keys render as ok until loaded. */
  freshnessById?: ReadonlyMap<string, CommentFreshness>;
};

function freshnessColor(
  freshness: CommentFreshness,
  theme: Theme,
): string | undefined {
  switch (freshness) {
    case 'outdated':
    case 'missing':
      return theme.removedFg;
    case 'moved':
      return theme.hunkHeaderFg;
    default:
      return undefined;
  }
}

export function ReviewOverview({
  comments,
  selectedIndex,
  height,
  width,
  theme,
  branch,
  date,
  freshnessById,
}: Props) {
  const header = `Review overview — ${branch} — ${date} (${comments.length})`;
  const hints = '↑/↓:nav Enter:jump Del:remove y:yank-review v/Esc:close  !outdated ~moved ?missing';
  const listHeight = Math.max(1, height - 2);

  const start = Math.max(
    0,
    Math.min(selectedIndex - Math.floor(listHeight / 2), comments.length - listHeight),
  );
  const visible = comments.slice(start, start + listHeight);

  return (
    <Box flexDirection="column" width={width} height={height}>
      <Text bold color={theme.statusFg}>
        {header.length > width ? header.slice(0, Math.max(1, width - 1)) + '…' : header}
      </Text>
      {comments.length === 0 ? (
        <Text dimColor color={theme.dimFg}>
          No comments yet. Press c on a diff line to add one.
        </Text>
      ) : (
        <Box flexDirection="column" height={listHeight}>
          {visible.map((c, i) => {
            const index = start + i;
            const selected = index === selectedIndex;
            const freshness = freshnessById?.get(c.id) ?? 'ok';
            const marker = freshnessMarker(freshness);
            const status =
              freshness === 'ok' ? '' : ` [${freshnessLabel(freshness)}]`;
            const preview =
              c.body.length > 60 ? `${c.body.slice(0, 59)}…` : c.body;
            const lineLabel =
              c.endLine !== undefined && c.endLine !== c.line
                ? `${Math.min(c.line, c.endLine)}-${Math.max(c.line, c.endLine)}`
                : String(c.line);
            const row = `${marker} ${c.path}:${lineLabel} (${c.side})${status}  ${preview}`;
            const text =
              row.length > width ? `${row.slice(0, Math.max(1, width - 1))}…` : row;
            const warnColor = freshnessColor(freshness, theme);
            return (
              <Text
                key={c.id}
                bold={selected}
                backgroundColor={selected ? theme.selectedBg : undefined}
                color={
                  selected
                    ? theme.selectedFg
                    : (warnColor ?? theme.defaultFg)
                }
              >
                {text}
              </Text>
            );
          })}
        </Box>
      )}
      <Text dimColor color={theme.dimFg}>
        {hints.length > width
          ? `${hints.slice(0, Math.max(1, width - 1))}…`
          : hints}
      </Text>
    </Box>
  );
}
