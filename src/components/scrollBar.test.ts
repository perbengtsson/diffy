import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { centeredScrollOffset, viewportThumbRange } from './scrollBar.js';

describe('centeredScrollOffset', () => {
  it('centers the line in the viewport when possible', () => {
    // viewport 10, line 50 → scroll so line is at row 5
    assert.equal(centeredScrollOffset(50, 10, 200), 45);
  });

  it('clamps near the top and bottom', () => {
    assert.equal(centeredScrollOffset(2, 10, 200), 0);
    assert.equal(centeredScrollOffset(195, 10, 200), 190);
  });

  it('returns 0 when content fits', () => {
    assert.equal(centeredScrollOffset(3, 20, 10), 0);
  });
});

describe('viewportThumbRange', () => {
  it('maps a top-aligned viewport to the first track rows', () => {
    // viewport 10 / 100 lines on a 20-row track → exact [0, 2)
    assert.deepEqual(viewportThumbRange(0, 10, 100, 20), {
      start: 0,
      end: 2,
      topPartial: false,
      bottomPartial: false,
    });
  });

  it('flags a lower-half top edge when startFrac >= 0.5', () => {
    // scroll 15/100 * 20 = 3.0 exact start would be integer; use 18 → 3.6
    // exactStart=3.6, exactEnd=(18+10)/100*20=5.6 → start=3,end=6
    const thumb = viewportThumbRange(18, 10, 100, 20);
    assert.equal(thumb.start, 3);
    assert.equal(thumb.end, 6);
    assert.equal(thumb.topPartial, true);
    assert.equal(thumb.bottomPartial, false);
  });

  it('flags an upper-half bottom edge when endFrac <= 0.5', () => {
    // exactStart=2.0, exactEnd=4.4 → start=2,end=5, endFrac=0.4
    const thumb = viewportThumbRange(10, 12, 100, 20);
    assert.equal(thumb.start, 2);
    assert.equal(thumb.end, 5);
    assert.equal(thumb.topPartial, false);
    assert.equal(thumb.bottomPartial, true);
  });

  it('never partials a single-cell thumb', () => {
    // viewport nearly fills the track: 19/20 of content → one fat cell-ish
    // scroll 0, viewport 95, total 100, track 20 → exact [0, 19)
    const fat = viewportThumbRange(0, 95, 100, 20);
    assert.ok(fat.end - fat.start >= 2);

    // Tiny viewport relative to content on a short track forces 1 cell minimum.
    // scroll 50, viewport 1, total 100, track 4 → exactStart=2, exactEnd=2.04 → 1 cell
    const tiny = viewportThumbRange(50, 1, 100, 4);
    assert.equal(tiny.end - tiny.start, 1);
    assert.equal(tiny.topPartial, false);
    assert.equal(tiny.bottomPartial, false);
  });

  it('returns an empty range when there is no content', () => {
    assert.deepEqual(viewportThumbRange(0, 10, 0, 20), {
      start: 0,
      end: 0,
      topPartial: false,
      bottomPartial: false,
    });
  });
});
