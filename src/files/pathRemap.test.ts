import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pathIsUnder, remapPathPrefix } from './pathRemap.js';

describe('remapPathPrefix', () => {
  it('remaps the exact path and descendants', () => {
    assert.equal(remapPathPrefix('src/a', 'src/a', 'src/b'), 'src/b');
    assert.equal(remapPathPrefix('src/a/x.ts', 'src/a', 'src/b'), 'src/b/x.ts');
    assert.equal(remapPathPrefix('src/ab', 'src/a', 'src/b'), 'src/ab');
  });
});

describe('pathIsUnder', () => {
  it('matches the root and children only', () => {
    assert.equal(pathIsUnder('src', 'src'), true);
    assert.equal(pathIsUnder('src/a.ts', 'src'), true);
    assert.equal(pathIsUnder('src2', 'src'), false);
  });
});
