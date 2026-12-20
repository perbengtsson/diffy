import { access, rename } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { resolveRepoFilePath } from './deleteFile.js';

export type ResolveRenameResult =
  | { ok: true; fromAbs: string; toAbs: string; fromRel: string; toRel: string }
  | { ok: false; error: string };

/**
 * Rename a file or folder in place (same parent). `newName` is a single
 * path segment — no slashes or `..`.
 */
export function resolveRenameInPlace(
  repoRoot: string,
  relPath: string,
  newName: string,
): ResolveRenameResult {
  const from = resolveRepoFilePath(repoRoot, relPath);
  if (!from.ok) return from;

  const trimmed = newName.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a name' };
  }
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed === '.' || trimmed === '..') {
    return { ok: false, error: 'Name must be a single path segment' };
  }
  if (trimmed === basename(from.relPath)) {
    return { ok: false, error: 'Name is unchanged' };
  }

  const parent = dirname(from.relPath);
  const toRel =
    parent === '.' || parent === ''
      ? trimmed
      : `${parent.replace(/\\/g, '/')}/${trimmed}`;
  const to = resolveRepoFilePath(repoRoot, toRel);
  if (!to.ok) return to;

  return {
    ok: true,
    fromAbs: from.absPath,
    toAbs: to.absPath,
    fromRel: from.relPath,
    toRel: to.relPath,
  };
}

export async function renamePath(fromAbs: string, toAbs: string): Promise<void> {
  try {
    await access(toAbs);
    const err = new Error('Target already exists') as NodeJS.ErrnoException;
    err.code = 'EEXIST';
    throw err;
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'EEXIST') {
      throw err;
    }
    if (!(err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT')) {
      throw err;
    }
  }
  await rename(fromAbs, toAbs);
}

export function renamePathErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err) {
    if (err.code === 'EEXIST') return 'Target already exists';
    if (err.code === 'ENOENT') return 'Path not found';
  }
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}

/** Absolute join helper kept for tests that build sibling paths. */
export function siblingAbsPath(absPath: string, newName: string): string {
  return join(dirname(absPath), newName);
}
