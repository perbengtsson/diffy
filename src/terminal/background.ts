/**
 * Terminal color detection via COLORFGBG and OSC 10/11.
 * Used so Diffy can pick light vs dark theme chrome and derive a selection
 * wash from OSC 11 background (no portable OSC for selectionBackground).
 */

export type Rgb = { r: number; g: number; b: number };

/** OSC 10 foreground-color query (BEL-terminated). */
export const OSC_10_QUERY = '\x1b]10;?\x07';
/** OSC 11 background-color query (BEL-terminated). */
export const OSC_11_QUERY = '\x1b]11;?\x07';

/** Match mid-session probe; 100ms was too short for some hosts outside pmux. */
const DEFAULT_OSC_TIMEOUT_MS = 250;

/** Convert an xterm-style hex channel (1–4 digits) to 0–255. */
export function parseHexChannel(channel: string): number | null {
  if (!/^[0-9a-f]+$/i.test(channel) || channel.length > 4) return null;
  const value = Number.parseInt(channel, 16);
  if (Number.isNaN(value)) return null;
  const max = 16 ** channel.length - 1;
  return Math.round((value / max) * 255);
}

function parseOscRgb(sequence: string, code: 10 | 11): Rgb | null {
  const rgbMatch = new RegExp(
    String.raw`\x1b\]${code};rgb:([0-9a-f]{1,4})\/([0-9a-f]{1,4})\/([0-9a-f]{1,4})(?:\x07|\x1b\\)`,
    'i',
  ).exec(sequence);
  if (rgbMatch) {
    const r = parseHexChannel(rgbMatch[1]!);
    const g = parseHexChannel(rgbMatch[2]!);
    const b = parseHexChannel(rgbMatch[3]!);
    if (r === null || g === null || b === null) return null;
    return { r, g, b };
  }

  const hexMatch = new RegExp(
    String.raw`\x1b\]${code};#([0-9a-f]{6})(?:\x07|\x1b\\)`,
    'i',
  ).exec(sequence);
  if (!hexMatch) return null;
  const hex = hexMatch[1]!;
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

/**
 * Parse an OSC 11 reply into 8-bit RGB.
 * Accepts `rgb:R/G/B` (1–4 hex digits per channel) and `#RRGGBB`,
 * terminated by BEL or ST.
 */
export function parseOsc11Background(sequence: string): Rgb | null {
  return parseOscRgb(sequence, 11);
}

/** Parse an OSC 10 (foreground) reply into 8-bit RGB. */
export function parseOsc10Foreground(sequence: string): Rgb | null {
  return parseOscRgb(sequence, 10);
}

/**
 * True when a stdin chunk is (part of) an OSC 10/11 reply.
 * Ink splits `ESC]10;…BEL` into `ESC]` + `10;…BEL`, so both forms count.
 */
export function isOscColorReply(data: string): boolean {
  if (parseOsc10Foreground(data) !== null) return true;
  if (parseOsc11Background(data) !== null) return true;
  if (/\x1b\](10|11);/.test(data)) return true;
  if (data === '\x1b]') return true;
  // Payload after Ink stripped/split the ESC] introducer.
  if (/^(10|11);/.test(data)) return true;
  return false;
}

/** Ink/chalk `rgb(r, g, b)` token. */
export function formatRgb(rgb: Rgb): string {
  return `rgb(${rgb.r}, ${rgb.g}, ${rgb.b})`;
}

