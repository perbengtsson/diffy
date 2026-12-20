export type MouseClick = {
  kind: 'click';
  x: number;
  y: number;
  button: number;
};

export type MouseWheel = {
  kind: 'wheel';
  x: number;
  y: number;
  direction: 'up' | 'down';
};

export type MouseDrag = {
  kind: 'drag';
  x: number;
  y: number;
  button: number;
};

export type MouseRelease = {
  kind: 'release';
  x: number;
  y: number;
  button: number;
};

export type MouseEvent = MouseClick | MouseWheel | MouseDrag | MouseRelease;

const SGR_MOUSE_RE = /^\x1b\[<(\d+);(\d+);(\d+)([mM])$/;

/** Shift / meta / ctrl bits in the SGR button field. */
const MODIFIER_MASK = 4 | 8 | 16;
const MOTION_BIT = 32;
const WHEEL_BIT = 64;

export function parseMouseEvent(data: string): MouseEvent | null {
  const match = data.match(SGR_MOUSE_RE);
  if (!match) return null;

  const raw = Number(match[1]);
  const x = Number(match[2]);
  const y = Number(match[3]);
  const action = match[4];

  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(raw)) {
    return null;
  }

  // Release is the lowercase terminator. Button may be 0, 3 (legacy release),
  // or include modifier bits — dropping these left drag state stuck forever.
  if (action === 'm') {
    return { kind: 'release', x, y, button: raw & 3 };
  }

  if (action !== 'M') return null;

  const code = raw & ~MODIFIER_MASK;

  if (code === WHEEL_BIT) {
    return { kind: 'wheel', x, y, direction: 'up' };
  }
  if (code === (WHEEL_BIT | 1)) {
    return { kind: 'wheel', x, y, direction: 'down' };
  }

  const button = code & 3;
  // Left (0) and right (2) only; middle (1) ignored.
  if (button !== 0 && button !== 2) return null;

  if (code & MOTION_BIT) {
    // Only track left-button drag (split / scrollbar).
    if (button !== 0) return null;
    return { kind: 'drag', x, y, button: 0 };
  }

  return { kind: 'click', x, y, button };
}

/** Button-event tracking + SGR coords. 1000 is enabled for broader terminals. */
export const ENABLE_MOUSE = '\x1b[?1000h\x1b[?1002h\x1b[?1006h';
export const DISABLE_MOUSE = '\x1b[?1006l\x1b[?1002l\x1b[?1000l';

/** Focus in/out so we can re-assert mouse modes after the terminal view blurs. */
export const ENABLE_FOCUS_REPORT = '\x1b[?1004h';
export const DISABLE_FOCUS_REPORT = '\x1b[?1004l';

export function isFocusInEvent(data: string): boolean {
  return data === '\x1b[I';
}

export function isFocusOutEvent(data: string): boolean {
  return data === '\x1b[O';
}
