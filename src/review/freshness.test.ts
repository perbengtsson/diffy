import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DisplayLine } from '../diff/types.js';
import {
  classifyCommentFreshness,
  freshnessLabel,
  freshnessMarker,
} from './freshness.js';
import type { ReviewComment } from './types.js';

function comment(
  partial: Partial<ReviewComment> &
    Pick<ReviewComment, 'side' | 'line' | 'snippet'>,
): ReviewComment {
  return {
    id: 'c1',
    path: 'a.ts',
    body: 'note',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

describe('classifyCommentFreshness', () => {
  it('returns ok when side+line and snippet match', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'hello', newLineNo: 10 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'new', line: 10, snippet: 'hello' }),
        lines,
      ),
      'ok',
    );
  });

  it('returns ok when anchor exists and snippet is empty', () => {
    const lines: DisplayLine[] = [
      { kind: 'context', content: 'x', oldLineNo: 2, newLineNo: 2 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'context', line: 2, snippet: '' }),
        lines,
      ),
      'ok',
    );
  });

  it('returns outdated when side+line exists but text changed', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'changed', newLineNo: 10 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'new', line: 10, snippet: 'hello' }),
        lines,
      ),
      'outdated',
    );
  });

  it('returns moved when snippet appears at another line', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'hello', newLineNo: 14 },
      { kind: 'context', content: 'other', oldLineNo: 1, newLineNo: 1 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'new', line: 10, snippet: 'hello' }),
        lines,
      ),
      'moved',
    );
  });

  it('returns outdated when a context line was modified (side flip)', () => {
    // Comment was on unchanged L10; now the row is delete+add at L10.
    const lines: DisplayLine[] = [
      { kind: 'delete', content: 'hello', oldLineNo: 10 },
      { kind: 'add', content: 'hello!', newLineNo: 10 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'context', line: 10, snippet: 'hello' }),
        lines,
      ),
      'outdated',
    );
  });

  it('returns outdated when new-side line was replaced at same number', () => {
    const lines: DisplayLine[] = [
      { kind: 'delete', content: 'hello', oldLineNo: 10 },
      { kind: 'add', content: 'hello!', newLineNo: 10 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'new', line: 10, snippet: 'hello' }),
        lines,
      ),
      'outdated',
    );
  });

  it('returns missing when neither anchor nor snippet is found', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'other', newLineNo: 3 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'new', line: 10, snippet: 'hello' }),
        lines,
      ),
      'missing',
    );
  });

  it('returns missing for empty display lines', () => {
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'old', line: 1, snippet: 'gone' }),
        [],
      ),
      'missing',
    );
  });

  it('prefers outdated over moved when anchor text changed', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'new-at-10', newLineNo: 10 },
      { kind: 'add', content: 'hello', newLineNo: 20 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({ side: 'new', line: 10, snippet: 'hello' }),
        lines,
      ),
      'outdated',
    );
  });

  it('returns ok for a matching multi-line range snippet', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'one', newLineNo: 23 },
      { kind: 'add', content: 'two', newLineNo: 24 },
      { kind: 'add', content: 'three', newLineNo: 25 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({
          side: 'new',
          line: 23,
          endLine: 25,
          snippet: 'one\ntwo\nthree',
        }),
        lines,
      ),
      'ok',
    );
  });

  it('returns outdated when a range snippet no longer matches', () => {
    const lines: DisplayLine[] = [
      { kind: 'add', content: 'one', newLineNo: 23 },
      { kind: 'add', content: 'CHANGED', newLineNo: 24 },
      { kind: 'add', content: 'three', newLineNo: 25 },
    ];
    assert.equal(
      classifyCommentFreshness(
        comment({
          side: 'new',
          line: 23,
          endLine: 25,
          snippet: 'one\ntwo\nthree',
        }),
        lines,
      ),
      'outdated',
    );
  });
});

describe('freshnessMarker / freshnessLabel', () => {
  it('maps statuses to markers and labels', () => {
    assert.equal(freshnessMarker('ok'), ' ');
    assert.equal(freshnessMarker('outdated'), '!');
    assert.equal(freshnessMarker('moved'), '~');
    assert.equal(freshnessMarker('missing'), '?');
    assert.equal(freshnessLabel('outdated'), 'outdated');
    assert.equal(freshnessLabel('moved'), 'moved');
    assert.equal(freshnessLabel('missing'), 'missing');
    assert.equal(freshnessLabel('ok'), 'ok');
  });
});
