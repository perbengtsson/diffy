import { ActionPromptBar } from './ActionPromptBar.js';
import type { Theme } from '../theme.js';

type Props = {
  kind: 'file' | 'dir';
  draft: string;
  theme: Theme;
  width: number;
};

export function RenameBar({ kind, draft, theme, width }: Props) {
  return (
    <ActionPromptBar
      label={kind === 'dir' ? 'Rename folder:' : 'Rename file:'}
      value={draft}
      hint="Enter:rename Esc:cancel"
      showCursor
      theme={theme}
      width={width}
    />
  );
}
