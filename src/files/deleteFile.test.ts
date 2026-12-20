import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  deleteFileAtPath,
  deleteFileErrorMessage,
  deleteFolderAtPath,
  resolveRepoFilePath,
} from './deleteFile.js';

describe('resolveRepoFilePath', () => {
  const root = '/tmp/repo';

  it('resolves a relative path under the repo', () => {
    assert.deepEqual(resolveRepoFilePath(root, 'src/a.ts'), {
      ok: true,
      absPath: join(root, 'src', 'a.ts'),
      relPath: 'src/a.ts',
    });
  });

  it('rejects empty, absolute, and .. paths', () => {
    assert.equal(resolveRepoFilePath(root, '').ok, false);
    assert.equal(resolveRepoFilePath(root, '/etc/passwd').ok, false);
    assert.equal(resolveRepoFilePath(root, '../x.ts').ok, false);
  });
});

describe('deleteFileAtPath', () => {
  it('removes an existing file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'diffy-delfile-'));
    try {
      const path = join(dir, 'a.ts');
      await writeFile(path, 'x', 'utf8');
      await deleteFileAtPath(path);
      await assert.rejects(() => readFile(path, 'utf8'));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('surfaces ENOENT as File not found', async () => {
    const err = Object.assign(new Error('nope'), { code: 'ENOENT' });
    assert.equal(deleteFileErrorMessage(err), 'File not found');
  });
});

describe('deleteFolderAtPath', () => {
  it('removes a directory tree', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'diffy-delfolder-'));
    try {
      const folder = join(dir, 'src');
      await mkdir(folder);
      await writeFile(join(folder, 'a.ts'), 'x', 'utf8');
      await deleteFolderAtPath(folder);
      await assert.rejects(() => readFile(join(folder, 'a.ts'), 'utf8'));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
