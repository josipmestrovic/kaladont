/**
 * Onboarding odluke za /trening (#340) i završne akcije (#341).
 * Čista logika bez DOM-a; UI samo čita rezultat.
 */

import {
  NAZIVI_PROFILA_BOTA,
  PROFILI_BOTA_IZAZOVA,
  ZADANI_PROFIL_TRENINGA,
  type ProfilBotaIzazova,
} from 'zajednicko';

export const KLJUC_POCETKA_TRENINGA = 'kaladont:trening-pokrenut:v1';
/** Lokalni trag da je trening partija završila (pobjeda ili poraz). Za gosta na profilu. */
export const KLJUC_ZAVRSENOG_TRENINGA = 'kaladont:trening-zavrsen:v1';
export const TIMEOUT_DOSTIGNUCA_TRENINGA_MS = 700;
export const TEKST_HINTA_PRVOG_TRENINGA = 'Ovo je trening — nema timera poteza.';
export const TEKST_GOST_NAPOMENE_TRENINGA =
  'Registrirani račun čuva XP i dostignuća i na drugim uređajima.';
export const TEKST_PREPORUKE_POCETNIKA = 'Preporučeno: Početnik';

export type VrstaIgracaTreninga = 'gost' | 'registriran' | 'admin' | null;

export interface StavkaDostignucaTreninga {
  id: string;
  vrijednost: number;
  razina: number;
  sljedeciPrag: number | null;
}

export interface OdgovorDostignucaTreninga {
  dostignuca?: ReadonlyArray<{
    id?: unknown;
    vrijednost?: unknown;
    razina?: unknown;
    sljedeciPrag?: unknown;
  }>;
}

interface PohranaCitanja {
  getItem(kljuc: string): string | null;
}

interface PohranaPisanja {
  setItem(kljuc: string, vrijednost: string): void;
}

export function jePrijavljeniIgracTreninga(
  vrsta: VrstaIgracaTreninga,
  imaRegistriranuSesiju: boolean,
): boolean {
  if (vrsta === 'registriran' || vrsta === 'admin') return true;
  if (vrsta === 'gost') return false;
  return imaRegistriranuSesiju;
}

export function ucitajZastavicuPocetkaTreninga(
  pohrana: Pick<PohranaCitanja, 'getItem'> | null | undefined,
): boolean {
  if (!pohrana) return false;
  try {
    return pohrana.getItem(KLJUC_POCETKA_TRENINGA) === '1';
  } catch {
    return false;
  }
}

/** Hint se gasi tek na prvi start, ne na sam posjet /trening. */
export function oznaciPocetakTreninga(
  pohrana: Pick<PohranaPisanja, 'setItem'> | null | undefined,
): void {
  if (!pohrana) return;
  try {
    pohrana.setItem(KLJUC_POCETKA_TRENINGA, '1');
  } catch {
    /* spremanje nije uvjet za start */
  }
}

export function ucitajZastavicuZavrsenogTreninga(
  pohrana: Pick<PohranaCitanja, 'getItem'> | null | undefined,
): boolean {
  if (!pohrana) return false;
  try {
    return pohrana.getItem(KLJUC_ZAVRSENOG_TRENINGA) === '1';
  } catch {
    return false;
  }
}

/** Završetak treninga (pobjeda ili poraz) — gost na profilu time zatvara korak. */
export function oznaciZavrseniTrening(
  pohrana: Pick<PohranaPisanja, 'setItem'> | null | undefined,
): void {
  if (!pohrana) return;
  try {
    pohrana.setItem(KLJUC_ZAVRSENOG_TRENINGA, '1');
  } catch {
    /* spremanje nije uvjet za nastavak */
  }
}

export function trebaCekatiDostignucaZaPredodabir(ulaz: {
  imaSpremljenePostavke: boolean;
  prijavljen: boolean;
  dostignucaRijesena: boolean;
}): boolean {
  return !ulaz.imaSpremljenePostavke && ulaz.prijavljen && !ulaz.dostignucaRijesena;
}

/**
 * Novi igrač: nema lokalnih postavki ni zastavice starta, i (gost ili Zagrijan === 0
 * nakon što se API riješi). Dok prijavljeni čeka API, nije novi — nema badgea ni flipanja.
 */
export function jeNoviIgracTreninga(ulaz: {
  imaSpremljenePostavke: boolean;
  treningPokrenut: boolean;
  prijavljen: boolean;
  dostignucaRijesena: boolean;
  zagrijanVrijednost: number | null;
}): boolean {
  if (ulaz.imaSpremljenePostavke || ulaz.treningPokrenut) return false;
  if (!ulaz.prijavljen) return true;
  if (!ulaz.dostignucaRijesena) return false;
  return ulaz.zagrijanVrijednost === 0;
}

