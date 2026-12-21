import { ActionPromptBar } from './ActionPromptBar.js';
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
    <ActionPromptBar
      label={label}
      value={`${path}${suffix}`}
      valueColor={theme.removedFg}
      hint="Enter:confirm Esc:cancel"
      theme={theme}
      width={width}
    />
  );
}
