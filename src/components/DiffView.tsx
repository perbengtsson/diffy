import type { ReactNode } from 'react';
import { Box, Text } from 'ink';
import type { LineHighlightCache } from '../highlight/cache.js';
import { tokensForLine } from '../highlight/cache.js';
import {
  colorForClass,
  DEFAULT_HIGHLIGHT_SCHEMA_ID,
} from '../highlight/colors.js';
import type { HighlightToken } from '../highlight/tokens.js';
import type { DisplayLine, DisplayLineKind } from '../diff/types.js';
import {
  DIFF_GUTTER_WIDTH,
  logicalLineAtVisualRow,
  resolveDiffWrapLayout,
  visualRowRangeForLine,
  wrapSegmentOffset,
} from '../diff/wrap.js';
import type { Theme } from '../theme.js';
import { SCROLLBAR_GAP } from './scrollBar.js';
import { DiffScrollBar } from './DiffScrollBar.js';
import { displayLineCommentKey } from '../review/store.js';

export { DIFF_GUTTER_WIDTH };

type Props = {
  lines: DisplayLine[];
  /** Visual-row scroll offset (accounts for soft-wrapped lines). */
  scrollOffset: number;
  cursorLine: number;
  /** Inclusive display-line selection range (multi-line highlight). */
  selectedRange?: readonly [number, number] | null;
  height: number;
  width: number;
  focused: boolean;
  theme: Theme;
  highlightCache?: LineHighlightCache;
  highlightSchemaId?: string;
  searchQuery?: string;
  searchMatchLines?: ReadonlySet<number>;
  activeSearchLine?: number;
  /** Keys as `side:line` (e.g. `new:42`) for gutter comment markers. */
  commentedKeys?: ReadonlySet<string>;
  emptyMessage?: string;
};

type SearchHighlightStyle = { bg: string; fg: string };

const SEARCH_MATCH: SearchHighlightStyle = { bg: 'yellow', fg: 'black' };
const SEARCH_ACTIVE: SearchHighlightStyle = { bg: 'yellow', fg: 'black' };

function searchStyle(highlight?: 'match' | 'active'): SearchHighlightStyle | undefined {
  if (highlight === 'active') return SEARCH_ACTIVE;
  if (highlight === 'match') return SEARCH_MATCH;
  return undefined;
}

type ColoredToken = { text: string; color?: string };
type RenderToken = ColoredToken & { backgroundColor?: string };

function colorizeTokens(
  tokens: HighlightToken[],
  schemaId: string,
): ColoredToken[] {
  return tokens.map((token) => ({
    text: token.text,
    color: colorForClass(token.className, schemaId),
  }));
}

function formatLineNo(n: number | undefined, width: number): string {
  if (n === undefined) return ' '.repeat(width);
  return String(n).padStart(width);
}

function isUneditedLine(kind: DisplayLineKind): boolean {
  return kind === 'context';
}

function diffBackground(line: DisplayLine, theme: Theme): string | undefined {
  if (line.kind === 'add') return theme.addedBg;
  if (line.kind === 'delete') return theme.removedBg;
  return undefined;
}

function renderLinePadding(
  usedWidth: number,
  contentWidth: number,
  backgroundColor?: string,
) {
  if (!backgroundColor || usedWidth >= contentWidth) return null;
  return (
    <Text backgroundColor={backgroundColor}>
      {' '.repeat(contentWidth - usedWidth)}
    </Text>
  );
}

function gutterColor(
  line: DisplayLine,
  side: 'old' | 'new',
  theme: Theme,
): string {
  if (side === 'old' && line.kind === 'delete' && line.oldLineNo !== undefined) {
    return theme.removedFg;
  }
  if (side === 'new' && line.kind === 'add' && line.newLineNo !== undefined) {
    return theme.addedFg;
  }
  return theme.dimFg;
}

function findMatchRanges(
  text: string,
  query: string,
): { start: number; end: number }[] {
  if (!query) return [];
  const lower = text.toLowerCase();
  const needle = query.toLowerCase();
  const ranges: { start: number; end: number }[] = [];
  let pos = 0;
  while (pos < lower.length) {
    const idx = lower.indexOf(needle, pos);
    if (idx === -1) break;
    ranges.push({ start: idx, end: idx + needle.length });
    pos = idx + needle.length;
  }
  return ranges;
}

