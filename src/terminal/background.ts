/**
 * Terminal background detection via COLORFGBG and OSC 11.
 * Used so Diffy can pick light vs dark theme chrome.
 */

export type Rgb = { r: number; g: number; b: number };

/** OSC 11 background-color query (BEL-terminated). */
export const OSC_11_QUERY = '\x1b]11;?\x07';

const DEFAULT_OSC_TIMEOUT_MS = 100;

/** Convert an xterm-style hex channel (1–4 digits) to 0–255. */
export function parseHexChannel(channel: string): number | null {
  if (!/^[0-9a-f]+$/i.test(channel) || channel.length > 4) return null;
  const value = Number.parseInt(channel, 16);
  if (Number.isNaN(value)) return null;
  const max = 16 ** channel.length - 1;
  return Math.round((value / max) * 255);
}

/**
 * Parse an OSC 11 reply into 8-bit RGB.
 * Accepts `rgb:R/G/B` (1–4 hex digits per channel) and `#RRGGBB`,
 * terminated by BEL or ST.
 */
export function parseOsc11Background(sequence: string): Rgb | null {
  const rgbMatch =
    /\x1b\]11;rgb:([0-9a-f]{1,4})\/([0-9a-f]{1,4})\/([0-9a-f]{1,4})(?:\x07|\x1b\\)/i.exec(
      sequence,
    );
  if (rgbMatch) {
    const r = parseHexChannel(rgbMatch[1]!);
    const g = parseHexChannel(rgbMatch[2]!);
    const b = parseHexChannel(rgbMatch[3]!);
    if (r === null || g === null || b === null) return null;
    return { r, g, b };
  }

  const hexMatch =
    /\x1b\]11;#([0-9a-f]{6})(?:\x07|\x1b\\)/i.exec(sequence);
  if (!hexMatch) return null;
  const hex = hexMatch[1]!;
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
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

/**
 * Query the terminal background with OSC 11.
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
