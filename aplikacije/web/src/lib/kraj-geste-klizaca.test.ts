import { describe, expect, it } from 'vitest';
import { UZASTOPNIH_MIRNIH_OCITANJA, pratiKrajGesteScrolla } from './kraj-geste-klizaca.js';

function rucniOkviri() {
  const red: Array<() => void> = [];
  return {
    red,
    zakazi: (korak: () => void) => {
      red.push(korak);
      return red.length;
    },
    otkazi: () => {},
    odigraj() {
      const korak = red.shift();
      if (!korak) throw new Error('nema zakazanog okvira');
      korak();
    },
  };
}

describe('pratiKrajGesteScrolla', () => {
  it('bez scrollend prebacuje na slajd tek kad se smooth scroll umiri', () => {
    const sirina = 320;
    let scroll = 0;
    const leveli: number[] = [];
    const okviri = rucniOkviri();

    pratiKrajGesteScrolla(
      () => scroll,
      () => leveli.push(Math.round(scroll / sirina)),
      okviri.zakazi,
      okviri.otkazi,
    );

    // povuciScroll na otpuštanju krene u smooth scrollTo; scrollend se ne okida.
    for (const polozaj of [24, 90, 170, 250, 310, 320]) {
      scroll = polozaj;
      okviri.odigraj();
      expect(leveli).toEqual([]);
    }

    for (let i = 0; i < UZASTOPNIH_MIRNIH_OCITANJA; i += 1) okviri.odigraj();

    expect(leveli).toEqual([1]);
    expect(okviri.red).toHaveLength(0);
  });

  it('ne zaključuje međupoložaj ni drugi put nakon istog slajda', () => {
    const sirina = 320;
    let scroll = 0;
    const leveli: number[] = [];
    const okviri = rucniOkviri();

    pratiKrajGesteScrolla(
      () => scroll,
      () => leveli.push(Math.round(scroll / sirina)),
      okviri.zakazi,
      okviri.otkazi,
    );

    scroll = 160;
    okviri.odigraj();
    okviri.odigraj();
    expect(leveli).toEqual([]);

    scroll = 640;
    okviri.odigraj();
    for (let i = 0; i < UZASTOPNIH_MIRNIH_OCITANJA; i += 1) okviri.odigraj();

    expect(leveli).toEqual([2]);
  });

  it('otkazivanje usred animacije ne mijenja level', () => {
    let scroll = 0;
    const leveli: number[] = [];
    const otkazani: number[] = [];
    const red: Array<() => void> = [];

    const pratitelj = pratiKrajGesteScrolla(
      () => scroll,
      () => leveli.push(1),
      (korak) => {
        red.push(korak);
        return red.length;
      },
      (id) => otkazani.push(id),
    );

    scroll = 40;
    red.shift()?.();
    pratitelj.otkazi();
    scroll = 320;
    red.shift()?.();

    expect(leveli).toEqual([]);
    expect(otkazani.length).toBeGreaterThan(0);
  });
});
