import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  backspaceChar,
  deleteChar,
  fitValueAroundCaret,
  insertChar,
  moveCaret,
  moveCaretTo,
} from './textField.js';

describe('textField editing', () => {
  it('inserts at the caret', () => {
    assert.deepEqual(insertChar({ text: 'ab', caret: 1 }, 'X'), {
      text: 'aXb',
      caret: 2,
    });
    assert.deepEqual(insertChar({ text: 'ab', caret: 0 }, 'X'), {
      text: 'Xab',
      caret: 1,
    });
    assert.deepEqual(insertChar({ text: 'ab', caret: 2 }, 'X'), {
      text: 'abX',
      caret: 3,
    });
  });

  it('backspaces before the caret', () => {
    assert.deepEqual(backspaceChar({ text: 'ab', caret: 1 }), {
      text: 'b',
      caret: 0,
    });
    assert.deepEqual(backspaceChar({ text: 'ab', caret: 0 }), {
      text: 'ab',
      caret: 0,
    });
  });

  it('deletes after the caret', () => {
    assert.deepEqual(deleteChar({ text: 'ab', caret: 0 }), {
      text: 'b',
      caret: 0,
    });
    assert.deepEqual(deleteChar({ text: 'ab', caret: 2 }), {
      text: 'ab',
      caret: 2,
    });
  });

  it('moves and clamps the caret', () => {
    assert.deepEqual(moveCaret({ text: 'ab', caret: 1 }, -1), {
      text: 'ab',
      caret: 0,
    });
    assert.deepEqual(moveCaret({ text: 'ab', caret: 1 }, 1), {
      text: 'ab',
      caret: 2,
    });
    assert.deepEqual(moveCaretTo({ text: 'ab', caret: 1 }, 99), {
      text: 'ab',
      caret: 2,
    });
  });
});

describe('fitValueAroundCaret', () => {
  it('splits short values at the caret', () => {
    assert.deepEqual(fitValueAroundCaret('hello', 2, 10), {
      before: 'he',
      after: 'llo',
    });
  });

  it('fits within budget when truncated', () => {
    const { before, after } = fitValueAroundCaret('abcdefghij', 8, 5);
    assert.ok(before.length + after.length <= 5);
  });

  it('keeps typing-at-end readable', () => {
    const { before, after } = fitValueAroundCaret('abcdefghij', 10, 6);
    assert.ok(before.length + after.length <= 6);
    assert.equal(after, '');
    assert.ok(before.endsWith('j') || before.endsWith('…'));
  });
});
