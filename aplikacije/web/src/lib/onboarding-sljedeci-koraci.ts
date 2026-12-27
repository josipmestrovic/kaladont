/**
 * Odluke za blok Što dalje nakon 1.–2. stvarne igre (#327, #322).
 * Čista logika bez DOM-a; UI samo čita rezultat.
 */

import { normalizirajOdigraneJavne } from './naslovnica-napredak.js';

export const PRAG_NESTANKA_ONBOARDING_BLOKA = 3;
export const PUTANJA_KREIRANJA_SOBE_S_POZIVOM = '/soba/kreiraj?pozovi=1';
export const PUTANJA_IZAZOVA_DANA = '/izazovi?dnevni=1';

export type KontekstOnboardingZavrsetka = 'javna' | 'privatna' | 'trening' | 'izazov' | 'tutorial';

export type DnevniHookVrsta = 'izazov_dana' | 'dnevna_misija' | 'izazovi' | 'sutra';

export interface DnevniHookOnboardinga {
  vrsta: DnevniHookVrsta;
  natpis: string;
  opis: string;
  href: string;
}

export interface PozivPrijateljaOnboardinga {
  vrsta: 'kreiraj_sobu' | 'podijeli_sobu';
  natpis: string;
  opis: string;
  href: string | null;
  kodSobe: string | null;
}

export interface KoraciOnboardinga {
  dnevni: DnevniHookOnboardinga;
  poziv: PozivPrijateljaOnboardinga;
}

export function brojIgaraZaOnboarding(ulaz: {
  lokalniBroj: number | null | undefined;
  odigraneJavne: number | null | undefined;
}): number {
  const lokalni = typeof ulaz.lokalniBroj === 'number' && Number.isFinite(ulaz.lokalniBroj)
    ? Math.max(0, Math.floor(ulaz.lokalniBroj))
    : 0;
  return Math.max(lokalni, normalizirajOdigraneJavne(ulaz.odigraneJavne ?? undefined));
}

export function prikaziOnboardingSljedeceKorake(ulaz: {
  kontekst: string | null | undefined;
  brojIgara: number;
}): boolean {
  if (ulaz.kontekst === 'tutorial' || !ulaz.kontekst) return false;
  if (
    ulaz.kontekst !== 'javna'
    && ulaz.kontekst !== 'privatna'
    && ulaz.kontekst !== 'trening'
    && ulaz.kontekst !== 'izazov'
  ) {
    return false;
  }
  const n = Number.isFinite(ulaz.brojIgara) ? Math.floor(ulaz.brojIgara) : 0;
  return n >= 1 && n < PRAG_NESTANKA_ONBOARDING_BLOKA;
}

export function odaberiDnevniHookOnboardinga(ulaz: {
  kontekst: KontekstOnboardingZavrsetka | string;
  izazovDanaDovrsen: boolean;
  dnevnaMisijaDovrsena: boolean;
  jeGost: boolean;
}): DnevniHookOnboardinga {
  if (!ulaz.izazovDanaDovrsen) {
    return {
      vrsta: 'izazov_dana',
      natpis: 'Izazov dana',
      opis: ulaz.jeGost
        ? 'Kratki dnevni izazov. Sutra te čeka novi.'
        : 'Današnji izazov. Sutra te čeka novi.',
      href: PUTANJA_IZAZOVA_DANA,
    };
  }
  if (!ulaz.dnevnaMisijaDovrsena) {
    return {
      vrsta: 'dnevna_misija',
      natpis: 'Dnevna misija',
      opis: ulaz.jeGost
        ? 'Pogledaj današnju misiju i vrati se sutra po novu.'
        : 'Dovrši današnju misiju. Sutra stiže nova.',
      href: '/misije',
    };
  }
  if (ulaz.kontekst === 'izazov') {
    return {
      vrsta: 'sutra',
      natpis: 'Sutra te čeka nova dnevna misija',
      opis: 'Današnji dnevni ciljevi su gotovi.',
      href: '/misije',
    };
  }
  return {
    vrsta: 'izazovi',
    natpis: 'Isprobaj izazove',
    opis: 'Kratke solo razine dok čekaš ekipu.',
    href: '/izazovi',
  };
}

export function odaberiPozivPrijatelja(ulaz: {
  kontekst: string | null | undefined;
  kodSobe: string | null | undefined;
}): PozivPrijateljaOnboardinga {
  const kod = ulaz.kodSobe?.trim().toUpperCase() ?? '';
  if (ulaz.kontekst === 'privatna' && kod) {
    return {
      vrsta: 'podijeli_sobu',
      natpis: 'Pozovi prijatelja',
      opis: 'Podijeli poveznicu ove privatne sobe.',
      href: null,
      kodSobe: kod,
    };
  }
  return {
    vrsta: 'kreiraj_sobu',
    natpis: 'Pozovi prijatelja',
    opis: 'Privatna soba — bez čekanja u javnom redu.',
    href: PUTANJA_KREIRANJA_SOBE_S_POZIVOM,
    kodSobe: null,
  };
}

export function sastaviKorakeOnboardinga(ulaz: {
  kontekst: string | null | undefined;
  kodSobe?: string | null;
  izazovDanaDovrsen: boolean;
  dnevnaMisijaDovrsena: boolean;
  jeGost: boolean;
}): KoraciOnboardinga {
  return {
    dnevni: odaberiDnevniHookOnboardinga({
      kontekst: ulaz.kontekst ?? 'javna',
      izazovDanaDovrsen: ulaz.izazovDanaDovrsen,
      dnevnaMisijaDovrsena: ulaz.dnevnaMisijaDovrsena,
      jeGost: ulaz.jeGost,
    }),
    poziv: odaberiPozivPrijatelja({
      kontekst: ulaz.kontekst,
      kodSobe: ulaz.kodSobe,
    }),
  };
}

export function dnevnaMisijaJeDovrsena(ulaz: {
  aktivneDnevne: number;
  danasDovrseneDnevne: number;
}): boolean {
  return ulaz.aktivneDnevne <= 0 && ulaz.danasDovrseneDnevne > 0;
}
