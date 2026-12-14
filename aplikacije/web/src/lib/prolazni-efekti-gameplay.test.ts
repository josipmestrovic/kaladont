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

afterEach(() => {
  resetirajPotiskivanjeProlaznihEfekataZaTest();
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
