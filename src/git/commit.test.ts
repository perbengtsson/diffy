import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { describe, it } from 'node:test';
import { commitAll } from './commit.js';

const execFileAsync = promisify(execFile);

async function git(cwd: string, args: string[]): Promise<void> {
  await execFileAsync('git', args, { cwd });
}

async function initRepo(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'diffy-commit-'));
  await git(dir, ['init']);
  await git(dir, ['config', 'user.email', 'diffy@test']);
  await git(dir, ['config', 'user.name', 'Diffy Test']);
  await git(dir, ['checkout', '-b', 'main']);
  await writeFile(join(dir, 'file.txt'), 'base\n', 'utf8');
  await git(dir, ['add', 'file.txt']);
  await git(dir, ['commit', '-m', 'base']);
  return dir;
}

describe('commitAll', () => {
  it('rejects an empty message', async () => {
    const dir = await initRepo();
    try {
      const result = await commitAll(dir, '   ');
      assert.equal(result.ok, false);
      if (!result.ok) assert.match(result.error, /empty/i);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('stages all changes and commits with the message', async () => {
    const dir = await initRepo();
    try {
      await writeFile(join(dir, 'file.txt'), 'changed\n', 'utf8');
      await writeFile(join(dir, 'new.txt'), 'added\n', 'utf8');
      const result = await commitAll(dir, '  ship it  ');
      assert.equal(result.ok, true);
      if (result.ok) {
        assert.match(result.summary, /ship it/);
      }

      const { stdout } = await execFileAsync(
        'git',
        ['log', '-1', '--pretty=%s'],
        { cwd: dir },
      );
      assert.equal(stdout.trim(), 'ship it');

      const status = await execFileAsync('git', ['status', '--porcelain'], {
        cwd: dir,
      });
      assert.equal(status.stdout.trim(), '');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('fails when there is nothing to commit', async () => {
    const dir = await initRepo();
    try {
      const result = await commitAll(dir, 'noop');
      assert.equal(result.ok, false);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
