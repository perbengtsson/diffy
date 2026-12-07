import {
  DISABLE_FOCUS_REPORT,
  DISABLE_MOUSE,
} from '../mouse/parseMouse.js';

/** Exit alt screen, disable mouse/focus reporting, show cursor. */
export const RESTORE_TERMINAL =
  `${DISABLE_FOCUS_REPORT}${DISABLE_MOUSE}\x1b[?1049l\x1b[?25h` as const;

/**
 * Best-effort TTY restore. Safe to call more than once (after Ink unmount or
 * on process exit) when alternate-screen / mouse teardown was skipped or lost.
 */
export function restoreTerminal(stream: {
  isTTY?: boolean;
  write: (chunk: string) => unknown;
} = process.stdout): void {
  if (!stream.isTTY) return;
  try {
    stream.write(RESTORE_TERMINAL);
  } catch {
    /* stream may already be closed during shutdown */
  }
}
