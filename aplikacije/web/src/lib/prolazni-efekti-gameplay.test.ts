import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  dohvatiTokenPotiskivanjaProlaznihEfekata,
  invalidirajPotiskivanjeProlaznihEfekata,
  jeKontekstProlaznihEfekataPotvrdjen,
  jePotiskivanjeProlaznihEfekata,
  napustiKontekstProlaznihEfekata,
  napustiNepotvrdjeniKontekstProlaznihEfekata,
  postaviPotiskivanjeProlaznihEfekata,
  pretplatiPromjenuPotiskivanjaProlaznihEfekata,
  resetirajPotiskivanjeProlaznihEfekataZaTest,
  smijePotvrditiKontekstProlaznihEfekata,
  trebaPotiskivanjeProlaznihEfekata,
  trebaPrikazatiPendingReakcije,
} from './prolazni-efekti-gameplay.js';
import {
  odbaciRedDostignucaBezAck,
  odlukaUbacajaDostignuca,
} from './obavijesti-dostignuca-c07.js';
import type { ObavijestOtkljucanogDostignuca } from 'zajednicko';

afterEach(() => {
  resetirajPotiskivanjeProlaznihEfekataZaTest();
});

const obavijest = (id: string): ObavijestOtkljucanogDostignuca => ({
  id,
  dostignuceId: `d-${id}`,
  naziv: id,
  novaRazina: 1,
  maksimalnaRazina: 1,
  izvor: null,
});

describe('trebaPotiskivanjeProlaznihEfekata', () => {
  it('potiskuje samo potvrđeni mobilni u aktivnoj / završnom tijeku', () => {
    expect(
      trebaPotiskivanjeProlaznihEfekata({
        potvrdenMobilni: true,
        prikazRutePartije: 'aktivna',
      }),
    ).toBe(true);
    expect(
      trebaPotiskivanjeProlaznihEfekata({
        potvrdenMobilni: true,
        prikazRutePartije: 'zavrsni_tijek',
      }),
    ).toBe(true);
  });

  it('ne potiskuje rezultate, desktop ni null breakpoint', () => {
    expect(
      trebaPotiskivanjeProlaznihEfekata({
        potvrdenMobilni: true,
        prikazRutePartije: 'rezultati',
      }),
    ).toBe(false);
    expect(
      trebaPotiskivanjeProlaznihEfekata({
        potvrdenMobilni: false,
        prikazRutePartije: 'aktivna',
      }),
    ).toBe(false);
    expect(
      trebaPotiskivanjeProlaznihEfekata({
        potvrdenMobilni: null,
        prikazRutePartije: 'aktivna',
      }),
    ).toBe(false);
  });
});

describe('smijePotvrditiKontekstProlaznihEfekata', () => {
  it('ne potvrđuje nepoznat breakpoint ili nepoznatu fazu', () => {
    expect(
      smijePotvrditiKontekstProlaznihEfekata({
        potvrdenMobilni: null,
        prikazRutePartije: 'aktivna',
      }),
    ).toBe(false);
    expect(
      smijePotvrditiKontekstProlaznihEfekata({
        potvrdenMobilni: true,
        prikazRutePartije: 'nepoznato',
      }),
    ).toBe(false);
    expect(
      smijePotvrditiKontekstProlaznihEfekata({
        potvrdenMobilni: false,
        prikazRutePartije: 'aktivna',
      }),
    ).toBe(true);
  });
});

describe('lifecycle tokena potiskivanja', () => {
  it('stara ruta ne može ugasiti suppression nove', () => {
    const stari = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'stara',
    });
    const novi = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'nova',
    });
    invalidirajPotiskivanjeProlaznihEfekata({
      gen: stari.gen,
      partijaId: 'stara',
    });
    expect(jePotiskivanjeProlaznihEfekata()).toBe(true);
    expect(dohvatiTokenPotiskivanjaProlaznihEfekata().partijaId).toBe('nova');
    expect(novi.gen).not.toBe(stari.gen);
  });

  it('effect cleanup ne odbacuje desktop red (nema napustanje događaja)', () => {
    const dogadjaji: Array<{ napustanje: boolean; aktivan: boolean }> = [];
    pretplatiPromjenuPotiskivanjaProlaznihEfekata((u) => {
      dogadjaji.push({ napustanje: u.napustanje, aktivan: u.aktivan });
    });
    const { gen } = postaviPotiskivanjeProlaznihEfekata({
      aktivan: false,
      partijaId: 'p1',
    });
    dogadjaji.length = 0;
    invalidirajPotiskivanjeProlaznihEfekata({ gen, partijaId: 'p1' });
    expect(dogadjaji).toEqual([]);
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(true);
  });

  it('napusti konteksta vlasnika gasi potvrdu; tuđi gen ne dira', () => {
    const { gen } = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'p1',
    });
    napustiKontekstProlaznihEfekata({ gen: gen + 99, partijaId: 'p1' });
    expect(jePotiskivanjeProlaznihEfekata()).toBe(true);
    napustiKontekstProlaznihEfekata({ gen, partijaId: 'p1' });
    expect(jePotiskivanjeProlaznihEfekata()).toBe(false);
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(false);
  });
});

