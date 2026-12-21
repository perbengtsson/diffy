import { spawn } from 'node:child_process';

export type OpenExternalResult =
  | { ok: true; command: string }
  | { ok: false; command: string; error: string };

/** Platform command that opens a path in the OS default application. */
export function defaultOpenCommand(
  platform: NodeJS.Platform = process.platform,
): { command: string; argsPrefix: string[] } {
  if (platform === 'darwin') {
    return { command: 'open', argsPrefix: [] };
  }
  if (platform === 'win32') {
    // Empty title arg so paths with spaces are not treated as the window title.
    return { command: 'cmd', argsPrefix: ['/c', 'start', ''] };
  }
  return { command: 'xdg-open', argsPrefix: [] };
}

/**
 * Open a file (or directory) with the system default app (`open` / `xdg-open`).
 * Detached — does not take over the TTY.
 */
export function openExternal(filePath: string): Promise<OpenExternalResult> {
  const { command, argsPrefix } = defaultOpenCommand();
  const args = [...argsPrefix, filePath];

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: OpenExternalResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    const child = spawn(command, args, {
      stdio: 'ignore',
      detached: true,
    });

    child.on('error', (err) => {
      finish({
        ok: false,
        command,
        error: err.message || String(err),
      });
    });

    child.unref();
    // ENOENT and similar surface on 'error' in the next tick; otherwise treat
    // spawn as success (the external app may still fail after handoff).
    setImmediate(() => {
      finish({ ok: true, command });
    });
  });
}
