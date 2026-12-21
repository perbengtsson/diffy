import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultOpenCommand } from './openExternal.js';

describe('defaultOpenCommand', () => {
  it('uses open on macOS', () => {
    assert.deepEqual(defaultOpenCommand('darwin'), {
      command: 'open',
      argsPrefix: [],
    });
  });

  it('uses xdg-open on Linux', () => {
    assert.deepEqual(defaultOpenCommand('linux'), {
      command: 'xdg-open',
      argsPrefix: [],
    });
  });

  it('uses cmd start on Windows', () => {
    assert.deepEqual(defaultOpenCommand('win32'), {
      command: 'cmd',
      argsPrefix: ['/c', 'start', ''],
    });
  });
});
