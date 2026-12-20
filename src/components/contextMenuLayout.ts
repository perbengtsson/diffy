export type ContextMenuOrigin = {
  /** 0-based column for Ink absolute `left`. */
  left: number;
  /** 0-based row for Ink absolute `top`. */
  top: number;
};

/**
 * Place a context menu near an SGR click (1-based), clamped inside the
 * terminal so borders stay visible.
 */
export function clampContextMenuOrigin(
  clickX: number,
  clickY: number,
  columns: number,
  rows: number,
  menuWidth: number,
  menuHeight: number,
): ContextMenuOrigin {
  const maxLeft = Math.max(0, columns - menuWidth);
  const maxTop = Math.max(0, rows - menuHeight);
  // Prefer opening at the click cell; fall back up/left when near edges.
  const left = Math.max(0, Math.min(maxLeft, clickX - 1));
  const top = Math.max(0, Math.min(maxTop, clickY - 1));
  return { left, top };
}

/** True when an SGR click (1-based) lands inside the menu box. */
export function isContextMenuHit(
  clickX: number,
  clickY: number,
  origin: ContextMenuOrigin,
  menuWidth: number,
  menuHeight: number,
): boolean {
  const x = clickX - 1;
  const y = clickY - 1;
  return (
    x >= origin.left &&
    x < origin.left + menuWidth &&
    y >= origin.top &&
    y < origin.top + menuHeight
  );
}

/**
 * Map an SGR click to a menu item index, or `-1` when the click is on the
 * border / outside the item rows.
 */
export function contextMenuItemAtClick(
  clickX: number,
  clickY: number,
  origin: ContextMenuOrigin,
  itemCount: number,
  menuWidth: number,
): number {
  if (!isContextMenuHit(clickX, clickY, origin, menuWidth, itemCount + 2)) {
    return -1;
  }
  const localY = clickY - 1 - origin.top;
  // Row 0 is the top border; items start at localY === 1.
  const itemIndex = localY - 1;
  if (itemIndex < 0 || itemIndex >= itemCount) return -1;
  return itemIndex;
}
