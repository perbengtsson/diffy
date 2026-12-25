import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  detectLightBackground,
  isLightRgb,
  lightFromColorFgBg,
  OSC_11_QUERY,
  parseHexChannel,
  parseOsc11Background,
  queryOsc11Background,
} from './background.js';
import {
  detectLightTerminal,
  isLightTerminal,
  resetLightTerminalDetection,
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
          input.emit('data', '\x1b]11;#fafafa\x07');
        });
      },
    };

    assert.equal(isLightTerminal(), false);
    assert.equal(await detectLightTerminal({ input, output, timeoutMs: 200 }), true);
    assert.equal(isLightTerminal(), true);
  });
});
