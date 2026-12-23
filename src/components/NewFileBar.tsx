import { ActionPromptBar } from './ActionPromptBar.js';
import type { Theme } from '../theme.js';

type Props = {
  dirPath: string;
  draft: string;
  cursorIndex: number;
  theme: Theme;
  width: number;
};

export function NewFileBar({ dirPath, draft, cursorIndex, theme, width }: Props) {
  const folder = dirPath.endsWith('/') ? dirPath : `${dirPath}/`;
  return (
    <ActionPromptBar
      label={`New file in ${folder}`}
      value={draft}
      cursorIndex={cursorIndex}
      hint="Enter:create Esc:cancel"
      showCursor
      theme={theme}
      width={width}
    />
  );
}
