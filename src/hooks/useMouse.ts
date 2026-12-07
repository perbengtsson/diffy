import { EventEmitter } from 'node:events';
import { useEffect, useRef } from 'react';
import { useStdin, useStdout } from 'ink';
import {
  DISABLE_FOCUS_REPORT,
  DISABLE_MOUSE,
  ENABLE_FOCUS_REPORT,
  ENABLE_MOUSE,
  isFocusInEvent,
  isFocusOutEvent,
  parseMouseEvent,
  type MouseEvent,
} from '../mouse/parseMouse.js';

/** Ink 7 keeps the emitter on stdin context but omits it from the public `useStdin` type. */
type StdinWithEmitter = ReturnType<typeof useStdin> & {
  internal_eventEmitter?: EventEmitter;
};

export type UseMouseOptions = {
  /**
   * When true, skip enabling mouse and ignore events (e.g. while `$EDITOR`
   * owns the TTY). Read on each tick so the effect does not rebind.
   */
  pausedRef?: { current: boolean };
};

/** IDE terminals and some hosts silently drop mouse modes; re-assert periodically. */
const MOUSE_KEEPALIVE_MS = 3000;

function writeSeq(
  stdout: { write: (chunk: string) => unknown },
  sequence: string,
): void {
  try {
    stdout.write(sequence);
  } catch {
    /* stream may be closed during teardown */
  }
}

/**
 * Subscribe to SGR mouse events for the lifetime of the component.
 *
 * The handler is kept in a ref so parent re-renders (e.g. every wheel tick
 * updating scroll state) do not detach/reattach. Rebinding used to write
 * DISABLE_MOUSE/ENABLE_MOUSE on every scroll, which makes many terminals
 * fall back to encoding the wheel as arrow keys mid-gesture.
 *
 * Mouse tracking is also re-asserted on resize, terminal focus-in, and a
 * short keep-alive — hosts (especially IDE terminals) sometimes drop the
 * modes, which turns the pointer into a text-selection caret and kills clicks.
 */
export function useMouse(
  onEvent: (event: MouseEvent) => void,
  options: UseMouseOptions = {},
): void {
  const { internal_eventEmitter } = useStdin() as StdinWithEmitter;
  const { stdout } = useStdout();
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;
  const pausedRef = options.pausedRef;
  const pausedRefHolder = useRef(pausedRef);
  pausedRefHolder.current = pausedRef;

  useEffect(() => {
    const enable = () => {
      if (pausedRefHolder.current?.current) return;
      writeSeq(stdout, ENABLE_MOUSE);
    };

    writeSeq(stdout, ENABLE_FOCUS_REPORT);
    enable();

    const onResize = () => enable();
    stdout.on('resize', onResize);

    const keepAlive = setInterval(enable, MOUSE_KEEPALIVE_MS);

    const handler = (chunk: string) => {
      if (isFocusInEvent(chunk)) {
        enable();
        return;
      }
      if (isFocusOutEvent(chunk)) return;
      if (pausedRefHolder.current?.current) return;

      const event = parseMouseEvent(chunk);
      if (event) onEventRef.current(event);
    };

    internal_eventEmitter?.on('input', handler);
    return () => {
      clearInterval(keepAlive);
      stdout.off('resize', onResize);
      internal_eventEmitter?.removeListener('input', handler);
      writeSeq(stdout, DISABLE_FOCUS_REPORT);
      writeSeq(stdout, DISABLE_MOUSE);
    };
  }, [internal_eventEmitter, stdout]);
}
