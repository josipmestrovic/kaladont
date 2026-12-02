import { afterEach, describe, expect, it } from 'vitest';
import {
  dohvatiTokenPotiskivanjaProlaznihEfekata,
  invalidirajPotiskivanjeProlaznihEfekata,
  jeKontekstProlaznihEfekataPotvrdjen,
  jePotiskivanjeProlaznihEfekata,
  postaviPotiskivanjeProlaznihEfekata,
  resetirajPotiskivanjeProlaznihEfekataZaTest,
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

describe('lifecycle tokena potiskivanja', () => {
  it('postavi uključuje flag i potvrđuje kontekst', () => {
    expect(jePotiskivanjeProlaznihEfekata()).toBe(false);
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(false);
    const { gen } = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'p1',
    });
    expect(gen).toBeGreaterThan(0);
    expect(jePotiskivanjeProlaznihEfekata()).toBe(true);
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(true);
    expect(dohvatiTokenPotiskivanjaProlaznihEfekata()).toMatchObject({
      gen,
      partijaId: 'p1',
      aktivan: true,
    });
  });

  it('cleanup stare rute ne gasi novu partiju', () => {
    const stari = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'stara',
    });
    const novi = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'nova',
    });
    expect(novi.gen).not.toBe(stari.gen);
    invalidirajPotiskivanjeProlaznihEfekata({
      gen: stari.gen,
      partijaId: 'stara',
    });
    expect(jePotiskivanjeProlaznihEfekata()).toBe(true);
    expect(dohvatiTokenPotiskivanjaProlaznihEfekata().partijaId).toBe('nova');
  });

  it('cleanup istog vlasnika gasi potiskivanje', () => {
    const { gen } = postaviPotiskivanjeProlaznihEfekata({
      aktivan: true,
      partijaId: 'p1',
    });
    invalidirajPotiskivanjeProlaznihEfekata({ gen, partijaId: 'p1' });
    expect(jePotiskivanjeProlaznihEfekata()).toBe(false);
    expect(jeKontekstProlaznihEfekataPotvrdjen()).toBe(false);
  });
});

describe('trebaPrikazatiPendingReakcije', () => {
  it('discard na mobilnom ili potiskivanju; prikaz samo desktop bez potiskivanja', () => {
    expect(
      trebaPrikazatiPendingReakcije({ mobilniViewport: true, potiskivanje: false }),
    ).toBe(false);
    expect(
      trebaPrikazatiPendingReakcije({ mobilniViewport: false, potiskivanje: true }),
    ).toBe(false);
    expect(
      trebaPrikazatiPendingReakcije({ mobilniViewport: false, potiskivanje: false }),
    ).toBe(true);
  });
});
