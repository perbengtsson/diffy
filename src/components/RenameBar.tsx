import { Box, Text } from 'ink';
import type { Theme } from '../theme.js';

type Props = {
  kind: 'file' | 'dir';
  draft: string;
  theme: Theme;
  width: number;
};

export function RenameBar({ kind, draft, theme, width }: Props) {
  const label = kind === 'dir' ? 'Rename folder:' : 'Rename file:';
  return (
    <Box width={width}>
      <Text bold color={theme.statusFg}>
        {label}{' '}
        <Text color={theme.defaultFg}>{draft}</Text>
        <Text color={theme.hunkHeaderFg}>▮</Text>
        <Text dimColor color={theme.dimFg}>
          {' '}| Enter:rename Esc:cancel
        </Text>
      </Text>
    </Box>
  );
}
