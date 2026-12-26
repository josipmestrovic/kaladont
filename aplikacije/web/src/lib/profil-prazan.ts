/** Odluke za prazan profil, gost CTA, Što dalje i highlight dostignuća. */
import { BROJ_PARTIJA_ZA_KALIBRACIJU } from 'zajednicko';
import type { Dostignuce, JavniDioProfila, OsobniRekordi } from '$lib/komponente/profil/tipovi.js';
import { oblikIgara, odigraneJavneZaTitulu } from '$lib/napredak-titule.js';

export type RazinaCtaGostaProfila = 'nema' | 'blagi' | 'jaki';

export type KorakStoDaljeId = 'prva-igra' | 'izazov' | 'trening';

export interface KorakStoDalje {
  id: KorakStoDaljeId;
  natpis: string;
  href: string;
  gotovo: boolean;
  umamiMod: 'brza_igra' | 'izazovi' | 'trening';
}

export function brojJavnihPartijaProfila(
  profil: Pick<JavniDioProfila, 'odigraneJavne' | 'dnk'>,
): number {
  return (
    odigraneJavneZaTitulu({
      odigraneJavne: profil.odigraneJavne,
      dnkOdigrano: profil.dnk?.odigrano,
    }) ?? 0
  );
}

function rekordImaVrijednost(rekordi: OsobniRekordi | undefined): boolean {
  if (!rekordi) return false;
  return (
    rekordi.najboljiNizPobjeda > 0
    || rekordi.nizPrihvacenihRijeci > 0
    || rekordi.najduzaRijecGrafemi > 0
    || Boolean(rekordi.najduzaRijec)
    || (typeof rekordi.najbrziPrihvaceniPotezMs === 'number' && rekordi.najbrziPrihvaceniPotezMs > 0)
  );
}

/** Javne igre, XP, dostignuće, izazov ili rekord — ima se što sačuvati ili pokazati. */
export function imaStvarniNapredak(profil: JavniDioProfila): boolean {
  if (brojJavnihPartijaProfila(profil) >= 1) return true;
  if ((profil.iskustvo?.ukupno ?? 0) > 0) return true;
  if ((profil.dostignuca?.ukupnoOtkljucanih ?? 0) > 0) return true;
  if ((profil.napredakIzazova?.zavrseniIzazovi ?? 0) > 0) return true;
  return rekordImaVrijednost(profil.osobniRekordi);
}

/** Pregled bez javnih igara: skrivamo more nula. Trening/izazov i dalje mogu dati XP. */
export function prikaziPrazanPregled(profil: JavniDioProfila): boolean {
  return brojJavnihPartijaProfila(profil) === 0;
}

/** Na praznom pregledu i dalje pokaži izazove ako ih je igrač već završio. */
export function prikaziNapredakIzazovaNaPregledu(profil: JavniDioProfila): boolean {
  if (!prikaziPrazanPregled(profil)) return true;
  return (profil.napredakIzazova?.zavrseniIzazovi ?? 0) > 0;
}

export function razinaCtaGostaNaProfilu(ulaz: {
  jeGost: boolean;
  profil: JavniDioProfila;
}): RazinaCtaGostaProfila {
  if (!ulaz.jeGost) return 'nema';
  const javne = brojJavnihPartijaProfila(ulaz.profil);
  if (javne >= 6) return 'jaki';
  if (javne >= 1 || imaStvarniNapredak(ulaz.profil)) return 'blagi';
  return 'nema';
}

export function prikaziShareProfila(ulaz: {
  nacin: 'vlastiti' | 'javni';
  jeGost: boolean;
  profil: JavniDioProfila;
}): boolean {
  if (ulaz.nacin === 'javni') return true;
  if (!ulaz.jeGost) return true;
  return imaStvarniNapredak(ulaz.profil);
}

export function zagrijanRazina(profil: JavniDioProfila): number {
  const stavka = profil.dostignuca?.dostignuca?.find((d) => d.id === 'zagrijan');
  return typeof stavka?.razina === 'number' && Number.isFinite(stavka.razina)
    ? Math.max(0, Math.floor(stavka.razina))
    : 0;
}

/**
 * Registrirani: Zagrijan (pobjeda). Gost: lokalni flag završenog treninga,
 * jer se korak zove „Završi trening”, a gost nema pouzdan server-side Zagrijan.
 */
export function treningKorakGotov(ulaz: {
  jeGost: boolean;
  zagrijanRazina: number;
  treningZavrsenLokalno: boolean;
}): boolean {
  if (ulaz.jeGost) return ulaz.treningZavrsenLokalno || ulaz.zagrijanRazina >= 1;
  return ulaz.zagrijanRazina >= 1;
}

export function koraciStoDalje(ulaz: {
  profil: JavniDioProfila;
  jeGost: boolean;
  treningZavrsenLokalno: boolean;
}): KorakStoDalje[] {
  return [
    {
      id: 'prva-igra',
      natpis: 'Odigraj prvu igru',
      href: '/?igraj=1',
      gotovo: brojJavnihPartijaProfila(ulaz.profil) >= 1,
      umamiMod: 'brza_igra',
    },
    {
      id: 'izazov',
      natpis: 'Probaj izazov',
      href: '/izazovi',
      gotovo: (ulaz.profil.napredakIzazova?.zavrseniIzazovi ?? 0) >= 1,
      umamiMod: 'izazovi',
    },
    {
      id: 'trening',
      natpis: 'Završi trening',
      href: '/trening',
      gotovo: treningKorakGotov({
        jeGost: ulaz.jeGost,
        zagrijanRazina: zagrijanRazina(ulaz.profil),
        treningZavrsenLokalno: ulaz.treningZavrsenLokalno,
      }),
      umamiMod: 'trening',
    },
  ];
}

/** Nestaje tek nakon 10 javnih i sva tri koraka. */
export function prikaziStoDalje(ulaz: {
  vlasnik: boolean;
  profil: JavniDioProfila;
  jeGost: boolean;
  treningZavrsenLokalno: boolean;
}): boolean {
  if (!ulaz.vlasnik) return false;
  const javne = brojJavnihPartijaProfila(ulaz.profil);
  const sviGotovi = koraciStoDalje(ulaz).every((korak) => korak.gotovo);
  return javne < BROJ_PARTIJA_ZA_KALIBRACIJU || !sviGotovi;
}

export function odaberiIstaknutaDostignuca(
  dostignuca: readonly Dostignuce[] | undefined,
  limit = 3,
): Dostignuce[] {
  if (!dostignuca?.length || limit <= 0) return [];
  const otkljucana = dostignuca.filter((d) => d.razina > 0);
  const nova = otkljucana.filter((d) => d.novo);
  const ostala = otkljucana.filter((d) => !d.novo);
  return [...nova, ...ostala].slice(0, limit);
}

export function tekstPreostalihJavnihIgara(preostalo: number): string {
  const n = Math.max(0, Math.floor(preostalo));
  return `Još ${n} ${oblikIgara(n)} do otključavanja.`;
}

export function tekstDnkOtkljucavanja(prag: number = BROJ_PARTIJA_ZA_KALIBRACIJU): string {
  return `Odigraj ${prag} javnih igara da otključaš Kaladont DNK`;
}