function mergeRenderTokens(tokens: RenderToken[]): RenderToken[] {
  const merged: RenderToken[] = [];
  for (const token of tokens) {
    const last = merged[merged.length - 1];
    if (
      last &&
      last.color === token.color &&
      last.backgroundColor === token.backgroundColor
    ) {
      last.text += token.text;
    } else {
      merged.push({ ...token });
    }
  }
  return merged;
}

function applySearchHighlight(
  tokens: ColoredToken[],
  query: string,
  style: SearchHighlightStyle,
): RenderToken[] {
  if (!query) return tokens;

  const styled: RenderToken[] = [];
  for (const token of tokens) {
    for (const ch of token.text) {
      styled.push({ text: ch, color: token.color });
    }
  }

  const text = styled.map((t) => t.text).join('');
  for (const { start, end } of findMatchRanges(text, query)) {
    for (let i = start; i < end; i++) {
      styled[i]!.backgroundColor = style.bg;
      styled[i]!.color = style.fg;
    }
  }

  return mergeRenderTokens(styled);
}

function prepareTokens(
  tokens: HighlightToken[],
  schemaId: string,
  searchQuery: string | undefined,
  searchHighlight: SearchHighlightStyle | undefined,
): RenderToken[] {
  const colored = colorizeTokens(tokens, schemaId);
  if (searchHighlight && searchQuery) {
    return applySearchHighlight(colored, searchQuery, searchHighlight);
  }
  return colored;
}

function sliceRenderTokens(
  tokens: RenderToken[],
  start: number,
  length: number,
): RenderToken[] {
  if (length <= 0) return [];
  const end = start + length;
  let pos = 0;
  const out: RenderToken[] = [];

  for (const token of tokens) {
    const tokenEnd = pos + token.text.length;
    if (tokenEnd <= start) {
      pos = tokenEnd;
      continue;
    }
    if (pos >= end) break;
    const sliceStart = Math.max(0, start - pos);
    const sliceEnd = Math.min(token.text.length, end - pos);
    if (sliceStart < sliceEnd) {
      out.push({
        text: token.text.slice(sliceStart, sliceEnd),
        color: token.color,
        backgroundColor: token.backgroundColor,
      });
    }
    pos = tokenEnd;
  }

  return out;
}

function renderGutter(
  line: DisplayLine,
  theme: Theme,
  bold: boolean,
  highlight?: SearchHighlightStyle,
  hasComment?: boolean,
  showLineNumbers = true,
  rowBackground?: string,
  rowForeground?: string,
) {
  const backgroundColor = highlight?.bg ?? rowBackground;
  if (!showLineNumbers) {
    return (
      <Text backgroundColor={backgroundColor}>
        {' '.repeat(DIFF_GUTTER_WIDTH)}
      </Text>
    );
  }
  return (
    <>
      <Text
        bold={bold}
        color={
          highlight ? highlight.fg : (rowForeground ?? gutterColor(line, 'old', theme))
        }
        backgroundColor={backgroundColor}
      >
        {formatLineNo(line.oldLineNo, 4)}
      </Text>
      <Text
        bold={bold}
        color={
          highlight ? highlight.fg : (rowForeground ?? gutterColor(line, 'new', theme))
        }
        backgroundColor={backgroundColor}
      >
        {formatLineNo(line.newLineNo, 4)}
      </Text>
      <Text
        backgroundColor={backgroundColor}
        color={
          hasComment
            ? theme.hunkHeaderFg
            : rowForeground
        }
        dimColor={!hasComment && !rowForeground}
      >
        {hasComment ? '●' : ' '}
      </Text>
    </>
  );
}

function renderTokens(
  tokens: RenderToken[],
  opts: {
    bold?: boolean;
    backgroundColor?: string;
    defaultColor?: string;
    dimColor?: boolean;
  },
) {
  return tokens.map((token, i) => (
    <Text
      key={i}
      bold={opts.bold}
      color={token.color ?? opts.defaultColor}
      backgroundColor={token.backgroundColor ?? opts.backgroundColor}
      dimColor={opts.dimColor}
    >
      {token.text}
    </Text>
  ));
}

