import type { GovornoOkruzenje } from './glasovni-manager.js';

export const KLJUC_POTVRDE_CITANJA = 'kaladont_glas_obavijest_potvrdjena_v1';

const UVOD =
  'Kaladont čita nove riječi koristeći glasove tvog uređaja. Za ispravan izgovor potreban je hrvatski glas.';
const BEZ_HRVATSKOG_GLASA = 'Hrvatski glas nije pronađen.';
const BEZ_SINTEZE = 'Ovaj preglednik ne podržava čitanje naglas.';

export interface SazetakCitanjaNaglas {
  naslov: 'Čitanje naglas';
  uvod: string;
  napomena: string | null;
  tekstPoveznice: 'Upute za postavljanje glasa';
  tekstGumba: 'Razumijem';
}

export function sazetakCitanjaNaglas(
  okruzenje: Pick<GovornoOkruzenje, 'podrzavaSintezu' | 'hrvatskiGlas'>,
): SazetakCitanjaNaglas {
  let napomena: string | null = null;
  if (!okruzenje.podrzavaSintezu) napomena = BEZ_SINTEZE;
  else if (!okruzenje.hrvatskiGlas) napomena = BEZ_HRVATSKOG_GLASA;
  return {
    naslov: 'Čitanje naglas',
    uvod: UVOD,
    napomena,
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
