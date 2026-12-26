import chalk from 'chalk';
import {
  formatRgb,
  isLightRgb,
  lightFromColorFgBg,
  queryOscColors,
  type Osc11Streams,
  type Rgb,
} from './terminal/background.js';

export type Theme = {
  addedFg: string;
  addedBg: string;
  removedFg: string;
  removedBg: string;
  contextFg: string;
  hunkHeaderFg: string;
  selectedBg: string;
  selectedFg: string;
  borderFg: string;
  statusFg: string;
  dimFg: string;
  defaultFg: string;
  /** Temporary tab label — gray / softer than pinned `defaultFg`. */
  tabPreviewFg: string;
};

export type DiffBgPair = { addedBg: string; removedBg: string };

export type DiffBgPalette = {
  id: string;
  label: string;
  blurb: string;
  dark: { truecolor: DiffBgPair; ansi256: DiffBgPair };
  light: { truecolor: DiffBgPair; ansi256: DiffBgPair };
};

/** Named alternatives for add/delete row backgrounds — pick via Themes (`t`) in the app. */
export const DIFF_BG_PALETTES: DiffBgPalette[] = [
  {
    id: 'slate',
    label: 'Slate green / brick',
    blurb: 'Desaturated — less candy, more UI chrome',
    dark: {
      truecolor: { addedBg: 'rgb(32, 44, 36)', removedBg: 'rgb(48, 32, 32)' },
      ansi256: { addedBg: 'ansi256(236)', removedBg: 'ansi256(235)' },
    },
    light: {
      // Keep desaturated, but strong enough to read on white terminals.
      truecolor: { addedBg: 'rgb(200, 218, 206)', removedBg: 'rgb(222, 204, 204)' },
      ansi256: { addedBg: 'ansi256(151)', removedBg: 'ansi256(224)' },
    },
  },
  {
    id: 'classic',
    label: 'Classic',
    blurb: 'Original forest green / maroon',
    dark: {
      truecolor: { addedBg: 'rgb(24, 56, 24)', removedBg: 'rgb(56, 24, 24)' },
      ansi256: { addedBg: 'ansi256(22)', removedBg: 'ansi256(52)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(228, 240, 228)', removedBg: 'rgb(240, 228, 228)' },
      ansi256: { addedBg: 'ansi256(151)', removedBg: 'ansi256(210)' },
    },
  },
  {
    id: 'soft',
    label: 'Soft tint',
    blurb: 'Very muted — almost just a wash',
    dark: {
      truecolor: { addedBg: 'rgb(28, 40, 28)', removedBg: 'rgb(40, 28, 28)' },
      ansi256: { addedBg: 'ansi256(23)', removedBg: 'ansi256(52)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(236, 244, 236)', removedBg: 'rgb(244, 236, 236)' },
      ansi256: { addedBg: 'ansi256(194)', removedBg: 'ansi256(224)' },
    },
  },
  {
    id: 'moss',
    label: 'Moss / rose',
    blurb: 'Cooler green, slightly warmer red',
    dark: {
      truecolor: { addedBg: 'rgb(20, 48, 40)', removedBg: 'rgb(56, 28, 24)' },
      ansi256: { addedBg: 'ansi256(23)', removedBg: 'ansi256(88)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(220, 236, 228)', removedBg: 'rgb(244, 228, 224)' },
      ansi256: { addedBg: 'ansi256(151)', removedBg: 'ansi256(217)' },
    },
  },
  {
    id: 'github',
    label: 'GitHub-ish',
    blurb: 'Closer to GitHub dark/light diff wash',
    dark: {
      truecolor: { addedBg: 'rgb(18, 48, 33)', removedBg: 'rgb(61, 26, 26)' },
      ansi256: { addedBg: 'ansi256(22)', removedBg: 'ansi256(52)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(218, 251, 225)', removedBg: 'rgb(255, 235, 233)' },
      ansi256: { addedBg: 'ansi256(157)', removedBg: 'ansi256(224)' },
    },
  },
  {
    id: 'contrast',
    label: 'Higher contrast',
    blurb: 'Stronger blocks — easier to spot at a glance',
    dark: {
      truecolor: { addedBg: 'rgb(16, 64, 16)', removedBg: 'rgb(64, 16, 16)' },
      ansi256: { addedBg: 'ansi256(28)', removedBg: 'ansi256(88)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(200, 232, 200)', removedBg: 'rgb(236, 200, 200)' },
      ansi256: { addedBg: 'ansi256(114)', removedBg: 'ansi256(174)' },
    },
  },
  {
    id: 'deep',
    label: 'Deep ink',
    blurb: 'Darker, denser wash',
    dark: {
      truecolor: { addedBg: 'rgb(12, 36, 12)', removedBg: 'rgb(36, 12, 12)' },
      ansi256: { addedBg: 'ansi256(22)', removedBg: 'ansi256(52)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(210, 230, 210)', removedBg: 'rgb(230, 210, 210)' },
      ansi256: { addedBg: 'ansi256(151)', removedBg: 'ansi256(181)' },
    },
  },
  {
    id: 'neon-edge',
    label: 'Neon edge',
    blurb: 'Punchier — almost highlighter',
    dark: {
      truecolor: { addedBg: 'rgb(8, 72, 32)', removedBg: 'rgb(72, 16, 24)' },
      ansi256: { addedBg: 'ansi256(22)', removedBg: 'ansi256(88)' },
    },
    light: {
      truecolor: { addedBg: 'rgb(180, 245, 200)', removedBg: 'rgb(255, 200, 200)' },
      ansi256: { addedBg: 'ansi256(157)', removedBg: 'ansi256(217)' },
    },
  },
];

