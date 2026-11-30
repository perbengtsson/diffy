import { EventEmitter } from 'node:events';
import { useEffect, useRef } from 'react';
import { useStdin, useStdout } from 'ink';
import {
  DISABLE_MOUSE,
  ENABLE_MOUSE,
  parseMouseEvent,
  type MouseEvent,
} from '../mouse/parseMouse.js';

/** Ink 7 keeps the emitter on stdin context but omits it from the public `useStdin` type. */
type StdinWithEmitter = ReturnType<typeof useStdin> & {
  internal_eventEmitter?: EventEmitter;
};

/**
 * Subscribe to SGR mouse events for the lifetime of the component.
 *
 * The handler is kept in a ref so parent re-renders (e.g. every wheel tick
 * updating scroll state) do not detach/reattach. Rebinding used to write
 * DISABLE_MOUSE/ENABLE_MOUSE on every scroll, which makes many terminals
 * fall back to encoding the wheel as arrow keys mid-gesture.
 */
export function useMouse(onEvent: (event: MouseEvent) => void): void {
  const { internal_eventEmitter } = useStdin() as StdinWithEmitter;
  const { stdout } = useStdout();
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    stdout.write(ENABLE_MOUSE);

    const handler = (chunk: string) => {
      const event = parseMouseEvent(chunk);
      if (event) onEventRef.current(event);
    };

    internal_eventEmitter?.on('input', handler);
    return () => {
      internal_eventEmitter?.removeListener('input', handler);
      stdout.write(DISABLE_MOUSE);
    };
  }, [internal_eventEmitter, stdout]);
}