export function predodabraniProfilTreninga(ulaz: {
  spremljeniProfil: ProfilBotaIzazova | null;
  rucniOdabir: boolean;
  trenutniProfil: ProfilBotaIzazova;
  noviIgrac: boolean;
  cekaDostignuca: boolean;
}): ProfilBotaIzazova {
  if (ulaz.spremljeniProfil) return ulaz.spremljeniProfil;
  if (ulaz.rucniOdabir) return ulaz.trenutniProfil;
  if (ulaz.cekaDostignuca) return ZADANI_PROFIL_TRENINGA;
  if (ulaz.noviIgrac) return 'pocetnik';
  return ZADANI_PROFIL_TRENINGA;
}

/** Predodabir smije mijenjati težinu samo dok igrač nije birao, spremio ni pokrenuo trening. */
export function smijePrimijenitiPredodabirTreninga(ulaz: {
  rucniOdabir: boolean;
  imaSpremljenePostavke: boolean;
  treningPokrenut: boolean;
  pokretanjeUTijeku: boolean;
}): boolean {
  return !ulaz.rucniOdabir
    && !ulaz.imaSpremljenePostavke
    && !ulaz.treningPokrenut
    && !ulaz.pokretanjeUTijeku;
}

export function trebaPrikazatiHintPrvogTreninga(treningPokrenut: boolean): boolean {
  return !treningPokrenut;
}

export function trebaPrikazatiPreporukuPocetnika(ulaz: {
  noviIgrac: boolean;
  rucniOdabir: boolean;
  profil: ProfilBotaIzazova;
}): boolean {
  if (!ulaz.noviIgrac) return false;
  return ulaz.profil === 'pocetnik';
}

export function sljedecaTezinaTreninga(
  profil: ProfilBotaIzazova,
): ProfilBotaIzazova | null {
  const indeks = PROFILI_BOTA_IZAZOVA.indexOf(profil);
  if (indeks < 0 || indeks >= PROFILI_BOTA_IZAZOVA.length - 1) return null;
  return PROFILI_BOTA_IZAZOVA[indeks + 1] ?? null;
}

export function nazivSljedeceTezineTreninga(profil: ProfilBotaIzazova): string | null {
  const sljedeca = sljedecaTezinaTreninga(profil);
  return sljedeca ? NAZIVI_PROFILA_BOTA[sljedeca] : null;
}

function oblikPobjede(broj: number): string {
  const n = Math.abs(Math.floor(broj));
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return 'pobjeda';
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'pobjede';
  return 'pobjeda';
}

export function tekstNapretkaZagrijana(ulaz: {
  vrijednost: number;
  sljedeciPrag: number | null;
}): string {
  const vrijednost = Math.max(0, Math.floor(ulaz.vrijednost));
  if (ulaz.sljedeciPrag == null) {
    return `Zagrijan: sve razine (${vrijednost} ${oblikPobjede(vrijednost)})`;
  }
  return `Zagrijan: ${vrijednost}/${ulaz.sljedeciPrag} ${oblikPobjede(ulaz.sljedeciPrag)}`;
}

export function tekstNapretkaUtreniranog(vrijednost: number): string {
  const n = Math.max(0, Math.min(4, Math.floor(vrijednost)));
  if (n >= 4) return 'Utrenirani: sve težine (4/4)';
  return `Utrenirani: ${n}/4 težine`;
}

function brojIliNula(vrijednost: unknown): number {
  return typeof vrijednost === 'number' && Number.isFinite(vrijednost)
    ? Math.max(0, Math.floor(vrijednost))
    : 0;
}

function pragIliNull(vrijednost: unknown): number | null {
  return typeof vrijednost === 'number' && Number.isFinite(vrijednost)
    ? Math.floor(vrijednost)
    : null;
}

export function izvuciNapredakTreningaIzDostignuca(
  odgovor: OdgovorDostignucaTreninga | null | undefined,
): { zagrijan: StavkaDostignucaTreninga; utrenirani: StavkaDostignucaTreninga } | null {
  if (!odgovor?.dostignuca) return null;
  const zagrijanSirovo = odgovor.dostignuca.find((stavka) => stavka.id === 'zagrijan');
  const utreniraniSirovo = odgovor.dostignuca.find((stavka) => stavka.id === 'utrenirani');
  if (!zagrijanSirovo || !utreniraniSirovo) return null;
  return {
    zagrijan: {
      id: 'zagrijan',
      vrijednost: brojIliNula(zagrijanSirovo.vrijednost),
      razina: brojIliNula(zagrijanSirovo.razina),
      sljedeciPrag: pragIliNull(zagrijanSirovo.sljedeciPrag),
    },
    utrenirani: {
      id: 'utrenirani',
      vrijednost: brojIliNula(utreniraniSirovo.vrijednost),
      razina: brojIliNula(utreniraniSirovo.razina),
      sljedeciPrag: pragIliNull(utreniraniSirovo.sljedeciPrag),
    },
  };
}

export function tekstBonusaPobjedeTreninga(ulaz: {
  pobjeda: boolean;
  bonusXp: number;
}): string {
  if (!ulaz.pobjeda) return 'Bonus za pobjedu protiv botova nije dodijeljen.';
  return `Pobjeda protiv botova: +${Math.max(0, Math.floor(ulaz.bonusXp))} XP`;
}
