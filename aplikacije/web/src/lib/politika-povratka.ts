/**
 * Centralna politika Back navigacije (#208, #293).
 * Back na završenu partiju, stari red ili prolaznu rutu vodi na naslovnicu,
 * osim povratka s profila na isti završni ekran i povratka u lobby privatne sobe.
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

export function jeProfilPutanja(pathname: string): boolean {
  return pathname === '/profil' || pathname.startsWith('/profil/');
}

/** Kod privatne sobe iz `/soba/:kod`. Kreiranje sobe nije povratak u lobby. */
export function izvuciKodSobeIzPutanje(pathname: string): string | null {
  const m = /^\/soba\/([^/]+)\/?$/.exec(pathname);
  if (!m || m[1] === 'kreiraj') return null;
  return m[1];
}

/**
 * Odluka za SvelteKit beforeNavigate / aplikacijski Back.
 * Direktni URL (nije popstate) ostaje dopušten — cold-open ≠ Back.
 */
export function odlukaPovratka(ulaz: {
  tip: string;
  odredistePathname: string;
  /** Sesijski zapis da je odredišna partija završena. */
  poznatoZavrsenaPartija: boolean;
  /** Trenutačno aktivna (živa) partija u storeu, ako postoji. */
  aktivnaPartijaId: string | null;
  /** Stranica s koje Back kreće. */
  izvorPathname?: string | null;
  /** Back napušta završni ekran prema drugoj ruti. */
  izvorJeZavrsenaPartija?: boolean;
  /** Lobby u koji se sa završnog ekrana privatne sobe smije vratiti. */
  kodPrivatneSobe?: string | null;
}): OdlukaPovratka {
  if (ulaz.tip !== 'popstate') return 'dopusti';

  const path = ulaz.odredistePathname;
  if (jeProlaznaIgracRuta(path)) return 'preusmjeri_naslovnica';

  const partijaId = izvuciPartijaIdIzPutanje(path);
  if (partijaId) {
    // Živa igra na istoj ruti — lokalni shallow stack (fokus → potvrda).
    if (ulaz.aktivnaPartijaId === partijaId) return 'delegiraj_partija';

    // Druga aktivna partija u storeu — ne vraćaj se u staru rutu.
    if (ulaz.aktivnaPartijaId && ulaz.aktivnaPartijaId !== partijaId) {
      return 'preusmjeri_naslovnica';
    }

    // Profil → isti završni ekran (#293). Obavijesti i ostalo i dalje na naslovnicu (#208).
    if (ulaz.poznatoZavrsenaPartija) {
      if (ulaz.izvorPathname && jeProfilPutanja(ulaz.izvorPathname)) return 'dopusti';
      return 'preusmjeri_naslovnica';
    }

    // Nepoznato: dopusti sync/reconnect; ne proglašavaj završenom heuristički.
    return 'dopusti';
  }

  if (ulaz.izvorJeZavrsenaPartija) {
    const kod = izvuciKodSobeIzPutanje(path);
    if (
      kod
      && ulaz.kodPrivatneSobe
      && kod.toUpperCase() === ulaz.kodPrivatneSobe.toUpperCase()
    ) {
      return 'dopusti';
    }
    return 'preusmjeri_naslovnica';
  }

  return 'dopusti';
}

/**
 * Kako layout zamjenjuje zabranjeni popstate (#208).
 * `otkazi_pa_zamijeni` (cancel + odgođeni replaceState) utrkuju se s SK restore
 * history zapisa i mogu ostaviti stari `/red` u stacku — ne koristiti.
 * Prolazne rute i završene partije: dopusti popstate, pa afterNavigate + replaceState.
 */
export type StrategijaPreusmjerenjaPovratka = 'dopusti_pa_zamijeni' | 'otkazi_pa_zamijeni';

export function strategijaPreusmjerenjaPovratka(): StrategijaPreusmjerenjaPovratka {
  return 'dopusti_pa_zamijeni';
}

/**
 * Header „Nazad”: ako bi prethodna putanja bila blokirana, idi na naslovnicu.
 */
export function odlukaAplikacijskogPovratka(ulaz: {
  prethodnaPutanja: string | null | undefined;
  poznatoZavrsenaPartija: (partijaId: string) => boolean;
  trenutnaPutanja?: string | null;
}): 'history_back' | 'naslovnica' {
  if (!ulaz.prethodnaPutanja) return 'naslovnica';
  const path = ulaz.prethodnaPutanja.split(/[?#]/)[0] ?? '';
  if (!path || path === '/') return 'history_back';
  if (jeProlaznaIgracRuta(path)) return 'naslovnica';
  const partijaId = izvuciPartijaIdIzPutanje(path);
  if (partijaId && ulaz.poznatoZavrsenaPartija(partijaId)) {
    if (ulaz.trenutnaPutanja && jeProfilPutanja(ulaz.trenutnaPutanja)) return 'history_back';
    return 'naslovnica';
  }
  return 'history_back';
}
