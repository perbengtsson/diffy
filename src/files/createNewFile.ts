import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';

export type ResolveNewFilePathResult =
  | { ok: true; absPath: string; relPath: string }
  | { ok: false; error: string };

/**
 * Resolve a user-typed name under `dirPath` (repo-relative) into a safe path
 * inside `repoRoot`. Rejects absolute paths, `..`, and empty names.
 */
export function resolveNewFilePath(
  repoRoot: string,
  dirPath: string,
  name: string,
): ResolveNewFilePathResult {
  const trimmed = name.trim();
  if (!trimmed) {
    return { ok: false, error: 'Enter a file name' };
  }
  if (isAbsolute(trimmed)) {
    return { ok: false, error: 'Path must be relative' };
  }

  const segments = trimmed.split(/[/\\]/).filter((part) => part.length > 0 && part !== '.');
  if (segments.length === 0) {
    return { ok: false, error: 'Enter a file name' };
  }
  if (segments.some((part) => part === '..')) {
    return { ok: false, error: 'Path cannot contain ..' };
  }

  const underDir = dirPath
    ? join(dirPath, ...segments)
    : join(...segments);
  const absPath = join(repoRoot, underDir);
  const rel = relative(repoRoot, absPath);
  if (!rel || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel)) {
    return { ok: false, error: 'Path escapes repository' };
  }

  return {
    ok: true,
    absPath,
    relPath: rel.split(sep).join('/'),
  };
}

/** Create an empty file; fails if it already exists (`wx`). */
export async function createEmptyFile(absPath: string): Promise<void> {
  await mkdir(dirname(absPath), { recursive: true });
  await writeFile(absPath, '', { flag: 'wx' });
}

export function createEmptyFileErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && err.code === 'EEXIST') {
    return 'File already exists';
  }
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}
