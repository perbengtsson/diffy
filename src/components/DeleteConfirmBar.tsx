import { Box, Text } from 'ink';
import type { Theme } from '../theme.js';

type Props = {
  kind: 'file' | 'dir';
  path: string;
  theme: Theme;
  width: number;
};

export function DeleteConfirmBar({ kind, path, theme, width }: Props) {
  const label = kind === 'dir' ? 'Delete folder' : 'Delete';
  const suffix = kind === 'dir' ? ' (and contents)' : '';
  return (
    <Box width={width}>
      <Text bold color={theme.statusFg}>
        {label}{' '}
        <Text color={theme.removedFg}>{path}{suffix}</Text>
        <Text dimColor color={theme.dimFg}>
          {' '}| Enter:confirm Esc:cancel
        </Text>
      </Text>
    </Box>
  );
}
