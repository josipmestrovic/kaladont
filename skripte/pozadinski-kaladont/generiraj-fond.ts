/**
 * Generira statički dekorativni fond naslovnice iz lokalne `kaladont_dev` baze.
 * Ne ulazi u web runtime bundle.
 *
 *   pnpm --filter posluzitelj exec tsx ../../skripte/pozadinski-kaladont/generiraj-fond.ts --pisi
 */
import { gzipSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postgres from '../../aplikacije/posluzitelj/node_modules/postgres/src/index.js';
import {
  grafemi,
  jeDopustenOblikRijeci,
  prvaDva,
  zadnjaDva,
} from '../../paketi/zajednicko/src/index.ts';
import { SEED_POOL1_RIJECI } from '../../aplikacije/posluzitelj/src/bot/poolovi-seed.ts';
import { IZVORNO_SJEME_FONDA } from './sjeme-fonda.ts';
import {
  brojDostiznihMrtvihPrefiksa,
  dostizneMrtveRijeci,
  ocistiSlijepeUlice,
} from '../../aplikacije/web/src/lib/pozadinski-kaladont/graf-fonda.ts';

const KORIJEN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PUT_RJECNIK = path.join(KORIJEN, 'aplikacije/web/src/lib/pozadinski-kaladont/rjecnik.ts');
const PUT_MRTVE = path.join(KORIJEN, 'aplikacije/web/src/lib/pozadinski-kaladont/mrtve-rijeci.ts');
const ZADANI_BAZA_URL = 'postgresql://kaladont:kaladont@127.0.0.1:5432/kaladont_dev';
const MIN_FOND = 1000;
const MAX_FOND = 1500;
const MAX_GZIP = 6 * 1024;
const SVAKODNEVNE_VRSTE = new Set(['imenica', 'pridjev', 'glagol', 'prilog']);
const NEDOZVOLJENE_MRTVE = new Set([
  'pornofilm',
  'napalm',
  'individuu',
  'intervjuu',
  'kanuu',
  'statuu',
  'videa',
  'inč',
  'makroi',
  'nivoi',
  'panoi',
  'sakoi',
]);
const FUNKCIJSKE_RIJECI = new Set([
  'biti',
  'imati',
  'htjeti',
  'moći',
  'njih',
  'ovaj',
  'taj',
  'koji',
  'koja',
  'koje',
]);

interface RedRjecnika {
  rijec: string;
  prva_dva: string;
  zadnja_dva: string;
  vrste: string[];
  grupe: string[];
  frekvencija: number;
}

function argument(ime: string): string | undefined {
  const i = process.argv.indexOf(ime);
  if (i < 0) return undefined;
  return process.argv[i + 1];
}

function imaZastavicu(ime: string): boolean {
  return process.argv.includes(ime);
}

function lokalniDevUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const hostOk = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    return hostOk && parsed.pathname === '/kaladont_dev';
  } catch {
    return false;
  }
}

function jeLemaOblik(rijec: string, grupe: readonly string[]): boolean {
  return grupe.some((grupa) => {
    const dijelovi = grupa.split(':');
    return dijelovi[1] === rijec;
  });
}

function samoVlastitoIme(vrste: readonly string[]): boolean {
  return vrste.length > 0 && vrste.every((v) => v === 'vlastito_ime');
}

function imaSvakodnevnuVrstu(vrste: readonly string[]): boolean {
  return vrste.some((v) => SVAKODNEVNE_VRSTE.has(v));
}

function gzipVelicina(tekst: string): number {
  return gzipSync(Buffer.from(tekst, 'utf8')).length;
}

