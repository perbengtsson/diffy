import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, it } from 'node:test';
import chalk from 'chalk';
import {
  detectLightBackground,
  formatAnsi256,
  formatRgb,
  isLightRgb,
  isOscColorReply,
  lightFromColorFgBg,
  OSC_10_QUERY,
  OSC_11_QUERY,
  parseHexChannel,
  parseOsc10Foreground,
  parseOsc11Background,
  queryOsc11Background,
  queryOscColors,
  rgbToAnsi256,
  rgbToAnsi256Nearest,
  selectionWashFromBackground,
  selectionWashToken,
} from './background.js';
import {
  applyProbedTerminalColors,
  detectLightTerminal,
  getTheme,
  isLightTerminal,
  resetLightTerminalDetection,
  setAppearanceMode,
} from '../theme.js';

const savedColorFgBg = process.env.COLORFGBG;

beforeEach(() => {
  resetLightTerminalDetection();
  delete process.env.COLORFGBG;
});

afterEach(() => {
  resetLightTerminalDetection();
  if (savedColorFgBg === undefined) delete process.env.COLORFGBG;
  else process.env.COLORFGBG = savedColorFgBg;
});

describe('parseHexChannel', () => {
  it('maps 2-digit and 4-digit channels to 0–255', () => {
    assert.equal(parseHexChannel('ff'), 255);
    assert.equal(parseHexChannel('00'), 0);
    assert.equal(parseHexChannel('ffff'), 255);
    assert.equal(parseHexChannel('8080'), 128);
    assert.equal(parseHexChannel('f'), 255);
  });

  it('rejects invalid channels', () => {
    assert.equal(parseHexChannel(''), null);
    assert.equal(parseHexChannel('zzzz'), null);
    assert.equal(parseHexChannel('12345'), null);
  });
});

describe('parseOsc10Foreground', () => {
  it('parses rgb: foreground replies', () => {
    assert.deepEqual(
      parseOsc10Foreground('\x1b]10;rgb:3a3a/2f2f/1f1f\x07'),
      { r: 58, g: 47, b: 31 },
    );
  });
});

describe('parseOsc11Background', () => {
  it('parses rgb: with BEL and ST terminators', () => {
    assert.deepEqual(
      parseOsc11Background('\x1b]11;rgb:ffff/ffff/ffff\x07'),
      { r: 255, g: 255, b: 255 },
    );
    assert.deepEqual(
      parseOsc11Background('\x1b]11;rgb:0000/0000/0000\x1b\\'),
      { r: 0, g: 0, b: 0 },
    );
  });

  it('parses #RRGGBB replies', () => {
    assert.deepEqual(
      parseOsc11Background('\x1b]11;#f0f0f0\x07'),
      { r: 240, g: 240, b: 240 },
    );
  });

  it('parses from a buffer with leading noise', () => {
    assert.deepEqual(
      parseOsc11Background('noise\x1b]11;rgb:1a2b/3c4d/5e6f\x07more'),
      {
        r: parseHexChannel('1a2b'),
        g: parseHexChannel('3c4d'),
        b: parseHexChannel('5e6f'),
      },
    );
  });

  it('returns null for incomplete or unknown forms', () => {
    assert.equal(parseOsc11Background('\x1b]11;rgb:ff/ff/ff'), null);
    assert.equal(parseOsc11Background('\x1b]10;rgb:ff/ff/ff\x07'), null);
  });
});

describe('selectionWashFromBackground', () => {
  it('darkens bg for light chrome and lightens for dark chrome', () => {
    const bg = { r: 100, g: 100, b: 100 };
    assert.deepEqual(selectionWashFromBackground(bg, true, 0.5), {
      r: 50,
      g: 50,
      b: 50,
    });
    assert.deepEqual(selectionWashFromBackground(bg, false, 0.5), {
      r: 178,
      g: 178,
      b: 178,
    });
  });
});

