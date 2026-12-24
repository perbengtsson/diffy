/** Cursor/agent paste format: `@path`, `@path:line`, or `@path:start-end`. */
export function formatAgentFileRef(
  path: string,
  line?: number,
  endLine?: number,
): string {
  if (line !== undefined && endLine !== undefined && endLine !== line) {
    const start = Math.min(line, endLine);
    const end = Math.max(line, endLine);
    return `@${path}:${start}-${end}`;
  }
  if (line !== undefined) return `@${path}:${line}`;
  return `@${path}`;
}