export const DEFAULT_DIFF_BG_PALETTE_ID = 'slate';

/** UI chrome / syntax light-dark preference (Themes → Appearance). */
export type AppearanceMode = 'dark' | 'light' | 'terminal';

export const APPEARANCE_MODES: ReadonlyArray<{
  id: AppearanceMode;
  label: string;
  blurb: string;
}> = [
  {
    id: 'dark',
    label: 'Dark',
    blurb: 'Force dark chrome and syntax',
  },
  {
    id: 'light',
    label: 'Light',
    blurb: 'Force light chrome and syntax',
  },
  {
    id: 'terminal',
    label: 'Terminal',
    blurb: 'Auto light/dark; selection uses terminal fg/bg',
  },
];

export const DEFAULT_APPEARANCE_MODE: AppearanceMode = 'terminal';

export function findAppearanceMode(id: string): (typeof APPEARANCE_MODES)[number] {
  return (
    APPEARANCE_MODES.find((m) => m.id === id) ??
    APPEARANCE_MODES.find((m) => m.id === DEFAULT_APPEARANCE_MODE) ??
    APPEARANCE_MODES[0]!
  );
}

/** User preference; `terminal` defers to detection cache / COLORFGBG. */
let appearanceMode: AppearanceMode = DEFAULT_APPEARANCE_MODE;

/** Set by {@link detectLightTerminal} before the UI mounts. */
let lightTerminalOverride: boolean | undefined;

/** Real terminal fg/bg from OSC 10/11 — used for Terminal-mode selection wash. */
let terminalFgRgb: Rgb | undefined;
let terminalBgRgb: Rgb | undefined;

export function getAppearanceMode(): AppearanceMode {
  return appearanceMode;
}

export function setAppearanceMode(mode: AppearanceMode): void {
  appearanceMode = findAppearanceMode(mode).id;
}

function rgbEqual(a: Rgb | undefined, b: Rgb | null | undefined): boolean {
  if (!a || !b) return a === b;
  return a.r === b.r && a.g === b.g && a.b === b.b;
}

/**
 * Apply a mid-session OSC 10/11 probe (e.g. after terminal focus-in).
 * Updates selection colors and light/dark when COLORFGBG is unset.
 * @returns true when theme-affecting values changed.
 */
export function applyProbedTerminalColors(
  fg: Rgb | null,
  bg: Rgb | null,
): boolean {
  let changed = false;
  if (fg && !rgbEqual(terminalFgRgb, fg)) {
    terminalFgRgb = fg;
    changed = true;
  }
  if (bg && !rgbEqual(terminalBgRgb, bg)) {
    terminalBgRgb = bg;
    changed = true;
  }
  // COLORFGBG is fixed for the process; only OSC bg can refresh light/dark.
  if (bg && lightFromColorFgBg() === null) {
    const light = isLightRgb(bg);
    if (lightTerminalOverride !== light) {
      lightTerminalOverride = light;
      changed = true;
    }
  }
  return changed;
}

