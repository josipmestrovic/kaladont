/**
 * Centralna politika Back navigacije (#208).
 * Back na završenu partiju / stari red / prolaznu igračku rutu → naslovnica.
 */

export type OdlukaPovratka = 'dopusti' | 'preusmjeri_naslovnica' | 'delegiraj_partija';

/** Prolazne rute koje ne smiju ostati dostupne povijesnim Backom. */
export function jeProlaznaIgracRuta(pathname: string): boolean {
  return pathname === '/red' || pathname === '/zagrijavanje';
}

export function izvuciPartijaIdIzPutanje(pathname: string): string | null {
  const m = /^\/partija\/([^/]+)\/?$/.exec(pathname);
  return m?.[1] ?? null;
}

/**
 * Odluka za SvelteKit beforeNavigate / aplikacijski Back.
 * Direktni URL (nije popstate) ostaje dopušten — cold-open ≠ Back.
 */
export function odlukaPovratka(ulaz: {
  tip: string;
  odredistePathname: string;
  /** Sesijski zapis da je partija završena. */
  poznatoZavrsenaPartija: boolean;
  /** Trenutačno aktivna (živa) partija u storeu, ako postoji. */
  aktivnaPartijaId: string | null;
}): OdlukaPovratka {
  if (ulaz.tip !== 'popstate') return 'dopusti';

  const path = ulaz.odredistePathname;
  if (jeProlaznaIgracRuta(path)) return 'preusmjeri_naslovnica';

  const partijaId = izvuciPartijaIdIzPutanje(path);
  if (!partijaId) return 'dopusti';

  // Živa igra na istoj ruti — lokalni shallow stack (fokus → potvrda).
  if (ulaz.aktivnaPartijaId === partijaId) return 'delegiraj_partija';

  // Druga aktivna partija u storeu — ne vraćaj se u staru rutu.
  if (ulaz.aktivnaPartijaId && ulaz.aktivnaPartijaId !== partijaId) {
    return 'preusmjeri_naslovnica';
  }

  // Završena partija (uklj. Results → Obavijesti → Back; nadjačava #200).
  if (ulaz.poznatoZavrsenaPartija) return 'preusmjeri_naslovnica';

  // Nepoznato: dopusti sync/reconnect; ne proglašavaj završenom heuristički.
  return 'dopusti';
}

/**
 * Kako layout zamjenjuje zabranjeni popstate (#208).
 * `otkazi_pa_zamijeni` (cancel + odgođeni replaceState) utrkuju se s SK restore
 * history zapisa i mogu ostaviti stari `/red` u stacku — ne koristiti.
 * Prolazne rute i završene partije: dopusti popstate, pa afterNavigate + replaceState.
 */
export type StrategijaPreusmjerenjaPovratka = 'dopusti_pa_zamijeni' | 'otkazi_pa_zamijeni';

export function strategijaPreusmjerenjaPovratka(_odredistePathname: string): StrategijaPreusmjerenjaPovratka {
  return 'dopusti_pa_zamijeni';
}

/**
 * Header „Nazad”: ako bi prethodna putanja bila blokirana, idi na naslovnicu.
 */
export function odlukaAplikacijskogPovratka(ulaz: {
  prethodnaPutanja: string | null | undefined;
  poznatoZavrsenaPartija: (partijaId: string) => boolean;
}): 'history_back' | 'naslovnica' {
  if (!ulaz.prethodnaPutanja) return 'naslovnica';
  const path = ulaz.prethodnaPutanja.split(/[?#]/)[0] ?? '';
  if (!path || path === '/') return 'history_back';
  if (jeProlaznaIgracRuta(path)) return 'naslovnica';
  const partijaId = izvuciPartijaIdIzPutanje(path);
  if (partijaId && ulaz.poznatoZavrsenaPartija(partijaId)) return 'naslovnica';
  return 'history_back';
}