describe('rgbToAnsi256 / formatAnsi256', () => {
  it('maps greys onto the 232–255 ramp and colors onto the cube', () => {
    assert.equal(rgbToAnsi256({ r: 0, g: 0, b: 0 }), 16);
    assert.equal(rgbToAnsi256({ r: 255, g: 255, b: 255 }), 231);
    assert.equal(rgbToAnsi256({ r: 128, g: 128, b: 128 }), 244);
    // Non-grey uses the 6x6x6 cube (not the grey ramp).
    assert.equal(rgbToAnsi256({ r: 224, g: 210, b: 188 }), 188);
    assert.equal(formatAnsi256(252), 'ansi256(252)');
  });
});

describe('rgbToAnsi256Nearest', () => {
  it('keeps sand-scale washes on warm tan cube cells', () => {
    const sandWash = selectionWashFromBackground(
      { r: 0xe0, g: 0xd2, b: 0xbc },
      true,
    );
    // Tan 180 (#d7af87) — 181 reads gray on parchment; green cube snaps are worse.
    assert.equal(rgbToAnsi256Nearest(sandWash), 180);
  });
});

describe('selectionWashToken', () => {
  it('uses truecolor when level >= 3 and nearest ansi256 otherwise', () => {
    const sand = { r: 224, g: 210, b: 188 };
    const wash = selectionWashFromBackground(sand, true);
    assert.equal(selectionWashToken(sand, true, 3), formatRgb(wash));
    assert.equal(
      selectionWashToken(sand, true, 2),
      formatAnsi256(rgbToAnsi256Nearest(wash)),
    );
  });
});

describe('isLightRgb', () => {
  it('classifies white as light and near-black as dark', () => {
    assert.equal(isLightRgb({ r: 255, g: 255, b: 255 }), true);
    assert.equal(isLightRgb({ r: 240, g: 240, b: 240 }), true);
    assert.equal(isLightRgb({ r: 0, g: 0, b: 0 }), false);
    assert.equal(isLightRgb({ r: 30, g: 30, b: 30 }), false);
  });
});

describe('lightFromColorFgBg', () => {
  it('treats bg 7 and 8–15 as light', () => {
    assert.equal(lightFromColorFgBg('0;7'), true);
    assert.equal(lightFromColorFgBg('0;15'), true);
    assert.equal(lightFromColorFgBg('15;0'), false);
    assert.equal(lightFromColorFgBg('7;0'), false);
    assert.equal(lightFromColorFgBg(undefined), null);
    assert.equal(lightFromColorFgBg(''), null);
    assert.equal(lightFromColorFgBg('nope'), null);
  });
});

describe('queryOsc11Background', () => {
  it('writes OSC 11 and resolves a light reply', async () => {
    const input = new EventEmitter() as EventEmitter & {
      isTTY: boolean;
      isRaw: boolean;
      setRawMode: (mode: boolean) => void;
      resume: () => void;
    };
    input.isTTY = true;
    input.isRaw = false;
    let raw = false;
    input.setRawMode = (mode: boolean) => {
      raw = mode;
      input.isRaw = mode;
    };
    input.resume = () => {};

    let written = '';
    const output = {
      isTTY: true,
      write: (chunk: string) => {
        written += chunk;
        queueMicrotask(() => {
          input.emit('data', Buffer.from('\x1b]11;rgb:eeee/eeee/eeee\x07'));
        });
      },
    };

    const rgb = await queryOsc11Background({
      input,
      output,
      timeoutMs: 200,
    });
    assert.equal(written, OSC_11_QUERY);
    assert.deepEqual(rgb, { r: 238, g: 238, b: 238 });
    assert.equal(raw, false);
  });

  it('times out when the terminal does not reply', async () => {
    const input = new EventEmitter() as EventEmitter & {
      isTTY: boolean;
      isRaw: boolean;
      setRawMode: (mode: boolean) => void;
      resume: () => void;
    };
    input.isTTY = true;
    input.isRaw = false;
    input.setRawMode = () => {};
    input.resume = () => {};

    const rgb = await queryOsc11Background({
      input,
      output: { isTTY: true, write: () => {} },
      timeoutMs: 20,
    });
    assert.equal(rgb, null);
  });
});

