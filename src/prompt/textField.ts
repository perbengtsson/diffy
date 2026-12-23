/** Single-line draft + caret for bottom prompt bars (rename, new file, …). */
export type TextFieldState = {
  text: string;
  caret: number;
};

export function clampCaret(text: string, caret: number): number {
  return Math.max(0, Math.min(caret, text.length));
}

export function insertChar(state: TextFieldState, ch: string): TextFieldState {
  const caret = clampCaret(state.text, state.caret);
  return {
    text: state.text.slice(0, caret) + ch + state.text.slice(caret),
    caret: caret + ch.length,
  };
}

export function backspaceChar(state: TextFieldState): TextFieldState {
  const caret = clampCaret(state.text, state.caret);
  if (caret === 0) return { text: state.text, caret: 0 };
  return {
    text: state.text.slice(0, caret - 1) + state.text.slice(caret),
    caret: caret - 1,
  };
}

export function deleteChar(state: TextFieldState): TextFieldState {
  const caret = clampCaret(state.text, state.caret);
  if (caret >= state.text.length) return { text: state.text, caret };
  return {
    text: state.text.slice(0, caret) + state.text.slice(caret + 1),
    caret,
  };
}

export function moveCaret(state: TextFieldState, delta: number): TextFieldState {
  return {
    text: state.text,
    caret: clampCaret(state.text, state.caret + delta),
  };
}

export function moveCaretTo(state: TextFieldState, caret: number): TextFieldState {
  return { text: state.text, caret: clampCaret(state.text, caret) };
}

/**
 * Split `value` around `caret` so before+after fit in `budget` cells
 * (caret glyph is drawn separately). Uses … when truncated.
 */
export function fitValueAroundCaret(
  value: string,
  caret: number,
  budget: number,
): { before: string; after: string } {
  const pos = clampCaret(value, caret);
  if (budget <= 0) return { before: '', after: '' };

  if (value.length <= budget) {
    return { before: value.slice(0, pos), after: value.slice(pos) };
  }

  if (budget === 1) return { before: '…', after: '' };

  // Content window of size `budget`, then replace edge chars with … as needed.
  let start = Math.max(0, Math.min(pos - 1, value.length - budget));
  // Keep caret inside the window (not past the last cell).
  if (pos > start + budget) start = pos - budget;
  if (pos < start) start = pos;
  start = Math.max(0, Math.min(start, value.length - budget));
  const end = start + budget;

  const leftEllipsis = start > 0;
  const rightEllipsis = end < value.length;

  let from = start + (leftEllipsis ? 1 : 0);
  let to = end - (rightEllipsis ? 1 : 0);
  if (to < from) to = from;
  // Ensure caret stays in [from, to].
  if (pos < from) {
    from = pos;
    to = Math.min(value.length, from + budget - (leftEllipsis ? 1 : 0) - (rightEllipsis ? 1 : 0));
  }
  if (pos > to) {
    to = pos;
    from = Math.max(0, to - (budget - (leftEllipsis ? 1 : 0) - (rightEllipsis ? 1 : 0)));
  }

  let before = value.slice(from, pos);
  let after = value.slice(pos, to);
  if (from > 0) before = `…${before}`;
  if (to < value.length) after = `${after}…`;

  while (before.length + after.length > budget) {
    if (after.length > 1) {
      after = after.endsWith('…') ? `${after.slice(0, -2)}…` : after.slice(0, -1);
    } else if (before.length > 1) {
      before = before.startsWith('…') ? `…${before.slice(2)}` : before.slice(1);
    } else {
      break;
    }
  }

  return { before, after };
}
