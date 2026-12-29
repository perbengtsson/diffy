# Diffy

Terminal git diff reviewer (Ink + React). Browse a repo file tree, open full-file unified diffs with surrounding context, syntax highlighting, and line comments that compile into a markdown review.

Requires Node 22+, an interactive TTY, and `git`.

![Diffy example](./docs/example.png)

Licensed under [MIT](./LICENSE).

## Install

```bash
npm install
npm run build
npm link   # optional: install `diffy` globally
```

For local development without linking: `npm run dev` or `make dev`.

## Usage

```bash
diffy                              # all uncommitted changes
diffy --staged                     # staged only
diffy --base main                  # branch diff vs main
diffy --base origin/main --include-uncommitted
diffy --no-watch                     # disable auto-refresh
diffy --icons                        # Nerd Font file/folder icons (this run)
diffy --resume                       # resume latest review for this repo
diffy --resume review-main-2026-07-18-1024
```

`--staged` and `--base` cannot be combined.

With `--base` and `--include-uncommitted`, press `u` to toggle between the full base+uncommitted review and uncommitted-only.

### Layout

- **Files pane** — repo name, change summary (`+/-` totals by file type), and a tree. By default the tree includes unchanged files; press `d` for diffs-only.
- **Diff pane** — tab bar + full-file unified view (not hunk-only): unchanged lines filled in around changes, with add/delete coloring and syntax highlighting. Long lines soft-wrap within the pane.
- **Status bar** — mode label, watch indicator (`●` idle / `⟳` refreshing), and contextual key hints.

Drag the vertical split to resize panes. Collapse the files pane with `h`.

### Watching

Watching is on by default: diffy refreshes when files change or when you stage/unstage. Heavy directories (`node_modules`, `dist`, `.git`, …) are skipped. Use `--no-watch` to disable.

### Tabs

Arrow navigation in the file list opens a dim **preview** tab (leftmost) until the file is pinned with Enter or a double-click. Pinned tabs stay open; `w` closes the active tab. `←` / `→` switch tabs when the diff pane is focused (`←` on the first tab returns to the file list).

### Find & go to line

- `f` — find in the current file; Tab toggles **all files**; `↑` / `↓` cycle matches; Esc closes.
  Double-click a word in the diff to open Find with that word (or replace the query if Find is already open).
- `g` — jump to a source line number in the open file.
- `j` / `k` or `Shift+↓` / `Shift+↑` — jump to the next/previous change block (across files).

### Line comments & reviews

Press `c` on a diff line (or multi-line selection) to add or edit a comment (empty + Enter deletes). Range comments use a line span (e.g. `L23–L27`). Commented lines show a gutter marker. Select lines by click-dragging in the diff, or press `s` then `↑`/`↓` to extend (Esc clears). Press `v` for a review overview (Enter jumps to a comment; Delete/Backspace removes the selected comment). Overview rows mark stale anchors: `!` outdated (line text changed), `~` moved (snippet elsewhere), `?` missing (gone from the current diff). Press `Ctrl+c` to copy the selected diff line text. Press `y` to yank the compiled markdown review to the clipboard without quitting. Quit with `q` to print the review (cyan), copy it to the clipboard, and show a resume command.

Clipboard copy uses OSC 52 when the terminal supports it, then `pbcopy` (macOS), `wl-copy` / `xclip` / `xsel` (Linux), or a GTK fallback when those tools are missing. On Linux it also fills the PRIMARY selection so middle-click paste works in native terminals.

Reviews are cached under `~/.config/diffy/review-<branch>-<YYYY-MM-DD-HHMM>.json` only after you add at least one comment. Use `--resume` (latest) or `--resume <name>` to continue a previous review. Quitting with no comments writes nothing and prints no resume hint.

### Themes

Press `t` for themes (saved to `~/.config/diffy/config.json`):

