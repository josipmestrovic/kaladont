import { describe, expect, it } from 'vitest';
import {
  grupeNakonPoveznice,
  POVEZANE_LEKSEME_V1,
  trebaDodatiPoveznicu,
} from '../src/rjecnik/povezane-lekseme.js';

describe('povezane lekseme (#199)', () => {
  it('seed sadrži njegovatelj / njegovateljica', () => {
    expect(POVEZANE_LEKSEME_V1).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          lemaOblik: 'njegovatelj',
          povezaniOblik: 'njegovateljica',
          kljucGrupe: 'imenica:njegovatelj',
          kljucIzvorneGrupe: 'imenica:njegovateljica',
        }),
      ]),
    );
  });

  it('grupeNakonPoveznice dodaje zajednički ključ nominativima', () => {
    expect(grupeNakonPoveznice('njegovatelj', ['imenica:njegovatelj'])).toEqual([
      'imenica:njegovatelj',
    ]);
    expect(grupeNakonPoveznice('njegovateljica', ['imenica:njegovateljica'])).toEqual([
      'imenica:njegovateljica',
      'imenica:njegovatelj',
    ]);
    expect(grupeNakonPoveznice('tangens', ['imenica:tangens'])).toEqual(['imenica:tangens']);
  });

  it('padežni i množinski oblici ženske leme dobivaju zajednički ključ', () => {
    const par = POVEZANE_LEKSEME_V1[0]!;
    expect(trebaDodatiPoveznicu('njegovateljice', ['imenica:njegovateljica'], par)).toBe(true);
    expect(trebaDodatiPoveznicu('njegovateljici', ['imenica:njegovateljica'], par)).toBe(true);
    expect(grupeNakonPoveznice('njegovateljice', ['imenica:njegovateljica'])).toEqual([
      'imenica:njegovateljica',
      'imenica:njegovatelj',
    ]);
    expect(grupeNakonPoveznice('njegovatelja', ['imenica:njegovatelj'])).toEqual([
      'imenica:njegovatelj',
    ]);
  });

  it('nepovezana leksema na nje ne dobiva ključ', () => {
    expect(grupeNakonPoveznice('nježnost', ['imenica:nježnost'])).toEqual(['imenica:nježnost']);
  });
});
