import type { GovornoOkruzenje } from './glasovni-manager.js';

export const KLJUC_POTVRDE_CITANJA = 'kaladont_glas_obavijest_potvrdjena_v1';

const UVOD =
  'Kaladont čita odigrane riječi koristeći glasove tvog uređaja. Za ispravan izgovor potreban je hrvatski glas.';
const BEZ_HRVATSKOG_GLASA =
  'Hrvatski glas nije pronađen. Bolje isključi čitanje naglas — bez hrvatskog glasa neće dobro zvučati.';
const BEZ_SINTEZE = 'Ovaj preglednik ne podržava čitanje naglas.';

export interface SazetakCitanjaNaglas {
  naslov: string;
  uvod: string;
  napomena: string | null;
  /** Label-upozorenje (npr. nema hrvatskog glasa). */
  napomenaUpozorenje: boolean;
  tekstPoveznice: 'Upute za postavljanje glasa';
  tekstGumba: 'Razumijem';
}

export function sazetakCitanjaNaglas(
  okruzenje: Pick<GovornoOkruzenje, 'podrzavaSintezu' | 'hrvatskiGlas'>,
): SazetakCitanjaNaglas {
  let napomena: string | null = null;
  let napomenaUpozorenje = false;
  if (!okruzenje.podrzavaSintezu) {
    napomena = BEZ_SINTEZE;
    napomenaUpozorenje = true;
  } else if (!okruzenje.hrvatskiGlas) {
    napomena = BEZ_HRVATSKOG_GLASA;
    napomenaUpozorenje = true;
  }
  return {
    naslov: 'Čitanje naglas odigranih riječi unutar igre',
    uvod: UVOD,
    napomena,
    napomenaUpozorenje,
    tekstPoveznice: 'Upute za postavljanje glasa',
    tekstGumba: 'Razumijem',
  };
}

export function poveznicaUputaZaGlas(platforma: string): string {
  const odjeljci: Record<string, string> = {
    Android: 'upute-android',
    'iOS/iPadOS': 'upute-ios',
    Windows: 'upute-windows',
    macOS: 'upute-macos',
    Linux: 'upute-linux',
  };
  const sidro = odjeljci[platforma] ?? 'upute-opcenito';
  return `/pravila-kaladonta/pristupacnost#${sidro}`;
}

export interface PohranaPotvrde {
  setItem(kljuc: string, vrijednost: string): void;
}

export interface IshodPotvrdePoveznice {
  href: string;
  zatvoriPopup: true;
  glasUkljucen: boolean;
  /** Poveznica ostaje `<a href>`; zadana navigacija se ne zaustavlja. */
  sprecavaNavigaciju: false;
}

/** Isti zapis potvrde kao gumb „Razumijem”. Ne gasi čitanje i ne blokira navigaciju. */
export function ishodPotvrdePoveznice(ulaz: {
  platforma: string;
  glasUkljucen: boolean;
  dohvatiPohranu: () => PohranaPotvrde;
}): IshodPotvrdePoveznice {
  try {
    ulaz.dohvatiPohranu().setItem(KLJUC_POTVRDE_CITANJA, 'true');
  } catch {
    // Potvrda vrijedi do promjene stranice ako lokalna pohrana nije dostupna.
  }
  return {
    href: poveznicaUputaZaGlas(ulaz.platforma),
    zatvoriPopup: true,
    glasUkljucen: ulaz.glasUkljucen,
    sprecavaNavigaciju: false,
  };
}
