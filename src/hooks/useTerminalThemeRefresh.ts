import { EventEmitter } from 'node:events';
import { useEffect, useRef } from 'react';
import { useStdin, useStdout } from 'ink';
import {
  isFocusInEvent,
  isFocusOutEvent,
} from '../mouse/parseMouse.js';
import {
  OSC_10_QUERY,
  OSC_11_QUERY,
  parseOsc10Foreground,
  parseOsc11Background,
} from '../terminal/background.js';
import { applyProbedTerminalColors } from '../theme.js';

/** Ink 7 keeps the emitter on stdin context but omits it from the public type. */
type StdinWithEmitter = ReturnType<typeof useStdin> & {
  internal_eventEmitter?: EventEmitter;
};

/**
 * Ink's input parser does not understand OSC (`ESC ]…`); it splits replies into
 * `ESC]` plus the payload. Buffer every chunk while probing and reassemble.
 */
const PROBE_TIMEOUT_MS = 250;
/** Avoid hammering OSC when focus flaps (alt-tab). */
const PROBE_COOLDOWN_MS = 400;

/** Set while the hook is mounted — used by refresh (`r`) to re-probe. */
let activeStartProbe: (() => void) | null = null;

/** Re-query terminal fg/bg (e.g. after `r` refresh). No-op if UI not mounted. */
export function requestTerminalThemeProbe(): void {
  activeStartProbe?.();
}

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
 * Re-query OSC 10/11 when the terminal gains focus (and via
 * {@link requestTerminalThemeProbe}) so theme switches update selection
 * colors without restarting Diffy.
 */
export function useTerminalThemeRefresh(onChanged: () => void): void {
  const { internal_eventEmitter } = useStdin() as StdinWithEmitter;
  const { stdout } = useStdout();
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  useEffect(() => {
    let buffer = '';
    let probing = false;
    let probeTimer: ReturnType<typeof setTimeout> | null = null;
    let lastProbeAt = 0;

    const finishProbe = () => {
      if (probeTimer) {
        clearTimeout(probeTimer);
        probeTimer = null;
      }
      probing = false;
      const fg = parseOsc10Foreground(buffer);
      const bg = parseOsc11Background(buffer);
      buffer = '';
      if (applyProbedTerminalColors(fg, bg)) {
        onChangedRef.current();
      }
    };

    const startProbe = () => {
      const now = Date.now();
      if (now - lastProbeAt < PROBE_COOLDOWN_MS) return;
      lastProbeAt = now;
      if (probeTimer) clearTimeout(probeTimer);
      buffer = '';
      probing = true;
      probeTimer = setTimeout(finishProbe, PROBE_TIMEOUT_MS);
      writeSeq(stdout, OSC_10_QUERY + OSC_11_QUERY);
    };

    activeStartProbe = startProbe;

    const handler = (chunk: string) => {
      if (isFocusInEvent(chunk)) {
        startProbe();
        return;
      }
      if (isFocusOutEvent(chunk)) return;

      // While probing, accumulate all chunks — Ink fragments OSC replies.
      if (probing) {
        buffer += chunk;
        const fg = parseOsc10Foreground(buffer);
        const bg = parseOsc11Background(buffer);
        if (fg && bg) finishProbe();
      }
    };

    internal_eventEmitter?.on('input', handler);
    return () => {
      if (probeTimer) clearTimeout(probeTimer);
      if (activeStartProbe === startProbe) activeStartProbe = null;
      internal_eventEmitter?.removeListener('input', handler);
    };
  }, [internal_eventEmitter, stdout]);
}