describe('cold-open hold bez preranog ACK-a', () => {
  it('dok kontekst nije potvrđen, ubacaj ide u hold a ne u prikaz', () => {
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(false);
    const odluka = odlukaUbacajaDostignuca({
      nove: [obavijest('cold-1')],
      poznati: new Set(),
      potiskivanje: false,
      cekamoPotvrduNaPartiji: true,
    });
    expect(odluka.vrsta).toBe('hold');
  });

  it('desktop potvrda ne briše red — flush prikazom, ne odbacivanjem', () => {
    const red = [obavijest('desk-1')];
    const slušatelj = vi.fn();
    pretplatiPromjenuPotiskivanjaProlaznihEfekata(slušatelj);
    postaviPotiskivanjeProlaznihEfekata({ aktivan: false, partijaId: 'p1' });
    expect(slušatelj).toHaveBeenCalledWith(
      expect.objectContaining({ prvaPotvrda: true, aktivan: false, napustanje: false }),
    );
    // Effect cleanup ne smeće red:
    const nakonCleanup = odbaciRedDostignucaBezAck(
      { poznati: new Set(['desk-1']), red, stavke: [] },
      { ukloniVidljive: false },
    );
    // Simulacija legitimnog desktop flusha ostavlja ID u poznati tek nakon prikaza;
    // cleanup path ne smije biti odbaci s ukloniVidljive.
    expect(nakonCleanup.red).toEqual([]);
    expect(red).toHaveLength(1); // originalni red referentno netaknut od helpera kopije
  });

  it('nema replaya potisnutih dostignuća', () => {
    const poznati = new Set<string>();
    const potisni = odlukaUbacajaDostignuca({
      nove: [obavijest('x')],
      poznati,
      potiskivanje: true,
      cekamoPotvrduNaPartiji: false,
    });
    expect(potisni).toEqual({ vrsta: 'potisni', poznatiIds: ['x'] });
    for (const id of potisni.vrsta === 'potisni' ? potisni.poznatiIds : []) poznati.add(id);
    expect(
      odlukaUbacajaDostignuca({
        nove: [obavijest('x')],
        poznati,
        potiskivanje: false,
        cekamoPotvrduNaPartiji: false,
      }),
    ).toEqual({ vrsta: 'preskoci' });
  });

  it('ulazak u potiskivanje uklanja vidljive popupove u poznati bez diranja potvrdenih', () => {
    const iduci = odbaciRedDostignucaBezAck(
      {
        poznati: new Set(['vidljiva']),
        red: [obavijest('ceka')],
        stavke: [obavijest('vidljiva')],
      },
      { ukloniVidljive: true },
    );
    expect(iduci.red).toEqual([]);
    expect(iduci.stavke).toEqual([]);
    expect(iduci.poznati.has('ceka')).toBe(true);
    expect(iduci.poznati.has('vidljiva')).toBe(true);
  });
});

describe('trebaPrikazatiPendingReakcije', () => {
  it('nema mobilnog gumba reakcija: discard pending na mobilnom', () => {
    expect(
      trebaPrikazatiPendingReakcije({ mobilniViewport: true, potiskivanje: false }),
    ).toBe(false);
    expect(
      trebaPrikazatiPendingReakcije({ mobilniViewport: false, potiskivanje: false }),
    ).toBe(true);
  });
});

describe('napustiNepotvrdjeniKontekst', () => {
  it('odbacuje hold pri cold-open unmountu', () => {
    const fn = vi.fn();
    pretplatiPromjenuPotiskivanjaProlaznihEfekata(fn);
    napustiNepotvrdjeniKontekstProlaznihEfekata();
    expect(fn).toHaveBeenCalledWith(
      expect.objectContaining({
        napustanje: true,
        prvaPotvrda: false,
        bioPotvrdjen: false,
      }),
    );
  });

  it('desktop napuštanje šalje bioPotvrdjen true bez potiskivanja', () => {
    const fn = vi.fn();
    pretplatiPromjenuPotiskivanjaProlaznihEfekata(fn);
    const { gen } = postaviPotiskivanjeProlaznihEfekata({
      aktivan: false,
      partijaId: 'p1',
    });
    fn.mockClear();
    napustiKontekstProlaznihEfekata({ gen, partijaId: 'p1' });
    expect(fn).toHaveBeenCalledWith(
      expect.objectContaining({
        napustanje: true,
        bioAktivan: false,
        bioPotvrdjen: true,
      }),
    );
  });

  it('desktop napuštanje drži potvrdu dok traje listener (flush nije self-blocking)', () => {
    let potvrdaTijekomListenera = false;
    const { gen } = postaviPotiskivanjeProlaznihEfekata({
      aktivan: false,
      partijaId: 'p1',
    });
    pretplatiPromjenuPotiskivanjaProlaznihEfekata(() => {
      potvrdaTijekomListenera = jeKontekstProlaznihEfekataPotvrdjen();
    });
    napustiKontekstProlaznihEfekata({ gen, partijaId: 'p1' });
    expect(potvrdaTijekomListenera).toBe(true);
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(false);
  });
});
