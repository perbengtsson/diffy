import { Box, Text } from 'ink';
import type { Theme } from '../theme.js';

type Props = {
  dirPath: string;
  draft: string;
  theme: Theme;
  width: number;
};

export function NewFileBar({ dirPath, draft, theme, width }: Props) {
  const folder = dirPath.endsWith('/') ? dirPath : `${dirPath}/`;
  return (
    <Box width={width}>
      <Text bold color={theme.statusFg}>
        New file in {folder}{' '}
        <Text color={theme.defaultFg}>{draft}</Text>
        <Text color={theme.hunkHeaderFg}>▮</Text>
        <Text dimColor color={theme.dimFg}>
          {' '}| Enter:create Esc:cancel
        </Text>
      </Text>
    </Box>
  );
}
