import { describe, expect, it } from 'vitest';
import { procijenjenoTrajanjeIzazova } from './izazov-trajanje.js';

describe('procijenjenoTrajanjeIzazova', () => {
  it('vraća raspon u minutama', () => {
    const t = procijenjenoTrajanjeIzazova({
      mod: 'dva_igraca',
      turnDurationMs: 30_000,
      ciljevi: {},
    });
    expect(t.minMinute).toBeGreaterThanOrEqual(1);
    expect(t.maxMinute).toBeGreaterThan(t.minMinute);
    expect(t.tekst).toMatch(/^oko \d+–\d+ min$/);
  });
});
