/** Remap `path` when `from` is renamed to `to` (exact or under a directory). */
export function remapPathPrefix(path: string, from: string, to: string): string {
  if (path === from) return to;
  const prefix = from.endsWith('/') ? from : `${from}/`;
  if (path.startsWith(prefix)) {
    return `${to}${path.slice(from.length)}`;
  }
  return path;
}

export function pathIsUnder(path: string, root: string): boolean {
  return path === root || path.startsWith(`${root}/`);
}