/** Ink/chalk `ansi256(n)` token — fixed 256-color cube, not remappable 16-color names. */
export function formatAnsi256(index: number): string {
  return `ansi256(${Math.max(0, Math.min(255, Math.round(index)))})`;
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

/** Decode an xterm 256 index (16–255) back to approximate RGB. */
export function ansi256ToRgb(index: number): Rgb {
  const i = Math.max(16, Math.min(255, Math.round(index)));
  if (i >= 232) {
    const y = 8 + (i - 232) * 10;
    return { r: y, g: y, b: y };
  }
  const cube = i - 16;
  const cr = Math.floor(cube / 36);
  const cg = Math.floor((cube % 36) / 6);
  const cb = cube % 6;
  const channel = (n: number) => (n === 0 ? 0 : 55 + n * 40);
  return { r: channel(cr), g: channel(cg), b: channel(cb) };
}

/**
 * Map 8-bit RGB to the nearest xterm 256-color index (16–231 cube or 232–255 greys).
 * Fast channel-round path (may hue-shift warm sand toward green/yellow).
 */
export function rgbToAnsi256(rgb: Rgb): number {
  const r = clampByte(rgb.r);
  const g = clampByte(rgb.g);
  const b = clampByte(rgb.b);

  if (r === g && g === b) {
    if (r < 8) return 16;
    if (r > 248) return 231;
    return Math.round(((r - 8) / 247) * 24) + 232;
  }

  const toCube = (c: number) => Math.round((c / 255) * 5);
  return 16 + 36 * toCube(r) + 6 * toCube(g) + toCube(b);
}

/**
 * Nearest xterm 256 color by Euclidean RGB distance (skips remappable 0–15).
 * For warm targets (r > b), require R≥G>B so sand maps to tan 180 (#d7af87).
 * Equal G/B (181 #d7afaf) reads as gray on parchment — worse than slight orange.
 */
export function rgbToAnsi256Nearest(rgb: Rgb): number {
  const r = clampByte(rgb.r);
  const g = clampByte(rgb.g);
  const b = clampByte(rgb.b);
  const warm = r > b + 8;
  let best = 16;
  let bestDist = Infinity;
  for (let i = 16; i < 256; i++) {
    const c = ansi256ToRgb(i);
    if (warm && !(c.r >= c.g && c.g > c.b)) continue;
    const dist =
      (c.r - r) * (c.r - r) + (c.g - g) * (c.g - g) + (c.b - b) * (c.b - b);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/**
 * How far to pull OSC 11 background toward black (light chrome) or white
 * (dark chrome) when synthesizing a selection wash.
 * Keep this small — selection should only be a slight tint over the terminal bg
 * (sand native highlight is ~#c0ac90 on #e0d2bc).
 */
export const SELECTION_BG_BLEND = 0.12;

/**
 * Derive a selection background from the terminal background.
 * Light chrome → slightly darker; dark chrome → slightly lighter.
 */
export function selectionWashFromBackground(
  bg: Rgb,
  lightChrome: boolean,
  blend = SELECTION_BG_BLEND,
): Rgb {
  const t = Math.min(1, Math.max(0, blend));
  if (lightChrome) {
    return {
      r: Math.round(bg.r * (1 - t)),
      g: Math.round(bg.g * (1 - t)),
      b: Math.round(bg.b * (1 - t)),
    };
  }
  return {
    r: Math.round(bg.r + (255 - bg.r) * t),
    g: Math.round(bg.g + (255 - bg.g) * t),
    b: Math.round(bg.b + (255 - bg.b) * t),
  };
}

/**
 * Ink color token for a selection wash.
 * Truecolor when available (pmux): exact darker tint of OSC 11 bg.
 * Otherwise nearest ansi256 to that tint (urxvt) — not grey-ramp, so sand
 * stays on the warm scale instead of going green (naive cube) or grey.
 */
export function selectionWashToken(
  bg: Rgb,
  lightChrome: boolean,
  level: number,
): string {
  const wash = selectionWashFromBackground(bg, lightChrome);
  if (level >= 3) return formatRgb(wash);
  return formatAnsi256(rgbToAnsi256Nearest(wash));
}

/** WCAG relative luminance; > 0.5 → light background. */
export function isLightRgb(rgb: Rgb): boolean {
  const linear = [rgb.r, rgb.g, rgb.b].map((component) => {
    const c = component / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
  return luminance > 0.5;
}

/**
 * COLORFGBG is `fg;bg` (ANSI 0–15). Light backgrounds are white (7)
 * or the bright half of the palette (8–15).
 * Returns null when unset or unparsable.
 */
export function lightFromColorFgBg(
  colorfgbg = process.env.COLORFGBG,
): boolean | null {
  if (!colorfgbg) return null;
  const parts = colorfgbg.split(';');
  const bg = Number.parseInt(parts[parts.length - 1] ?? '', 10);
  if (Number.isNaN(bg) || bg < 0 || bg > 15) return null;
  return bg === 7 || bg >= 8;
}

export type Osc11Streams = {
  input: {
    isTTY?: boolean;
    isRaw?: boolean;
    setRawMode?: (mode: boolean) => void;
    resume?: () => void;
    on: (event: 'data', listener: (chunk: Buffer | string) => void) => void;
    removeListener: (
      event: 'data',
      listener: (chunk: Buffer | string) => void,
    ) => void;
  };
  output: {
    isTTY?: boolean;
    write: (chunk: string) => unknown;
  };
  timeoutMs?: number;
};

export type OscColors = { fg: Rgb | null; bg: Rgb | null };

/**
 * Query terminal foreground (OSC 10) and background (OSC 11) in one round-trip.
 * Returns null channels when not a TTY, unanswered, or timed out.
 */
export async function queryOscColors(
  options: Osc11Streams = {
    input: process.stdin,
    output: process.stdout,
  },
): Promise<OscColors> {
  const { input, output, timeoutMs = DEFAULT_OSC_TIMEOUT_MS } = options;
  if (!input.isTTY || !output.isTTY) return { fg: null, bg: null };
  if (typeof input.setRawMode !== 'function') return { fg: null, bg: null };

  const wasRaw = input.isRaw === true;
  let settled = false;
  let buffer = '';
  let fg: Rgb | null = null;
  let bg: Rgb | null = null;

  return await new Promise<OscColors>((resolve) => {
    const finish = (result: OscColors) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      input.removeListener('data', onData);
      try {
        input.setRawMode?.(wasRaw);
      } catch {
        /* ignore restore failures */
      }
      resolve(result);
    };

    const onData = (chunk: Buffer | string) => {
      buffer += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
      if (!fg) fg = parseOsc10Foreground(buffer);
      if (!bg) bg = parseOsc11Background(buffer);
      if (fg && bg) finish({ fg, bg });
    };

    const timer = setTimeout(() => finish({ fg, bg }), timeoutMs);

    try {
      input.setRawMode?.(true);
      input.resume?.();
      input.on('data', onData);
      output.write(OSC_10_QUERY + OSC_11_QUERY);
    } catch {
      finish({ fg: null, bg: null });
    }
  });
}

/**
 * Query the terminal background with OSC 11 only.
 * Returns null if not a TTY, the terminal does not reply, or the timeout elapses.
 */
export async function queryOsc11Background(
  options: Osc11Streams = {
    input: process.stdin,
    output: process.stdout,
  },
): Promise<Rgb | null> {
  const { input, output, timeoutMs = DEFAULT_OSC_TIMEOUT_MS } = options;
  if (!input.isTTY || !output.isTTY) return null;
  if (typeof input.setRawMode !== 'function') return null;

  const wasRaw = input.isRaw === true;
  let settled = false;
  let buffer = '';

  return await new Promise<Rgb | null>((resolve) => {
    const finish = (rgb: Rgb | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      input.removeListener('data', onData);
      try {
        input.setRawMode?.(wasRaw);
      } catch {
        /* ignore restore failures */
      }
      resolve(rgb);
    };

    const onData = (chunk: Buffer | string) => {
      buffer += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
      const rgb = parseOsc11Background(buffer);
      if (rgb) finish(rgb);
    };

    const timer = setTimeout(() => finish(null), timeoutMs);

    try {
      input.setRawMode?.(true);
      input.resume?.();
      input.on('data', onData);
      output.write(OSC_11_QUERY);
    } catch {
      finish(null);
    }
  });
}

/**
 * Detect light vs dark: COLORFGBG when set, else OSC 11, else dark (false).
 * Does not query when COLORFGBG is set (light/dark only — full OSC 10/11
 * probing lives in {@link queryOscColors} via detectLightTerminal).
 */
export async function detectLightBackground(
  options?: Osc11Streams,
): Promise<boolean> {
  const fromEnv = lightFromColorFgBg();
  if (fromEnv !== null) return fromEnv;

  const rgb = await queryOsc11Background(options);
  if (rgb) return isLightRgb(rgb);
  return false;
}
