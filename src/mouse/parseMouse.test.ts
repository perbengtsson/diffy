import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isFocusInEvent,
  isFocusOutEvent,
  parseMouseEvent,
} from './parseMouse.js';

describe('parseMouseEvent', () => {
  it('parses a left click', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<0;12;4M'), {
      kind: 'click',
      x: 12,
      y: 4,
      button: 0,
    });
  });

  it('parses a left release (button 0)', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<0;12;4m'), {
      kind: 'release',
      x: 12,
      y: 4,
      button: 0,
    });
  });

  it('parses a legacy release encoded as button 3', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<3;12;4m'), {
      kind: 'release',
      x: 12,
      y: 4,
      button: 3,
    });
  });

  it('parses left drag motion (button 32)', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<32;20;8M'), {
      kind: 'drag',
      x: 20,
      y: 8,
      button: 0,
    });
  });

  it('parses wheel up/down', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<64;1;1M'), {
      kind: 'wheel',
      x: 1,
      y: 1,
      direction: 'up',
    });
    assert.deepEqual(parseMouseEvent('\x1b[<65;1;1M'), {
      kind: 'wheel',
      x: 1,
      y: 1,
      direction: 'down',
    });
  });

  it('accepts modifier bits on click, drag, and wheel', () => {
    assert.equal(parseMouseEvent('\x1b[<4;3;3M')?.kind, 'click'); // shift
    assert.equal(parseMouseEvent('\x1b[<36;3;3M')?.kind, 'drag'); // shift+motion
    assert.equal(parseMouseEvent('\x1b[<68;3;3M')?.kind, 'wheel'); // shift+wheel up
  });

  it('parses a right click (button 2)', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<2;12;4M'), {
      kind: 'click',
      x: 12,
      y: 4,
      button: 2,
    });
  });

  it('parses a right release (button 2)', () => {
    assert.deepEqual(parseMouseEvent('\x1b[<2;12;4m'), {
      kind: 'release',
      x: 12,
      y: 4,
      button: 2,
    });
  });

  it('ignores middle presses and right drag', () => {
    assert.equal(parseMouseEvent('\x1b[<1;3;3M'), null);
    assert.equal(parseMouseEvent('\x1b[<34;3;3M'), null); // right + motion
  });
});

describe('focus report events', () => {
  it('detects focus in/out', () => {
    assert.equal(isFocusInEvent('\x1b[I'), true);
    assert.equal(isFocusOutEvent('\x1b[O'), true);
    assert.equal(isFocusInEvent('\x1b[O'), false);
    assert.equal(isFocusOutEvent('\x1b[I'), false);
    assert.equal(isFocusInEvent('\x1b[<0;1;1M'), false);
  });
});
