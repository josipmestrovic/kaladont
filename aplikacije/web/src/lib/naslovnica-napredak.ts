/** Formatiranje XP sažetka na naslovnici. */
import type { ProfilIskustvo } from '$lib/profil-resurs.js';

const formatBroja = new Intl.NumberFormat('hr-HR');

export type PrikazXpSazetka =
  | { vrsta: 'neutralan'; natpis: string }
  | {
      vrsta: 'napredak';
      rang: string;
      razina: number;
      uRaziniTekst: string;
      doIduceTekst: string | null;
      postotak: number | null;
      maksimalna: boolean;
    };

/** Jedinstveni CTA tekst za gosta na naslovnici. */
export function tekstRegistracijeGosta(): string {
  return 'Sačuvaj napredak.';
}

/** Dijelovi uvoda — „registrirati” je link na /registracija. */
export function dijeloviUvodaGostaBezXp(): {
  pred: string;
  link: string;
  poslije: string;
} {
  return {
    pred: 'Kao gost nemaš trajno spremanje napretka, ali uvijek se možeš ',
    link: 'registrirati',
    poslije: ' i sve će biti preneseno.',
  };
}

/** Uvod uz avatar — samo gost s 0 XP (puni tekst za aria/testove). */
export function tekstGostBezXpUvod(): string {
  const dijelovi = dijeloviUvodaGostaBezXp();
  return `${dijelovi.pred}${dijelovi.link}${dijelovi.poslije}`;
}

/** Diskretni CTA za otvaranje pravila gosta bez XP-a. */
export function tekstGostPravilaPokretac(): string {
  return 'Pravila';
}

/** Isti gumb kad su pravila otvorena. */
export function tekstGostPravilaZatvori(): string {
  return 'Zatvori pravila';
}

/** Istaknuti dio drugog pravila za gosta bez XP-a. */
export const istaknutoPraviloGostaBezXp = 'NE ZNA NASTAVAK' as const;

const PRAVILA_GOSTA_BEZ_XP = [
  'Ispada onaj tko ne zna nastavak',
  `Ispada onaj tko ${istaknutoPraviloGostaBezXp}`,
  'Riječ mora započeti na zadnja dva slova prethodne',
] as const satisfies readonly string[];

/** Tri osnovna pravila — desni stupac / accordion za gosta bez XP-a. */
export function pravilaGostaBezXp(): readonly string[] {
  return PRAVILA_GOSTA_BEZ_XP;
}

export function dijeloviPravilaGostaZaPrikaz(pravilo: string): {
  pred: string;
  istaknuto: string | null;
  poslije: string;
} {
  const mark = istaknutoPraviloGostaBezXp;
  const indeks = pravilo.indexOf(mark);
  if (indeks < 0) {
    return { pred: pravilo, istaknuto: null, poslije: '' };
  }
  return {
    pred: pravilo.slice(0, indeks),
    istaknuto: mark,
    poslije: pravilo.slice(indeks + mark.length),
  };
}

export function gostImaXp(iskustvo: ProfilIskustvo | undefined): boolean {
  if (!iskustvo) return false;
  return (
    (Number.isFinite(iskustvo.ukupno) && iskustvo.ukupno > 0) ||
    (Number.isFinite(iskustvo.uRazini) && iskustvo.uRazini > 0)
  );
}

export type RazinaRegistracijeGosta = 'nema' | 'blagi' | 'jaki';

/** Nepoznat ili nevaljan broj tretira se kao 0 javnih partija. */
export function normalizirajOdigraneJavne(odigraneJavne: number | undefined): number {
  if (typeof odigraneJavne !== 'number' || !Number.isFinite(odigraneJavne) || odigraneJavne < 0) {
    return 0;
  }
  return Math.floor(odigraneJavne);
}

/**
 * Registracijski CTA gosta prema završenim javnim partijama.
 * 0–3: nema; 4–5: blagi; 6+: jaki („nakon 5. partije” = 6+, bez preklapanja na 5).
 */
export function razinaRegistracijeGosta(
  odigraneJavne: number | undefined,
): RazinaRegistracijeGosta {
  const n = normalizirajOdigraneJavne(odigraneJavne);
  if (n <= 3) return 'nema';
  if (n <= 5) return 'blagi';
  return 'jaki';
}

export function tekstBlagogCtaGosta(): { naslov: string; tekst: string; gumb: string } {
  return {
    naslov: 'Sačuvaj napredak',
    tekst: 'Već imaš nekoliko partija. Registracijom napredak ostaje i na drugim uređajima.',
    gumb: 'Registriraj se',
  };
}

export function tekstJakogCtaGosta(): string {
  return 'Sačuvaj svoj napredak';
}

/** Završni ekran: gost CTA tek od 4. javne partije; tutorial, trening i privatna soba bez CTA-a. */
export function prikaziRegistracijuNaZavrsetku(ulaz: {
  jeGost: boolean;
  jePrivatna: boolean;
  jeTrening: boolean;
  jeTutorial: boolean;
  odigraneJavne: number | undefined;
}): boolean {
  if (!ulaz.jeGost || ulaz.jePrivatna || ulaz.jeTrening || ulaz.jeTutorial) return false;
  return normalizirajOdigraneJavne(ulaz.odigraneJavne) >= 4;
}

export function postotakXpTrake(iskustvo: ProfilIskustvo): number | null {
  if (iskustvo.doIduce === null) return 100;
  if (!(iskustvo.doIduce > 0)) return null;
  return Math.min(100, Math.max(0, (100 * iskustvo.uRazini) / iskustvo.doIduce));
}

export function izracunajPrikazXp(
  profil: { rang: string | null; iskustvo?: ProfilIskustvo } | null,
  status: 'prazno' | 'ucitavanje' | 'spreman' | 'greska',
): PrikazXpSazetka {
  if (!profil?.iskustvo || status === 'prazno' || status === 'ucitavanje' || status === 'greska') {
    return { vrsta: 'neutralan', natpis: 'Moj napredak' };
  }

  const iskustvo = profil.iskustvo;
  if (
    typeof iskustvo.razina !== 'number' ||
    !Number.isFinite(iskustvo.razina) ||
    typeof iskustvo.uRazini !== 'number' ||
    !Number.isFinite(iskustvo.uRazini)
  ) {
    return { vrsta: 'neutralan', natpis: 'Moj napredak' };
  }

  const maksimalna = iskustvo.doIduce === null;
  const postotak = postotakXpTrake(iskustvo);

  return {
    vrsta: 'napredak',
    rang: profil.rang?.trim() || 'Piskaralo',
    razina: iskustvo.razina,
    uRaziniTekst: formatBroja.format(iskustvo.uRazini),
    doIduceTekst: maksimalna || iskustvo.doIduce === null ? null : formatBroja.format(iskustvo.doIduce),
    postotak,
    maksimalna,
  };
}
