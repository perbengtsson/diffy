import { Box, Text } from 'ink';
import type { Theme } from '../theme.js';

type Props = {
  modeLabel: string;
  focus: 'files' | 'diff';
  error: string | null;
  notice?: string | null;
  theme: Theme;
  width: number;
  watching?: boolean;
  refreshing?: boolean;
  themeMenuOpen?: boolean;
  appearancePickerOpen?: boolean;
  bgPickerOpen?: boolean;
  hlPickerOpen?: boolean;
  /** File-list context menu (right-click) is open. */
  contextMenuOpen?: boolean;
  /** Hint text while the context menu is open (e.g. Enter:new file). */
  contextMenuHint?: string;
  /** When true, file list includes unchanged files; `d` toggles diffs-only. */
  showUnedited?: boolean;
  /**
   * When launched with `--base --include-uncommitted`, `u` toggles between
   * base+uncommitted ("all") and uncommitted-only.
   */
  scopeToggle?: 'all' | 'uncommitted' | null;
};

export function StatusBar({
  modeLabel,
  focus,
  error,
  notice = null,
  theme,
  width,
  watching = false,
  refreshing = false,
  themeMenuOpen = false,
  appearancePickerOpen = false,
  bgPickerOpen = false,
  hlPickerOpen = false,
  contextMenuOpen = false,
  contextMenuHint = 'Enter:select Esc:cancel',
  showUnedited = true,
  scopeToggle = null,
}: Props) {
  const diffsKey = showUnedited ? 'd:diffs' : 'd:all';
  const scopeKey =
    scopeToggle === 'all'
      ? ' u:uncommitted'
      : scopeToggle === 'uncommitted'
        ? ' u:all'
        : '';
  const keys =
    contextMenuOpen
      ? contextMenuHint
      : appearancePickerOpen || bgPickerOpen || hlPickerOpen
        ? '↑/↓:preview Enter:apply Esc:back'
        : themeMenuOpen
          ? '↑/↓:select Enter:open a:theme b:bg h:syntax Esc:cancel'
          : focus === 'files'
            ? `Shift+↑/↓:change ${diffsKey}${scopeKey} a:action Tab:diff h:hide w:close l:ref Ctrl+c:copy y:yank-review f:find o:open v:review t:themes Ctrl+s:commit q:quit r:refresh`
            : `Shift+↑/↓:change c:comment g:line s+↑/↓:select l:ref Ctrl+c:copy y:yank-review f:find o:open v:review t:themes Ctrl+s:commit h:files Tab:files w:close q:quit r:refresh${scopeKey}`;

  return (
    <Box width={width}>
      <Text bold color={theme.statusFg} dimColor>
        [{modeLabel}]
        {watching ? (refreshing ? ' ⟳' : ' ●') : ''}
        {' | '}
        {keys}
        {error ? ` | ERR: ${error}` : notice ? ` | ${notice}` : ''}
      </Text>
    </Box>
  );
}