describe('detectLightBackground / detectLightTerminal', () => {
  it('prefers COLORFGBG over OSC', async () => {
    process.env.COLORFGBG = '0;15';
    const input = new EventEmitter() as EventEmitter & {
      isTTY: boolean;
      setRawMode: (mode: boolean) => void;
    };
    input.isTTY = true;
    input.setRawMode = () => {
      throw new Error('OSC should not run when COLORFGBG is set');
    };
    assert.equal(
      await detectLightBackground({
        input,
        output: { isTTY: true, write: () => {} },
      }),
      true,
    );
  });

  it('caches OSC result for isLightTerminal', async () => {
    delete process.env.COLORFGBG;
    const input = new EventEmitter() as EventEmitter & {
      isTTY: boolean;
      isRaw: boolean;
      setRawMode: (mode: boolean) => void;
      resume: () => void;
    };
    input.isTTY = true;
    input.isRaw = false;
    input.setRawMode = (mode: boolean) => {
      input.isRaw = mode;
    };
    input.resume = () => {};
    const output = {
      isTTY: true,
      write: () => {
        queueMicrotask(() => {
          input.emit(
            'data',
            '\x1b]10;#3a2f1f\x07\x1b]11;#fafafa\x07',
          );
        });
      },
    };

    assert.equal(isLightTerminal(), false);
    assert.equal(await detectLightTerminal({ input, output, timeoutMs: 200 }), true);
    assert.equal(isLightTerminal(), true);
  });
});

describe('queryOscColors', () => {
  it('queries OSC 10 and 11 and returns both', async () => {
    const input = new EventEmitter() as EventEmitter & {
      isTTY: boolean;
      isRaw: boolean;
      setRawMode: (mode: boolean) => void;
      resume: () => void;
    };
    input.isTTY = true;
    input.isRaw = false;
    input.setRawMode = (mode: boolean) => {
      input.isRaw = mode;
    };
    input.resume = () => {};

    let written = '';
    const output = {
      isTTY: true,
      write: (chunk: string) => {
        written += chunk;
        queueMicrotask(() => {
          input.emit(
            'data',
            '\x1b]10;rgb:3a3a/2f2f/1f1f\x07\x1b]11;rgb:fafa/fafa/fafa\x07',
          );
        });
      },
    };

    const colors = await queryOscColors({ input, output, timeoutMs: 200 });
    assert.equal(written, OSC_10_QUERY + OSC_11_QUERY);
    assert.deepEqual(colors.fg, { r: 58, g: 47, b: 31 });
    assert.deepEqual(colors.bg, { r: 250, g: 250, b: 250 });
  });
});

