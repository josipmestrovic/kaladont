import { describe, expect, it } from 'vitest';
import {
  grupeNakonPoveznice,
  POVEZANE_LEKSEME_V1,
} from '../src/rjecnik/povezane-lekseme.js';

describe('povezane lekseme (#199)', () => {
  it('seed sadrži njegovatelj / njegovateljica', () => {
    expect(POVEZANE_LEKSEME_V1).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          lemaOblik: 'njegovatelj',
          povezaniOblik: 'njegovateljica',
          kljucGrupe: 'imenica:njegovatelj',
        }),
      ]),
    );
  });

  it('grupeNakonPoveznice dodaje zajednički ključ oboma oblicima', () => {
    expect(grupeNakonPoveznice('njegovatelj', ['imenica:njegovatelj'])).toEqual([
      'imenica:njegovatelj',
    ]);
    expect(grupeNakonPoveznice('njegovateljica', ['imenica:njegovateljica'])).toEqual([
      'imenica:njegovateljica',
      'imenica:njegovatelj',
    ]);
    expect(grupeNakonPoveznice('tangens', ['imenica:tangens'])).toEqual(['imenica:tangens']);
  });
});
