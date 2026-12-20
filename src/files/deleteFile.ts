import { rm, unlink } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

export type ResolveRepoFilePathResult =
  | { ok: true; absPath: string; relPath: string }
  | { ok: false; error: string };

/** Resolve a repo-relative file path; reject escapes and empty paths. */
export function resolveRepoFilePath(
  repoRoot: string,
  relPath: string,
): ResolveRepoFilePathResult {
  const trimmed = relPath.trim();
  if (!trimmed) {
    return { ok: false, error: 'Missing file path' };
  }
  if (isAbsolute(trimmed)) {
    return { ok: false, error: 'Path must be relative' };
  }
  if (trimmed.split(/[/\\]/).some((part) => part === '..')) {
    return { ok: false, error: 'Path cannot contain ..' };
  }

  const absPath = join(repoRoot, trimmed);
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

export async function deleteFileAtPath(absPath: string): Promise<void> {
  await unlink(absPath);
}

/** Remove a directory and its contents. */
export async function deleteFolderAtPath(absPath: string): Promise<void> {
  await rm(absPath, { recursive: true, force: false });
}

export function deleteFileErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'code' in err && err.code === 'ENOENT') {
    return 'File not found';
  }
  if (err instanceof Error && err.message) return err.message;
  return String(err);
}