function renderTextWithSearch(
  text: string,
  query: string,
  style: SearchHighlightStyle | undefined,
  props: {
    bold?: boolean;
    color?: string;
    backgroundColor?: string;
    dimColor?: boolean;
  },
) {
  if (!query || !style) {
    return <Text {...props}>{text}</Text>;
  }

  const ranges = findMatchRanges(text, query);
  if (ranges.length === 0) {
    return <Text {...props}>{text}</Text>;
  }

  const parts: ReactNode[] = [];
  let last = 0;
  for (const { start, end } of ranges) {
    if (last < start) {
      parts.push(
        <Text key={`pre-${last}`} {...props}>
          {text.slice(last, start)}
        </Text>,
      );
    }
    parts.push(
      <Text
        key={`match-${start}`}
        bold={props.bold}
        color={style.fg}
        backgroundColor={style.bg}
      >
        {text.slice(start, end)}
      </Text>,
    );
    last = end;
  }
  if (last < text.length) {
    parts.push(
      <Text key={`post-${last}`} {...props}>
        {text.slice(last)}
      </Text>,
    );
  }
  return <>{parts}</>;
}

function renderLineContent(
  line: DisplayLine,
  theme: Theme,
  contentWidth: number,
  wrapRow: number,
  highlightCache: LineHighlightCache | undefined,
  highlightSchemaId: string,
  searchQuery: string | undefined,
  searchHighlight?: 'match' | 'active',
  rowBackground?: string,
  rowForeground?: string,
) {
  const offset = wrapSegmentOffset(wrapRow, contentWidth);
  const segment = line.content.slice(offset, offset + contentWidth);
  const usedWidth = segment.length;
  const tokens = tokensForLine(line, highlightCache);
  const bold = !isUneditedLine(line.kind);
  const highlight = searchStyle(searchHighlight);
  const diffBg = diffBackground(line, theme);
  // Selection/cursor wash wins for unchanged rows; add/delete keep their diff tint.
  const contentBg = diffBg ?? rowBackground;
  const contextFg = rowForeground ?? theme.contextFg;

  if (tokens) {
    const prepared = sliceRenderTokens(
      prepareTokens(tokens, highlightSchemaId, searchQuery, highlight),
      offset,
      contentWidth,
    );
    // Keep empty wrap rows from collapsing in Ink.
    const body =
      prepared.length > 0
        ? prepared
        : [{ text: '', color: undefined as string | undefined }];
    switch (line.kind) {
      case 'add':
        return (
          <>
            {renderTokens(body, { bold, backgroundColor: contentBg })}
            {renderLinePadding(usedWidth, contentWidth, contentBg)}
          </>
        );
      case 'delete':
        return (
          <>
            {renderTokens(body, { bold, backgroundColor: contentBg })}
            {renderLinePadding(usedWidth, contentWidth, contentBg)}
          </>
        );
      case 'context':
        return (
          <>
            {renderTokens(body, {
              defaultColor: contextFg,
              backgroundColor: contentBg,
            })}
            {renderLinePadding(usedWidth, contentWidth, contentBg)}
          </>
        );
    }
  }

  switch (line.kind) {
    case 'add':
      return (
        <>
          {renderTextWithSearch(segment, searchQuery ?? '', highlight, {
            bold,
            backgroundColor: contentBg,
          })}
          {renderLinePadding(usedWidth, contentWidth, contentBg)}
        </>
      );
    case 'delete':
      return (
        <>
          {renderTextWithSearch(segment, searchQuery ?? '', highlight, {
            bold,
            backgroundColor: contentBg,
          })}
          {renderLinePadding(usedWidth, contentWidth, contentBg)}
        </>
      );
    case 'hunk-header':
      return (
        <Text bold color={theme.hunkHeaderFg} backgroundColor={rowBackground}>
          {segment}
        </Text>
      );
    case 'file-header':
      return (
        <Text bold color={theme.dimFg} backgroundColor={rowBackground}>
          {segment}
        </Text>
      );
    case 'binary':
      return (
        <Text bold color={theme.dimFg} backgroundColor={rowBackground}>
          {segment}
        </Text>
      );
    default:
      return (
        <>
          {renderTextWithSearch(segment, searchQuery ?? '', highlight, {
            color: contextFg,
            backgroundColor: contentBg,
          })}
          {renderLinePadding(usedWidth, contentWidth, contentBg)}
        </>
      );
  }
}