function formatirajRjecnik(rijeci: readonly string[]): string {
  const linije = rijeci.map((rijec) => `  '${rijec.replace(/'/g, "\\'")}',`).join('\n');
  return `/**
 * Dekorativni fond naslovnice. Generirano iz kaladont_dev; CC BY-SA 4.0.
 */

export interface PozadinskaRijec {
  rijec: string;
  grupe: readonly string[];
}

function unos(rijec: string): PozadinskaRijec {
  const normalizirana = rijec.normalize('NFC').toLowerCase();
  return { rijec: normalizirana, grupe: [\`oblika:\${normalizirana}\`] };
}

/** Posebna riječ — nije u običnom fondu; simulator je ubacuje na nastavak „ka”. */
export const POSEDNA_RIJEC_KALADONT = 'kaladont';

/** Uobičajene riječi s mrežom nastavaka bez slijepih ulica. */
const SIROVE_RIJECI = [
${linije}
] as const;

function izgradiFond(sirove: readonly string[]): readonly PozadinskaRijec[] {
  const vidjene = new Set<string>();
  const rezultat: PozadinskaRijec[] = [];
  for (const sirova of sirove) {
    const stavka = unos(sirova);
    if (vidjene.has(stavka.rijec)) continue;
    if (stavka.rijec === POSEDNA_RIJEC_KALADONT) continue;
    if (stavka.rijec.length < 2) continue;
    vidjene.add(stavka.rijec);
    rezultat.push(stavka);
  }
  return rezultat;
}

export const POZADINSKI_FOND: readonly PozadinskaRijec[] = izgradiFond(SIROVE_RIJECI);

export const BROJ_RIJECI_U_FONDU = POZADINSKI_FOND.length;
`;
}

function formatirajMrtve(
  mrtve: readonly { rijec: string; prvaDva: string; zadnjaDva: string }[],
  mrtvaSlova: readonly string[],
): string {
  const linije = mrtve
    .map(
      (s) =>
        `  { rijec: '${s.rijec.replace(/'/g, "\\'")}', prvaDva: '${s.prvaDva}', zadnjaDva: '${s.zadnjaDva}' },`,
    )
    .join('\n');
  const slova = mrtvaSlova.map((s) => `  '${s}',`).join('\n');
  return `/**
 * Mrtve završne riječi naslovnice iz bot Poola 1, indeksirane po prvaDva.
 */

export interface MrtvaPozadinskaRijec {
  rijec: string;
  prvaDva: string;
  zadnjaDva: string;
}

export const MRTVE_RIJECI: readonly MrtvaPozadinskaRijec[] = [
${linije}
];

/** Prefiksi (zadnjaDva) koji u aktivnom rječniku nemaju nijedan nastavak. */
export const MRTVA_SLOVA: readonly string[] = [
${slova}
];

function izgradiIndeks(
  stavke: readonly MrtvaPozadinskaRijec[],
): ReadonlyMap<string, readonly MrtvaPozadinskaRijec[]> {
  const mapa = new Map<string, MrtvaPozadinskaRijec[]>();
  for (const stavka of stavke) {
    const lista = mapa.get(stavka.prvaDva);
    if (lista) lista.push(stavka);
    else mapa.set(stavka.prvaDva, [stavka]);
  }
  return mapa;
}

export const MRTVE_PO_POCETKU: ReadonlyMap<string, readonly MrtvaPozadinskaRijec[]> =
  izgradiIndeks(MRTVE_RIJECI);

export const BROJ_MRTVIH_RIJECI = MRTVE_RIJECI.length;
`;
}

function odaberiKandidate(
  redovi: readonly RedRjecnika[],
  mrtviZavrseci: ReadonlySet<string>,
  pragFrekvencije: number,
  samoLeme: boolean,
  sjeme: ReadonlySet<string>,
): string[] {
  const kandidati: { rijec: string; frekvencija: number }[] = [];
  for (const red of redovi) {
    const rijec = red.rijec.normalize('NFC').toLowerCase();
    if (rijec === 'kaladont' || rijec === 'kalodont') continue;
    if (FUNKCIJSKE_RIJECI.has(rijec)) continue;
    if (!jeDopustenOblikRijeci(rijec)) continue;
    if (mrtviZavrseci.has(red.zadnja_dva) || mrtviZavrseci.has(zadnjaDva(rijec))) continue;
    if (samoVlastitoIme(red.vrste)) continue;
    if (!imaSvakodnevnuVrstu(red.vrste) && !sjeme.has(rijec)) continue;
    const brojGrafema = grafemi(rijec).length;
    const kratkaIzSjemena = sjeme.has(rijec) && brojGrafema >= 3;
    if (brojGrafema < 4 && !kratkaIzSjemena) continue;
    if (brojGrafema > 11) continue;
    if (red.frekvencija < pragFrekvencije && !sjeme.has(rijec)) continue;
    if (samoLeme && !jeLemaOblik(rijec, red.grupe) && !sjeme.has(rijec)) continue;
    kandidati.push({ rijec, frekvencija: red.frekvencija });
  }
  kandidati.sort((a, b) => b.frekvencija - a.frekvencija || a.rijec.localeCompare(b.rijec, 'hr'));
  return [...new Set(kandidati.map((k) => k.rijec))];
}

