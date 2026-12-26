import { describe, expect, it } from 'vitest';
import { prvaDva, zadnjaDva } from 'zajednicko';
import { izgradiIndeks } from './indeks-rijeci.js';
import { MRTVE_PO_POCETKU, MRTVE_RIJECI } from './mrtve-rijeci.js';
import { POSEDNA_RIJEC_KALADONT, POZADINSKI_FOND, type PozadinskaRijec } from './rjecnik.js';
import {
  generirajPocetnePoteze,
  odaberiPocetnuRijec,
  odigrajSljedeciPotez,
  stvoriGeneratorIzSeeda,
  stvoriStanjeKolone,
  stvoriStanjePartije,
} from './simulator.js';

function unos(rijec: string): PozadinskaRijec {
  const n = rijec.normalize('NFC').toLowerCase();
  return { rijec: n, grupe: [`oblika:${n}`] };
}

describe('pozadinski simulator', () => {
  it('svaki sljedeći potez počinje nastavkom prethodnog', () => {
    const { potezi } = generirajPocetnePoteze(12, {
      slucajniBroj: stvoriGeneratorIzSeeda(42),
    });
    expect(potezi.length).toBeGreaterThan(1);
    for (let i = 1; i < potezi.length; i += 1) {
      const prethodni = potezi[i - 1]!;
      const trenutni = potezi[i]!;
      if (trenutni.vrstaZavrsetka === 'kaladont') {
        expect(zadnjaDva(prethodni.rijec)).toBe('ka');
        expect(trenutni.rijec).toBe(POSEDNA_RIJEC_KALADONT);
      } else if (prethodni.zavrsavaPartiju) {
        continue;
      } else {
        expect(prvaDva(trenutni.rijec)).toBe(zadnjaDva(prethodni.rijec));
      }
    }
  });

  it('početna riječ nikad nije na -ka niti iz mrtvog poola', () => {
    const mrtve = new Set(MRTVE_RIJECI.map((s) => s.rijec));
    for (let seed = 1; seed <= 80; seed += 1) {
      const pocetna = odaberiPocetnuRijec({ slucajniBroj: stvoriGeneratorIzSeeda(seed) });
      expect(pocetna).not.toBeNull();
      expect(zadnjaDva(pocetna!.rijec)).not.toBe('ka');
      expect(mrtve.has(pocetna!.rijec)).toBe(false);
    }
  });

  it('prije završetka uvijek su odigrane barem 2 obične riječi', () => {
    for (let seed = 0; seed < 80; seed += 1) {
      const kolona = stvoriStanjeKolone(seed + 1);
      const rng = stvoriGeneratorIzSeeda(seed * 13 + 5);
      let obicne = 0;
      for (let i = 0; i < 20; i += 1) {
        const potez = odigrajSljedeciPotez(kolona.stanjePartije, { slucajniBroj: rng, kolona });
        if (!potez) break;
        if (potez.zavrsavaPartiju) {
          expect(obicne).toBeGreaterThanOrEqual(2);
          break;
        }
        obicne += 1;
      }
    }
  });

  it('obična riječ nikad ne završava partiju', () => {
    const { potezi } = generirajPocetnePoteze(40, {
      slucajniBroj: stvoriGeneratorIzSeeda(7),
    });
    for (const potez of potezi) {
      if (potez.zavrsavaPartiju) {
        expect(['kaladont', 'mrtva_rijec']).toContain(potez.vrstaZavrsetka);
      } else {
        expect(potez.vrstaZavrsetka).toBeNull();
        expect(POZADINSKI_FOND.some((s) => s.rijec === potez.rijec)).toBe(true);
      }
    }
  });

  it('ne ponavlja običnu riječ ni grupu unutar partije', () => {
    const kolona = stvoriStanjeKolone(1);
    const rng = stvoriGeneratorIzSeeda(7);
    const obicne: string[] = [];
    while (!kolona.stanjePartije.zavrsena && obicne.length < 40) {
      const potez = odigrajSljedeciPotez(kolona.stanjePartije, { slucajniBroj: rng, kolona });
      if (!potez) break;
      if (!potez.zavrsavaPartiju) obicne.push(potez.rijec);
    }
    expect(new Set(obicne).size).toBe(obicne.length);
  });

  it('kaladont se pojavljuje samo na nastavak ka i završava lanac', () => {
    const fond: PozadinskaRijec[] = [
      unos('jabuka'),
      unos('kapa'),
      unos('patka'),
      unos('kava'),
      unos('vatra'),
      unos('raketa'),
    ];
    const indeks = izgradiIndeks(fond);
    const stanje = stvoriStanjePartije(1);
    stanje.posljednjaRijec = 'jabuka';
    stanje.brojPoteza = 3;
    stanje.brojObicnih = 3;
    stanje.iskoristeneRijeci.add('jabuka');
    stanje.iskoristeneGrupe.add('oblika:jabuka');

    const potez = odigrajSljedeciPotez(stanje, {
      indeks,
      mrtvePoPocetku: new Map(),
      slucajniBroj: () => 0.99,
    });
    expect(potez?.rijec).toBe(POSEDNA_RIJEC_KALADONT);
    expect(potez?.vrstaZavrsetka).toBe('kaladont');
    expect(potez?.zavrsavaPartiju).toBe(true);
    expect(stanje.zavrsena).toBe(true);
  });

  it('prije praga na nastavak ka igra običnu riječ', () => {
    const fond: PozadinskaRijec[] = [unos('jabuka'), unos('kapa'), unos('patka'), unos('kamera')];
    const indeks = izgradiIndeks(fond);
    const stanje = stvoriStanjePartije(1);
    stanje.posljednjaRijec = 'jabuka';
    stanje.brojPoteza = 1;
    stanje.brojObicnih = 1;
    stanje.iskoristeneRijeci.add('jabuka');
    stanje.iskoristeneGrupe.add('oblika:jabuka');

    const potez = odigrajSljedeciPotez(stanje, {
      indeks,
      mrtvePoPocetku: new Map(),
      slucajniBroj: stvoriGeneratorIzSeeda(3),
    });
    expect(potez?.rijec).not.toBe(POSEDNA_RIJEC_KALADONT);
    expect(potez?.vrstaZavrsetka).toBeNull();
    expect(prvaDva(potez!.rijec)).toBe('ka');
  });

  it('kaladont se ne može igrati ako nastavak nije ka', () => {
    const fond: PozadinskaRijec[] = [unos('more'), unos('remen'), unos('energija')];
    const indeks = izgradiIndeks(fond);
    const stanje = stvoriStanjePartije(1);
    stanje.posljednjaRijec = 'more';
    stanje.brojPoteza = 3;
    stanje.brojObicnih = 3;
    stanje.iskoristeneRijeci.add('more');
    stanje.iskoristeneGrupe.add('oblika:more');

    const potez = odigrajSljedeciPotez(stanje, {
      indeks,
      mrtvePoPocetku: new Map(),
      slucajniBroj: () => 0,
    });
    expect(potez?.rijec).not.toBe(POSEDNA_RIJEC_KALADONT);
  });

  it('prazan fond završava bez beskonačne petlje', () => {
    const indeks = izgradiIndeks([]);
    const { stanje, potezi } = generirajPocetnePoteze(5, { indeks, mrtvePoPocetku: new Map() }, 1);
    expect(potezi).toEqual([]);
    expect(stanje.zavrsena).toBe(true);
  });

  it('na ≥ 400 partija s fiksnim seedovima mjeri omjer kaladont / mrtva_rijec', () => {
    let kaladont = 0;
    let mrtva = 0;
    const zavrseci: string[] = [];
    const kolona = stvoriStanjeKolone(1);
    for (let seed = 0; seed < 400; seed += 1) {
      kolona.stanjePartije = stvoriStanjePartije(seed + 1);
      const rng = stvoriGeneratorIzSeeda(seed * 97 + 13);
      let obicne = 0;
      let zavrsni = null as ReturnType<typeof odigrajSljedeciPotez>;
      for (let i = 0; i < 60; i += 1) {
        const potez = odigrajSljedeciPotez(kolona.stanjePartije, { slucajniBroj: rng, kolona });
        if (!potez) break;
        if (potez.zavrsavaPartiju) {
          zavrsni = potez;
          break;
        }
        obicne += 1;
      }
      expect(obicne).toBeGreaterThanOrEqual(2);
      expect(zavrsni).not.toBeNull();
      expect(zavrsni!.vrstaZavrsetka === 'kaladont' || zavrsni!.vrstaZavrsetka === 'mrtva_rijec').toBe(
        true,
      );
      if (zavrsni!.vrstaZavrsetka === 'kaladont') kaladont += 1;
      if (zavrsni!.vrstaZavrsetka === 'mrtva_rijec') mrtva += 1;
      zavrseci.push(zavrsni!.rijec);
      if (zavrsni!.vrstaZavrsetka === 'mrtva_rijec') {
        const prozor = zavrseci.slice(Math.max(0, zavrseci.length - 9), -1);
        expect(prozor.includes(zavrsni!.rijec)).toBe(false);
      }
    }
    const ukupno = kaladont + mrtva;
    expect(ukupno).toBe(400);
    const udioKaladont = kaladont / ukupno;
    const udioMrtva = mrtva / ukupno;
    const dostizniPrefiksi = new Set(
      [...MRTVE_PO_POCETKU.keys()].filter((prefiks) =>
        POZADINSKI_FOND.some((s) => zadnjaDva(s.rijec) === prefiks),
      ),
    );
    console.log(
      `Omjer završetaka: kaladont=${kaladont} (${(udioKaladont * 100).toFixed(1)}%), mrtva_rijec=${mrtva} (${(udioMrtva * 100).toFixed(1)}%), dostižni mrtvi prefiksi=${dostizniPrefiksi.size}`,
    );
    if (dostizniPrefiksi.size >= 8 && MRTVE_RIJECI.length >= 12) {
      expect(udioKaladont).toBeGreaterThanOrEqual(0.35);
      expect(udioKaladont).toBeLessThanOrEqual(0.6);
      expect(udioMrtva).toBeGreaterThanOrEqual(0.4);
      expect(udioMrtva).toBeLessThanOrEqual(0.65);
    } else {
      expect(kaladont + mrtva).toBe(400);
    }
  });

  it('10_000 poteza kroz više partija ne proizvodi nevaljane nastavke', () => {
    let ukupno = 0;
    const kolona = stvoriStanjeKolone(1);
    for (let seed = 0; ukupno < 10_000; seed += 1) {
      const rng = stvoriGeneratorIzSeeda(seed * 97 + 13);
      kolona.stanjePartije = stvoriStanjePartije(seed + 1);
      let prethodna: string | null = null;
      while (!kolona.stanjePartije.zavrsena && ukupno < 10_000) {
        const potez = odigrajSljedeciPotez(kolona.stanjePartije, { slucajniBroj: rng, kolona });
        if (!potez) break;
        if (prethodna !== null) {
          if (potez.vrstaZavrsetka === 'kaladont') {
            expect(zadnjaDva(prethodna)).toBe('ka');
          } else {
            expect(prvaDva(potez.rijec)).toBe(zadnjaDva(prethodna));
          }
        }
        if (potez.zavrsavaPartiju) {
          expect(potez.vrstaZavrsetka === 'kaladont' || potez.vrstaZavrsetka === 'mrtva_rijec').toBe(
            true,
          );
        }
        prethodna = potez.rijec;
        ukupno += 1;
      }
      expect(seed).toBeLessThan(5000);
    }
    expect(ukupno).toBeGreaterThanOrEqual(10_000);
  });
});
