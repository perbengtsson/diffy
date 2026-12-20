import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampContextMenuOrigin,
  contextMenuItemAtClick,
  isContextMenuHit,
} from './contextMenuLayout.js';
import {
  DIR_CONTEXT_MENU_ITEMS,
  contextMenuHeight,
  contextMenuWidth,
} from './ContextMenu.js';

const MENU_WIDTH = contextMenuWidth(DIR_CONTEXT_MENU_ITEMS);
const MENU_HEIGHT = contextMenuHeight(DIR_CONTEXT_MENU_ITEMS);

describe('clampContextMenuOrigin', () => {
  it('places the menu at the click when there is room', () => {
    assert.deepEqual(
      clampContextMenuOrigin(5, 4, 80, 24, MENU_WIDTH, MENU_HEIGHT),
      { left: 4, top: 3 },
    );
  });

  it('clamps near the bottom-right corner', () => {
    const origin = clampContextMenuOrigin(
      80,
      24,
      80,
      24,
      MENU_WIDTH,
      MENU_HEIGHT,
    );
    assert.equal(origin.left, 80 - MENU_WIDTH);
    assert.equal(origin.top, 24 - MENU_HEIGHT);
  });
});

describe('isContextMenuHit / contextMenuItemAtClick', () => {
  const origin = { left: 10, top: 5 };

  it('detects hits inside the menu box', () => {
    assert.equal(
      isContextMenuHit(11, 6, origin, MENU_WIDTH, MENU_HEIGHT),
      true,
    );
    assert.equal(
      isContextMenuHit(9, 6, origin, MENU_WIDTH, MENU_HEIGHT),
      false,
    );
  });

  it('maps the first content row to item 0', () => {
    // localY 1 = first item (after top border)
    assert.equal(
      contextMenuItemAtClick(11, 7, origin, 1, MENU_WIDTH),
      0,
    );
  });

  it('returns -1 for the border row', () => {
    assert.equal(
      contextMenuItemAtClick(11, 6, origin, 1, MENU_WIDTH),
      -1,
    );
  });
});
