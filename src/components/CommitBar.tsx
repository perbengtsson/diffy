import { ActionPromptBar } from './ActionPromptBar.js';
import type { Theme } from '../theme.js';

type Props = {
  draft: string;
  cursorIndex: number;
  theme: Theme;
  width: number;
  busy?: boolean;
};

export function CommitBar({
  draft,
  cursorIndex,
  theme,
  width,
  busy = false,
}: Props) {
  return (
    <ActionPromptBar
      label="Commit message:"
      value={draft}
      cursorIndex={cursorIndex}
      hint={busy ? 'committing…' : 'Enter:commit Esc:cancel'}
      showCursor={!busy}
      theme={theme}
      width={width}
    />
  );
}
