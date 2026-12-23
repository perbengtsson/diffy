import { ActionPromptBar } from './ActionPromptBar.js';
import type { Theme } from '../theme.js';

type Props = {
  kind: 'file' | 'dir';
  draft: string;
  cursorIndex: number;
  theme: Theme;
  width: number;
};

export function RenameBar({ kind, draft, cursorIndex, theme, width }: Props) {
  return (
    <ActionPromptBar
      label={kind === 'dir' ? 'Rename folder:' : 'Rename file:'}
      value={draft}
      cursorIndex={cursorIndex}
      hint="Enter:rename Esc:cancel"
      showCursor
      theme={theme}
      width={width}
    />
  );
}
