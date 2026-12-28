import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { access } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { Box, useApp, useInput, useStdout } from 'ink';
import { FileList } from './components/FileList.js';
import { FileSummary, fileSummaryHeight } from './components/FileSummary.js';
import { DiffView } from './components/DiffView.js';
import { SearchBar } from './components/SearchBar.js';
import { CommentBar } from './components/CommentBar.js';
import { CommitBar } from './components/CommitBar.js';
import { GoToLineBar } from './components/GoToLineBar.js';
import { NewFileBar } from './components/NewFileBar.js';
import { RenameBar } from './components/RenameBar.js';
import { DeleteConfirmBar } from './components/DeleteConfirmBar.js';
import {
  DIR_CONTEXT_MENU_ITEMS,
  FILE_CONTEXT_MENU_ITEMS,
  ContextMenu,
  contextMenuHeight,
  contextMenuWidth,
  type ContextMenuItem,
} from './components/ContextMenu.js';
import {
  clampContextMenuOrigin,
  contextMenuItemAtClick,
  isContextMenuHit,
} from './components/contextMenuLayout.js';
import { ReviewOverview } from './components/ReviewOverview.js';
import { AppearancePicker } from './components/AppearancePicker.js';
import { DiffBgPicker } from './components/DiffBgPicker.js';
import { HighlightSchemaPicker } from './components/HighlightSchemaPicker.js';
import {
  THEME_MENU_ITEMS,
  ThemeMenu,
} from './components/ThemeMenu.js';
import { RepoBar, hitTestRepoMode } from './components/RepoBar.js';
import { StatusBar } from './components/StatusBar.js';
import { TabBar, layoutTabBar, hitTestTab } from './components/TabBar.js';
import {
  APPEARANCE_MODES,
  DEFAULT_APPEARANCE_MODE,
  DEFAULT_DIFF_BG_PALETTE_ID,
  DIFF_BG_PALETTES,
  findAppearanceMode,
  findDiffBgPalette,
  getTheme,
  setAppearanceMode,
  type AppearanceMode,
} from './theme.js';
import {
  DEFAULT_HIGHLIGHT_SCHEMA_ID,
  findHighlightSchema,
  HIGHLIGHT_SCHEMAS,
} from './highlight/colors.js';
import { saveUserConfig } from './config/userConfig.js';
import type { DiffMode, DiffSnapshot } from './git/types.js';
import { commitAll } from './git/commit.js';
import {
  loadDiffSnapshot,
  scopeToggleBase,
  toggleIncludeUncommittedView,
} from './git/diff.js';
import { compileReview, formatReviewTerminal } from './review/compile.js';
import { formatAgentFileRef } from './review/agentRef.js';
import {
  clipboardInstallHint,
  copyToClipboard,
} from './review/clipboard.js';
import {
  classifyCommentFreshness,
  type CommentFreshness,
} from './review/freshness.js';
import {
  commentedLineKeysForPath,
  findComment,
  persistSession,
  removeComment,
  resolveLineTarget,
  resolveRangeTarget,
  upsertComment,
} from './review/store.js';
import type { ReviewComment, ReviewSession } from './review/types.js';
import {
  findNextGlobalChangeBlock,
  findPrevGlobalChangeBlock,
  type ChangeLocation,
} from './diff/changeBlocks.js';
import { buildDisplayLines } from './diff/expand.js';
import { findDisplayLineIndexByNumber } from './diff/goToLine.js';
import { formatSelectedDiffText } from './diff/selectedText.js';
import type { DisplayLine } from './diff/types.js';
import {
  backspaceChar,
  deleteChar,
  insertChar,
  moveCaret,
  moveCaretTo,
  type TextFieldState,
} from './prompt/textField.js';
import { wordAtColumn } from './diff/wordAt.js';
import {
  DIFF_GUTTER_WIDTH,
  logicalLineAtVisualRow,
  resolveDiffWrapLayout,
  scrollToShowRange,
  visualRowRangeForLine,
  wrapSegmentOffset,
} from './diff/wrap.js';
import {
  buildLineHighlightCache,
  type LineHighlightCache,
} from './highlight/cache.js';
import { watchRepo } from './watch/repoWatcher.js';
import { useTerminalSize } from './hooks/useTerminalSize.js';
import { useFileTabs } from './hooks/useFileTabs.js';
import { useMouse } from './hooks/useMouse.js';
import {
  requestTerminalThemeProbe,
  useTerminalThemeRefresh,
} from './hooks/useTerminalThemeRefresh.js';
import {
  DISABLE_MOUSE,
  ENABLE_MOUSE,
  isFocusInEvent,
  isFocusOutEvent,
  type MouseEvent,
} from './mouse/parseMouse.js';
import { isOscColorReply } from './terminal/background.js';
import {
  EMPTY_DOUBLE_CLICK,
  registerClick,
} from './mouse/doubleClick.js';
import { workingTreeLineForEdit } from './editor/editorCommand.js';
import { openExternal } from './editor/openExternal.js';
import { runExternalEditor } from './editor/runExternalEditor.js';
import {
  buildFileTree,
  buildAncestorDirs,
  buildDirEditStatuses,
  buildInitialCollapsedDirs,
  findRowIndexForPath,
  findRowIndexForNodePath,
  flattenFileTree,
  flattenFilesInTreeOrder,
  expandDirsForPath,
  isEditedFile,
  refreshCollapsedDirs,
  toggleDirCollapsed,
} from './files/tree.js';
import {
  createEmptyFile,
  createEmptyFileErrorMessage,
  resolveNewFilePath,
} from './files/createNewFile.js';
import {
  deleteFileAtPath,
  deleteFileErrorMessage,
  deleteFolderAtPath,
  resolveRepoFilePath,
} from './files/deleteFile.js';
import {
  renamePath,
  renamePathErrorMessage,
  resolveRenameInPlace,
} from './files/renamePath.js';
import { pathIsUnder, remapPathPrefix } from './files/pathRemap.js';
import { buildChangeSummary } from './files/summary.js';
import {
  EMPTY_FILE_TABS,
} from './files/tabs.js';
import {
  pruneTabViews,
  recallTabView,
  rememberTabView,
  type TabViewState,
} from './files/tabView.js';
import {
  scrollOffsetFromTrackRow,
  isScrollBarHit,
  centeredScrollOffset,
} from './components/scrollBar.js';
import {
  clampFilePaneWidth,
  isSplitBorderHit,
  resolveFilePaneWidth,
} from './layout/filePane.js';
import {
  findAllFileMatches,
  findLineMatches,
  findMatchIndex,
  isSearchableLine,
} from './search/search.js';
import type { SearchMatch, SearchScope } from './search/types.js';

type Focus = 'files' | 'diff';

const WHEEL_SCROLL_LINES = 5;

type Props = {
  initialSnapshot: DiffSnapshot;
  cwd: string;
  watch: boolean;
  initialReview: ReviewSession;
  reviewPath: string;
  initialAppearance?: AppearanceMode;
  initialDiffBgPaletteId?: string;
  initialHighlightSchemaId?: string;
  initialIcons?: boolean;
  onQuitReview?: (payload: { terminal: string; plain: string }) => void;
};

