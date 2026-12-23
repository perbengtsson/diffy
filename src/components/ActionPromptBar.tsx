import { Box, Text } from 'ink';
import { clampCaret, fitValueAroundCaret } from '../prompt/textField.js';
import type { Theme } from '../theme.js';

type Props = {
  /** Fixed label before the editable/value segment, e.g. `Rename folder:`. */
  label: string;
  /** Variable middle text (draft or path). Truncated so `hint` always fits. */
  value: string;
  /** Trailing help, without leading ` | ` (added here). */
  hint: string;
  theme: Theme;
  width: number;
  /** Color for `value` (defaults to selectedFg). */
  valueColor?: string;
  /** Show the caret in the value. */
  showCursor?: boolean;
  /** Caret index into `value` (defaults to end). */
  cursorIndex?: number;
};

/**
 * Full-width bottom prompt with selected wash. Reserves space for the hint so
 * Enter/Esc help is never clipped by a long path or draft.
 */
export function ActionPromptBar({
  label,
  value,
  hint,
  theme,
  width,
  valueColor,
  showCursor = false,
  cursorIndex,
}: Props) {
  const prefix = `${label} `;
  const caretGlyph = showCursor ? '▮' : '';
  const hintText = ` | ${hint}`;
  const budget = Math.max(
    0,
    width - prefix.length - caretGlyph.length - hintText.length,
  );
  const caret = clampCaret(value, cursorIndex ?? value.length);
  const { before, after } = showCursor
    ? fitValueAroundCaret(value, caret, budget)
    : {
        before:
          value.length > budget
            ? budget <= 1
              ? '…'
              : `${value.slice(0, budget - 1)}…`
            : value,
        after: '',
      };
  const color = valueColor ?? theme.selectedFg;

  return (
    <Box width={width} backgroundColor={theme.selectedBg}>
      <Text bold color={theme.selectedFg} backgroundColor={theme.selectedBg}>
        {prefix}
        <Text bold color={color} backgroundColor={theme.selectedBg}>
          {before}
        </Text>
        {showCursor ? (
          <Text bold color={theme.hunkHeaderFg} backgroundColor={theme.selectedBg}>
            {caretGlyph}
          </Text>
        ) : null}
        {after ? (
          <Text bold color={color} backgroundColor={theme.selectedBg}>
            {after}
          </Text>
        ) : null}
        <Text bold color={theme.selectedFg} backgroundColor={theme.selectedBg}>
          {hintText}
        </Text>
      </Text>
    </Box>
  );
}
