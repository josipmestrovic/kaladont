/**
 * Čisti izračun globalne ostvarenosti (#268). Bez baze.
 *
 * Nazivnik mora ostati isti kao SQL u globalna-ostvarenost.ts:
 * čovjek, neobrisan, registriran ili admin, dovrseneIgre >= 1,
 * nadimak ne počinje s „Testni igrač ”.
 */
import {
  DEFINICIJE_DOSTIGNUCA,
  jeDostignuceVidljivo,
  MAKSIMALNA_RAZINA,
  razinaZaGlobalnuOstvarenost,
  stanjeIskustva,
  type BrojaciDostignucaZaIzracun,
} from 'zajednicko';
import { postotak, razinaDostignucaZaIgraca } from '../analitika/gamifikacija-pomoc.js';

export const TTL_GLOBALNE_OSTVARENOSTI_MS = 5 * 60 * 1000;
export const VRSTE_NAZIVNIKA_GLOBALNE_OSTVARENOSTI = ['registriran', 'admin'] as const;
export const PREFIKS_TESTNOG_NADIMKA_GLOBALNE_OSTVARENOSTI = 'Testni igrač ';
export const ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI = 'iskustvo';

export type SnimkaGlobalneOstvarenosti = {
  nazivnik: number;
  /** Po id: postotak (0–100) za razinu 1..max; indeks 0 nije korišten. */
  poDostignucu: ReadonlyMap<string, readonly (number | null)[]>;
  /** Postotak (0–100) za LVL 1..MAKSIMALNA_RAZINA; indeks 0 nije korišten. */
  poRaziniIskustva: readonly (number | null)[];
  izracunatoU: number;
};

export type UlazIgracaGlobalneOstvarenosti = {
  iskustvoUkupno: number;
  najboljiNizAktivnosti: number;
  spremljeneRazine: ReadonlyMap<string, number>;
  brojac: BrojaciDostignucaZaIzracun | null;
};

export type RedGlobalneOstvarenosti = {
  id: string;
  naziv: string;
  razina: number;
  postotak: number | null;
};

export type IgracNazivnikaGlobalneOstvarenosti = {
  upravljac: string;
  obrisanAt: Date | string | null;
  vrsta: string;
  dovrseneIgre: number;
  nadimak: string;
};

const VRSTE_NAZIVNIKA = new Set<string>(VRSTE_NAZIVNIKA_GLOBALNE_OSTVARENOSTI);

export function ulaziUNazivnikGlobalneOstvarenosti(igrac: IgracNazivnikaGlobalneOstvarenosti): boolean {
  return igrac.upravljac === 'covjek'
    && igrac.obrisanAt == null
    && VRSTE_NAZIVNIKA.has(igrac.vrsta)
    && igrac.dovrseneIgre >= 1
    && !igrac.nadimak.startsWith(PREFIKS_TESTNOG_NADIMKA_GLOBALNE_OSTVARENOSTI);
}

