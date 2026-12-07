import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { RESTORE_TERMINAL, restoreTerminal } from './restore.js';

describe('restoreTerminal', () => {
  it('writes focus-off, mouse-off, exit-alt-screen, and show-cursor', () => {
    assert.match(RESTORE_TERMINAL, /\x1b\[\?1004l/);
    assert.match(RESTORE_TERMINAL, /\x1b\[\?1006l/);
    assert.match(RESTORE_TERMINAL, /\x1b\[\?1049l/);
    assert.match(RESTORE_TERMINAL, /\x1b\[\?25h/);
  });

  it('writes when the stream is a TTY', () => {
    let written = '';
    restoreTerminal({
      isTTY: true,
      write: (chunk) => {
        written += chunk;
      },
    });
    assert.equal(written, RESTORE_TERMINAL);
  });

  it('skips non-TTY streams', () => {
    let writes = 0;
    restoreTerminal({
      isTTY: false,
      write: () => {
        writes += 1;
      },
    });
    assert.equal(writes, 0);
  });
});
