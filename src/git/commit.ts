import { git } from './runner.js';

export type CommitAllResult =
  | { ok: true; summary: string }
  | { ok: false; error: string };

/**
 * Stage everything (`git add -A`) then create a commit with the given message.
 * Message is passed as an argv argument (no shell).
 */
export async function commitAll(
  cwd: string,
  message: string,
): Promise<CommitAllResult> {
  const trimmed = message.trim();
  if (!trimmed) {
    return { ok: false, error: 'Commit message is empty' };
  }

  const add = await git(['add', '-A'], cwd);
  if (add.exitCode !== 0) {
    return {
      ok: false,
      error: (add.stderr || add.stdout).trim() || 'git add -A failed',
    };
  }

  const commit = await git(['commit', '-m', trimmed], cwd);
  if (commit.exitCode !== 0) {
    return {
      ok: false,
      error:
        (commit.stderr || commit.stdout).trim() || 'git commit failed',
    };
  }

  const firstLine = commit.stdout.trim().split('\n')[0]?.trim();
  return { ok: true, summary: firstLine || 'Committed' };
}