export function izracunajSnimkuGlobalneOstvarenosti(
  igraci: readonly UlazIgracaGlobalneOstvarenosti[],
  izracunatoU = Date.now(),
): SnimkaGlobalneOstvarenosti {
  const nazivnik = igraci.length;
  const vidljive = DEFINICIJE_DOSTIGNUCA.filter((d) => jeDostignuceVidljivo(d.id));
  const brojaciPoRazini = new Map<string, number[]>();
  for (const definicija of vidljive) {
    brojaciPoRazini.set(definicija.id, Array.from({ length: definicija.pragovi.length + 1 }, () => 0));
  }
  const histogram = Array.from({ length: MAKSIMALNA_RAZINA + 1 }, () => 0);

  for (const igrac of igraci) {
    const razinaXp = Math.min(
      MAKSIMALNA_RAZINA,
      Math.max(1, stanjeIskustva(igrac.iskustvoUkupno).razina),
    );
    histogram[razinaXp] = (histogram[razinaXp] ?? 0) + 1;
    for (const definicija of vidljive) {
      const razina = razinaDostignucaZaIgraca({
        definicija,
        iskustvoUkupno: igrac.iskustvoUkupno,
        najboljiNizAktivnosti: igrac.najboljiNizAktivnosti,
        spremljenaRazina: igrac.spremljeneRazine.get(definicija.id) ?? 0,
        brojac: igrac.brojac,
      });
      const brojaci = brojaciPoRazini.get(definicija.id)!;
      for (let r = 1; r <= razina && r < brojaci.length; r += 1) {
        brojaci[r] = (brojaci[r] ?? 0) + 1;
      }
    }
  }

  const poDostignucu = new Map<string, readonly (number | null)[]>();
  for (const definicija of vidljive) {
    const brojaci = brojaciPoRazini.get(definicija.id)!;
    const postotci: (number | null)[] = [null];
    for (let r = 1; r <= definicija.pragovi.length; r += 1) {
      postotci[r] = postotak(brojaci[r] ?? 0, nazivnik);
    }
    poDostignucu.set(definicija.id, postotci);
  }

  const poRaziniIskustva: (number | null)[] = [null];
  let dosegnulo = 0;
  for (let r = MAKSIMALNA_RAZINA; r >= 1; r -= 1) {
    dosegnulo += histogram[r] ?? 0;
    poRaziniIskustva[r] = postotak(dosegnulo, nazivnik);
  }

  return { nazivnik, poDostignucu, poRaziniIskustva, izracunatoU };
}

export function serijalizirajGlobalnuOstvarenost(
  snimka: SnimkaGlobalneOstvarenosti,
): RedGlobalneOstvarenosti[] {
  const redovi: RedGlobalneOstvarenosti[] = [];
  for (let razina = 1; razina <= MAKSIMALNA_RAZINA; razina += 1) {
    redovi.push({
      id: ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI,
      naziv: 'Iskustvo',
      razina,
      postotak: snimka.poRaziniIskustva[razina] ?? null,
    });
  }
  for (const definicija of DEFINICIJE_DOSTIGNUCA) {
    if (!jeDostignuceVidljivo(definicija.id)) continue;
    const postotci = snimka.poDostignucu.get(definicija.id);
    for (let razina = 1; razina <= definicija.pragovi.length; razina += 1) {
      redovi.push({
        id: definicija.id,
        naziv: definicija.naziv,
        razina,
        postotak: postotci?.[razina] ?? null,
      });
    }
  }
  return redovi;
}

/** Isti TTL i ponašanje kao dohvat snimke, bez baze. `sada` je samo za testove. */
export function kreirajCacheGlobalneOstvarenosti(ttlMs = TTL_GLOBALNE_OSTVARENOSTI_MS) {
  let cache: SnimkaGlobalneOstvarenosti | null = null;
  let uTijeku: Promise<SnimkaGlobalneOstvarenosti | null> | null = null;
  return {
    resetiraj() {
      cache = null;
      uTijeku = null;
    },
    postavi(snimka: SnimkaGlobalneOstvarenosti | null) {
      cache = snimka;
    },
    dohvati(
      izracunaj: () => Promise<SnimkaGlobalneOstvarenosti>,
      sada = Date.now(),
    ): Promise<SnimkaGlobalneOstvarenosti | null> {
      if (cache && sada - cache.izracunatoU < ttlMs) return Promise.resolve(cache);
      if (uTijeku) return uTijeku;
      const prethodni = cache;
      uTijeku = izracunaj()
        .then((snimka) => {
          cache = snimka;
          return snimka;
        })
        .catch((greska) => {
          console.error('Globalna ostvarenost dostignuća nije dostupna:', greska);
          return prethodni;
        })
        .finally(() => {
          uTijeku = null;
        });
      return uTijeku;
    },
  };
}

/** Postotak za prikazanu zvjezdicu na kartici (zaključano → 1). */
export function postotakZaPrikazKartice(
  snimka: SnimkaGlobalneOstvarenosti,
  dostignuceId: string,
  razinaIgraca: number,
): number | null {
  const razine = snimka.poDostignucu.get(dostignuceId);
  if (!razine || snimka.nazivnik <= 0) return null;
  const cilj = razinaZaGlobalnuOstvarenost(razinaIgraca);
  return razine[cilj] ?? null;
}
