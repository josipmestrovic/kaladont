import { describe, expect, it } from 'vitest';
import {
  PUTANJA_IZAZOVA_DANA,
  PUTANJA_KREIRANJA_SOBE_S_POZIVOM,
  brojIgaraZaOnboarding,
  dnevnaMisijaJeDovrsena,
  odaberiDnevniHookOnboardinga,
  odaberiPozivPrijatelja,
  prikaziOnboardingSljedeceKorake,
  sastaviKorakeOnboardinga,
} from './onboarding-sljedeci-koraci.js';

describe('prikaziOnboardingSljedeceKorake', () => {
  it('skriva tutorial i 0 igara', () => {
    expect(prikaziOnboardingSljedeceKorake({ kontekst: 'tutorial', brojIgara: 1 })).toBe(false);
    expect(prikaziOnboardingSljedeceKorake({ kontekst: 'javna', brojIgara: 0 })).toBe(false);
  });

  it('prikazuje nakon 1. i 2. igre, gasi od 3.', () => {
    expect(prikaziOnboardingSljedeceKorake({ kontekst: 'trening', brojIgara: 1 })).toBe(true);
    expect(prikaziOnboardingSljedeceKorake({ kontekst: 'izazov', brojIgara: 2 })).toBe(true);
    expect(prikaziOnboardingSljedeceKorake({ kontekst: 'privatna', brojIgara: 3 })).toBe(false);
  });
});

describe('brojIgaraZaOnboarding', () => {
  it('uzima veći od lokalnog brojača i javnih partija', () => {
    expect(brojIgaraZaOnboarding({ lokalniBroj: 1, odigraneJavne: 0 })).toBe(1);
    expect(brojIgaraZaOnboarding({ lokalniBroj: 0, odigraneJavne: 3 })).toBe(3);
  });
});

describe('dnevni hook', () => {
  it('prvo nudi Izazov dana', () => {
    expect(
      odaberiDnevniHookOnboardinga({
        kontekst: 'javna',
        izazovDanaDovrsen: false,
        dnevnaMisijaDovrsena: false,
        jeGost: false,
      }),
    ).toMatchObject({ vrsta: 'izazov_dana', href: PUTANJA_IZAZOVA_DANA, natpis: 'Izazov dana' });
  });

  it('zatim dnevnu misiju, pa izazove', () => {
    expect(
      odaberiDnevniHookOnboardinga({
        kontekst: 'trening',
        izazovDanaDovrsen: true,
        dnevnaMisijaDovrsena: false,
        jeGost: true,
      }).vrsta,
    ).toBe('dnevna_misija');
    expect(
      odaberiDnevniHookOnboardinga({
        kontekst: 'javna',
        izazovDanaDovrsen: true,
        dnevnaMisijaDovrsena: true,
        jeGost: false,
      }),
    ).toMatchObject({ vrsta: 'izazovi', natpis: 'Isprobaj izazove' });
  });

  it('u izazovu ne duplicira Isprobaj izazove', () => {
    expect(
      odaberiDnevniHookOnboardinga({
        kontekst: 'izazov',
        izazovDanaDovrsen: true,
        dnevnaMisijaDovrsena: true,
        jeGost: false,
      }).vrsta,
    ).toBe('sutra');
  });

  it('gost copy ne obećava XP', () => {
    const hook = odaberiDnevniHookOnboardinga({
      kontekst: 'javna',
      izazovDanaDovrsen: false,
      dnevnaMisijaDovrsena: false,
      jeGost: true,
    });
    expect(`${hook.natpis} ${hook.opis}`).not.toMatch(/XP/i);
  });
});

describe('poziv prijatelja', () => {
  it('s javne vodi na kreiranje s pozovi=1', () => {
    expect(odaberiPozivPrijatelja({ kontekst: 'javna', kodSobe: null })).toMatchObject({
      vrsta: 'kreiraj_sobu',
      href: PUTANJA_KREIRANJA_SOBE_S_POZIVOM,
    });
  });

  it('na privatnom završetku dijeli postojeću sobu', () => {
    expect(odaberiPozivPrijatelja({ kontekst: 'privatna', kodSobe: 'ab23cd' })).toMatchObject({
      vrsta: 'podijeli_sobu',
      kodSobe: 'AB23CD',
      href: null,
    });
  });
});

describe('sastaviKorakeOnboardinga', () => {
  it('uvijek vraća najviše dva koraka', () => {
    const koraci = sastaviKorakeOnboardinga({
      kontekst: 'javna',
      izazovDanaDovrsen: false,
      dnevnaMisijaDovrsena: false,
      jeGost: false,
    });
    expect(koraci.dnevni.natpis).toBe('Izazov dana');
    expect(koraci.poziv.natpis).toBe('Pozovi prijatelja');
  });
});

describe('dnevnaMisijaJeDovrsena', () => {
  it('traži barem jednu dovršenu dnevnu i nijednu aktivnu', () => {
    expect(dnevnaMisijaJeDovrsena({ aktivneDnevne: 0, danasDovrseneDnevne: 1 })).toBe(true);
    expect(dnevnaMisijaJeDovrsena({ aktivneDnevne: 1, danasDovrseneDnevne: 0 })).toBe(false);
    expect(dnevnaMisijaJeDovrsena({ aktivneDnevne: 0, danasDovrseneDnevne: 0 })).toBe(false);
  });
});
