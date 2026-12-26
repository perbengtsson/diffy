import { Box, Text } from 'ink';
import {
  APPEARANCE_MODES,
  type AppearanceMode,
  type Theme,
} from '../theme.js';

type Props = {
  selectedIndex: number;
  height: number;
  width: number;
  theme: Theme;
  activeMode: AppearanceMode;
};

export function AppearancePicker({
  selectedIndex,
  height,
  width,
  theme,
  activeMode,
}: Props) {
  const header = 'Appearance · ↑↓ · Enter · Esc back';
  return (
    <Box flexDirection="column" width={width} height={height}>
      <Text bold color={theme.statusFg}>
        {header.length > width
          ? header.slice(0, Math.max(1, width - 1)) + '…'
          : header}
      </Text>
      {APPEARANCE_MODES.map((mode, index) => {
        const selected = index === selectedIndex;
        const marker = selected ? '❯' : ' ';
        const activeTag = mode.id === activeMode ? ' (in use)' : '';
        const title = `${marker} ${mode.label}${activeTag}`;
        const blurb = `  ${mode.blurb}`;
        return (
          <Box key={mode.id} flexDirection="column" width={width}>
            <Text
              bold={selected}
              color={selected ? theme.selectedFg : theme.defaultFg}
              backgroundColor={selected ? theme.selectedBg : undefined}
              wrap="truncate"
            >
              {title.length > width
                ? title.slice(0, Math.max(1, width - 1)) + '…'
                : title.padEnd(width)}
            </Text>
            <Text color={theme.dimFg} dimColor wrap="truncate">
              {blurb.length > width
                ? blurb.slice(0, Math.max(1, width - 1)) + '…'
                : blurb}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}