export function App({
  initialSnapshot,
  cwd,
  watch,
  initialReview,
  reviewPath,
  initialAppearance = DEFAULT_APPEARANCE_MODE,
  initialDiffBgPaletteId = DEFAULT_DIFF_BG_PALETTE_ID,
  initialHighlightSchemaId = DEFAULT_HIGHLIGHT_SCHEMA_ID,
  initialIcons = false,
  onQuitReview,
}: Props) {
  const { exit, suspendTerminal } = useApp();
  const { columns, rows } = useTerminalSize();
  const { stdout } = useStdout();
  const [appearance, setAppearance] = useState(initialAppearance);
  const [diffBgPaletteId, setDiffBgPaletteId] = useState(initialDiffBgPaletteId);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [themeMenuIndex, setThemeMenuIndex] = useState(0);
  const [appearancePickerOpen, setAppearancePickerOpen] = useState(false);
  const [appearancePickerIndex, setAppearancePickerIndex] = useState(0);
  const [appearancePickerSaved, setAppearancePickerSaved] =
    useState(initialAppearance);
  const [bgPickerOpen, setBgPickerOpen] = useState(false);
  const [bgPickerIndex, setBgPickerIndex] = useState(0);
  const [bgPickerSavedId, setBgPickerSavedId] = useState(initialDiffBgPaletteId);
  const [highlightSchemaId, setHighlightSchemaId] = useState(
    initialHighlightSchemaId,
  );
  const [icons, setIcons] = useState(initialIcons);
  const [hlPickerOpen, setHlPickerOpen] = useState(false);
  const [hlPickerIndex, setHlPickerIndex] = useState(0);
  const [hlPickerSavedId, setHlPickerSavedId] = useState(initialHighlightSchemaId);
  const persistThemeConfig = useCallback(
    (next: {
      appearance?: AppearanceMode;
      diffBgPaletteId?: string;
      highlightSchemaId?: string;
      icons?: boolean;
    }) => {
      void saveUserConfig({
        appearance: next.appearance ?? appearance,
        diffBgPaletteId: next.diffBgPaletteId ?? diffBgPaletteId,
        highlightSchemaId: next.highlightSchemaId ?? highlightSchemaId,
        icons: next.icons ?? icons,
      }).catch((err) => {
        setError(err instanceof Error ? err.message : String(err));
      });
    },
    [appearance, diffBgPaletteId, highlightSchemaId, icons],
  );
  const applyAppearance = useCallback((mode: AppearanceMode) => {
    setAppearanceMode(mode);
    setAppearance(mode);
  }, []);
  /** Bumped when OSC 10/11 is re-probed after terminal focus-in. */
  const [themeEpoch, setThemeEpoch] = useState(0);
  const theme = useMemo(() => {
    if (bgPickerOpen) {
      const previewId = DIFF_BG_PALETTES[bgPickerIndex]?.id ?? diffBgPaletteId;
      return getTheme(previewId);
    }
    return getTheme(diffBgPaletteId);
  }, [appearance, bgPickerIndex, bgPickerOpen, diffBgPaletteId, themeEpoch]);
  const activeHighlightSchemaId = hlPickerOpen
    ? (HIGHLIGHT_SCHEMAS[hlPickerIndex]?.id ?? highlightSchemaId)
    : highlightSchemaId;
  const leftPickerOpen =
    themeMenuOpen || appearancePickerOpen || bgPickerOpen || hlPickerOpen;

  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const [fileRowIndex, setFileRowIndex] = useState(0);
  const [collapsedDirs, setCollapsedDirs] = useState<Set<string>>(() =>
    buildInitialCollapsedDirs(initialSnapshot.files),
  );
  const [showUnedited, setShowUnedited] = useState(true);
  const [fileScroll, setFileScroll] = useState(0);
  const [diffScroll, setDiffScroll] = useState(0);
  const [cursorLine, setCursorLine] = useState(0);
  /** Display-line selection anchor (inclusive); null = no multi-line selection. */
  const [selectionAnchor, setSelectionAnchor] = useState<number | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<number | null>(null);
  /** Sticky select-extend from `s`; arrows then move the selection end. */
  const selectExtendArmedRef = useRef(false);
  const [focus, setFocus] = useState<Focus>('files');
  const [displayLines, setDisplayLines] = useState<DisplayLine[]>([]);
  const [highlightCache, setHighlightCache] = useState<LineHighlightCache | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchScope, setSearchScope] = useState<SearchScope>('file');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchMatchIndex, setSearchMatchIndex] = useState(0);
  const [allSearchMatches, setAllSearchMatches] = useState<SearchMatch[]>([]);
  const [allSearchLoading, setAllSearchLoading] = useState(false);
  const [reviewSession, setReviewSession] = useState(initialReview);
  const [commentOpen, setCommentOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [commentEditing, setCommentEditing] = useState(false);
  const [goToLineOpen, setGoToLineOpen] = useState(false);
  const [goToLineDraft, setGoToLineDraft] = useState('');
  const [commitOpen, setCommitOpen] = useState(false);
  const [commitDraft, setCommitDraft] = useState('');
  const [commitCaret, setCommitCaret] = useState(0);
  const [commitBusy, setCommitBusy] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [overviewIndex, setOverviewIndex] = useState(0);
  const [commentFreshness, setCommentFreshness] = useState<
    Map<string, CommentFreshness>
  >(() => new Map());
  const [contextMenu, setContextMenu] = useState<{
    kind: 'dir' | 'file';
    path: string;
    left: number;
    top: number;
  } | null>(null);
  const [contextMenuIndex, setContextMenuIndex] = useState(0);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileDirPath, setNewFileDirPath] = useState('');
  const [newFileDraft, setNewFileDraft] = useState('');
  const [newFileCaret, setNewFileCaret] = useState(0);
  const [renameTarget, setRenameTarget] = useState<{
    kind: 'file' | 'dir';
    path: string;
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameCaret, setRenameCaret] = useState(0);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'file' | 'dir';
    path: string;
  } | null>(null);
  const [filePaneWidthUser, setFilePaneWidthUser] = useState<number | null>(null);
  const [filePaneCollapsed, setFilePaneCollapsed] = useState(false);
  const [screenEpoch, setScreenEpoch] = useState(0);

  const pendingSearchMatchRef = useRef<SearchMatch | null>(null);
  /** Prefer this match after a word-click search instead of jumping to index 0. */
  const pendingSearchAnchorRef = useRef<SearchMatch | null>(null);
  /** Query that `allSearchMatches` was computed for (avoids anchoring to stale hits). */
  const allSearchMatchesQueryRef = useRef<string | null>(null);
  const pendingReviewJumpRef = useRef<ReviewComment | null>(null);
  const pendingChangeJumpRef = useRef<ChangeLocation | null>(null);
  const changeNavBusyRef = useRef(false);
  const reviewSessionRef = useRef(reviewSession);
  reviewSessionRef.current = reviewSession;
  const reviewPathRef = useRef(reviewPath);
  reviewPathRef.current = reviewPath;
  const onQuitReviewRef = useRef(onQuitReview);
  onQuitReviewRef.current = onQuitReview;
  const skipInitialReviewSaveRef = useRef(true);

  const scrollbarDragRef = useRef(false);
  const splitDragRef = useRef(false);
  const selectionDragRef = useRef(false);
  const editorOpenRef = useRef(false);
  const doubleClickRef = useRef(EMPTY_DOUBLE_CLICK);
  const ensureFileVisibleRef = useRef<string | null>(null);
  const syncFileRowToActiveRef = useRef(false);
  const tabViewsRef = useRef<Map<string, TabViewState>>(new Map());
  const prevActivePathRef = useRef<string | null>(null);
  const loadedDiffPathRef = useRef<string | null>(null);
  const viewStateRef = useRef({ cursorLine, diffScroll });
  viewStateRef.current = { cursorLine, diffScroll };
  const selectedPathRef = useRef<string | undefined>(undefined);

  const fileTabs = useFileTabs(EMPTY_FILE_TABS);

  const refreshingRef = useRef(false);
  const pendingRefreshRef = useRef(false);
  /** Source of truth for refresh; updated on load and on scope toggle. */
  const modeRef = useRef(initialSnapshot.mode);
  const includeUncommittedToggleBase = scopeToggleBase(initialSnapshot.mode);

  const filePaneWidth = resolveFilePaneWidth({
    columns,
    collapsed: filePaneCollapsed,
    leftPickerOpen,
    userWidth: filePaneWidthUser,
  });
  const diffPaneWidth =
    filePaneWidth === 0 ? columns : Math.max(30, columns - filePaneWidth);
  const contentHeight = Math.max(5, rows - 2);
  const tabBarHeight = 1;
  const fileHeaderHeight = 1;
  const diffHeight = Math.max(1, contentHeight - tabBarHeight);
  const repoName = basename(snapshot.repoRoot);
  const diffWrapLayout = useMemo(
    () => resolveDiffWrapLayout(displayLines, diffPaneWidth, diffHeight),
    [diffHeight, diffPaneWidth, displayLines],
  );
  const scrollBarLayout = useMemo(
    () => ({
      columns,
      filePaneWidth,
      contentHeight: diffHeight,
      totalLines: diffWrapLayout.totalRows,
    }),
    [columns, diffHeight, diffWrapLayout.totalRows, filePaneWidth],
  );

  const treeFiles = useMemo(
    () =>
      showUnedited
        ? snapshot.files
        : snapshot.files.filter(isEditedFile),
    [snapshot.files, showUnedited],
  );
  const fileTree = useMemo(() => buildFileTree(treeFiles), [treeFiles]);
  const filesInTreeOrder = useMemo(
    () => flattenFilesInTreeOrder(buildFileTree(snapshot.files)),
    [snapshot.files],
  );
  const dirEditStatuses = useMemo(
    () => buildDirEditStatuses(snapshot.files),
    [snapshot.files],
  );
  const visibleFileRows = useMemo(
    () => flattenFileTree(fileTree, collapsedDirs),
    [fileTree, collapsedDirs],
  );
  const changeSummary = useMemo(
    () => buildChangeSummary(snapshot.files),
    [snapshot.files],
  );
  const summaryTypeRows = 5;
  const summaryHeight = fileSummaryHeight(changeSummary, summaryTypeRows);
  const fileListHeight = Math.max(
    1,
    contentHeight - summaryHeight - fileHeaderHeight,
  );

  const selectedFile = fileTabs.activePath
    ? snapshot.files.find((f) => f.path === fileTabs.activePath)
    : undefined;
  selectedPathRef.current = selectedFile?.path;

  const sortedReviewComments = useMemo(() => {
    return [...reviewSession.comments].sort((a, b) => {
      const pathCmp = a.path.localeCompare(b.path);
      if (pathCmp !== 0) return pathCmp;
      if (a.line !== b.line) return a.line - b.line;
      return a.side.localeCompare(b.side);
    });
  }, [reviewSession.comments]);

  const commentedKeys = useMemo(
    () =>
      selectedFile
        ? commentedLineKeysForPath(reviewSession, selectedFile.path)
        : new Set<string>(),
    [reviewSession, selectedFile],
  );

  const selectedRange = useMemo((): [number, number] | null => {
    if (selectionAnchor === null || selectionEnd === null) return null;
    return [
      Math.min(selectionAnchor, selectionEnd),
      Math.max(selectionAnchor, selectionEnd),
    ];
  }, [selectionAnchor, selectionEnd]);

  const clearLineSelection = useCallback(() => {
    setSelectionAnchor(null);
    setSelectionEnd(null);
    selectExtendArmedRef.current = false;
    selectionDragRef.current = false;
  }, []);

  const setLineSelection = useCallback((lineIndex: number) => {
    setSelectionAnchor(lineIndex);
    setSelectionEnd(lineIndex);
  }, []);

  const armSelectExtend = useCallback(
    (lineIndex: number) => {
      // Ignore repeat `s` while armed so holding s + arrows does not reset the range.
      if (selectExtendArmedRef.current) return;
      selectExtendArmedRef.current = true;
      setLineSelection(lineIndex);
    },
    [setLineSelection],
  );

  useEffect(() => {
    setOverviewIndex((i) =>
      Math.min(i, Math.max(0, sortedReviewComments.length - 1)),
    );
  }, [sortedReviewComments.length]);

  useEffect(() => {
    if (!overviewOpen) return;
    let cancelled = false;

    void (async () => {
      const paths = [
        ...new Set(sortedReviewComments.map((comment) => comment.path)),
      ];
      const linesByPath = new Map<string, DisplayLine[]>();

      for (const path of paths) {
        const file = snapshot.files.find((entry) => entry.path === path);
        if (!file || file.isBinary) {
          linesByPath.set(path, []);
          continue;
        }
        try {
          linesByPath.set(
            path,
            await buildDisplayLines(file, snapshot.mode, snapshot.repoRoot),
          );
        } catch {
          linesByPath.set(path, []);
        }
      }

      if (cancelled) return;

      const next = new Map<string, CommentFreshness>();
      for (const comment of sortedReviewComments) {
        next.set(
          comment.id,
          classifyCommentFreshness(comment, linesByPath.get(comment.path) ?? []),
        );
      }
      setCommentFreshness(next);
    })();

    return () => {
      cancelled = true;
    };
  }, [
    overviewOpen,
    sortedReviewComments,
    snapshot.files,
    snapshot.mode,
    snapshot.repoRoot,
  ]);

  useEffect(() => {
    if (!notice) return;
    const handle = setTimeout(() => setNotice(null), 2500);
    return () => clearTimeout(handle);
  }, [notice]);

  useEffect(() => {
    if (skipInitialReviewSaveRef.current) {
      skipInitialReviewSaveRef.current = false;
      return;
    }
    const handle = setTimeout(() => {
      void persistSession(reviewPathRef.current, reviewSessionRef.current).catch(
        (err) => {
          setError(err instanceof Error ? err.message : String(err));
        },
      );
    }, 100);
    return () => clearTimeout(handle);
  }, [reviewSession]);

  const refresh = useCallback(async (modeOverride?: DiffMode) => {
    if (modeOverride) {
      modeRef.current = modeOverride;
    }
    // Re-probe OSC 10/11 in case the terminal theme changed while Diffy ran.
    requestTerminalThemeProbe();
    if (refreshingRef.current) {
      pendingRefreshRef.current = true;
      return;
    }
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      do {
        pendingRefreshRef.current = false;
        setError(null);
        const next = await loadDiffSnapshot(cwd, modeRef.current);
        modeRef.current = next.mode;
        setSnapshot(next);
        setCollapsedDirs((prev) => refreshCollapsedDirs(prev, next.files));
        fileTabs.prune(new Set(next.files.map((f) => f.path)));
      } while (pendingRefreshRef.current);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [cwd, fileTabs.prune]);

  useEffect(() => {
    if (!watch) return;
    return watchRepo(snapshot.repoRoot, () => {
      if (editorOpenRef.current) {
        pendingRefreshRef.current = true;
        return;
      }
      void refresh();
    });
  }, [watch, snapshot.repoRoot, refresh]);

  useEffect(() => {
    if (!fileTabs.activePath) return;
    syncFileRowToActiveRef.current = true;
    setCollapsedDirs((prev) => {
      const next = expandDirsForPath(prev, fileTabs.activePath!);
      if (next.size === prev.size) {
        let unchanged = true;
        for (const dir of prev) {
          if (!next.has(dir)) {
            unchanged = false;
            break;
          }
        }
        if (unchanged) return prev;
      }
      return next;
    });
  }, [fileTabs.activePath]);

  useEffect(() => {
    if (syncFileRowToActiveRef.current && fileTabs.activePath) {
      const idx = visibleFileRows.findIndex(
        (row) =>
          row.node.kind === 'file' && row.node.path === fileTabs.activePath,
      );
      if (idx >= 0) {
        syncFileRowToActiveRef.current = false;
        setFileRowIndex(idx);
        return;
      }
    }
    // Expand/collapse inserts/removes rows around the highlight — keep the
    // same index when possible, only clamp if the list shrank.
    setFileRowIndex((i) => Math.min(i, Math.max(0, visibleFileRows.length - 1)));
  }, [visibleFileRows, fileTabs.activePath]);

  useEffect(() => {
    const prevPath = prevActivePathRef.current;
    if (prevPath) {
      tabViewsRef.current = rememberTabView(
        tabViewsRef.current,
        prevPath,
        viewStateRef.current,
      );
    }

    const nextPath = fileTabs.activePath;
    prevActivePathRef.current = nextPath;
    if (!nextPath) {
      setDiffScroll(0);
      setCursorLine(0);
      selectExtendArmedRef.current = false;
      setSelectionAnchor(null);
      setSelectionEnd(null);
      return;
    }

    const restored = recallTabView(tabViewsRef.current, nextPath);
    setCursorLine(restored.cursorLine);
    setDiffScroll(restored.diffScroll);
    selectExtendArmedRef.current = false;
    setSelectionAnchor(null);
    setSelectionEnd(null);
  }, [fileTabs.activePath]);

  useEffect(() => {
    tabViewsRef.current = pruneTabViews(
      tabViewsRef.current,
      new Set(fileTabs.tabs.map((t) => t.path)),
    );
  }, [fileTabs.tabs]);

  useEffect(() => {
    if (!selectedFile) {
      loadedDiffPathRef.current = null;
      setDisplayLines([]);
      setLoadingDiff(false);
      return;
    }

    let cancelled = false;
    // Same-path reload (watch refresh): keep the current lines visible so scroll
    // is not wiped by the Loading placeholder / empty-clamp. Only blank the pane
    // when switching to a different file.
    const pathChanged = loadedDiffPathRef.current !== selectedFile.path;
    if (pathChanged) {
      setLoadingDiff(true);
      setDisplayLines([]);
    }

    buildDisplayLines(selectedFile, snapshot.mode, snapshot.repoRoot)
      .then((lines) => {
        if (!cancelled) {
          loadedDiffPathRef.current = selectedFile.path;
          setDisplayLines(lines);
          setLoadingDiff(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setLoadingDiff(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // Depend on path/rawDiff/isBinary — not DiffFile identity. Every watch refresh
    // allocates new file objects; identity deps were reloading the pane (and
    // wiping scroll) whenever any file in the repo changed.
  }, [
    selectedFile?.path,
    selectedFile?.rawDiff,
    selectedFile?.isBinary,
    snapshot.mode,
    snapshot.repoRoot,
  ]);

  useEffect(() => {
    if (!selectedFile || selectedFile.isBinary) {
      setHighlightCache(null);
      return;
    }

    let cancelled = false;
    buildLineHighlightCache(selectedFile, snapshot.mode, snapshot.repoRoot)
      .then((cache) => {
        if (!cancelled) setHighlightCache(cache);
      })
      .catch(() => {
        if (!cancelled) setHighlightCache(null);
      });

    return () => {
      cancelled = true;
    };
  }, [
    selectedFile?.path,
    selectedFile?.rawDiff,
    selectedFile?.isBinary,
    snapshot.mode,
    snapshot.repoRoot,
  ]);

  const maxFileScroll = Math.max(0, visibleFileRows.length - fileListHeight);
  const maxDiffScroll = Math.max(0, diffWrapLayout.totalRows - diffHeight);

  useEffect(() => {
    const path = ensureFileVisibleRef.current;
    if (!path) return;
    const row = findRowIndexForPath(visibleFileRows, path);
    if (row < 0) return;
    ensureFileVisibleRef.current = null;
    setFileScroll((s) => {
      if (row < s) return row;
      if (row >= s + fileListHeight) {
        return Math.min(maxFileScroll, row - fileListHeight + 1);
      }
      return s;
    });
  }, [visibleFileRows, fileListHeight, maxFileScroll]);

  const fileSearchMatches = useMemo(() => {
    if (!searchQuery || !selectedFile) return [];
    return findLineMatches(displayLines, searchQuery, selectedFile.path);
  }, [displayLines, searchQuery, selectedFile]);

  const searchMatches =
    searchScope === 'file' ? fileSearchMatches : allSearchMatches;

  // Always derive from the open file's display lines so match wash stays
  // correct while all-files search is still loading / after expand changes.
  const currentFileSearchLines = useMemo(() => {
    if (!searchOpen || !searchQuery || !selectedFile) return undefined;
    return new Set(fileSearchMatches.map((match) => match.lineIndex));
  }, [fileSearchMatches, searchOpen, searchQuery, selectedFile]);

  const searchHitPaths = useMemo(() => {
    if (!searchOpen || searchScope !== 'all' || !searchQuery) return undefined;
    return new Set(allSearchMatches.map((match) => match.filePath));
  }, [allSearchMatches, searchOpen, searchQuery, searchScope]);

  const dirsWithSearchHits = useMemo(
    () => (searchHitPaths ? buildAncestorDirs(searchHitPaths) : undefined),
    [searchHitPaths],
  );

  const activeSearchLine =
    searchOpen &&
    searchQuery &&
    searchMatches.length > 0 &&
    selectedFile?.path === searchMatches[searchMatchIndex]?.filePath
      ? searchMatches[searchMatchIndex]?.lineIndex
      : undefined;

  useEffect(() => {
    if (!searchOpen || searchScope !== 'all' || !searchQuery) {
      allSearchMatchesQueryRef.current = null;
      setAllSearchMatches([]);
      setAllSearchLoading(false);
      return;
    }

    let cancelled = false;
    setAllSearchLoading(true);
    findAllFileMatches(
      treeFiles,
      snapshot.mode,
      snapshot.repoRoot,
      searchQuery,
    )
      .then((matches) => {
        if (!cancelled) {
          allSearchMatchesQueryRef.current = searchQuery;
          setAllSearchMatches(matches);
          setAllSearchLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          allSearchMatchesQueryRef.current = searchQuery;
          setAllSearchMatches([]);
          setAllSearchLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    searchOpen,
    searchScope,
    searchQuery,
    treeFiles,
    snapshot.mode,
    snapshot.repoRoot,
  ]);

  useEffect(() => {
    // Word-click sets an anchor; resolve it once matches are ready instead of
    // always resetting to the first hit.
    if (pendingSearchAnchorRef.current) return;
    setSearchMatchIndex(0);
  }, [searchQuery, searchScope]);

  useEffect(() => {
    setSearchMatchIndex((index) =>
      searchMatches.length === 0 ? 0 : Math.min(index, searchMatches.length - 1),
    );
  }, [searchMatches.length]);

  const scrollToLine = useCallback(
    (lineIndex: number) => {
      setCursorLine(lineIndex);
      const { start } = visualRowRangeForLine(diffWrapLayout, lineIndex);
      setDiffScroll(
        centeredScrollOffset(start, diffHeight, diffWrapLayout.totalRows),
      );
      setFocus('diff');
    },
    [diffHeight, diffWrapLayout],
  );

  const goToSearchMatch = useCallback(
    (match: SearchMatch | undefined) => {
      if (!match) return;

      if (match.filePath !== selectedFile?.path) {
        pendingSearchMatchRef.current = match;
        if (!snapshot.files.some((file) => file.path === match.filePath)) return;
        setCollapsedDirs((prev) => expandDirsForPath(prev, match.filePath));
        // Intentional: search jump pins so activePath stays the open-file source of truth.
        fileTabs.pin(match.filePath);
        setFocus('diff');
        return;
      }

      scrollToLine(match.lineIndex);
    },
    [fileTabs.pin, scrollToLine, selectedFile?.path, snapshot.files],
  );
  const goToSearchMatchRef = useRef(goToSearchMatch);
  goToSearchMatchRef.current = goToSearchMatch;

  const goToChangeLocation = useCallback(
    (location: ChangeLocation | null) => {
      if (!location) return;

      if (location.filePath !== selectedFile?.path) {
        pendingChangeJumpRef.current = location;
        if (!snapshot.files.some((file) => file.path === location.filePath)) {
          return;
        }
        setCollapsedDirs((prev) => expandDirsForPath(prev, location.filePath));
        fileTabs.pin(location.filePath);
        setFocus('diff');
        return;
      }

      scrollToLine(location.lineIndex);
    },
    [fileTabs.pin, scrollToLine, selectedFile?.path, snapshot.files],
  );

  const jumpChangeBlock = useCallback(
    (direction: 1 | -1) => {
      if (changeNavBusyRef.current) return;
      changeNavBusyRef.current = true;
      const find =
        direction === 1 ? findNextGlobalChangeBlock : findPrevGlobalChangeBlock;
      void find(
        filesInTreeOrder,
        snapshot.mode,
        snapshot.repoRoot,
        selectedFile?.path ?? null,
        cursorLine,
        displayLines,
      )
        .then((location) => {
          goToChangeLocation(location);
        })
        .catch((err) => {
          setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          changeNavBusyRef.current = false;
        });
    },
    [
      cursorLine,
      displayLines,
      filesInTreeOrder,
      goToChangeLocation,
      selectedFile?.path,
      snapshot.mode,
      snapshot.repoRoot,
    ],
  );

  const findLineIndexForComment = useCallback(
    (comment: ReviewComment, lines: DisplayLine[]): number => {
      for (let i = 0; i < lines.length; i++) {
        const target = resolveLineTarget(lines[i]!);
        if (
          target &&
          target.side === comment.side &&
          target.line === comment.line
        ) {
          return i;
        }
      }
      return -1;
    },
    [],
  );

  const goToReviewComment = useCallback(
    (comment: ReviewComment | undefined) => {
      if (!comment) return;
      setOverviewOpen(false);

      if (comment.path !== selectedFile?.path) {
        pendingReviewJumpRef.current = comment;
        if (!snapshot.files.some((file) => file.path === comment.path)) {
          setError(`File not in current diff: ${comment.path}`);
          return;
        }
        setCollapsedDirs((prev) => expandDirsForPath(prev, comment.path));
        fileTabs.pin(comment.path);
        setFocus('diff');
        return;
      }

      const index = findLineIndexForComment(comment, displayLines);
      if (index < 0) {
        setError(`Line L${comment.line} (${comment.side}) not visible in diff`);
        return;
      }
      scrollToLine(index);
    },
    [
      displayLines,
      fileTabs.pin,
      findLineIndexForComment,
      scrollToLine,
      selectedFile?.path,
      snapshot.files,
    ],
  );

  useEffect(() => {
    const pending = pendingReviewJumpRef.current;
    if (!pending || loadingDiff) return;
    if (selectedFile?.path !== pending.path || displayLines.length === 0) return;
    pendingReviewJumpRef.current = null;
    const index = findLineIndexForComment(pending, displayLines);
    if (index < 0) {
      setError(`Line L${pending.line} (${pending.side}) not visible in diff`);
      return;
    }
    scrollToLine(index);
  }, [
    displayLines,
    findLineIndexForComment,
    loadingDiff,
    scrollToLine,
    selectedFile?.path,
  ]);

  const quitApp = useCallback(() => {
    const session = reviewSessionRef.current;
    // Publish review payload before async persist/exit so clipboard copy
    // still runs if unmount races ahead of the finally callback.
    onQuitReviewRef.current?.({
      terminal: formatReviewTerminal(session),
      plain: compileReview(session),
    });
    void persistSession(reviewPathRef.current, session)
      .catch(() => {
        /* best-effort; still quit */
      })
      .finally(() => {
        exit();
      });
  }, [exit]);

  const openCommentEditor = useCallback(() => {
    if (!selectedFile) {
      setError('Select a file to comment');
      return;
    }
    const start = selectedRange ? selectedRange[0] : cursorLine;
    const end = selectedRange ? selectedRange[1] : cursorLine;
    const target = resolveRangeTarget(displayLines, start, end);
    if (!target) {
      setError('Cannot comment on this line');
      return;
    }
    const existing = findComment(
      reviewSessionRef.current,
      selectedFile.path,
      target.side,
      target.line,
      target.endLine,
    );
    setCommentDraft(existing?.body ?? '');
    setCommentEditing(Boolean(existing));
    setCommentOpen(true);
    setSearchOpen(false);
    setGoToLineOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setOverviewOpen(false);
    setThemeMenuOpen(false);
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setError(null);
  }, [cursorLine, displayLines, selectedFile, selectedRange]);

  const openGoToLine = useCallback(() => {
    if (!selectedFile || displayLines.length === 0) {
      setError('Select a file to go to a line');
      return;
    }
    setGoToLineDraft('');
    setGoToLineOpen(true);
    setCommentOpen(false);
    setSearchOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setOverviewOpen(false);
    setThemeMenuOpen(false);
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setError(null);
  }, [displayLines.length, selectedFile]);

  const openThemeMenu = useCallback(() => {
    setThemeMenuOpen(true);
    setThemeMenuIndex(0);
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setCommentOpen(false);
    setGoToLineOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setOverviewOpen(false);
    setSearchOpen(false);
  }, []);

  const openAppearancePicker = useCallback(() => {
    const index = Math.max(
      0,
      APPEARANCE_MODES.findIndex((m) => m.id === appearance),
    );
    setAppearancePickerSaved(appearance);
    setAppearancePickerIndex(index);
    setAppearancePickerOpen(true);
    setThemeMenuOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setCommentOpen(false);
    setGoToLineOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setOverviewOpen(false);
    setSearchOpen(false);
  }, [appearance]);

  const openBgPicker = useCallback(() => {
    const index = Math.max(
      0,
      DIFF_BG_PALETTES.findIndex((p) => p.id === diffBgPaletteId),
    );
    setBgPickerSavedId(diffBgPaletteId);
    setBgPickerIndex(index);
    setBgPickerOpen(true);
    setThemeMenuOpen(false);
    setAppearancePickerOpen(false);
    setHlPickerOpen(false);
    setCommentOpen(false);
    setGoToLineOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setOverviewOpen(false);
    setSearchOpen(false);
  }, [diffBgPaletteId]);

  const openHlPicker = useCallback(() => {
    const index = Math.max(
      0,
      HIGHLIGHT_SCHEMAS.findIndex((s) => s.id === highlightSchemaId),
    );
    setHlPickerSavedId(highlightSchemaId);
    setHlPickerIndex(index);
    setHlPickerOpen(true);
    setThemeMenuOpen(false);
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setCommentOpen(false);
    setGoToLineOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setOverviewOpen(false);
    setSearchOpen(false);
  }, [highlightSchemaId]);

  const returnToThemeMenu = useCallback(() => {
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setThemeMenuOpen(true);
  }, []);

  const copyAgentFileRef = useCallback(() => {
    if (!selectedFile) {
      setNotice(null);
      setError('Select a file to copy a ref');
      return;
    }

    const start = selectedRange ? selectedRange[0] : cursorLine;
    const end = selectedRange ? selectedRange[1] : cursorLine;
    const target = resolveRangeTarget(displayLines, start, end);
    if (!target) {
      setNotice(null);
      setError(
        displayLines.length === 0
          ? 'No diff lines to reference'
          : 'Cannot reference this row',
      );
      return;
    }

    const ref = formatAgentFileRef(
      selectedFile.path,
      target.line,
      target.endLine,
    );
    void copyToClipboard(ref).then((ok) => {
      if (ok) {
        setError(null);
        setNotice(`Copied ${ref}`);
      } else {
        setNotice(null);
        setError(`Could not copy to clipboard.${clipboardInstallHint()}`);
      }
    });
  }, [cursorLine, displayLines, selectedFile, selectedRange]);

  const copySelectedDiffText = useCallback(() => {
    if (!selectedFile) {
      setNotice(null);
      setError('Select a file to copy');
      return;
    }
    if (displayLines.length === 0) {
      setNotice(null);
      setError('No diff lines to copy');
      return;
    }

    const start = selectedRange ? selectedRange[0] : cursorLine;
    const end = selectedRange ? selectedRange[1] : cursorLine;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    if (lo < 0 || hi >= displayLines.length) {
      setNotice(null);
      setError('No text to copy');
      return;
    }

    const text = formatSelectedDiffText(displayLines, start, end);
    const lineCount = hi - lo + 1;
    void copyToClipboard(text).then((ok) => {
      if (ok) {
        setError(null);
        setNotice(
          lineCount === 1 ? 'Copied 1 line' : `Copied ${lineCount} lines`,
        );
      } else {
        setNotice(null);
        setError(`Could not copy to clipboard.${clipboardInstallHint()}`);
      }
    });
  }, [cursorLine, displayLines, selectedFile, selectedRange]);

  const copyReviewToClipboard = useCallback(() => {
    const plain = compileReview(reviewSessionRef.current);
    if (!plain) {
      setNotice(null);
      setError('No review comments to copy');
      return;
    }
    void copyToClipboard(plain).then((ok) => {
      if (ok) {
        setError(null);
        setNotice('Copied review to clipboard');
      } else {
        setNotice(null);
        setError(`Could not copy to clipboard.${clipboardInstallHint()}`);
      }
    });
  }, []);

  const removeOverviewComment = useCallback(() => {
    const comment = sortedReviewComments[overviewIndex];
    if (!comment) return;
    setReviewSession((session) => {
      const next = removeComment(session, comment.id);
      reviewSessionRef.current = next;
      return next;
    });
    setCommentFreshness((prev) => {
      if (!prev.has(comment.id)) return prev;
      const next = new Map(prev);
      next.delete(comment.id);
      return next;
    });
    setError(null);
    setNotice(`Removed comment on ${comment.path}:${comment.line}`);
  }, [overviewIndex, sortedReviewComments]);

  const openPathInEditor = useCallback(
    async (absPath: string, line?: number) => {
      if (editorOpenRef.current) return;

      editorOpenRef.current = true;
      setError(null);
      setNotice(null);

      // Hand the TTY to $EDITOR (exits alternate screen / raw mode), then restore.
      let result: Awaited<ReturnType<typeof runExternalEditor>> | undefined;
      await suspendTerminal(async () => {
        result = await runExternalEditor({
          filePath: absPath,
          line,
          onBeforeSpawn: () => {
            stdout.write(DISABLE_MOUSE);
          },
          // Re-enable only after Ink re-enters the alt screen (below). Enabling
          // here is often lost when the host swaps buffers on resume.
        });
      });

      editorOpenRef.current = false;
      // Alt screen is back; re-assert mouse so clicks do not become text selection.
      stdout.write(ENABLE_MOUSE);

      if (result && !result.ok) {
        setNotice(null);
        setError(result.error);
      }

      // Remount root after suspend redraw, then reload in case the file changed.
      setScreenEpoch((n) => n + 1);
      await refresh();
    },
    [refresh, stdout, suspendTerminal],
  );

  const openInExternalEditor = useCallback(async () => {
    if (editorOpenRef.current) return;

    if (!selectedFile) {
      setNotice(null);
      setError('Select a file to edit');
      return;
    }
    if (selectedFile.isBinary) {
      setNotice(null);
      setError('Cannot edit a binary file');
      return;
    }
    if (selectedFile.status === 'deleted') {
      setNotice(null);
      setError('Cannot edit a deleted file');
      return;
    }

    const absPath = join(snapshot.repoRoot, selectedFile.path);
    try {
      await access(absPath);
    } catch {
      setNotice(null);
      setError(`File not found: ${selectedFile.path}`);
      return;
    }

    await openPathInEditor(
      absPath,
      workingTreeLineForEdit(displayLines[cursorLine]),
    );
  }, [
    cursorLine,
    displayLines,
    openPathInEditor,
    selectedFile,
    snapshot.repoRoot,
  ]);

  const openPathInDefaultApp = useCallback(
    async (relPath: string) => {
      const absPath = join(snapshot.repoRoot, relPath);
      try {
        await access(absPath);
      } catch {
        setNotice(null);
        setError(`Path not found: ${relPath}`);
        return;
      }

      setError(null);
      const result = await openExternal(absPath);
      if (!result.ok) {
        setNotice(null);
        setError(result.error);
      }
    },
    [snapshot.repoRoot],
  );

  const openInDefaultApp = useCallback(async () => {
    // Files-pane highlight can be a folder; selectedFile is the active tab only.
    if (focus === 'files') {
      const row = visibleFileRows[fileRowIndex];
      if (row?.node.kind === 'dir') {
        await openPathInDefaultApp(row.node.path);
        return;
      }
      if (row?.node.kind === 'file') {
        if (row.node.file?.status === 'deleted') {
          setNotice(null);
          setError('Cannot open a deleted file');
          return;
        }
        await openPathInDefaultApp(row.node.path);
        return;
      }
    }

    if (!selectedFile) {
      setNotice(null);
      setError('Select a file or folder to open');
      return;
    }
    if (selectedFile.status === 'deleted') {
      setNotice(null);
      setError('Cannot open a deleted file');
      return;
    }
    await openPathInDefaultApp(selectedFile.path);
  }, [
    fileRowIndex,
    focus,
    openPathInDefaultApp,
    selectedFile,
    visibleFileRows,
  ]);

  const contextMenuItems: ReadonlyArray<ContextMenuItem> = contextMenu
    ? contextMenu.kind === 'dir'
      ? DIR_CONTEXT_MENU_ITEMS
      : FILE_CONTEXT_MENU_ITEMS
    : DIR_CONTEXT_MENU_ITEMS;

  const fileActionPromptOpen =
    newFileOpen ||
    renameTarget !== null ||
    deleteConfirm !== null ||
    commitOpen;
  const actionTargetPath = renameTarget?.path
    ?? deleteConfirm?.path
    ?? (newFileOpen ? newFileDirPath : null);

  const dismissOverlaysForPrompt = useCallback(() => {
    setContextMenu(null);
    setCommentOpen(false);
    setGoToLineOpen(false);
    setCommitOpen(false);
    setCommitDraft('');
    setCommitCaret(0);
    setCommitBusy(false);
    setSearchOpen(false);
    setOverviewOpen(false);
    setThemeMenuOpen(false);
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setError(null);
  }, []);

  const focusActionTargetRow = useCallback(
    (path: string) => {
      setFocus('files');
      ensureFileVisibleRef.current = path;
      const idx = findRowIndexForNodePath(visibleFileRows, path);
      if (idx >= 0) setFileRowIndex(idx);
    },
    [visibleFileRows],
  );

  const openNewFilePrompt = useCallback(
    (dirPath: string) => {
      dismissOverlaysForPrompt();
      setDeleteConfirm(null);
      setRenameTarget(null);
      setNewFileDirPath(dirPath);
      setNewFileDraft('');
      setNewFileCaret(0);
      setNewFileOpen(true);
      focusActionTargetRow(dirPath);
    },
    [dismissOverlaysForPrompt, focusActionTargetRow],
  );

  const openRenamePrompt = useCallback(
    (kind: 'file' | 'dir', path: string) => {
      dismissOverlaysForPrompt();
      setDeleteConfirm(null);
      setNewFileOpen(false);
      setRenameTarget({ kind, path });
      const name = basename(path);
      setRenameDraft(name);
      setRenameCaret(name.length);
      focusActionTargetRow(path);
    },
    [dismissOverlaysForPrompt, focusActionTargetRow],
  );

  const applyRenameField = useCallback((next: TextFieldState) => {
    setRenameDraft(next.text);
    setRenameCaret(next.caret);
  }, []);

  const applyCommitField = useCallback((next: TextFieldState) => {
    setCommitDraft(next.text);
    setCommitCaret(next.caret);
  }, []);

  const openCommitDialog = useCallback(() => {
    if (commitBusy) return;
    dismissOverlaysForPrompt();
    setDeleteConfirm(null);
    setNewFileOpen(false);
    setRenameTarget(null);
    setCommitDraft('');
    setCommitCaret(0);
    setCommitOpen(true);
    setNotice(null);
  }, [commitBusy, dismissOverlaysForPrompt]);

  const submitCommit = useCallback(async () => {
    if (commitBusy) return;
    const message = commitDraft;
    if (!message.trim()) {
      setNotice(null);
      setError('Commit message is empty');
      return;
    }
    setCommitBusy(true);
    setError(null);
    try {
      const result = await commitAll(snapshot.repoRoot, message);
      if (!result.ok) {
        setNotice(null);
        setError(result.error);
        return;
      }
      setCommitOpen(false);
      setCommitDraft('');
      setCommitCaret(0);
      setNotice(result.summary);
      await refresh();
    } finally {
      setCommitBusy(false);
    }
  }, [commitBusy, commitDraft, refresh, snapshot.repoRoot]);

  const applyNewFileField = useCallback((next: TextFieldState) => {
    setNewFileDraft(next.text);
    setNewFileCaret(next.caret);
  }, []);

  const openDeleteConfirm = useCallback(
    (kind: 'file' | 'dir', path: string) => {
      dismissOverlaysForPrompt();
      setNewFileOpen(false);
      setRenameTarget(null);
      setDeleteConfirm({ kind, path });
      focusActionTargetRow(path);
    },
    [dismissOverlaysForPrompt, focusActionTargetRow],
  );

  /** Open the dir/file action menu near an SGR (1-based) point. */
  const openRowContextMenu = useCallback(
    (
      kind: 'dir' | 'file',
      path: string,
      clickX: number,
      clickY: number,
      rowIndex?: number,
    ) => {
      const items =
        kind === 'dir' ? DIR_CONTEXT_MENU_ITEMS : FILE_CONTEXT_MENU_ITEMS;
      const origin = clampContextMenuOrigin(
        clickX,
        clickY,
        columns,
        rows,
        contextMenuWidth(items),
        contextMenuHeight(items),
      );
      if (rowIndex !== undefined) {
        setFileRowIndex(rowIndex);
      }
      setFocus('files');
      setContextMenu({
        kind,
        path,
        left: origin.left,
        top: origin.top,
      });
      setContextMenuIndex(0);
      setDeleteConfirm(null);
      setRenameTarget(null);
      setNewFileOpen(false);
      setError(null);
    },
    [columns, rows],
  );

  const applyContextMenuItem = useCallback(
    (itemId: string | undefined, path: string) => {
      if (itemId === 'open') {
        void openPathInDefaultApp(path);
      } else if (itemId === 'new-file') {
        openNewFilePrompt(path);
      } else if (itemId === 'rename-file') {
        openRenamePrompt('file', path);
      } else if (itemId === 'rename-folder') {
        openRenamePrompt('dir', path);
      } else if (itemId === 'delete-file') {
        openDeleteConfirm('file', path);
      } else if (itemId === 'delete-folder') {
        openDeleteConfirm('dir', path);
      }
    },
    [
      openDeleteConfirm,
      openNewFilePrompt,
      openPathInDefaultApp,
      openRenamePrompt,
    ],
  );

  const confirmContextMenu = useCallback(() => {
    if (!contextMenu) return;
    const item = contextMenuItems[contextMenuIndex];
    const path = contextMenu.path;
    setContextMenu(null);
    applyContextMenuItem(item?.id, path);
  }, [
    applyContextMenuItem,
    contextMenu,
    contextMenuIndex,
    contextMenuItems,
  ]);

  const submitNewFile = useCallback(async () => {
    const dirPath = newFileDirPath;
    const draft = newFileDraft;
    setNewFileOpen(false);
    setNewFileDraft('');

    const resolved = resolveNewFilePath(snapshot.repoRoot, dirPath, draft);
    if (!resolved.ok) {
      setNotice(null);
      setError(resolved.error);
      return;
    }

    try {
      await createEmptyFile(resolved.absPath);
    } catch (err) {
      setNotice(null);
      setError(createEmptyFileErrorMessage(err));
      return;
    }

    setError(null);
    await refresh();
    setCollapsedDirs((prev) => expandDirsForPath(prev, resolved.relPath));
    ensureFileVisibleRef.current = resolved.relPath;
    syncFileRowToActiveRef.current = true;
    fileTabs.preview(resolved.relPath);
    setFocus('files');
  }, [
    fileTabs.preview,
    newFileDirPath,
    newFileDraft,
    refresh,
    snapshot.repoRoot,
  ]);

  const submitRename = useCallback(async () => {
    const target = renameTarget;
    const draft = renameDraft;
    setRenameTarget(null);
    setRenameDraft('');
    if (!target) return;

    const resolved = resolveRenameInPlace(
      snapshot.repoRoot,
      target.path,
      draft,
    );
    if (!resolved.ok) {
      setNotice(null);
      setError(resolved.error);
      return;
    }

    try {
      await renamePath(resolved.fromAbs, resolved.toAbs);
    } catch (err) {
      setNotice(null);
      setError(renamePathErrorMessage(err));
      return;
    }

    setError(null);
    setNotice(`Renamed to ${resolved.toRel}`);
    fileTabs.remap(resolved.fromRel, resolved.toRel);
    setCollapsedDirs((prev) => {
      const next = new Set<string>();
      for (const p of prev) {
        next.add(remapPathPrefix(p, resolved.fromRel, resolved.toRel));
      }
      return expandDirsForPath(next, resolved.toRel);
    });
    const remapped = new Map<string, TabViewState>();
    for (const [path, view] of tabViewsRef.current) {
      remapped.set(
        remapPathPrefix(path, resolved.fromRel, resolved.toRel),
        view,
      );
    }
    tabViewsRef.current = remapped;
    ensureFileVisibleRef.current = resolved.toRel;
    syncFileRowToActiveRef.current = true;
    setFocus('files');
    await refresh();
  }, [fileTabs, refresh, renameDraft, renameTarget, snapshot.repoRoot]);

  const submitDelete = useCallback(async () => {
    const target = deleteConfirm;
    setDeleteConfirm(null);
    if (!target) return;

    const resolved = resolveRepoFilePath(snapshot.repoRoot, target.path);
    if (!resolved.ok) {
      setNotice(null);
      setError(resolved.error);
      return;
    }

    try {
      if (target.kind === 'dir') {
        await deleteFolderAtPath(resolved.absPath);
      } else {
        await deleteFileAtPath(resolved.absPath);
      }
    } catch (err) {
      setNotice(null);
      setError(deleteFileErrorMessage(err));
      return;
    }

    setError(null);
    setNotice(`Deleted ${resolved.relPath}`);
    if (target.kind === 'dir') {
      fileTabs.closeUnder(resolved.relPath);
      setCollapsedDirs((prev) => {
        const next = new Set<string>();
        for (const p of prev) {
          if (!pathIsUnder(p, resolved.relPath)) next.add(p);
        }
        return next;
      });
    } else if (fileTabs.tabs.some((t) => t.path === resolved.relPath)) {
      fileTabs.close(resolved.relPath);
    }
    setFocus('files');
    await refresh();
  }, [deleteConfirm, fileTabs, refresh, snapshot.repoRoot]);

  const submitGoToLine = useCallback(() => {
    const trimmed = goToLineDraft.trim();
    setGoToLineOpen(false);
    setGoToLineDraft('');
    if (!trimmed) return;

    const lineNo = Number.parseInt(trimmed, 10);
    if (!Number.isFinite(lineNo) || lineNo < 1) {
      setError('Enter a positive line number');
      return;
    }

    const index = findDisplayLineIndexByNumber(displayLines, lineNo);
    if (index < 0) {
      setError(`Line ${lineNo} not visible in diff`);
      return;
    }
    setError(null);
    scrollToLine(index);
  }, [displayLines, goToLineDraft, scrollToLine]);

  const saveCommentDraft = useCallback(() => {
    if (!selectedFile) {
      setCommentOpen(false);
      return;
    }
    const start = selectedRange ? selectedRange[0] : cursorLine;
    const end = selectedRange ? selectedRange[1] : cursorLine;
    const target = resolveRangeTarget(displayLines, start, end);
    if (!target) {
      setCommentOpen(false);
      return;
    }
    setReviewSession((session) => {
      const next = upsertComment(session, {
        path: selectedFile.path,
        side: target.side,
        line: target.line,
        endLine: target.endLine,
        body: commentDraft,
        snippet: target.snippet,
        otherLine: target.otherLine,
      });
      // Eager ref update so quit before re-render still sees the new comment.
      reviewSessionRef.current = next;
      return next;
    });
    setCommentOpen(false);
    setCommentDraft('');
  }, [commentDraft, cursorLine, displayLines, selectedFile, selectedRange]);

  useEffect(() => {
    const pending = pendingSearchMatchRef.current;
    if (!pending || loadingDiff) return;
    if (selectedFile?.path !== pending.filePath || displayLines.length === 0) return;
    pendingSearchMatchRef.current = null;
    scrollToLine(pending.lineIndex);
  }, [displayLines, loadingDiff, scrollToLine, selectedFile?.path]);

  useEffect(() => {
    const pending = pendingChangeJumpRef.current;
    if (!pending || loadingDiff) return;
    if (selectedFile?.path !== pending.filePath || displayLines.length === 0) return;
    pendingChangeJumpRef.current = null;
    scrollToLine(pending.lineIndex);
  }, [displayLines, loadingDiff, scrollToLine, selectedFile?.path]);

  // Jump only when search navigation state changes — not when the open file
  // changes (mouse/tab file picks while Find is open must stick).
  useEffect(() => {
    if (!searchOpen || !searchQuery) return;
    if (searchScope === 'all' && allSearchLoading) return;
    if (pendingSearchMatchRef.current) return;

    const anchor = pendingSearchAnchorRef.current;
    if (anchor) {
      // All-files hits can lag a frame behind the query; wait until they match.
      if (
        searchScope === 'all' &&
        allSearchMatchesQueryRef.current !== searchQuery
      ) {
        return;
      }
      const index = findMatchIndex(
        searchMatches,
        anchor.filePath,
        anchor.lineIndex,
      );
      pendingSearchAnchorRef.current = null;
      setSearchMatchIndex(index >= 0 ? index : 0);
      // Word-click: stay on the clicked occurrence (already under the cursor).
      return;
    }

    if (searchMatches.length === 0) return;
    const match = searchMatches[searchMatchIndex];
    if (!match) return;
    // Index landed on the line we're already viewing — don't re-center.
    if (
      match.filePath === selectedPathRef.current &&
      match.lineIndex === viewStateRef.current.cursorLine
    ) {
      return;
    }
    goToSearchMatchRef.current(match);
  }, [
    allSearchLoading,
    searchMatchIndex,
    searchMatches,
    searchOpen,
    searchQuery,
    searchScope,
  ]);

  useEffect(() => {
    // While a new file is loading (or lines still belong to the previous path),
    // do not clamp away scroll/cursor restored from tabViews; re-clamp once the
    // matching lines arrive. Also skip while lines are empty — clamping to
    // maxDiffScroll=0 was wiping scroll on brief redraws.
    if (loadingDiff || displayLines.length === 0) return;
    if (
      selectedFile &&
      loadedDiffPathRef.current !== null &&
      loadedDiffPathRef.current !== selectedFile.path
    ) {
      return;
    }
    setFileScroll((s) => Math.min(s, maxFileScroll));
    setDiffScroll((s) => Math.min(s, maxDiffScroll));
    setCursorLine((c) =>
      Math.min(c, Math.max(0, displayLines.length - 1)),
    );
  }, [
    displayLines.length,
    loadingDiff,
    maxFileScroll,
    maxDiffScroll,
    selectedFile?.path,
  ]);

  // Keep per-tab scroll/cursor warm so a redraw/restore never falls back to 0
  // after the user has already scrolled the current file.
  useEffect(() => {
    const path = fileTabs.activePath;
    if (!path || loadingDiff || displayLines.length === 0) return;
    if (loadedDiffPathRef.current !== path) return;
    tabViewsRef.current = rememberTabView(tabViewsRef.current, path, {
      cursorLine,
      diffScroll,
    });
  }, [
    cursorLine,
    diffScroll,
    displayLines.length,
    fileTabs.activePath,
    loadingDiff,
  ]);

  const selectFileRow = useCallback(
    (nextRow: number, openDiff = false) => {
      if (nextRow < 0 || nextRow >= visibleFileRows.length) return;
      setFocus(openDiff ? 'diff' : 'files');
      setFileRowIndex(nextRow);
      const row = visibleFileRows[nextRow];
      if (row?.node.kind === 'file') {
        fileTabs.preview(row.node.path);
      }
    },
    [fileTabs.preview, visibleFileRows],
  );

  const openSearch = useCallback((scope: SearchScope, query = '') => {
    setSearchScope(scope);
    setSearchOpen(true);
    setSearchQuery(query);
    setSearchMatchIndex(0);
    setAllSearchMatches([]);
    setGoToLineOpen(false);
    setNewFileOpen(false);
    setDeleteConfirm(null);
    setRenameTarget(null);
    setContextMenu(null);
    setCommentOpen(false);
    setThemeMenuOpen(false);
    setAppearancePickerOpen(false);
    setBgPickerOpen(false);
    setHlPickerOpen(false);
    setFocus('diff');
  }, []);

  const searchWord = useCallback(
    (word: string, anchor?: SearchMatch) => {
      if (anchor) pendingSearchAnchorRef.current = anchor;
      if (searchOpen) {
        setSearchQuery(word);
        return;
      }
      openSearch('file', word);
    },
    [openSearch, searchOpen],
  );

  const handleMouseEvent = useCallback(
    (event: MouseEvent) => {
      if (editorOpenRef.current) return;
      // Bottom-bar file actions own the UI until Enter/Esc.
      if (fileActionPromptOpen) return;
      if (event.kind === 'wheel') {
        const delta =
          event.direction === 'down' ? WHEEL_SCROLL_LINES : -WHEEL_SCROLL_LINES;

        if (
          event.x >= 1 &&
          event.x <= filePaneWidth &&
          event.y >= 1 + fileHeaderHeight &&
          event.y <= fileHeaderHeight + fileListHeight
        ) {
          setFocus('files');
          setFileScroll((s) => Math.max(0, Math.min(maxFileScroll, s + delta)));
          return;
        }

        if (
          event.x > filePaneWidth &&
          event.y >= 1 + tabBarHeight &&
          event.y <= contentHeight
        ) {
          setFocus('diff');
          setDiffScroll((s) => Math.max(0, Math.min(maxDiffScroll, s + delta)));
        }
        return;
      }

      if (event.kind === 'release') {
        scrollbarDragRef.current = false;
        splitDragRef.current = false;
        selectionDragRef.current = false;
        return;
      }

      if (event.kind === 'drag') {
        if (splitDragRef.current) {
          setFilePaneWidthUser(clampFilePaneWidth(event.x, columns));
          return;
        }
        if (selectionDragRef.current && displayLines.length > 0) {
          const visualRow = event.y - 1 - tabBarHeight + diffScroll;
          const lineIndex = logicalLineAtVisualRow(diffWrapLayout, visualRow);
          if (lineIndex >= 0 && lineIndex < displayLines.length) {
            setFocus('diff');
            setSelectionEnd(lineIndex);
            setCursorLine(lineIndex);
            const { start, end } = visualRowRangeForLine(
              diffWrapLayout,
              lineIndex,
            );
            setDiffScroll((s) =>
              scrollToShowRange(s, start, end, diffHeight, maxDiffScroll),
            );
          }
          return;
        }
        if (!scrollbarDragRef.current || displayLines.length === 0) return;
        const diffLocalY = event.y - tabBarHeight;
        const trackRow = Math.max(0, Math.min(diffHeight - 1, diffLocalY - 1));
        const offset = scrollOffsetFromTrackRow(
          trackRow,
          diffHeight,
          diffWrapLayout.totalRows,
          diffHeight,
        );
        setFocus('diff');
        setDiffScroll(Math.max(0, Math.min(maxDiffScroll, offset)));
        return;
      }

      if (event.kind !== 'click') return;

      // A fresh press ends any stuck drag (missed/nonstandard release).
      scrollbarDragRef.current = false;
      splitDragRef.current = false;
      selectionDragRef.current = false;

      if (contextMenu) {
        const items =
          contextMenu.kind === 'dir'
            ? DIR_CONTEXT_MENU_ITEMS
            : FILE_CONTEXT_MENU_ITEMS;
        const menuWidth = contextMenuWidth(items);
        const menuHeight = contextMenuHeight(items);
        const origin = { left: contextMenu.left, top: contextMenu.top };
        if (event.button === 0) {
          const itemIndex = contextMenuItemAtClick(
            event.x,
            event.y,
            origin,
            items.length,
            menuWidth,
          );
          if (itemIndex >= 0) {
            setContextMenuIndex(itemIndex);
            const path = contextMenu.path;
            setContextMenu(null);
            applyContextMenuItem(items[itemIndex]?.id, path);
            return;
          }
          if (isContextMenuHit(event.x, event.y, origin, menuWidth, menuHeight)) {
            return;
          }
          setContextMenu(null);
          return;
        }
      }

      if (event.button === 2) {
        if (
          overviewOpen ||
          leftPickerOpen ||
          fileActionPromptOpen ||
          commentOpen ||
          goToLineOpen ||
          searchOpen
        ) {
          return;
        }
        if (
          filePaneWidth > 0 &&
          event.x >= 1 &&
          event.x <= filePaneWidth &&
          event.y >= 1 + fileHeaderHeight &&
          event.y <= fileHeaderHeight + fileListHeight
        ) {
          const rowIndex = event.y - 1 - fileHeaderHeight + fileScroll;
          if (rowIndex >= 0 && rowIndex < visibleFileRows.length) {
            const row = visibleFileRows[rowIndex];
            if (row?.node.kind === 'dir' || row?.node.kind === 'file') {
              openRowContextMenu(
                row.node.kind,
                row.node.path,
                event.x,
                event.y,
                rowIndex,
              );
              return;
            }
          }
        }
        if (contextMenu) setContextMenu(null);
        return;
      }

      if (event.button !== 0) return;

      if (
        !overviewOpen &&
        !leftPickerOpen &&
        !contextMenu &&
        filePaneWidth > 0 &&
        isSplitBorderHit(event.x, event.y, filePaneWidth, contentHeight)
      ) {
        splitDragRef.current = true;
        setFilePaneWidthUser(clampFilePaneWidth(event.x, columns));
        return;
      }

      const diffLocalY = event.y - tabBarHeight;
      if (
        event.y >= 1 + tabBarHeight &&
        isScrollBarHit(event.x, diffLocalY, scrollBarLayout)
      ) {
        scrollbarDragRef.current = true;
        const trackRow = Math.max(0, Math.min(diffHeight - 1, diffLocalY - 1));
        const offset = scrollOffsetFromTrackRow(
          trackRow,
          diffHeight,
          diffWrapLayout.totalRows,
          diffHeight,
        );
        setFocus('diff');
        setDiffScroll(Math.max(0, Math.min(maxDiffScroll, offset)));
        return;
      }

      if (
        !overviewOpen &&
        !leftPickerOpen &&
        filePaneWidth > 0 &&
        event.x >= 1 &&
        event.x <= filePaneWidth &&
        event.y === 1
      ) {
        if (hitTestRepoMode(filePaneWidth, event.x - 1)) {
          setShowUnedited((show) => !show);
          syncFileRowToActiveRef.current = true;
          setFocus('files');
        }
        return;
      }

      if (
        event.x > filePaneWidth &&
        event.x <= filePaneWidth + diffPaneWidth &&
        event.y === 1
      ) {
        const x = event.x - filePaneWidth - 1;
        const hit = hitTestTab(layoutTabBar(fileTabs.tabs, diffPaneWidth), x);
        if (!hit) return;

        if (hit.close) {
          fileTabs.close(hit.path);
          return;
        }

        const tab = fileTabs.tabs.find((t) => t.path === hit.path);
        const { state, isDouble } = registerClick(
          doubleClickRef.current,
          `tab:${hit.path}`,
          Date.now(),
        );
        doubleClickRef.current = state;

        if (isDouble && tab && !tab.pinned) {
          fileTabs.pin(hit.path);
        } else {
          fileTabs.activate(hit.path);
        }

        setCollapsedDirs((prev) => expandDirsForPath(prev, hit.path));
        ensureFileVisibleRef.current = hit.path;
        setFocus('diff');
        return;
      }

      if (
        event.x > filePaneWidth &&
        event.x <= filePaneWidth + diffPaneWidth &&
        event.y >= 1 + tabBarHeight &&
        event.y <= contentHeight
      ) {
        setFocus('diff');
        if (displayLines.length === 0 || diffWrapLayout.totalRows === 0) return;
        const visualRow = event.y - 1 - tabBarHeight + diffScroll;
        const lineIndex = logicalLineAtVisualRow(diffWrapLayout, visualRow);
        if (lineIndex < 0 || lineIndex >= displayLines.length) return;
        selectionDragRef.current = true;
        selectExtendArmedRef.current = false;
        setLineSelection(lineIndex);
        setCursorLine(lineIndex);

        const line = displayLines[lineIndex];
        if (!line || !isSearchableLine(line)) return;

        const paneX = event.x - filePaneWidth - 1;
        const { contentWidth } = diffWrapLayout;
        const contentCol = paneX - DIFF_GUTTER_WIDTH;
        if (contentCol < 0 || contentCol >= contentWidth) return;

        const { start } = visualRowRangeForLine(diffWrapLayout, lineIndex);
        const wrapRow = visualRow - start;
        const charIndex = wrapSegmentOffset(wrapRow, contentWidth) + contentCol;
        if (charIndex < 0 || charIndex >= line.content.length) return;

        const hit = wordAtColumn(line.content, charIndex);
        if (!hit) return;

        const { state, isDouble } = registerClick(
          doubleClickRef.current,
          `word:${lineIndex}:${hit.start}`,
          Date.now(),
        );
        doubleClickRef.current = state;
        if (isDouble) {
          if (selectedFile) {
            searchWord(hit.word, {
              filePath: selectedFile.path,
              lineIndex,
            });
          } else {
            searchWord(hit.word);
          }
        }
        return;
      }

      if (
        event.x < 1 ||
        event.x > filePaneWidth ||
        event.y < 1 + fileHeaderHeight ||
        event.y > fileHeaderHeight + fileListHeight
      ) {
        return;
      }

      const rowIndex = event.y - 1 - fileHeaderHeight + fileScroll;
      if (rowIndex < 0 || rowIndex >= visibleFileRows.length) return;

      const row = visibleFileRows[rowIndex];
      if (!row) return;

      clearLineSelection();

      if (row.node.kind === 'dir') {
        setFocus('files');
        setFileRowIndex(rowIndex);
        setCollapsedDirs((prev) => toggleDirCollapsed(prev, row.node.path));
        return;
      }

      selectFileRow(rowIndex, true);
      const { state, isDouble } = registerClick(
        doubleClickRef.current,
        `file:${row.node.path}`,
        Date.now(),
      );
      doubleClickRef.current = state;
      if (isDouble) {
        fileTabs.pin(row.node.path);
        setFocus('diff');
      }
    },
    [
      applyContextMenuItem,
      clearLineSelection,
      columns,
      commentOpen,
      contentHeight,
      contextMenu,
      diffHeight,
      diffPaneWidth,
      diffScroll,
      diffWrapLayout,
      displayLines,
      fileActionPromptOpen,
      fileHeaderHeight,
      fileListHeight,
      filePaneWidth,
      fileScroll,
      fileTabs.activate,
      fileTabs.close,
      fileTabs.pin,
      fileTabs.tabs,
      goToLineOpen,
      leftPickerOpen,
      maxDiffScroll,
      maxFileScroll,
      openRowContextMenu,
      overviewOpen,
      rows,
      scrollBarLayout,
      searchOpen,
      searchWord,
      selectedFile,
      selectFileRow,
      setLineSelection,
      tabBarHeight,
      visibleFileRows,
    ],
  );

  useMouse(handleMouseEvent, { pausedRef: editorOpenRef });
  useTerminalThemeRefresh(
    useCallback(() => {
      setThemeEpoch((n) => n + 1);
    }, []),
  );

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchQuery('');
    setSearchMatchIndex(0);
    setAllSearchMatches([]);
    pendingSearchMatchRef.current = null;
    pendingSearchAnchorRef.current = null;
    allSearchMatchesQueryRef.current = null;
  }, []);

  const stepSearchMatch = useCallback(
    (direction: 1 | -1) => {
      if (searchMatches.length === 0) return;
      setSearchMatchIndex((index) => {
        const next = (index + direction + searchMatches.length) % searchMatches.length;
        return next;
      });
    },
    [searchMatches.length],
  );

  useInput((input, key) => {
    if (editorOpenRef.current) return;
    if (input.startsWith('\x1b[<')) return;
    if (isFocusInEvent(input) || isFocusOutEvent(input)) return;
    if (isOscColorReply(input)) return;

    // Copy selected diff text (exitOnCtrlC is disabled so we own this; quit via q).
    if (key.ctrl && input === 'c') {
      copySelectedDiffText();
      return;
    }

    // Ctrl+S opens commit (must not fall through to plain `s` select-extend).
    if (key.ctrl && input === 's') {
      if (
        !commitOpen &&
        !commentOpen &&
        !goToLineOpen &&
        !newFileOpen &&
        !renameTarget &&
        !deleteConfirm &&
        !searchOpen
      ) {
        openCommitDialog();
      }
      return;
    }

    if (contextMenu) {
      if (key.escape) {
        setContextMenu(null);
        return;
      }
      if (key.return) {
        confirmContextMenu();
        return;
      }
      if (key.downArrow) {
        setContextMenuIndex((i) =>
          Math.min(contextMenuItems.length - 1, i + 1),
        );
        return;
      }
      if (key.upArrow) {
        setContextMenuIndex((i) => Math.max(0, i - 1));
        return;
      }
      return;
    }

    if (deleteConfirm) {
      if (key.escape) {
        setDeleteConfirm(null);
        return;
      }
      if (key.return) {
        void submitDelete();
        return;
      }
      return;
    }

    if (commitOpen) {
      if (commitBusy) return;
      if (key.escape) {
        setCommitOpen(false);
        setCommitDraft('');
        setCommitCaret(0);
        return;
      }
      if (key.return) {
        void submitCommit();
        return;
      }
      const field = { text: commitDraft, caret: commitCaret };
      if (key.leftArrow) {
        applyCommitField(moveCaret(field, -1));
        return;
      }
      if (key.rightArrow) {
        applyCommitField(moveCaret(field, 1));
        return;
      }
      if (key.ctrl && input === 'a') {
        applyCommitField(moveCaretTo(field, 0));
        return;
      }
      if (key.ctrl && input === 'e') {
        applyCommitField(moveCaretTo(field, field.text.length));
        return;
      }
      if (key.backspace) {
        applyCommitField(backspaceChar(field));
        return;
      }
      if (key.delete) {
        applyCommitField(deleteChar(field));
        return;
      }
      if (input.length === 1 && !key.ctrl && !key.meta && input >= ' ') {
        applyCommitField(insertChar(field, input));
        return;
      }
      return;
    }

    if (renameTarget) {
      if (key.escape) {
        setRenameTarget(null);
        setRenameDraft('');
        setRenameCaret(0);
        return;
      }
      if (key.return) {
        void submitRename();
        return;
      }
      const field = { text: renameDraft, caret: renameCaret };
      if (key.leftArrow) {
        applyRenameField(moveCaret(field, -1));
        return;
      }
      if (key.rightArrow) {
        applyRenameField(moveCaret(field, 1));
        return;
      }
      if (key.ctrl && input === 'a') {
        applyRenameField(moveCaretTo(field, 0));
        return;
      }
      if (key.ctrl && input === 'e') {
        applyRenameField(moveCaretTo(field, field.text.length));
        return;
      }
      if (key.backspace) {
        applyRenameField(backspaceChar(field));
        return;
      }
      if (key.delete) {
        applyRenameField(deleteChar(field));
        return;
      }
      if (input.length === 1 && !key.ctrl && !key.meta && input >= ' ') {
        applyRenameField(insertChar(field, input));
        return;
      }
      return;
    }

    if (newFileOpen) {
      if (key.escape) {
        setNewFileOpen(false);
        setNewFileDraft('');
        setNewFileCaret(0);
        return;
      }
      if (key.return) {
        void submitNewFile();
        return;
      }
      const field = { text: newFileDraft, caret: newFileCaret };
      if (key.leftArrow) {
        applyNewFileField(moveCaret(field, -1));
        return;
      }
      if (key.rightArrow) {
        applyNewFileField(moveCaret(field, 1));
        return;
      }
      if (key.ctrl && input === 'a') {
        applyNewFileField(moveCaretTo(field, 0));
        return;
      }
      if (key.ctrl && input === 'e') {
        applyNewFileField(moveCaretTo(field, field.text.length));
        return;
      }
      if (key.backspace) {
        applyNewFileField(backspaceChar(field));
        return;
      }
      if (key.delete) {
        applyNewFileField(deleteChar(field));
        return;
      }
      if (input.length === 1 && !key.ctrl && !key.meta && input >= ' ') {
        applyNewFileField(insertChar(field, input));
        return;
      }
      return;
    }

    if (commentOpen) {
      if (key.escape) {
        setCommentOpen(false);
        setCommentDraft('');
        return;
      }
      if (key.return) {
        saveCommentDraft();
        return;
      }
      if (key.backspace || key.delete) {
        setCommentDraft((draft) => draft.slice(0, -1));
        return;
      }
      if (input.length === 1 && !key.ctrl && !key.meta && input >= ' ') {
        setCommentDraft((draft) => draft + input);
        return;
      }
      return;
    }

    if (goToLineOpen) {
      if (key.escape) {
        setGoToLineOpen(false);
        setGoToLineDraft('');
        return;
      }
      if (key.return) {
        submitGoToLine();
        return;
      }
      if (key.backspace || key.delete) {
        setGoToLineDraft((draft) => draft.slice(0, -1));
        return;
      }
      if (input.length === 1 && input >= '0' && input <= '9') {
        setGoToLineDraft((draft) => draft + input);
        return;
      }
      return;
    }

    if (overviewOpen) {
      if (key.escape || input === 'v') {
        setOverviewOpen(false);
        return;
      }
      if (input === 'q') {
        quitApp();
        return;
      }
      if (input === 'y') {
        copyReviewToClipboard();
        return;
      }
      if (key.delete || key.backspace) {
        removeOverviewComment();
        return;
      }
      if (key.downArrow) {
        if (sortedReviewComments.length === 0) return;
        setOverviewIndex((i) =>
          Math.min(sortedReviewComments.length - 1, i + 1),
        );
        return;
      }
      if (key.upArrow) {
        if (sortedReviewComments.length === 0) return;
        setOverviewIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (key.return) {
        goToReviewComment(sortedReviewComments[overviewIndex]);
        return;
      }
      return;
    }

    if (appearancePickerOpen) {
      if (key.escape) {
        applyAppearance(appearancePickerSaved);
        returnToThemeMenu();
        return;
      }
      if (key.return) {
        const chosen = APPEARANCE_MODES[appearancePickerIndex];
        if (chosen) {
          applyAppearance(chosen.id);
          persistThemeConfig({ appearance: chosen.id });
        }
        setAppearancePickerOpen(false);
        return;
      }
      if (key.downArrow) {
        setAppearancePickerIndex((i) => {
          const next = Math.min(APPEARANCE_MODES.length - 1, i + 1);
          const mode = APPEARANCE_MODES[next];
          if (mode) applyAppearance(mode.id);
          return next;
        });
        return;
      }
      if (key.upArrow) {
        setAppearancePickerIndex((i) => {
          const next = Math.max(0, i - 1);
          const mode = APPEARANCE_MODES[next];
          if (mode) applyAppearance(mode.id);
          return next;
        });
        return;
      }
      return;
    }

    if (bgPickerOpen) {
      if (key.escape) {
        setDiffBgPaletteId(bgPickerSavedId);
        returnToThemeMenu();
        return;
      }
      if (key.return) {
        const chosen = DIFF_BG_PALETTES[bgPickerIndex];
        if (chosen) {
          setDiffBgPaletteId(chosen.id);
          persistThemeConfig({ diffBgPaletteId: chosen.id });
        }
        setBgPickerOpen(false);
        return;
      }
      if (key.downArrow) {
        setBgPickerIndex((i) => Math.min(DIFF_BG_PALETTES.length - 1, i + 1));
        return;
      }
      if (key.upArrow) {
        setBgPickerIndex((i) => Math.max(0, i - 1));
        return;
      }
      return;
    }

    if (hlPickerOpen) {
      if (key.escape) {
        setHighlightSchemaId(hlPickerSavedId);
        returnToThemeMenu();
        return;
      }
      if (key.return) {
        const chosen = HIGHLIGHT_SCHEMAS[hlPickerIndex];
        if (chosen) {
          setHighlightSchemaId(chosen.id);
          persistThemeConfig({ highlightSchemaId: chosen.id });
        }
        setHlPickerOpen(false);
        return;
      }
      if (key.downArrow) {
        setHlPickerIndex((i) => Math.min(HIGHLIGHT_SCHEMAS.length - 1, i + 1));
        return;
      }
      if (key.upArrow) {
        setHlPickerIndex((i) => Math.max(0, i - 1));
        return;
      }
      return;
    }

    if (themeMenuOpen) {
      if (key.escape || input === 't') {
        setThemeMenuOpen(false);
        return;
      }
      if (key.downArrow) {
        setThemeMenuIndex((i) =>
          Math.min(THEME_MENU_ITEMS.length - 1, i + 1),
        );
        return;
      }
      if (key.upArrow) {
        setThemeMenuIndex((i) => Math.max(0, i - 1));
        return;
      }
      if (input === 'a') {
        openAppearancePicker();
        return;
      }
      if (input === 'b') {
        openBgPicker();
        return;
      }
      if (input === 'h') {
        openHlPicker();
        return;
      }
      if (key.return) {
        const item = THEME_MENU_ITEMS[themeMenuIndex];
        if (item?.id === 'appearance') openAppearancePicker();
        else if (item?.id === 'bg') openBgPicker();
        else if (item?.id === 'syntax') openHlPicker();
        else if (item?.id === 'icons') {
          const next = !icons;
          setIcons(next);
          persistThemeConfig({ icons: next });
        }
        return;
      }
      return;
    }

    if (searchOpen) {
      if (key.tab) {
        setSearchScope((scope) => (scope === 'file' ? 'all' : 'file'));
        return;
      }
      if (key.escape) {
        closeSearch();
        return;
      }
      if (key.downArrow) {
        stepSearchMatch(1);
        return;
      }
      if (key.upArrow) {
        stepSearchMatch(-1);
        return;
      }
      if (key.backspace || key.delete) {
        setSearchQuery((query) => query.slice(0, -1));
        return;
      }
      if (input.length === 1 && !key.ctrl && !key.meta && input >= ' ') {
        setSearchQuery((query) => query + input);
        return;
      }
      return;
    }

    if (input === 'q') {
      quitApp();
      return;
    }

    if (input === 'f') {
      openSearch('file');
      return;
    }

    if (input === 'v') {
      setOverviewOpen(true);
      setOverviewIndex(0);
      setCommentOpen(false);
      setGoToLineOpen(false);
      setNewFileOpen(false);
      setDeleteConfirm(null);
      setRenameTarget(null);
      setContextMenu(null);
      setThemeMenuOpen(false);
      setBgPickerOpen(false);
      setHlPickerOpen(false);
      return;
    }

    if (input === 'o') {
      void openInDefaultApp();
      return;
    }

    if (input === 't') {
      openThemeMenu();
      return;
    }

    if (input === 'r') {
      void refresh();
      return;
    }

    if (input === 'u' && includeUncommittedToggleBase) {
      void refresh(
        toggleIncludeUncommittedView(
          modeRef.current,
          includeUncommittedToggleBase,
        ),
      );
      return;
    }

    if (input === 'l') {
      copyAgentFileRef();
      return;
    }

    if (input === 'y') {
      copyReviewToClipboard();
      return;
    }

    if (input === 'e') {
      void openInExternalEditor();
      return;
    }

    if (input === 'w' && fileTabs.tabs.length > 0) {
      fileTabs.close();
      return;
    }

    if (key.tab) {
      if (focus === 'files') {
        setFocus('diff');
      } else {
        clearLineSelection();
        if (filePaneCollapsed) setFilePaneCollapsed(false);
        setFocus('files');
      }
      return;
    }

    if (input === 'h') {
      if (!filePaneCollapsed && focus === 'files' && !leftPickerOpen) {
        setFocus('diff');
      }
      setContextMenu(null);
      setFilePaneCollapsed((collapsed) => !collapsed);
      return;
    }

    if (input === 'd') {
      setShowUnedited((show) => !show);
      syncFileRowToActiveRef.current = true;
      return;
    }

    if ((key.shift && key.downArrow) || input === 'j') {
      clearLineSelection();
      jumpChangeBlock(1);
      return;
    }
    if ((key.shift && key.upArrow) || input === 'k') {
      clearLineSelection();
      jumpChangeBlock(-1);
      return;
    }

    if (focus === 'files') {
      const currentRow = visibleFileRows[fileRowIndex];

      const selectRow = (nextRow: number, openDiff = false) => {
        selectFileRow(nextRow, openDiff);
      };

      if (key.downArrow) {
        if (visibleFileRows.length === 0) return;
        const next = Math.min(visibleFileRows.length - 1, fileRowIndex + 1);
        selectRow(next);
        if (next >= fileScroll + fileListHeight) {
          setFileScroll((s) => Math.min(maxFileScroll, s + 1));
        }
      } else if (key.upArrow) {
        if (visibleFileRows.length === 0) return;
        const next = Math.max(0, fileRowIndex - 1);
        selectRow(next);
        if (next < fileScroll) {
          setFileScroll((s) => Math.max(0, s - 1));
        }
      } else if (
        key.leftArrow &&
        currentRow?.node.kind === 'dir' &&
        !collapsedDirs.has(currentRow.node.path)
      ) {
        setCollapsedDirs((prev) => new Set(prev).add(currentRow.node.path));
      } else if (
        key.rightArrow &&
        currentRow?.node.kind === 'dir' &&
        collapsedDirs.has(currentRow.node.path)
      ) {
        setCollapsedDirs((prev) => {
          const next = new Set(prev);
          next.delete(currentRow.node.path);
          return next;
        });
      } else if (
        (input === ' ' || key.return) &&
        currentRow?.node.kind === 'dir'
      ) {
        setCollapsedDirs((prev) => toggleDirCollapsed(prev, currentRow.node.path));
      } else if (key.return && currentRow?.node.kind === 'file') {
        fileTabs.pin(currentRow.node.path);
      } else if (
        key.rightArrow ||
        (currentRow?.node.kind === 'file' && input === ' ')
      ) {
        selectRow(fileRowIndex, true);
      } else if (
        input === 'a' &&
        filePaneWidth > 0 &&
        (currentRow?.node.kind === 'dir' || currentRow?.node.kind === 'file')
      ) {
        // Place the menu on the selected row (same coords as a click there).
        const rowY = 1 + fileHeaderHeight + (fileRowIndex - fileScroll);
        openRowContextMenu(
          currentRow.node.kind,
          currentRow.node.path,
          Math.min(filePaneWidth, 2),
          Math.max(1, Math.min(rows, rowY)),
          fileRowIndex,
        );
      }
      return;
    }

    // diff focus
    if (key.escape && (selectExtendArmedRef.current || selectionAnchor !== null)) {
      clearLineSelection();
      return;
    }

    if (input === 's' && !key.ctrl && !key.meta) {
      armSelectExtend(cursorLine);
      return;
    }

    if (input === 'c') {
      openCommentEditor();
      return;
    }

    if (input === 'g') {
      openGoToLine();
      return;
    }

    if (key.downArrow || key.upArrow) {
      const next = key.downArrow
        ? Math.min(displayLines.length - 1, cursorLine + 1)
        : Math.max(0, cursorLine - 1);
      setCursorLine(next);
      const { start, end } = visualRowRangeForLine(diffWrapLayout, next);
      setDiffScroll((s) =>
        scrollToShowRange(s, start, end, diffHeight, maxDiffScroll),
      );
      if (selectExtendArmedRef.current) {
        setSelectionEnd(next);
      } else {
        clearLineSelection();
      }
    } else if (key.pageDown) {
      clearLineSelection();
      const pageSize = Math.max(1, diffHeight);
      setDiffScroll((s) => {
        const nextScroll = Math.min(maxDiffScroll, s + pageSize);
        const line = logicalLineAtVisualRow(
          diffWrapLayout,
          Math.min(
            diffWrapLayout.totalRows - 1,
            nextScroll + diffHeight - 1,
          ),
        );
        if (line >= 0) setCursorLine(line);
        return nextScroll;
      });
    } else if (key.pageUp) {
      clearLineSelection();
      const pageSize = Math.max(1, diffHeight);
      setDiffScroll((s) => {
        const nextScroll = Math.max(0, s - pageSize);
        const line = logicalLineAtVisualRow(diffWrapLayout, nextScroll);
        if (line >= 0) setCursorLine(line);
        return nextScroll;
      });
    } else if (key.leftArrow) {
      clearLineSelection();
      if (fileTabs.tabs.length === 0) {
        setFocus('files');
        return;
      }
      const index = fileTabs.tabs.findIndex((t) => t.path === fileTabs.activePath);
      if (index <= 0) {
        setFocus('files');
        return;
      }
      fileTabs.activateRelative(-1);
    } else if (key.rightArrow) {
      clearLineSelection();
      fileTabs.activateRelative(1);
    } else if (key.return && fileTabs.activePath) {
      fileTabs.pin(fileTabs.activePath);
    }
  });

  return (
    <Box
      key={screenEpoch}
      flexDirection="column"
      width={columns}
      height={rows}
      position="relative"
    >
      {overviewOpen ? (
        <ReviewOverview
          comments={sortedReviewComments}
          selectedIndex={overviewIndex}
          height={contentHeight}
          width={columns}
          freshnessById={commentFreshness}
          theme={theme}
          branch={reviewSession.branch}
          date={reviewSession.date}
        />
      ) : (
        <Box flexDirection="row" height={contentHeight}>
          {filePaneWidth > 0 ? (
            <Box flexDirection="column" width={filePaneWidth} height={contentHeight}>
              {themeMenuOpen ? (
                <ThemeMenu
                  selectedIndex={themeMenuIndex}
                  height={contentHeight}
                  width={filePaneWidth}
                  theme={theme}
                  appearanceLabel={findAppearanceMode(appearance).label}
                  bgLabel={findDiffBgPalette(diffBgPaletteId).label}
                  syntaxLabel={findHighlightSchema(highlightSchemaId).label}
                  iconsEnabled={icons}
                />
              ) : appearancePickerOpen ? (
                <AppearancePicker
                  selectedIndex={appearancePickerIndex}
                  height={contentHeight}
                  width={filePaneWidth}
                  theme={theme}
                  activeMode={appearancePickerSaved}
                />
              ) : bgPickerOpen ? (
                <DiffBgPicker
                  selectedIndex={bgPickerIndex}
                  height={contentHeight}
                  width={filePaneWidth}
                  theme={theme}
                  activePaletteId={bgPickerSavedId}
                />
              ) : hlPickerOpen ? (
                <HighlightSchemaPicker
                  selectedIndex={hlPickerIndex}
                  height={contentHeight}
                  width={filePaneWidth}
                  theme={theme}
                  activeSchemaId={hlPickerSavedId}
                />
              ) : (
                <>
                  <RepoBar
                    name={repoName}
                    width={filePaneWidth}
                    theme={theme}
                    showUnedited={showUnedited}
                  />
                  <FileList
                    rows={visibleFileRows}
                    selectedRowIndex={fileRowIndex}
                    scrollOffset={fileScroll}
                    height={fileListHeight}
                    width={filePaneWidth}
                    theme={theme}
                    dirEditStatuses={dirEditStatuses}
                    searchHitPaths={searchHitPaths}
                    dirsWithSearchHits={dirsWithSearchHits}
                    actionTargetPath={actionTargetPath}
                    icons={icons}
                  />
                  <FileSummary
                    summary={changeSummary}
                    width={filePaneWidth}
                    theme={theme}
                    maxTypeRows={summaryTypeRows}
                  />
                </>
              )}
            </Box>
          ) : null}
          <Box flexDirection="column" width={diffPaneWidth} height={contentHeight}>
            <TabBar
              tabs={fileTabs.tabs}
              activePath={fileTabs.activePath}
              contentFocused={focus === 'diff'}
              width={diffPaneWidth}
              theme={theme}
            />
            <DiffView
              lines={
                loadingDiff && displayLines.length === 0
                  ? [{ kind: 'binary', content: 'Loading…' }]
                  : displayLines
              }
              scrollOffset={diffScroll}
              cursorLine={cursorLine}
              selectedRange={selectedRange}
              height={diffHeight}
              width={diffPaneWidth}
              focused={
                focus === 'diff' &&
                !searchOpen &&
                !commentOpen &&
                !goToLineOpen &&
                !fileActionPromptOpen &&
                !contextMenu &&
                !themeMenuOpen &&
                !appearancePickerOpen &&
                !bgPickerOpen &&
                !hlPickerOpen
              }
              theme={theme}
              highlightCache={highlightCache ?? undefined}
              highlightSchemaId={activeHighlightSchemaId}
              searchQuery={searchOpen ? searchQuery : undefined}
              searchMatchLines={currentFileSearchLines}
              activeSearchLine={activeSearchLine}
              commentedKeys={commentedKeys}
              emptyMessage={
                selectedFile && !isEditedFile(selectedFile)
                  ? 'No changes'
                  : 'Select a file to view its diff'
              }
            />
          </Box>
        </Box>
      )}
      {commentOpen ? (
        <CommentBar
          draft={commentDraft}
          editing={commentEditing}
          theme={theme}
          width={columns}
        />
      ) : commitOpen ? (
        <CommitBar
          draft={commitDraft}
          cursorIndex={commitCaret}
          busy={commitBusy}
          theme={theme}
          width={columns}
        />
      ) : newFileOpen ? (
        <NewFileBar
          dirPath={newFileDirPath}
          draft={newFileDraft}
          cursorIndex={newFileCaret}
          theme={theme}
          width={columns}
        />
      ) : renameTarget ? (
        <RenameBar
          kind={renameTarget.kind}
          draft={renameDraft}
          cursorIndex={renameCaret}
          theme={theme}
          width={columns}
        />
      ) : deleteConfirm ? (
        <DeleteConfirmBar
          kind={deleteConfirm.kind}
          path={deleteConfirm.path}
          theme={theme}
          width={columns}
        />
      ) : goToLineOpen ? (
        <GoToLineBar draft={goToLineDraft} theme={theme} width={columns} />
      ) : searchOpen ? (
        <SearchBar
          query={searchQuery}
          scope={searchScope}
          matchIndex={searchMatchIndex}
          matchCount={searchMatches.length}
          loading={searchScope === 'all' && allSearchLoading}
          theme={theme}
          width={columns}
        />
      ) : (
        <StatusBar
          modeLabel={snapshot.modeLabel}
          focus={focus}
          error={error}
          notice={notice}
          theme={theme}
          width={columns}
          watching={watch}
          refreshing={refreshing}
          themeMenuOpen={themeMenuOpen}
          appearancePickerOpen={appearancePickerOpen}
          bgPickerOpen={bgPickerOpen}
          hlPickerOpen={hlPickerOpen}
          contextMenuOpen={Boolean(contextMenu)}
          contextMenuHint="↑/↓:select Enter:ok Esc:cancel"
          showUnedited={showUnedited}
          scopeToggle={
            includeUncommittedToggleBase
              ? snapshot.mode.kind === 'base'
                ? 'all'
                : 'uncommitted'
              : null
          }
        />
      )}
      {contextMenu ? (
        <Box
          position="absolute"
          left={contextMenu.left}
          top={contextMenu.top}
        >
          <ContextMenu
            items={contextMenuItems}
            selectedIndex={contextMenuIndex}
            theme={theme}
          />
        </Box>
      ) : null}
    </Box>
  );
}

export function parseMode(options: {
  staged?: boolean;
  base?: string;
  includeUncommitted?: boolean;
}): DiffMode {
  if (options.base) {
    return {
      kind: 'base',
      base: options.base,
      includeUncommitted: options.includeUncommitted ?? false,
    };
  }
  return { kind: 'uncommitted', stagedOnly: options.staged ?? false };
}
