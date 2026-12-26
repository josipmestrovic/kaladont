/** Pomoćne funkcije za prikaz stranice Misije (bez side-effecta). */
import type { MisijaDto, StanjeMisijaDto, VrstaMisije } from 'zajednicko';
import { putanjaJavnogReda } from './igraj-rute.js';

export type BrojacMisija = { zavrseno: number; ukupno: number };

function jeNedovrsena(misija: MisijaDto): boolean {
  return misija.status === 'aktivna';
}

/** Zbroj XP nagrada aktivnih nedovršenih misija. */
export function dostupniXp(stanje: StanjeMisijaDto): number {
  const dnevne = stanje.dnevne.aktivne.filter(jeNedovrsena).reduce((s, m) => s + m.xpNagrada, 0);
  const tjedne = stanje.tjedne.misije.filter(jeNedovrsena).reduce((s, m) => s + m.xpNagrada, 0);
  return dnevne + tjedne;
}

/**
 * Danas završeno / (dovršene danas + aktivne), uz min. nazivnik 1
 * kad nema ništa (prazan dan čeka ponoć → 0/1).
 */
export function dnevniBrojac(stanje: StanjeMisijaDto): BrojacMisija {
  const zavrseno = stanje.dnevne.danasDovrsene.length;
  const aktivne = stanje.dnevne.aktivne.length;
  return { zavrseno, ukupno: Math.max(1, zavrseno + aktivne) };
}

/** Dovršene tjedne / 3. */
export function tjedniBrojac(stanje: StanjeMisijaDto): BrojacMisija {
  const zavrseno = stanje.tjedne.misije.filter((m) => m.status === 'dovrsena').length;
  return { zavrseno, ukupno: 3 };
}

export function formatirajXp(n: number): string {
  return n.toLocaleString('hr-HR');
}

export function oznakaVrsteMisije(vrsta: VrstaMisije): string {
  return vrsta === 'dnevna' ? 'DNEVNA' : 'TJEDNA';
}

/** Hrvatska gramatika za preostale zamjene (0–1 u praksi). */
export function tekstZamjenaPreostalo(preostalo: number): string {
  if (preostalo <= 0) return 'Nema dostupnih zamjena';
  if (preostalo === 1) return 'Dostupna 1 zamjena';
  return `Dostupne ${preostalo} zamjene`;
}

/**
 * Hrvatska množina za brojeve (1 X / 2–4 X-a / 5+ X-i), uključujući 21/22… i teens 11–14.
 */
export function hrBrojOblik(n: number, jednina: string, paukal: string, mnozina: string): string {
  const abs = Math.abs(Math.trunc(n));
  const desetice = abs % 100;
  const jedinice = abs % 10;
  if (desetice >= 11 && desetice <= 14) return `${abs} ${mnozina}`;
  if (jedinice === 1) return `${abs} ${jednina}`;
  if (jedinice >= 2 && jedinice <= 4) return `${abs} ${paukal}`;
  return `${abs} ${mnozina}`;
}

/**
 * Relativno vrijeme do budućeg ISO trenutka (HR).
 * Primjeri: „za manje od minute”, „za 9 h 10 min”, „za 4 dana i 9 sati”.
 */
export function relativnoDo(iso: string, sada = new Date()): string {
  const cilj = new Date(iso);
  if (Number.isNaN(cilj.getTime())) return iso;

  const ms = cilj.getTime() - sada.getTime();
  if (ms <= 0) return 'za manje od minute';

  const ukupnoMin = Math.floor(ms / 60_000);
  if (ukupnoMin < 1) return 'za manje od minute';

  const dani = Math.floor(ukupnoMin / (60 * 24));
  const sati = Math.floor((ukupnoMin % (60 * 24)) / 60);
  const minute = ukupnoMin % 60;

  if (dani >= 1) {
    const danTekst = hrBrojOblik(dani, 'dan', 'dana', 'dana');
    if (sati <= 0) return `za ${danTekst}`;
    const satTekst = hrBrojOblik(sati, 'sat', 'sata', 'sati');
    return `za ${danTekst} i ${satTekst}`;
  }

  if (sati >= 1) {
    if (minute <= 0) {
      if (sati === 1) return 'za 1 h';
      return `za ${sati} h`;
    }
    return `za ${sati} h ${minute} min`;
  }

  return `za ${minute} min`;
}

export function tekstSlobodnihMjesta(broj: number): string {
  if (broj <= 0) return '0 slobodnih mjesta';
  if (broj === 1) return '1 slobodno mjesto';
  if (broj >= 2 && broj <= 4) return `${broj} slobodna mjesta`;
  return `${broj} slobodnih mjesta`;
}

export function postotakMisije(napredak: number, cilj: number): number {
  if (cilj <= 0 || napredak >= cilj) return 100;
  return Math.min(99, Math.round((napredak / cilj) * 100));
}

export function sirinaTrakeMisije(napredak: number, cilj: number): number {
  if (cilj <= 0) return 100;
  return Math.min(100, Math.max(0, (napredak / cilj) * 100));
}

export function tekstNapretkaSPostotkom(napredak: number, cilj: number): string {
  return `${napredak} / ${cilj} · ${postotakMisije(napredak, cilj)}%`;
}

export function ariaVrijednostNapretka(napredak: number, cilj: number): string {
  return `${napredak} od ${cilj}, ${postotakMisije(napredak, cilj)}%`;
}

function kratkoDo(iso: string, sada: Date): string {
  const cilj = new Date(iso);
  if (Number.isNaN(cilj.getTime())) return iso;
  const ms = cilj.getTime() - sada.getTime();
  if (ms <= 0) return 'manje od minute';
  const ukupnoMin = Math.floor(ms / 60_000);
  if (ukupnoMin < 1) return 'manje od minute';
  const dani = Math.floor(ukupnoMin / (60 * 24));
  const sati = Math.floor((ukupnoMin % (60 * 24)) / 60);
  const minute = ukupnoMin % 60;
  if (dani >= 1) {
    if (sati <= 0) return `${dani} d`;
    return `${dani} d ${sati} h`;
  }
  if (sati >= 1) {
    if (minute <= 0) return `${sati} h`;
    return `${sati} h ${minute} min`;
  }
  return `${minute} min`;
}

export function tekstNoveDnevne(iso: string, sada = new Date()): string {
  return `Nova za ${kratkoDo(iso, sada)}`;
}

export function tekstResetTjedna(iso: string, sada = new Date()): string {
  return `Reset u ponedjeljak · za ${kratkoDo(iso, sada)}`;
}

export type CtaMisije = { href: string; natpis: string };

export function ctaMisije(misija: MisijaDto): CtaMisije | null {
  if (misija.status === 'dovrsena') return null;
  if (misija.kontekst === 'trening') return { href: '/trening', natpis: 'Igraj Trening' };
  if (misija.kontekst === 'izazov') return { href: '/izazovi', natpis: 'Igraj Izazove' };
  if (misija.mod === 'tri_igraca' || misija.modovi?.includes('tri_igraca')) {
    return { href: putanjaJavnogReda('tri_igraca', 'klasicni'), natpis: 'Igraj Troboj' };
  }
  if (misija.mod === 'dva_igraca') {
    return { href: putanjaJavnogReda('dva_igraca', 'klasicni'), natpis: 'Igraj Dvoboj' };
  }
  return { href: '/?igraj=1', natpis: 'Igraj Brzu igru' };
}