function najboljiNastavak(
  prefiks: string,
  redovi: readonly RedRjecnika[],
  mrtviZavrseci: ReadonlySet<string>,
  zabranjene: ReadonlySet<string>,
): string | null {
  const kandidati = redovi
    .filter((red) => {
      const rijec = red.rijec.normalize('NFC').toLowerCase();
      if (zabranjene.has(rijec)) return false;
      if (red.prva_dva !== prefiks) return false;
      if (!jeDopustenOblikRijeci(rijec)) return false;
      if (mrtviZavrseci.has(zadnjaDva(rijec))) return false;
      if (samoVlastitoIme(red.vrste)) return false;
      if (FUNKCIJSKE_RIJECI.has(rijec)) return false;
      const n = grafemi(rijec).length;
      return n >= 3 && n <= 11;
    })
    .sort((a, b) => b.frekvencija - a.frekvencija || a.rijec.localeCompare(b.rijec, 'hr'));
  const lema = kandidati.find((red) => jeLemaOblik(red.rijec.normalize('NFC').toLowerCase(), red.grupe));
  return (lema ?? kandidati[0])?.rijec.normalize('NFC').toLowerCase() ?? null;
}

function dopuniLanac(
  fond: string[],
  ciljna: string,
  redovi: readonly RedRjecnika[],
  mrtviZavrseci: ReadonlySet<string>,
): boolean {
  const skup = new Set(fond);
  const dodane: string[] = [];
  let trenutna = ciljna;
  for (let dubina = 0; dubina < 6; dubina += 1) {
    if (!skup.has(trenutna)) {
      skup.add(trenutna);
      dodane.push(trenutna);
    }
    const nastavak = zadnjaDva(trenutna);
    const postojeci = [...skup].some((rijec) => rijec !== trenutna && prvaDva(rijec) === nastavak);
    if (postojeci) {
      fond.push(...dodane.filter((rijec) => !fond.includes(rijec)));
      return true;
    }
    const sljedeca = najboljiNastavak(nastavak, redovi, mrtviZavrseci, skup);
    if (!sljedeca) return false;
    trenutna = sljedeca;
  }
  return false;
}

function skratiNaMaksimum(
  rijeci: readonly string[],
  frekvencija: Map<string, number>,
  zasticene: ReadonlySet<string> = new Set(),
): string[] {
  if (rijeci.length <= MAX_FOND) return [...rijeci];
  const zasticeneRijeci = rijeci.filter((rijec) => zasticene.has(rijec));
  const ostale = rijeci
    .filter((rijec) => !zasticene.has(rijec))
    .sort(
      (a, b) => (frekvencija.get(b) ?? 0) - (frekvencija.get(a) ?? 0) || a.localeCompare(b, 'hr'),
    );
  const mjesta = Math.max(0, MAX_FOND - zasticeneRijeci.length);
  return ocistiSlijepeUlice([...zasticeneRijeci, ...ostale.slice(0, mjesta)]);
}

