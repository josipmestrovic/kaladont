import { describe, expect, it } from 'vitest';
import {
  postotakZaPrikazKartice,
  type SnimkaGlobalneOstvarenosti,
} from '../src/dostignuca/globalna-ostvarenost.js';

describe('postotakZaPrikazKartice', () => {
  const snimka: SnimkaGlobalneOstvarenosti = {
    nazivnik: 100,
    poDostignucu: new Map([
      ['zagrijan', [null, 40, 20, 10, 5, 1]],
    ]),
    izracunatoU: Date.now(),
  };

  it('za zaključano vraća udio prve zvjezdice', () => {
    expect(postotakZaPrikazKartice(snimka, 'zagrijan', 0)).toBe(40);
  });

  it('za otključano vraća udio trenutne razine', () => {
    expect(postotakZaPrikazKartice(snimka, 'zagrijan', 3)).toBe(10);
  });

  it('prazan nazivnik i nepoznato dostignuće daju null', () => {
    expect(postotakZaPrikazKartice({ ...snimka, nazivnik: 0 }, 'zagrijan', 1)).toBeNull();
    expect(postotakZaPrikazKartice(snimka, 'nepostoji', 1)).toBeNull();
  });
});
