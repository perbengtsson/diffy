import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DisplayLine } from './types.js';
import { formatSelectedDiffText } from './selectedText.js';

function line(content: string): DisplayLine {
  return { kind: 'context', content };
}

describe('formatSelectedDiffText', () => {
  it('returns empty for empty lines', () => {
    assert.equal(formatSelectedDiffText([], 0, 0), '');
  });

  it('copies a single line body', () => {
    assert.equal(
      formatSelectedDiffText([line('alpha'), line('beta')], 1, 1),
      'beta',
    );
  });

  it('joins an inclusive multi-line range with newlines', () => {
    assert.equal(
      formatSelectedDiffText(
        [line('a'), line('b'), line('c'), line('d')],
        1,
        3,
      ),
      'b\nc\nd',
    );
  });

  it('normalizes reversed ranges and clamps to bounds', () => {
    assert.equal(
      formatSelectedDiffText([line('a'), line('b'), line('c')], 5, 1),
      'b\nc',
    );
  });
});