export function DiffView({
  lines,
  scrollOffset,
  cursorLine,
  selectedRange = null,
  height,
  width,
  focused,
  theme,
  highlightCache,
  highlightSchemaId = DEFAULT_HIGHLIGHT_SCHEMA_ID,
  searchQuery,
  searchMatchLines,
  activeSearchLine,
  commentedKeys,
  emptyMessage = 'Select a file to view its diff',
}: Props) {
  const innerHeight = Math.max(1, height);
  const layout = resolveDiffWrapLayout(lines, width, innerHeight);
  const { contentWidth, linesWidth, showScrollBar, totalRows } = layout;

  const visible: {
    visualRow: number;
    lineIndex: number;
    wrapRow: number;
    line: DisplayLine;
  }[] = [];

  for (
    let visualRow = scrollOffset;
    visualRow < scrollOffset + innerHeight && visualRow < totalRows;
    visualRow++
  ) {
    const lineIndex = logicalLineAtVisualRow(layout, visualRow);
    if (lineIndex < 0) break;
    const line = lines[lineIndex];
    if (!line) break;
    const { start } = visualRowRangeForLine(layout, lineIndex);
    visible.push({
      visualRow,
      lineIndex,
      wrapRow: visualRow - start,
      line,
    });
  }

  return (
    <Box flexDirection="column" width={width} height={height} flexGrow={1}>
      {lines.length === 0 ? (
        <Box paddingX={1}>
          <Text bold color={theme.dimFg}>{emptyMessage}</Text>
        </Box>
      ) : (
        <Box flexDirection="row" width={width} height={innerHeight}>
          <Box flexDirection="column" width={linesWidth}>
            {visible.map(({ visualRow, lineIndex, wrapRow, line }) => {
              const inSelection =
                focused &&
                selectedRange !== null &&
                selectedRange !== undefined &&
                lineIndex >= selectedRange[0] &&
                lineIndex <= selectedRange[1];
              const atCursor = focused && lineIndex === cursorLine;
              const selected = inSelection || atCursor;
              const isSearchMatch = searchMatchLines?.has(lineIndex) ?? false;
              const isActiveSearch = activeSearchLine === lineIndex;
              const searchHighlight = isActiveSearch
                ? 'active'
                : isSearchMatch
                  ? 'match'
                  : undefined;
              const highlightStyle = searchStyle(searchHighlight);
              const bold = !isUneditedLine(line.kind);
              const commentKey = displayLineCommentKey(line);
              const hasComment =
                wrapRow === 0 &&
                commentKey !== null &&
                (commentedKeys?.has(commentKey) ?? false);
              const rowBackground =
                selected && searchHighlight === undefined
                  ? theme.selectedBg
                  : undefined;
              const rowForeground =
                selected && searchHighlight === undefined
                  ? theme.selectedFg
                  : undefined;
              return (
                <Box key={visualRow} height={1} width={linesWidth}>
                  {/* Bold only on gutter/content leaves — outer bold + gutter reset made wrap rows bold. */}
                  <Text wrap="truncate">
                    {renderGutter(
                      line,
                      theme,
                      bold,
                      highlightStyle,
                      hasComment,
                      wrapRow === 0,
                      rowBackground,
                      rowForeground,
                    )}
                    {renderLineContent(
                      line,
                      theme,
                      contentWidth,
                      wrapRow,
                      highlightCache,
                      highlightSchemaId,
                      searchQuery,
                      searchHighlight,
                      rowBackground,
                      rowForeground,
                    )}
                  </Text>
                </Box>
              );
            })}
          </Box>
          {showScrollBar && (
            <>
              <Box width={SCROLLBAR_GAP} height={innerHeight} />
              <DiffScrollBar
                lines={lines}
                scrollOffset={scrollOffset}
                viewportHeight={innerHeight}
                totalRows={totalRows}
                height={innerHeight}
                theme={theme}
              />
            </>
          )}
        </Box>
      )}
    </Box>
  );
}