/** Test helper — clear cached OSC/COLORFGBG detection and appearance preference. */
export function resetLightTerminalDetection(): void {
  lightTerminalOverride = undefined;
  terminalFgRgb = undefined;
  terminalBgRgb = undefined;
  appearanceMode = DEFAULT_APPEARANCE_MODE;
}

/**
 * Probe OSC 10/11 for real fg/bg (selection), then resolve light vs dark.
 * COLORFGBG wins for light/dark when set; otherwise OSC 11 luminance.
 * Call once at startup before Ink renders.
 */
export async function detectLightTerminal(
  options?: Osc11Streams,
): Promise<boolean> {
  const colors = await queryOscColors(options);
  terminalFgRgb = colors.fg ?? undefined;
  terminalBgRgb = colors.bg ?? undefined;

  const fromEnv = lightFromColorFgBg();
  if (fromEnv !== null) {
    lightTerminalOverride = fromEnv;
  } else if (colors.bg) {
    lightTerminalOverride = isLightRgb(colors.bg);
  } else {
    lightTerminalOverride = false;
  }
  return lightTerminalOverride;
}

function resolveSelectionColors(): {
  selectedBg: string;
  selectedFg: string;
} {
  // Terminal mode: paint selection with the real theme foreground (OSC 10),
  // text with the real background (OSC 11) — same idea as native select.
  if (
    getAppearanceMode() === 'terminal' &&
    terminalFgRgb &&
    terminalBgRgb
  ) {
    return {
      selectedBg: formatRgb(terminalFgRgb),
      selectedFg: formatRgb(terminalBgRgb),
    };
  }
  // Forced light/dark (or no OSC): ANSI gray wash — not black (too dark).
  return {
    selectedBg: 'gray',
    selectedFg: 'whiteBright',
  };
}

/**
 * True when Diffy should use light chrome / syntax.
 * Honors Appearance (dark/light/terminal); terminal mode uses OSC/COLORFGBG cache.
 */
export function isLightTerminal(): boolean {
  if (appearanceMode === 'light') return true;
  if (appearanceMode === 'dark') return false;
  if (lightTerminalOverride !== undefined) return lightTerminalOverride;
  return lightFromColorFgBg() === true;
}

export function resolveDiffBackground(
  palette: DiffBgPalette,
  light = isLightTerminal(),
  level = chalk.level,
): DiffBgPair {
  const side = light ? palette.light : palette.dark;
  return level >= 3 ? side.truecolor : side.ansi256;
}

export function findDiffBgPalette(id: string): DiffBgPalette {
  const resolved = id === 'current' ? 'classic' : id;
  return (
    DIFF_BG_PALETTES.find((p) => p.id === resolved) ??
    DIFF_BG_PALETTES.find((p) => p.id === DEFAULT_DIFF_BG_PALETTE_ID) ??
    DIFF_BG_PALETTES[0]!
  );
}

export function getTheme(diffBgPaletteId: string = DEFAULT_DIFF_BG_PALETTE_ID): Theme {
  const light = isLightTerminal();
  const diffBg = resolveDiffBackground(findDiffBgPalette(diffBgPaletteId), light);
  const { selectedBg, selectedFg } = resolveSelectionColors();
  if (light) {
    return {
      addedFg: 'green',
      addedBg: diffBg.addedBg,
      removedFg: 'red',
      removedBg: diffBg.removedBg,
      contextFg: 'black',
      hunkHeaderFg: 'cyan',
      selectedBg,
      selectedFg,
      // Soft gray chrome — visible on light bg, still behind tree │ (dimFg/gray).
      borderFg: 'ansi256(245)',
      statusFg: 'black',
      dimFg: 'gray',
      defaultFg: 'black',
      // Muted vs pinned black — still readable with bold tab labels.
      tabPreviewFg: 'gray',
    };
  }
  return {
    addedFg: 'green',
    addedBg: diffBg.addedBg,
    removedFg: 'red',
    removedBg: diffBg.removedBg,
    contextFg: 'white',
    hunkHeaderFg: 'cyan',
    selectedBg,
    selectedFg,
    // Near-white chrome so frames stay behind tree │ guides (dimFg/gray).
    borderFg: 'ansi256(250)',
    statusFg: 'whiteBright',
    dimFg: 'gray',
    defaultFg: 'whiteBright',
    // Softer than pinned whiteBright; ansi250 stays readable without dimColor.
    tabPreviewFg: 'ansi256(250)',
  };
}
