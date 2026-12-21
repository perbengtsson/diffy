import { ActionPromptBar } from './ActionPromptBar.js';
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
    <ActionPromptBar
      label={`New file in ${folder}`}
      value={draft}
      hint="Enter:create Esc:cancel"
      showCursor
      theme={theme}
      width={width}
    />
  );
}
