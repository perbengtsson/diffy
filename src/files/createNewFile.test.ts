import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  createEmptyFile,
  createEmptyFileErrorMessage,
  resolveNewFilePath,
} from './createNewFile.js';

describe('resolveNewFilePath', () => {
  const root = '/tmp/repo';

  it('joins a simple name under the directory', () => {
    assert.deepEqual(resolveNewFilePath(root, 'src', 'foo.ts'), {
      ok: true,
      absPath: join(root, 'src', 'foo.ts'),
      relPath: 'src/foo.ts',
    });
  });

  it('allows nested relative segments and creates parents conceptually', () => {
    assert.deepEqual(resolveNewFilePath(root, 'src', 'nested/bar.ts'), {
      ok: true,
      absPath: join(root, 'src', 'nested', 'bar.ts'),
      relPath: 'src/nested/bar.ts',
    });
  });

  it('rejects empty, absolute, and .. paths', () => {
    assert.equal(resolveNewFilePath(root, 'src', '  ').ok, false);
    assert.equal(resolveNewFilePath(root, 'src', '/etc/passwd').ok, false);
    assert.equal(resolveNewFilePath(root, 'src', '../escape.ts').ok, false);
    assert.equal(resolveNewFilePath(root, 'src', 'a/../../x.ts').ok, false);
  });
});

describe('createEmptyFile', () => {
  it('creates an empty file and refuses overwrite', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'diffy-newfile-'));
    try {
      const path = join(dir, 'sub', 'a.ts');
      await createEmptyFile(path);
      assert.equal(await readFile(path, 'utf8'), '');

      await writeFile(path, 'keep', 'utf8');
      await assert.rejects(() => createEmptyFile(path), (err: NodeJS.ErrnoException) => {
        assert.equal(err.code, 'EEXIST');
        assert.equal(createEmptyFileErrorMessage(err), 'File already exists');
        return true;
      });
      assert.equal(await readFile(path, 'utf8'), 'keep');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
