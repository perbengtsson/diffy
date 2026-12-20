import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  renamePath,
  renamePathErrorMessage,
  resolveRenameInPlace,
} from './renamePath.js';

describe('resolveRenameInPlace', () => {
  const root = '/tmp/repo';

  it('renames a file within its parent', () => {
    assert.deepEqual(resolveRenameInPlace(root, 'src/a.ts', 'b.ts'), {
      ok: true,
      fromAbs: join(root, 'src', 'a.ts'),
      toAbs: join(root, 'src', 'b.ts'),
      fromRel: 'src/a.ts',
      toRel: 'src/b.ts',
    });
  });

  it('renames a top-level folder', () => {
    assert.deepEqual(resolveRenameInPlace(root, 'src', 'lib'), {
      ok: true,
      fromAbs: join(root, 'src'),
      toAbs: join(root, 'lib'),
      fromRel: 'src',
      toRel: 'lib',
    });
  });

  it('rejects empty, multi-segment, and unchanged names', () => {
    assert.equal(resolveRenameInPlace(root, 'src/a.ts', '').ok, false);
    assert.equal(resolveRenameInPlace(root, 'src/a.ts', 'x/y').ok, false);
    assert.equal(resolveRenameInPlace(root, 'src/a.ts', 'a.ts').ok, false);
  });
});

describe('renamePath', () => {
  it('renames and refuses overwrite', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'diffy-rename-'));
    try {
      await mkdir(join(dir, 'src'));
      const from = join(dir, 'src', 'a.ts');
      const to = join(dir, 'src', 'b.ts');
      await writeFile(from, 'hi', 'utf8');
      await renamePath(from, to);
      assert.equal(await readFile(to, 'utf8'), 'hi');

      await writeFile(from, 'other', 'utf8');
      await assert.rejects(() => renamePath(from, to), (err: NodeJS.ErrnoException) => {
        assert.equal(err.code, 'EEXIST');
        assert.equal(renamePathErrorMessage(err), 'Target already exists');
        return true;
      });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
