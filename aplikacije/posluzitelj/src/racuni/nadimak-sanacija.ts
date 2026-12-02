/**
 * Deterministička sanacija kanonskih duplikata nadimaka (C01 migracija 0080).
 * Najstariji aktivni ljudski/admin račun zadržava original; ostali dobivaju _1, _2…
 */
import {
  kanonizirajNadimak,
  MAKSIMALNA_DULJINA_NADIMKA,
  NADIMCI_JAVNIH_BOTOVA_V5,
  REZERVNI_NADIMAK_JAVNOG_FONDA_V5,
} from 'zajednicko';

/** Paritet s `jeOdobrenNadimakBota` (katalog + rezervni + trening ekstra). */
export const REZERVIRANI_BOT_NADIMCI_ZA_SANACIJU: readonly string[] = [
  ...NADIMCI_JAVNIH_BOTOVA_V5,
  REZERVNI_NADIMAK_JAVNOG_FONDA_V5,
  'BOTIVZAUBOJSTVO',
];

export type RacunZaSanacijuNadimka = {
  id: string;
  nadimak: string;
  registriranAt: Date | null;
  stvoren: Date;
};

export type PromjenaSanacijeNadimka = {
  id: string;
  stariNadimak: string;
  noviNadimak: string;
};

/** Vrijeme starosti za redoslijed: registriranAt ako postoji, inače stvoren. */
export function trenutakStarostiRacuna(racun: Pick<RacunZaSanacijuNadimka, 'registriranAt' | 'stvoren'>): number {
  return (racun.registriranAt ?? racun.stvoren).getTime();
}

export function usporediStarostRacuna(a: RacunZaSanacijuNadimka, b: RacunZaSanacijuNadimka): number {
  const poStarosti = trenutakStarostiRacuna(a) - trenutakStarostiRacuna(b);
  if (poStarosti !== 0) return poStarosti;
  const poStvoren = a.stvoren.getTime() - b.stvoren.getTime();
  if (poStvoren !== 0) return poStvoren;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Sastavi nadimak sa sufiksom `_N`, skraćujući osnovu samo koliko treba za max 12 znakova.
 * Čuva originalna velika/mala slova u preostalom dijelu osnove.
 */
export function sastaviNadimakSaSufiksom(osnova: string, redniBroj: number): string {
  if (!Number.isInteger(redniBroj) || redniBroj < 1) {
    throw new Error(`Nevaljan redni broj sufiksa: ${redniBroj}`);
  }
  const sufiks = `_${redniBroj}`;
  const maxOsnova = MAKSIMALNA_DULJINA_NADIMKA - sufiks.length;
  if (maxOsnova < 1) {
    throw new Error(`Sufiks ${sufiks} ne stane u maksimalnu duljinu nadimka.`);
  }
  return `${osnova.slice(0, maxOsnova)}${sufiks}`;
}

export function nadjiSlobodanNadimakSaSufiksom(
  osnova: string,
  zauzetiKanonski: ReadonlySet<string>,
  pocetniRedniBroj = 1,
): string {
  for (let n = pocetniRedniBroj; n <= 10_000; n += 1) {
    const kandidat = sastaviNadimakSaSufiksom(osnova, n);
    if (!zauzetiKanonski.has(kanonizirajNadimak(kandidat))) {
      return kandidat;
    }
  }
  throw new Error(`Nema slobodnog sufiksa za osnovu „${osnova}”.`);
}

/**
 * Izračunaj preimenovanja za kanonske grupe s 2+ aktivna ljudska/admin računa.
 * `zauzetiIzvana` uključuje rezervirane bot kataloge i imenovane botove (kanonski).
 * Račune bez konflikta ne dira.
 */
export function izracunajSanacijuDuplikataNadimaka(
  racuni: readonly RacunZaSanacijuNadimka[],
  zauzetiIzvana: ReadonlySet<string> = new Set(),
): PromjenaSanacijeNadimka[] {
  const zauzeti = new Set<string>();
  for (const vanjski of zauzetiIzvana) {
    zauzeti.add(kanonizirajNadimak(vanjski));
  }
  for (const racun of racuni) {
    zauzeti.add(kanonizirajNadimak(racun.nadimak));
  }

  const grupe = new Map<string, RacunZaSanacijuNadimka[]>();
  for (const racun of racuni) {
    const kanonski = kanonizirajNadimak(racun.nadimak);
    const lista = grupe.get(kanonski);
    if (lista) lista.push(racun);
    else grupe.set(kanonski, [racun]);
  }

  const promjene: PromjenaSanacijeNadimka[] = [];
  const sortiraneGrupe = [...grupe.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

  for (const [, clanovi] of sortiraneGrupe) {
    if (clanovi.length <= 1) continue;
    const poredani = [...clanovi].sort(usporediStarostRacuna);
    for (let i = 1; i < poredani.length; i += 1) {
      const racun = poredani[i]!;
      const noviNadimak = nadjiSlobodanNadimakSaSufiksom(racun.nadimak, zauzeti);
      zauzeti.add(kanonizirajNadimak(noviNadimak));
      promjene.push({
        id: racun.id,
        stariNadimak: racun.nadimak,
        noviNadimak,
      });
    }
  }

  return promjene;
}

/** Kanonski skup odobrenih bot nadimaka (katalog) — isti izvor kao claim servis. */
export function kanonskiRezerviraniBotNadimci(
  dodatni: readonly string[] = [],
): Set<string> {
  const skup = new Set<string>();
  for (const nadimak of [...REZERVIRANI_BOT_NADIMCI_ZA_SANACIJU, ...dodatni]) {
    skup.add(kanonizirajNadimak(nadimak));
  }
  return skup;
}