describe('appearance mode', () => {
  it('forces light and dark regardless of detection', async () => {
    process.env.COLORFGBG = '0;15';
    assert.equal(await detectLightTerminal(), true);

    setAppearanceMode('dark');
    assert.equal(isLightTerminal(), false);

    setAppearanceMode('light');
    assert.equal(isLightTerminal(), true);

    setAppearanceMode('terminal');
    assert.equal(isLightTerminal(), true);
  });

  it('falls back to COLORFGBG in terminal mode without OSC cache', () => {
    process.env.COLORFGBG = '0;15';
    setAppearanceMode('terminal');
    assert.equal(isLightTerminal(), true);

    process.env.COLORFGBG = '15;0';
    assert.equal(isLightTerminal(), false);
  });

  it('uses contrasting ansi256 wash when OSC bg is missing', () => {
    delete process.env.COLORFGBG;
    setAppearanceMode('light');
    const lightTheme = getTheme();
    // Never named gray/whiteBright — sand remaps those to near-black.
    assert.equal(lightTheme.selectedBg, 'ansi256(180)');
    assert.equal(lightTheme.selectedFg, 'ansi256(232)');

    setAppearanceMode('dark');
    const darkTheme = getTheme();
    assert.equal(darkTheme.selectedBg, 'ansi256(236)');
    assert.equal(darkTheme.selectedFg, 'ansi256(255)');
  });

  it('tints OSC bg into selection wash and uses it for light/dark', async () => {
    delete process.env.COLORFGBG;
    const input = new EventEmitter() as EventEmitter & {
      isTTY: boolean;
      isRaw: boolean;
      setRawMode: (mode: boolean) => void;
      resume: () => void;
    };
    input.isTTY = true;
    input.isRaw = false;
    input.setRawMode = (mode: boolean) => {
      input.isRaw = mode;
    };
    input.resume = () => {};
    const output = {
      isTTY: true,
      write: () => {
        queueMicrotask(() => {
          input.emit(
            'data',
            '\x1b]10;#3a2f1f\x07\x1b]11;#f5e6c8\x07',
          );
        });
      },
    };

    setAppearanceMode('terminal');
    await detectLightTerminal({ input, output, timeoutMs: 200 });
    assert.equal(isLightTerminal(), true);
    const bg = { r: 245, g: 230, b: 200 };
    const wash = selectionWashFromBackground(bg, true);
    const theme = getTheme();
    assert.equal(theme.selectedBg, selectionWashToken(bg, true, chalk.level));
    assert.equal(
      theme.selectedFg,
      isLightRgb(wash) ? 'ansi256(232)' : 'ansi256(255)',
    );

    // Forced dark flips the blend direction while keeping OSC bg.
    setAppearanceMode('dark');
    assert.equal(
      getTheme().selectedBg,
      selectionWashToken(bg, false, chalk.level),
    );
  });

  it('applyProbedTerminalColors updates bg cache for selection and light/dark', () => {
    setAppearanceMode('terminal');
    assert.equal(
      applyProbedTerminalColors({ r: 10, g: 20, b: 30 }, { r: 200, g: 200, b: 200 }),
      true,
    );
    const bg = { r: 200, g: 200, b: 200 };
    assert.equal(
      getTheme().selectedBg,
      selectionWashToken(bg, isLightTerminal(), chalk.level),
    );
    assert.equal(
      applyProbedTerminalColors({ r: 10, g: 20, b: 30 }, { r: 200, g: 200, b: 200 }),
      false,
    );
    // Foreground-only OSC updates do not churn theme chrome.
    assert.equal(
      applyProbedTerminalColors({ r: 11, g: 20, b: 30 }, { r: 200, g: 200, b: 200 }),
      false,
    );
    assert.equal(
      applyProbedTerminalColors({ r: 11, g: 20, b: 30 }, { r: 10, g: 10, b: 10 }),
      true,
    );
  });
});

describe('isOscColorReply', () => {
  it('detects OSC 10/11 replies and Ink-fragmented pieces', () => {
    assert.equal(isOscColorReply('\x1b]10;#ffffff\x07'), true);
    assert.equal(isOscColorReply('\x1b]11;rgb:ff/ff/ff\x07'), true);
    assert.equal(isOscColorReply('\x1b]'), true);
    assert.equal(isOscColorReply('10;#ffffff\x07'), true);
    assert.equal(isOscColorReply('11;rgb:ff/ff/ff\x07'), true);
    assert.equal(isOscColorReply('\x1b[I'), false);
    assert.equal(isOscColorReply('a'), false);
  });

  it('parses colors after reassembling Ink-split OSC chunks', () => {
    const buffer = `\x1b]10;#3a2f1f\x07`.replace(
      '\x1b]10;#3a2f1f\x07',
      // Simulate Ink: ESC] then payload as separate emits, concatenated.
      '\x1b]' + '10;#3a2f1f\x07',
    );
    assert.deepEqual(parseOsc10Foreground(buffer), { r: 58, g: 47, b: 31 });
    const both =
      '\x1b]' +
      '10;#3a2f1f\x07' +
      '\x1b]' +
      '11;#f5e6c8\x07';
    assert.deepEqual(parseOsc10Foreground(both), { r: 58, g: 47, b: 31 });
    assert.deepEqual(parseOsc11Background(both), { r: 245, g: 230, b: 200 });
  });
});
