/**
 * Tekstovi statusa navigacijske stavke Ljestvice (ispod naslova, kao opis ostalih kartica).
 */
import {
  METRIKE_NAPRETKA_LJESTVICA,
  METRIKE_VREMENSKE_LJESTVICA,
  putanjaLjestvice,
  REDOSLIJED_RAZDOBLJA_SAZETKA,
  REGISTAR_METRIKA_LJESTVICA,
  type MetrikaLjestvice,
  type ModLjestviceSazetka,
  type RangiraniSazetakLjestvice,
  type RazdobljeLjestvice,
  type StatusSazetkaLjestvice,
} from 'zajednicko';

const NAZIV_RAZDOBLJA_KRATKI: Record<RazdobljeLjestvice, string> = {
  dnevno: 'dnevno',
  tjedno: 'tjedno',
  mjesecno: 'mjesečno',
  godisnje: 'godišnje',
  svih_vremena: 'svih vremena',
};

const NAZIV_RAZDOBLJA_RETKA: Record<RazdobljeLjestvice, string> = {
  dnevno: 'Dnevno',
  tjedno: 'Tjedno',
  mjesecno: 'Mjesečno',
  godisnje: 'Godišnje',
  svih_vremena: 'Svih vremena',
};

export interface StavkaStanjaLjestvice {
  natpis: string;
  rang: string;
  href: string;
  aria: string;
}

export interface KontejnerStanjaLjestvice {
  id: string;
  naslov: string;
  stavke: StavkaStanjaLjestvice[];
}

export interface PrikazStanjaLjestvica {
  vremenske: KontejnerStanjaLjestvice[];
  napredak: KontejnerStanjaLjestvice | null;
}

function nazivFormataLjestvice(mod: ModLjestviceSazetka | null | undefined): string {
  if (mod === 'tri_igraca') return 'Troboj';
  if (mod === 'dva_igraca') return 'Dvoboj';
  return '';
}

function stavkaStanja(
  metrika: MetrikaLjestvice,
  mjesto: number,
  razdoblje: RazdobljeLjestvice | null,
  natpis: string,
  mod?: ModLjestviceSazetka | null,
): StavkaStanjaLjestvice {
  const naziv = REGISTAR_METRIKA_LJESTVICA[metrika].naziv;
  const razdobljeTekst = razdoblje ? NAZIV_RAZDOBLJA_KRATKI[razdoblje] : '';
  const format = nazivFormataLjestvice(mod);
  const natpisSFormatom = format ? `${natpis} · ${format}` : natpis;
  return {
    natpis: natpisSFormatom,
    rang: `${mjesto}. mjesto`,
    href: putanjaLjestvice(metrika, razdoblje, mod ?? 'dva_igraca'),
    aria: razdoblje
      ? `${mjesto}. mjesto na ljestvici ${naziv}, ${razdobljeTekst}${format ? `, ${format}` : ''}`
      : `${mjesto}. mjesto na ljestvici ${naziv}`,
  };
}

/** Vremenska metrika = jedan kontejner s razdobljima; trajni napredak je zaseban kontejner. */
export function grupirajRangiraneLjestvice(
  rangirani: readonly RangiraniSazetakLjestvice[],
): PrikazStanjaLjestvica {
  const vremenske: KontejnerStanjaLjestvice[] = [];
  for (const metrika of METRIKE_VREMENSKE_LJESTVICA) {
    const stavke = REDOSLIJED_RAZDOBLJA_SAZETKA.flatMap((razdoblje) => {
      return rangirani
        .filter((kandidat) => kandidat.metrika === metrika && kandidat.razdoblje === razdoblje && kandidat.mjesto > 0)
        .map((stavka) => stavkaStanja(metrika, stavka.mjesto, razdoblje, NAZIV_RAZDOBLJA_RETKA[razdoblje], stavka.mod));
    });
    if (stavke.length === 0) continue;
    vremenske.push({
      id: metrika,
      naslov: REGISTAR_METRIKA_LJESTVICA[metrika].naziv,
      stavke,
    });
  }

  const napredakStavke = METRIKE_NAPRETKA_LJESTVICA.flatMap((metrika) => {
    const stavka = rangirani.find((kandidat) => kandidat.metrika === metrika);
    if (!stavka || stavka.mjesto <= 0) return [];
    return [stavkaStanja(metrika, stavka.mjesto, null, REGISTAR_METRIKA_LJESTVICA[metrika].naziv)];
  });

  return {
    vremenske,
    napredak: napredakStavke.length
      ? { id: 'napredak', naslov: 'Trajni napredak', stavke: napredakStavke }
      : null,
  };
}

export function imaPrikazStanjaLjestvica(prikaz: PrikazStanjaLjestvica): boolean {
  return prikaz.vremenske.length > 0 || prikaz.napredak !== null;
}

export function oblikTroboja(broj: number): string {
  const zadnjeDvije = broj % 100;
  const zadnja = broj % 10;
  if (zadnja === 1 && zadnjeDvije !== 11) return 'brza igra';
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return 'brze igre';
  return 'brzih igara';
}

export function oblikEliminacija(broj: number): string {
  const zadnjeDvije = broj % 100;
  const zadnja = broj % 10;
  if (zadnja === 1 && zadnjeDvije !== 11) return 'eliminacija';
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return 'eliminacije';
  return 'eliminacija';
}

export interface TekstSazetkaLjestvice {
  /** Cijeli red ispod naslova „Ljestvice” (za a11y / testove). */
  opis: string;
  /** Rangirani dio za vizualni naglasak, npr. „1. mjesto”. */
  rang: string;
  /** Ostatak opisa nakon ranga, uključujući „ · ”. */
  ostatak: string;
  aria: string;
  href: string;
}

function opisRangiranog(
  metrika: MetrikaLjestvice,
  mjesto: number,
  razdoblje: RazdobljeLjestvice | null,
  mod?: ModLjestviceSazetka | null,
): TekstSazetkaLjestvice {
  const href = putanjaLjestvice(metrika, razdoblje, mod ?? 'dva_igraca');
  const naziv = REGISTAR_METRIKA_LJESTVICA[metrika].naziv;
  const razdobljeDodatak =
    razdoblje && razdoblje !== 'svih_vremena' ? ` · ${NAZIV_RAZDOBLJA_KRATKI[razdoblje]}` : '';
  const rang = `${mjesto}. mjesto`;
  const ostatak = ` · ${naziv}${razdobljeDodatak}`;
  return {
    opis: `${rang}${ostatak}`,
    rang,
    ostatak,
    aria: `Trenutno si ${mjesto}. na ljestvici ${naziv}${razdobljeDodatak}`,
    href,
  };
}

/** Samo rangirani sažetak (najniže mjesto); inače `null` → default opis na kartici. */
export function tekstSazetkaLjestvice(status: StatusSazetkaLjestvice): TekstSazetkaLjestvice | null {
  if (status.vrsta !== 'rangiran') return null;
  return opisRangiranog(status.metrika, status.mjesto, status.razdoblje, status.mod);
}
