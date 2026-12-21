import { Box, Text } from 'ink';
import type { Theme } from '../theme.js';

export type ContextMenuItem = {
  id: string;
  label: string;
};

export const DIR_CONTEXT_MENU_ITEMS: ReadonlyArray<ContextMenuItem> = [
  { id: 'open', label: 'Open' },
  { id: 'new-file', label: 'New file' },
  { id: 'rename-folder', label: 'Rename folder' },
  { id: 'delete-folder', label: 'Delete folder' },
];

export const FILE_CONTEXT_MENU_ITEMS: ReadonlyArray<ContextMenuItem> = [
  { id: 'open', label: 'Open' },
  { id: 'rename-file', label: 'Rename file' },
  { id: 'delete-file', label: 'Delete file' },
];

export function contextMenuInnerWidth(
  items: ReadonlyArray<ContextMenuItem>,
): number {
  let max = 1;
  for (const item of items) {
    max = Math.max(max, `❯ ${item.label}`.length);
  }
  return max;
}

export function contextMenuWidth(items: ReadonlyArray<ContextMenuItem>): number {
  return contextMenuInnerWidth(items) + 2;
}

export function contextMenuHeight(items: ReadonlyArray<ContextMenuItem>): number {
  return items.length + 2;
}

type Props = {
  items: ReadonlyArray<ContextMenuItem>;
  selectedIndex: number;
  theme: Theme;
};

export function ContextMenu({ items, selectedIndex, theme }: Props) {
  const innerWidth = contextMenuInnerWidth(items);
  const width = innerWidth + 2;
  const height = items.length + 2;

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderColor={theme.borderFg}
    >
      {items.map((item, index) => {
        const selected = index === selectedIndex;
        const marker = selected ? '❯' : ' ';
        const label = `${marker} ${item.label}`;
        return (
          <Text
            key={item.id}
            bold={selected}
            color={selected ? theme.selectedFg : theme.defaultFg}
            backgroundColor={selected ? theme.selectedBg : undefined}
            wrap="truncate"
          >
            {label.padEnd(innerWidth)}
          </Text>
        );
      })}
    </Box>
  );
}
