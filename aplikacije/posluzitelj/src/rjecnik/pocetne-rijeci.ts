import { zadnjaDva, type VrstaRijeci } from 'zajednicko';

/**
 * Sustav nikad ne otvara riječju koja završava na „ka” (PR02).
 * Igračev potez na „ka” ostaje legalan — ovo vrijedi samo za sistemski odabir.
 */
export function nijeSistemskoOtvaranjeNaKa(rijec: string): boolean {
  const normalizirana = rijec.normalize('NFC').trim().toLowerCase();
  return zadnjaDva(normalizirana) !== 'ka';
}

/** Početni seed odobrenog skupa (migracija + testovi). Runtime izvor je tablica `sigurne_pocetne_rijeci`. */
export const POCETNI_SEED_SIGURNIH_RIJECI = [
  'šećer',
  'biser',
  'bager',
  'bunker',
  'laser',
  'trener',
  'frizer',
  'jezik',
  'učenik',
  'radnik',
  'dnevnik',
  'putnik',
  'med',
  'led',
  'sladoled',
  'ured',
  'razred',
  'pogled',
  'raspored',
  'rep',
  'džep',
  'čep',
  'zid',
  'papir',
  'sir',
  'krumpir',
  'leptir',
  'šešir',
  'orah',
  'okvir',
  'svemir',
  'klavir',
  'mir',
  'automobil',
  'krokodil',
  'miš',
  'slatkiš',
  'nož',
  'velik',
  'lijep',
  'loš',
  'suh',
  'gluh',
  'duhovit',
  'jučer',
  'navečer',
  'prekjučer',
  'naprijed',
  'unaprijed',
  'još',
  'blizu',
] as const;

/** @deprecated Koristi `POCETNI_SEED_SIGURNIH_RIJECI` ili runtime listu iz baze. */
export const SKUP_SIGURNIH_RIJECI = POCETNI_SEED_SIGURNIH_RIJECI;

interface OpcijeSigurnogOdabira {
  iskoristeneGrupe: ReadonlySet<string>;
  dopusteneVrste?: ReadonlySet<VrstaRijeci>;
  grupeZa(rijec: string): readonly string[];
  vrsteZa(rijec: string): readonly VrstaRijeci[];
  rijeciNa(prefiks: string): readonly string[];
  jeIgriva(rijec: string, iskoristeneGrupe: ReadonlySet<string>, dopusteneVrste?: ReadonlySet<VrstaRijeci>): boolean;
  /** [0, 1). Zadano je Math.random. Testovi ubacuju vlastiti generator. */
  rng?: () => number;
  /** Runtime kandidati; default seed (za unit testove bez baze). */
  kandidati?: readonly string[];
}

function dodajGrupe(iskoristeneGrupe: ReadonlySet<string>, grupe: readonly string[]): Set<string> {
  const rezultat = new Set(iskoristeneGrupe);
  for (const grupa of grupe) rezultat.add(grupa);
  return rezultat;
}

function izmijesaj<T>(stavke: readonly T[], rng: () => number): T[] {
  const kopija = [...stavke];
  for (let i = kopija.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const trenutna = kopija[i]!;
    kopija[i] = kopija[j]!;
    kopija[j] = trenutna;
  }
  return kopija;
}

function grupePoNastavku(kandidati: readonly string[]): Map<string, string[]> {
  const grupe = new Map<string, string[]>();
  for (const rijec of kandidati) {
    const nastavak = zadnjaDva(rijec);
    const postojece = grupe.get(nastavak);
    if (postojece) postojece.push(rijec);
    else grupe.set(nastavak, [rijec]);
  }
  return grupe;
}

/** Svaki nastavak ima istu šansu; unutar nastavka riječi su isto tako ravnomjerne. */
function odaberiPoNastavku(kandidati: readonly string[], rng: () => number, prolazi: (rijec: string) => boolean): string | null {
  if (kandidati.length === 0) return null;
  const grupe = grupePoNastavku(kandidati);
  for (const nastavak of izmijesaj([...grupe.keys()], rng)) {
    for (const rijec of izmijesaj(grupe.get(nastavak) ?? [], rng)) {
      if (prolazi(rijec)) return rijec;
    }
  }
  return null;
}

export function odaberiSigurnuPocetnuRijec(opcije: OpcijeSigurnogOdabira): string | null {
  const kandidati = opcije.kandidati ?? POCETNI_SEED_SIGURNIH_RIJECI;
  const rng = opcije.rng ?? Math.random;
  return odaberiPoNastavku(kandidati, rng, (kandidat) => {
    if (!nijeSistemskoOtvaranjeNaKa(kandidat)) return false;
    if (!opcije.jeIgriva(kandidat, opcije.iskoristeneGrupe, opcije.dopusteneVrste)) return false;

    const nakonKandidata = dodajGrupe(opcije.iskoristeneGrupe, opcije.grupeZa(kandidat));
    const odgovori = opcije
      .rijeciNa(zadnjaDva(kandidat))
      .filter((rijec) => opcije.jeIgriva(rijec, nakonKandidata, opcije.dopusteneVrste));
    if (odgovori.length === 0) return false;

    return odgovori.every((odgovor) => {
      const nakonOdgovora = dodajGrupe(nakonKandidata, opcije.grupeZa(odgovor));
      return opcije
        .rijeciNa(zadnjaDva(odgovor))
        .some((rijec) => opcije.jeIgriva(rijec, nakonOdgovora, opcije.dopusteneVrste));
    });
  });
}

interface OpcijeRezervnogOdabira {
  kandidati: readonly string[];
  iskoristeneGrupe: ReadonlySet<string>;
  dopusteneVrste?: ReadonlySet<VrstaRijeci>;
  jeIgriva: (rijec: string, iskoristeneGrupe: ReadonlySet<string>, dopusteneVrste?: ReadonlySet<VrstaRijeci>) => boolean;
  imaSlobodanNastavak: (rijec: string) => boolean;
  /** [0, 1). Zadano je Math.random. Testovi ubacuju vlastiti generator. */
  rng?: () => number;
}

/**
 * Rezervni put (imenice ili kratke riječi): 1-ply nastavak, bez završetka „ka”.
 * Koriste ga oba rezervna puta u `nasumicnaPocetnaRijec`.
 */
export function odaberiRezervnuPocetnuRijec(opcije: OpcijeRezervnogOdabira): string | null {
  const rng = opcije.rng ?? Math.random;
  return odaberiPoNastavku(opcije.kandidati, rng, (kandidat) => {
    if (!nijeSistemskoOtvaranjeNaKa(kandidat)) return false;
    if (!opcije.jeIgriva(kandidat, opcije.iskoristeneGrupe, opcije.dopusteneVrste)) return false;
    return opcije.imaSlobodanNastavak(kandidat);
  });
}