- **Theme** — Dark, Light, or Terminal (default). Terminal auto-detects light/dark (`COLORFGBG` / OSC 11). Row/diff selection tints the terminal background (OSC 11) slightly darker on light chrome / lighter on dark (there is no portable OSC for selection background). After changing the terminal theme, focus Diffy again or press `r` to refresh (no restart).
- **Diff background** — add/delete row wash (several palettes; light/dark aware).
- **Syntax highlight** — token color schemes (Default, Monokai, GitHub, Muted, Dracula, …).
- **File icons** — Nerd Font folder/file glyphs in the file tree (off by default; needs a [Nerd Font](https://www.nerdfonts.com/) in the terminal). Enter toggles On/Off. Also available as `"icons": true` in config or `--icons` for one run.

In the menu: `↑` / `↓` select, Enter opens (or toggles icons), `a` / `b` / `h` jump to theme / background / syntax, Esc cancels. In a picker, `↑` / `↓` live-preview and Enter applies.

### Mouse

| Action | Effect |
|--------|--------|
| Click file | Open / focus as preview |
| Double-click file or preview tab | Pin tab |
| Click directory | Fold / unfold |
| Right-click directory / `a` on directory | Context menu → **Open**, **New file**, **Rename folder**, **Delete folder** |
| Right-click file / `a` on file | Context menu → **Open**, **Rename file**, **Delete file** |
| Click **All/Diff** (files pane header) | Toggle diffs-only ↔ full repo tree (same as `d`) |
| Click diff line | Move cursor (single-line selection) |
| Drag across diff lines | Multi-line selection |
| Double-click word in diff | Find that word (replaces query if Find is open) |
| Click tab / tab × | Activate / close |
| Wheel | Scroll files or diff |
| Drag scrollbar | Scroll diff |
| Drag split border | Resize panes |

### Agent helpers

- `l` — copy a ref `@path:line` or `@path:start-end` for the current selection (agent paste).
- `e` — edit the current file in `$VISUAL` / `$EDITOR` (default `nano`) at the cursor line.

## Keys

| Key | Action |
|-----|--------|
| `Tab` | Switch focus between file list and diff |
| `↑` / `↓` | Navigate files (preview tab) or scroll diff |
| `←` / `→` | Fold dirs (files) or switch tabs (diff; `←` on first tab returns to files) |
| `Enter` | Pin tab (file); toggle fold (dir) |
| `Space` / `→` | Open / focus diff (file); toggle fold (dir) |
| `a` | Action menu on the selected file or folder (same as right-click) |
| Double-click | Pin tab (file list or preview tab) |
| `w` | Close active tab |
| `g` | Go to line (enter source line number) |
| `l` | Copy ref `@path:line` or `@path:start-end` for the current selection |
| `Ctrl+c` | Copy selected diff line text to clipboard |
| `e` | Edit current file in `$VISUAL` / `$EDITOR` at the cursor line |
| `o` | Open current file in the OS default app (`open` / `xdg-open`) |
| `f` | Find in file (Tab toggles all files; `↑`/`↓` cycle matches) |
| `PgUp` / `PgDn` | Page up/down in diff |
| `Shift+↓` / `Shift+↑` | Jump to next/previous change block (across files) |
| `j` / `k` | Same as Shift+↓ / Shift+↑ |
| `s` then `↑`/`↓` | Arm select-extend, then grow the line selection (Esc clears) |
| `Ctrl+s` | Commit dialog (`git add -A` + `git commit -m`) |
| `c` | Comment / edit comment on current line or selection (diff focus) |
| `v` | Review overview (list comments; Enter jumps; Delete removes) |
| `Delete` / `Backspace` | Remove selected comment (review overview) |
| `y` | Yank compiled review markdown to clipboard (without quitting) |
| `t` | Themes (dark/light/terminal, diff background, syntax, file icons) |
| `h` | Collapse / expand the files pane |
| `d` | Toggle diffs-only file list (changed files only ↔ full repo tree) |
| `u` | With `--base --include-uncommitted`: toggle all ↔ uncommitted-only |
| `r` | Refresh |
| `Esc` | Cancel overlay (comment, commit, find, go-to-line, themes, overview) |
| `q` | Quit (prints + copies review when there are comments; shows resume command) |
