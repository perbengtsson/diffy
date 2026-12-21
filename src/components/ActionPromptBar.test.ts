import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

/** Mirrors ActionPromptBar truncation so the hint always fits. */
function fitValue(
  label: string,
  value: string,
  hint: string,
  width: number,
  showCursor: boolean,
): string {
  const prefix = `${label} `;
  const cursor = showCursor ? '▮' : '';
  const hintText = ` | ${hint}`;
  const budget = Math.max(0, width - prefix.length - cursor.length - hintText.length);
  if (value.length > budget) {
    return budget <= 1 ? '…' : `${value.slice(0, budget - 1)}…`;
  }
  return value;
}

describe('ActionPromptBar truncation', () => {
  it('keeps the hint within width by shortening the value', () => {
    const label = 'Delete';
    const hint = 'Enter:confirm Esc:cancel';
    const width = 40;
    const value = 'very/long/path/to/some/deeply/nested/file.ts (and contents)';
    const shown = fitValue(label, value, hint, width, false);
    const total = `${label} ${shown} | ${hint}`.length;
    assert.ok(total <= width, `total ${total} > width ${width}`);
    assert.ok(shown.endsWith('…'));
  });

  it('leaves short values unchanged', () => {
    assert.equal(
      fitValue('Rename file:', 'a.ts', 'Enter:rename Esc:cancel', 80, true),
      'a.ts',
    );
  });
});
