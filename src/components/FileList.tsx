import { Box, Text } from 'ink';
import type { FileTreeRow } from '../files/tree.js';
import { isEditedFile } from '../files/tree.js';
import { fitFileListRow, formatFileStatsSuffix } from '../files/fileListLayout.js';
import { formatTreeIconPrefix, resolveTreeIcon } from '../icons/nerd.js';
import type { DiffFile } from '../git/types.js';
import type { Theme } from '../theme.js';

/** Same yellow wash as DiffView search matches. */
const SEARCH_HIT_BG = 'yellow';
const SEARCH_HIT_FG = 'black';
/** Cyan wash for the row tied to a bottom-bar file action prompt. */
const ACTION_TARGET_BG = 'cyan';
const ACTION_TARGET_FG = 'black';
/** Beige for directory fold markers (not git-status colored). */
const FOLDER_MARKER_FG = '#E8C47A';

type Props = {
  rows: FileTreeRow[];
  selectedRowIndex: number;
  scrollOffset: number;
  height: number;
  width: number;
  theme: Theme;
  /** Aggregated edit status for directories that contain edits. */
  dirEditStatuses: ReadonlyMap<string, DiffFile['status']>;
  /** File paths that contain an all-files search hit. */
  searchHitPaths?: ReadonlySet<string>;
  /** Directories that contain a search-hit file. */
  dirsWithSearchHits?: ReadonlySet<string>;
  /** Path of the row involved in a bottom-bar action (rename/new/delete). */
  actionTargetPath?: string | null;
  /** Show Nerd Font file/folder icons instead of chevron fold markers. */
  icons?: boolean;
};

function statusColor(status: DiffFile['status'], theme: Theme): string | undefined {
  switch (status) {
    case 'added':
    case 'untracked':
      return theme.addedFg;
    case 'deleted':
      return theme.removedFg;
    case 'renamed':
      return theme.hunkHeaderFg;
    case 'modified':
      return theme.modifiedFg;
    case 'unchanged':
      return undefined;
  }
}

export function FileList({
  rows,
  selectedRowIndex,
  scrollOffset,
  height,
  width,
  theme,
  dirEditStatuses,
  searchHitPaths,
  dirsWithSearchHits,
  actionTargetPath = null,
  icons = false,
}: Props) {
  const innerHeight = Math.max(1, height);
  const visible = rows.slice(scrollOffset, scrollOffset + innerHeight);

  return (
    <Box
      flexDirection="column"
      width={width}
      height={height}
      borderStyle="single"
      borderTop={false}
      borderBottom={false}
      borderLeft={false}
      borderRight
      borderColor={theme.borderFg}
    >
      {rows.length === 0 ? (
        <Box paddingX={1} height={1}>
          <Text bold color={theme.dimFg}>No changes</Text>
        </Box>
      ) : (
        visible.map((row, i) => {
          const index = scrollOffset + i;
          const selected = index === selectedRowIndex;
          const isActionTarget =
            actionTargetPath !== null && row.node.path === actionTargetPath;
          const file = row.node.file;
          const isSearchHit =
            !isActionTarget &&
            (row.node.kind === 'dir'
              ? (dirsWithSearchHits?.has(row.node.path) ?? false)
              : (searchHitPaths?.has(row.node.path) ?? false));
          const dirStatus =
            row.node.kind === 'dir'
              ? dirEditStatuses.get(row.node.path)
              : undefined;
          const highlighted =
            row.node.kind === 'dir'
              ? dirStatus !== undefined
              : file
                ? isEditedFile(file)
                : false;
          const rawLabel = row.node.name;
          // Dirs keep medium ⏵/⏷ fold markers; Nerd Font glyphs are for files only.
          const treeIcon =
            icons && row.node.kind === 'file'
              ? resolveTreeIcon({
                  name: row.node.name,
                  kind: 'file',
                })
              : undefined;
          const treePrefix = treeIcon
            ? formatTreeIconPrefix(treeIcon.glyph)
            : row.node.kind === 'dir'
              ? row.isExpanded
                ? '⏷ '
                : '⏵ '
              : '';
          const showStats =
            row.node.kind === 'file' &&
            file &&
            highlighted &&
            (file.additions > 0 || file.deletions > 0);
          const fitted = fitFileListRow({
            width,
            depth: row.depth,
            treePrefix,
            label: rawLabel,
            stats: showStats && file ? formatFileStatsSuffix(file) : '',
          });
          const editStatus =
            file && highlighted
              ? file.status
              : dirStatus;
          // Keep git-status colors on the selected row (like DiffView add/delete tint).
          const statusFg = editStatus
            ? statusColor(editStatus, theme)
            : undefined;
          const color = isActionTarget
            ? ACTION_TARGET_FG
            : isSearchHit && !selected
              ? SEARCH_HIT_FG
              : statusFg ??
                (selected ? theme.selectedFg : theme.tabPreviewFg);
          const backgroundColor = isActionTarget
            ? ACTION_TARGET_BG
            : selected
              ? theme.selectedBg
              : isSearchHit
                ? SEARCH_HIT_BG
                : undefined;

          const isDir = row.node.kind === 'dir';
          const boldLabel = isDir || highlighted || isSearchHit || isActionTarget;
          // Prefix colors ignore git status: beige folds, typed file icons.
          const prefixColor =
            isActionTarget || selected || isSearchHit
              ? color
              : isDir
                ? FOLDER_MARKER_FG
                : (treeIcon?.color ?? theme.dimFg);

          return (
            <Box key={`${row.node.path}:${index}`} height={1} paddingX={1}>
              <Text
                backgroundColor={backgroundColor}
                color={color}
                wrap="truncate"
              >
                {fitted.indent.length > 0 && (
                  <Text color={theme.dimFg} dimColor>
                    {fitted.indent}
                  </Text>
                )}
                {fitted.treePrefix.length > 0 ? (
                  <>
                    <Text color={prefixColor} backgroundColor={backgroundColor}>
                      {fitted.treePrefix}
                    </Text>
                    <Text bold={boldLabel} color={color} backgroundColor={backgroundColor}>
                      {fitted.label}
                    </Text>
                  </>
                ) : (
                  <Text bold={boldLabel} color={color} backgroundColor={backgroundColor}>
                    {fitted.label}
                  </Text>
                )}
                {file && fitted.stats.length > 0 && (
                  <Text bold color={theme.dimFg}>
                    {' '}
                    {file.additions > 0 && (
                      <Text bold color="green">+{file.additions}</Text>
                    )}
                    {file.deletions > 0 && (
                      <Text bold color="red">-{file.deletions}</Text>
                    )}
                  </Text>
                )}
              </Text>
            </Box>
          );
        })
      )}
    </Box>
  );
}