async function main(): Promise<void> {
  const bazaUrl = argument('--baza-url') ?? process.env.BAZA_URL ?? ZADANI_BAZA_URL;
  if (!lokalniDevUrl(bazaUrl)) {
    throw new Error(
      `Generator smije čitati samo loopback kaladont_dev. Dobiveno: ${bazaUrl.replace(/:[^:@/]+@/, ':***@')}`,
    );
  }

  const sql = postgres(bazaUrl, { max: 1 });
  try {
    const redovi = await sql<RedRjecnika[]>`
      SELECT rijec, prva_dva, zadnja_dva, vrste, grupe,
             COALESCE(rucna_frekvencija, frekvencija) AS frekvencija
      FROM rijeci
      WHERE aktivna = true
    `;
    console.log(`Učitano aktivnih riječi iz kaladont_dev: ${redovi.length}`);

    const poPocetkuBaze = new Map<string, number>();
    for (const red of redovi) {
      poPocetkuBaze.set(red.prva_dva, (poPocetkuBaze.get(red.prva_dva) ?? 0) + 1);
    }
    const mrtviZavrseci = new Set<string>();
    for (const red of redovi) {
      if ((poPocetkuBaze.get(red.zadnja_dva) ?? 0) === 0) mrtviZavrseci.add(red.zadnja_dva);
    }

    const frekvencija = new Map(redovi.map((r) => [r.rijec.normalize('NFC').toLowerCase(), r.frekvencija]));
    const sjeme = new Set(IZVORNO_SJEME_FONDA.map((s) => s.normalize('NFC').toLowerCase()));
    const pragovi = [80, 40, 20, 8, 1, 0];
    let fond: string[] = [];
    let koristeniPrag = pragovi[0]!;
    let samoLeme = true;
    let fallbackIspod1000 = false;

    for (const prag of pragovi) {
      koristeniPrag = prag;
      for (const leme of [true, false]) {
        samoLeme = leme;
        const kandidati = odaberiKandidate(redovi, mrtviZavrseci, prag, leme, sjeme);
        fond = ocistiSlijepeUlice(kandidati);
        fond = skratiNaMaksimum(fond, frekvencija, sjeme);
        fond = ocistiSlijepeUlice(fond);
        console.log(
          `Pokušaj prag=${prag} leme=${leme}: kandidati=${kandidati.length} fond=${fond.length}`,
        );
        if (fond.length >= MIN_FOND) break;
      }
      if (fond.length >= MIN_FOND) break;
    }

    if (fond.length < MIN_FOND) {
      fallbackIspod1000 = true;
      console.log(
        `FALLBACK: fond ispod ${MIN_FOND} nakon spuštanja praga (dobiveno ${fond.length}). Nastavljam s dostupnim zatvorenim grafom.`,
      );
    }

    const mapaRedova = new Map(redovi.map((r) => [r.rijec.normalize('NFC').toLowerCase(), r]));
    let dopunjenoSjeme = 0;
    for (const rijec of sjeme) {
      const red = mapaRedova.get(rijec);
      if (!red) continue;
      if (mrtviZavrseci.has(zadnjaDva(rijec))) continue;
      if (fond.includes(rijec)) continue;
      if (dopuniLanac(fond, rijec, redovi, mrtviZavrseci)) dopunjenoSjeme += 1;
    }
    fond = ocistiSlijepeUlice(fond);
    fond = skratiNaMaksimum(fond, frekvencija, sjeme);
    fond = ocistiSlijepeUlice(fond);
    console.log(`Dopunjeno sjeme svakodnevnih riječi: ${dopunjenoSjeme}; fond=${fond.length}`);

    const pool1 = [...new Set(SEED_POOL1_RIJECI.map((r) => r.normalize('NFC').toLowerCase()))];
    const mrtveSirove = [];
    for (const rijec of pool1) {
      const red = mapaRedova.get(rijec);
      if (!red) continue;
      if (!jeDopustenOblikRijeci(rijec)) continue;
      if (NEDOZVOLJENE_MRTVE.has(rijec)) continue;
      if (!jeLemaOblik(rijec, red.grupe) && rijec !== 'film' && rijec !== 'gumb') continue;
      const zavrsetak = zadnjaDva(rijec);
      if ((poPocetkuBaze.get(zavrsetak) ?? 0) > 0) continue;
      if (fond.includes(rijec)) continue;
      mrtveSirove.push({ rijec, prvaDva: prvaDva(rijec), zadnjaDva: zavrsetak });
    }

    let dopunjenoZaMrtve = 0;
    for (const stavka of mrtveSirove) {
      if (fond.some((rijec) => zadnjaDva(rijec) === stavka.prvaDva)) continue;
      const uvod = najboljiNastavak(stavka.prvaDva, redovi, mrtviZavrseci, new Set(fond));
      if (!uvod) continue;
      if (dopuniLanac(fond, uvod, redovi, mrtviZavrseci)) dopunjenoZaMrtve += 1;
    }
    fond = ocistiSlijepeUlice(fond);
    fond = skratiNaMaksimum(fond, frekvencija, sjeme);
    fond = ocistiSlijepeUlice(fond);
    console.log(`Dopunjeno uvodnih riječi za mrtve prefikse: ${dopunjenoZaMrtve}; fond=${fond.length}`);

    let mrtve = dostizneMrtveRijeci(fond, mrtveSirove);
    mrtve = [...mrtve].sort((a, b) => a.rijec.localeCompare(b.rijec, 'hr'));

    const smanjiZbogGzipa = (): void => {
      while (fond.length > MIN_FOND) {
        const rjecnikTekst = formatirajRjecnik([...fond].sort((a, b) => a.localeCompare(b, 'hr')));
        const mrtveTekst = formatirajMrtve(mrtve, [...new Set(mrtve.map((s) => s.zadnjaDva))].sort());
        const gzip = gzipVelicina(rjecnikTekst) + gzipVelicina(mrtveTekst);
        if (gzip <= MAX_GZIP) return;
        const sortirane = [...fond].sort(
          (a, b) => (frekvencija.get(a) ?? 0) - (frekvencija.get(b) ?? 0) || a.localeCompare(b, 'hr'),
        );
        const zasticene = new Set([
          ...sjeme,
          ...fond.filter((rijec) => mrtveSirove.some((m) => m.prvaDva === zadnjaDva(rijec))),
        ]);
        const nezasticene = sortirane.filter((rijec) => !zasticene.has(rijec));
        fond = ocistiSlijepeUlice([
          ...sortirane.filter((rijec) => zasticene.has(rijec)),
          ...nezasticene.slice(8),
        ]);
        mrtve = dostizneMrtveRijeci(fond, mrtveSirove);
        console.log(`Gzip iznad ${MAX_GZIP} B; skraćujem fond na ${fond.length} i ponavljam prune.`);
      }
    };
    smanjiZbogGzipa();

    fond = ocistiSlijepeUlice(fond);
    for (const stavka of mrtveSirove) {
      if (fond.some((rijec) => zadnjaDva(rijec) === stavka.prvaDva)) continue;
      const kandidati = redovi
        .filter((red) => {
          const rijec = red.rijec.normalize('NFC').toLowerCase();
          return (
            zadnjaDva(rijec) === stavka.prvaDva &&
            jeDopustenOblikRijeci(rijec) &&
            !mrtviZavrseci.has(zadnjaDva(rijec)) &&
            !fond.includes(rijec) &&
            grafemi(rijec).length >= 3 &&
            grafemi(rijec).length <= 11
          );
        })
        .sort((a, b) => b.frekvencija - a.frekvencija);
      for (const kandidat of kandidati.slice(0, 8)) {
        const rijec = kandidat.rijec.normalize('NFC').toLowerCase();
        if (dopuniLanac(fond, rijec, redovi, mrtviZavrseci)) break;
      }
    }
    fond = ocistiSlijepeUlice(fond);
    mrtve = dostizneMrtveRijeci(fond, mrtveSirove);
    mrtve = [...mrtve].sort((a, b) => a.rijec.localeCompare(b.rijec, 'hr'));

    const nedostizne = mrtveSirove.filter((s) => !mrtve.some((m) => m.rijec === s.rijec));
    let mrtvaSlova = [...new Set(mrtve.map((s) => s.zadnjaDva))].sort();
    let fondSortiran = [...fond].sort((a, b) => a.localeCompare(b, 'hr'));
    let rjecnikTekst = formatirajRjecnik(fondSortiran);
    let mrtveTekst = formatirajMrtve(mrtve, mrtvaSlova);
    let gzipRjecnik = gzipVelicina(rjecnikTekst);
    let gzipMrtve = gzipVelicina(mrtveTekst);
    let gzipUkupno = gzipRjecnik + gzipMrtve;

    while (gzipUkupno > MAX_GZIP && fond.length > MIN_FOND) {
      const sortirane = [...fond].sort(
        (a, b) => (frekvencija.get(a) ?? 0) - (frekvencija.get(b) ?? 0) || a.localeCompare(b, 'hr'),
      );
      const zasticene = new Set([
        ...sjeme,
        ...fond.filter((rijec) => mrtveSirove.some((m) => m.prvaDva === zadnjaDva(rijec))),
      ]);
      fond = ocistiSlijepeUlice([
        ...sortirane.filter((rijec) => zasticene.has(rijec)),
        ...sortirane.filter((rijec) => !zasticene.has(rijec)).slice(8),
      ]);
      mrtve = dostizneMrtveRijeci(fond, mrtveSirove);
      fondSortiran = [...fond].sort((a, b) => a.localeCompare(b, 'hr'));
      mrtve = [...mrtve].sort((a, b) => a.rijec.localeCompare(b.rijec, 'hr'));
      mrtvaSlova = [...new Set(mrtve.map((s) => s.zadnjaDva))].sort();
      rjecnikTekst = formatirajRjecnik(fondSortiran);
      mrtveTekst = formatirajMrtve(mrtve, mrtvaSlova);
      gzipRjecnik = gzipVelicina(rjecnikTekst);
      gzipMrtve = gzipVelicina(mrtveTekst);
      gzipUkupno = gzipRjecnik + gzipMrtve;
      console.log(`Završni gzip ${gzipUkupno} B; fond ${fond.length}.`);
    }

    console.log('--- sažetak generatora ---');
    console.log(`obične riječi: ${fondSortiran.length}`);
    console.log(`mrtve riječi (dostižne): ${mrtve.length}`);
    console.log(`dostižni mrtvi prefiksi: ${brojDostiznihMrtvihPrefiksa(fondSortiran, mrtve)}`);
    console.log(`istinski mrtve Pool 1 prije dostižnosti: ${mrtveSirove.length}`);
    console.log(`nedostižne mrtve riječi (izbačene): ${nedostizne.length}`);
    console.log(`prag frekvencije: ${koristeniPrag}; samo leme: ${samoLeme}`);
    console.log(`fallback ispod 1000: ${fallbackIspod1000 ? 'DA' : 'NE'}`);
    console.log(`gzip rjecnik.ts: ${gzipRjecnik} B`);
    console.log(`gzip mrtve-rijeci.ts: ${gzipMrtve} B`);
    console.log(`gzip ukupno: ${gzipUkupno} B`);
    console.log(`izvor rjecnik.ts: ${Buffer.byteLength(rjecnikTekst, 'utf8')} B`);
    console.log(`izvor mrtve-rijeci.ts: ${Buffer.byteLength(mrtveTekst, 'utf8')} B`);

    if (gzipUkupno > MAX_GZIP) {
      throw new Error(`Gzip ${gzipUkupno} B prelazi ${MAX_GZIP} B i fond se više ne može skratiti.`);
    }
    if (fondSortiran.length < MIN_FOND) {
      console.log(`UPOZORENJE: obični fond ima ${fondSortiran.length} riječi (< ${MIN_FOND}).`);
    }
    if (fondSortiran.length > MAX_FOND) {
      throw new Error(`Fond ima ${fondSortiran.length} riječi, maksimum je ${MAX_FOND}.`);
    }
    for (const rijec of fondSortiran) {
      const nastavci = fondSortiran.filter((k) => k !== rijec && prvaDva(k) === zadnjaDva(rijec));
      if (nastavci.length === 0) throw new Error(`Slijepa ulica nakon finalnog prune-a: ${rijec}`);
    }
    for (const stavka of mrtve) {
      if (!fondSortiran.some((rijec) => zadnjaDva(rijec) === stavka.prvaDva)) {
        throw new Error(`Mrtva riječ nije dostižna iz finalnog fonda: ${stavka.rijec}`);
      }
    }

    if (imaZastavicu('--pisi')) {
      writeFileSync(PUT_RJECNIK, rjecnikTekst);
      writeFileSync(PUT_MRTVE, mrtveTekst);
      console.log(`Zapisano: ${PUT_RJECNIK}`);
      console.log(`Zapisano: ${PUT_MRTVE}`);
    } else {
      console.log('Suhi prolaz (dodaj --pisi za zapis modula).');
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

await main();
