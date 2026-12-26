import type { StavkaIskustva } from './iskustvo.js';
import { RIJECI_KALADONT } from './pravila.js';
import type { NagradaZaRijec, OtkljucavanjeRijeci } from './protokol.js';

/** Trajanje celebracijskog toast-a (kaladont, eliminacija, pobjeda) od stvarne vidljivosti. */
export const TRAJANJE_TOASTA_NAGRADE_MS = 5_000;
/** Kraće trajanje za toast samo riječi / XP / kolekcije / kategorije (#349). */
export const TRAJANJE_TOASTA_RIJECI_MS = 3_000;
/** Kad lokalni igrač ponovno dođe na red, preostali toast riječi skrati na ovo. */
export const TRAJANJE_TOASTA_TIPKANJA_MS = 1_500;

type Duljina = NonNullable<NagradaZaRijec['duljina']>;
type Rijetkost = NonNullable<NagradaZaRijec['rijetkost']>;

const PRIDJEV_DULJINE: Record<Duljina, string> = {
  duga: 'duga',
  srednje_duga: 'srednje duga',
  jako_duga: 'jako duga',
};

const PRIDJEV_RIJETKOSTI: Record<Rijetkost, string> = {
  rijetka: 'rijetka',
  srednje_rijetka: 'srednje rijetka',
  jako_rijetka: 'jako rijetka',
};

/** Kaladont istaknut; kolekcija zatim; kategorija i običan potez sporedni. Eliminacija i pobjeda su trajne. */
export type VrstaRetkaToastaNagrade =
  | 'kaladont'
  | 'kolekcija'
  | 'kategorija'
  | 'potez'
  | 'eliminacija'
  | 'pobjeda';

export type RedakToastaNagrade = {
  vrsta: VrstaRetkaToastaNagrade;
  tekst: string;
};

export type SadrzajToastaNagrade = {
  retci: RedakToastaNagrade[];
};

export type UlazToastaNagrade = {
  /** Prihvaćena riječ — za detekciju kaladont/kalodont. */
  rijec?: string | null;
  /** U `dokazi_nastavak` riječ kaladont nije posebna (kao i XP/efekt). */
  pravila?: string | null;
  nagrada?: Pick<NagradaZaRijec, 'duljina' | 'rijetkost'> | null;
  otkljucavanje?: Pick<
    OtkljucavanjeRijeci,
    'novaOsnovnaRijec' | 'oblik' | 'osnovneRijeci' | 'dugaKategorija' | 'rijetkaKategorija'
  > | null;
  stavke?: readonly StavkaIskustva[] | null;
};

/** Toast na mobitelu ne smije biti vidljiv dok traje mobilni fokus. */
export function toastNagradeSmijeBitVidljiv(uMobilnomFokusu: boolean): boolean {
  return !uMobilnomFokusu;
}

export function xpPotezaIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => stavka.vrsta === 'potezi')
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

export function xpKategorijeIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => stavka.vrsta === 'duge_rijeci' || stavka.vrsta === 'rijetke_rijeci')
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

export function xpKaladontaIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => stavka.vrsta === 'kaladont')
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

/** Kaladont/kalodont — poseban toast; u dokazi_nastavak nije poseban. */
export function jeKaladontZaToast(ulaz: Pick<UlazToastaNagrade, 'rijec' | 'pravila' | 'stavke'>): boolean {
  if (ulaz.pravila === 'dokazi_nastavak') return false;
  if (xpKaladontaIzStavki(ulaz.stavke) > 0) return true;
  if (!ulaz.rijec) return false;
  return RIJECI_KALADONT.has(ulaz.rijec.normalize('NFC').toLocaleLowerCase('hr-HR'));
}

function tekstKaladonta(xpKaladont: number): string {
  if (xpKaladont > 0) {
    return `BRAVO! ODIGRAO SI KALADONT! +${xpKaladont} XP`;
  }
  return 'BRAVO! ODIGRAO SI KALADONT!';
}

function tekstBravo(
  duljina: Duljina | null,
  rijetkost: Rijetkost | null,
  xpKategorije: number,
): string | null {
  const dijelovi: string[] = [];
  if (duljina) dijelovi.push(PRIDJEV_DULJINE[duljina]);
  if (rijetkost) dijelovi.push(PRIDJEV_RIJETKOSTI[rijetkost]);
  if (dijelovi.length === 0) return null;
  const opis = dijelovi.join(' i ');
  if (xpKategorije > 0) {
    return `Bravo! Odigrana ${opis} riječ donijela ti je +${xpKategorije} XP`;
  }
  return `Bravo! Odigrana ${opis} riječ!`;
}

function tekstKolekcije(
  otkljucavanje: Pick<OtkljucavanjeRijeci, 'novaOsnovnaRijec' | 'oblik' | 'osnovneRijeci'>,
): string | null {
  if (!otkljucavanje.novaOsnovnaRijec) return null;
  const rijec =
    otkljucavanje.osnovneRijeci.find((stavka) => stavka.trim().length > 0) ??
    otkljucavanje.oblik;
  if (!rijec) return null;
  return `Riječ ‘${rijec}’ dodana je u tvoju kolekciju!`;
}

function tekstPoteza(xpPoteza: number): string | null {
  if (xpPoteza <= 0) return null;
  return `Prihvaćena riječ +${xpPoteza} XP`;
}

const REDOSLIJED_VRSTE: readonly VrstaRetkaToastaNagrade[] = [
  'kaladont',
  'kolekcija',
  'kategorija',
  'potez',
  'eliminacija',
  'pobjeda',
];

const VRSTE_XP_POBJEDE = new Set<StavkaIskustva['vrsta']>([
  'pobjeda',
  'pobjeda_protiv_botova',
  'pobjednicki_niz',
]);

/** C07 gasi samo retke riječi. Eliminacija i pobjeda prolaze i na mobitelu. */
export function redakToastaJeProlazan(vrsta: VrstaRetkaToastaNagrade): boolean {
  return vrsta !== 'eliminacija' && vrsta !== 'pobjeda';
}

export function toastImaTrajnuNagradu(sadrzaj: SadrzajToastaNagrade | null | undefined): boolean {
  return Boolean(sadrzaj?.retci.some((redak) => !redakToastaJeProlazan(redak.vrsta)));
}

/** Kaladont, eliminacija i pobjeda ostaju 5 s; ostali retci riječi traju kraće. */
export function toastImaCelebraciju(sadrzaj: SadrzajToastaNagrade | null | undefined): boolean {
  return Boolean(
    sadrzaj?.retci.some(
      (redak) =>
        redak.vrsta === 'kaladont' || redak.vrsta === 'eliminacija' || redak.vrsta === 'pobjeda',
    ),
  );
}

export function toastJeSamoRijec(sadrzaj: SadrzajToastaNagrade | null | undefined): boolean {
  return Boolean(sadrzaj?.retci.length) && !toastImaCelebraciju(sadrzaj) && !toastImaTrajnuNagradu(sadrzaj);
}

export function trajanjeToastaNagrade(sadrzaj: SadrzajToastaNagrade | null | undefined): number {
  return toastImaCelebraciju(sadrzaj) ? TRAJANJE_TOASTA_NAGRADE_MS : TRAJANJE_TOASTA_RIJECI_MS;
}

/** Potiskivanje se primjenjuje po retku: riječ nestaje, eliminacija i pobjeda ostaju. */
export function filtrirajSadrzajToastaNagrade(
  sadrzaj: SadrzajToastaNagrade | null | undefined,
  potiskivanje: boolean,
): SadrzajToastaNagrade | null {
  if (!sadrzaj) return null;
  const retci = potiskivanje
    ? sadrzaj.retci.filter((redak) => !redakToastaJeProlazan(redak.vrsta))
    : sadrzaj.retci;
  return retci.length > 0 ? { retci } : null;
}

export function tekstToastaEliminacije(xp: number): string | null {
  if (xp <= 0) return null;
  return `Bravo, izazvao si eliminaciju! +${xp} XP`;
}

export function tekstToastaPobjede(xp: number): string | null {
  if (xp <= 0) return null;
  return `Pobjeda! +${xp} XP`;
}

export function redakToastaEliminacije(xp: number): RedakToastaNagrade | null {
  const tekst = tekstToastaEliminacije(xp);
  return tekst ? { vrsta: 'eliminacija', tekst } : null;
}

export function redakToastaPobjede(xp: number): RedakToastaNagrade | null {
  const tekst = tekstToastaPobjede(xp);
  return tekst ? { vrsta: 'pobjeda', tekst } : null;
}

/** Toast samo napadaču koji stvarno dobije stavku eliminacije. */
export function odlukaToastaEliminacije(ulaz: {
  jaSam: string | null | undefined;
  bodZa: string | null | undefined;
  xp: number | null | undefined;
}): RedakToastaNagrade | null {
  if (!ulaz.jaSam || ulaz.bodZa !== ulaz.jaSam) return null;
  if (ulaz.xp == null || ulaz.xp <= 0) return null;
  return redakToastaEliminacije(ulaz.xp);
}

/** Zbroj pobjeda / pobjeda protiv botova / pobjednički niz. Ocjena igre ne ulazi. */
export function xpPobjedeIzStavki(stavke: readonly StavkaIskustva[] | null | undefined): number {
  if (!stavke?.length) return 0;
  return stavke
    .filter((stavka) => VRSTE_XP_POBJEDE.has(stavka.vrsta))
    .reduce((zbroj, stavka) => zbroj + stavka.iskustvo, 0);
}

function xpIzRetkaToasta(tekst: string): number {
  const pogodak = tekst.match(/\+(\d+)\s*XP/);
  return pogodak ? Number(pogodak[1]) : 0;
}

function rijecIzRetkaKolekcije(tekst: string): string | null {
  const pogodak = tekst.match(/Riječ ‘(.+)’ dodana je u tvoju kolekciju!/);
  return pogodak?.[1] ?? null;
}

function brojIzRetkaKolekcije(tekst: string): number {
  const vise = tekst.match(/^Nove riječi u kolekciji: (\d+)$/);
  if (vise) return Number(vise[1]);
  return rijecIzRetkaKolekcije(tekst) ? 1 : 0;
}

function jeSazetakXpPoteza(tekst: string): boolean {
  return /^\+\d+\s*XP$/.test(tekst.trim());
}

export function tekstSazetkaXpPoteza(xp: number): string {
  return `+${xp} XP`;
}

export function tekstSazetkaKolekcije(broj: number, prvaRijec?: string | null): string {
  if (broj <= 1 && prvaRijec) {
    return `Riječ ‘${prvaRijec}’ dodana je u tvoju kolekciju!`;
  }
  return `Nove riječi u kolekciji: ${Math.max(0, broj)}`;
}

/** Dvije eliminacije zbrajaju XP; ostale vrste se zamjenjuju. */
function spojiRedakIsteVrste(
  postojeći: RedakToastaNagrade,
  novi: RedakToastaNagrade,
): RedakToastaNagrade {
  if (novi.vrsta !== 'eliminacija') return novi;
  const xp = xpIzRetkaToasta(postojeći.tekst) + xpIzRetkaToasta(novi.tekst);
  return redakToastaEliminacije(xp) ?? novi;
}

/** Spoji retke; ista vrsta se zamjenjuje (eliminacija zbraja XP), redoslijed fiksiran. */
export function spojiRetkeToastaNagrade(
  ...izvori: ReadonlyArray<readonly RedakToastaNagrade[] | null | undefined>
): RedakToastaNagrade[] {
  const poVrsti = new Map<VrstaRetkaToastaNagrade, RedakToastaNagrade>();
  for (const izvor of izvori) {
    if (!izvor) continue;
    for (const redak of izvor) {
      if (!redak.tekst) continue;
      const trenutni = poVrsti.get(redak.vrsta);
      poVrsti.set(redak.vrsta, trenutni ? spojiRedakIsteVrste(trenutni, redak) : redak);
    }
  }
  return REDOSLIJED_VRSTE.flatMap((vrsta) => {
    const redak = poVrsti.get(vrsta);
    return redak ? [redak] : [];
  });
}

/**
 * Hijerarhija (#189):
 * - kaladont/kalodont: BRAVO! ODIGRAO SI KALADONT! +XP (ne „jako rijetka”)
 * - kolekcija (ako nova) istaknuto
 * - ako duga/rijetka: Bravo + XP kategorije (bez „Prihvaćena riječ”)
 * - inače: Prihvaćena riječ +XP poteza
 */
export function sastaviToastNagradePoteza(ulaz: UlazToastaNagrade): SadrzajToastaNagrade | null {
  const xpKaladont = xpKaladontaIzStavki(ulaz.stavke);
  const kaladont = jeKaladontZaToast(ulaz) ? tekstKaladonta(xpKaladont) : null;

  const duljina = ulaz.nagrada?.duljina ?? ulaz.otkljucavanje?.dugaKategorija ?? null;
  const rijetkost = ulaz.nagrada?.rijetkost ?? ulaz.otkljucavanje?.rijetkaKategorija ?? null;
  const xpKategorije = xpKategorijeIzStavki(ulaz.stavke);
  const xpPoteza = xpPotezaIzStavki(ulaz.stavke);
  const imaKategoriju = Boolean(duljina || rijetkost);

  const kolekcija = ulaz.otkljucavanje ? tekstKolekcije(ulaz.otkljucavanje) : null;
  // Kaladont zamjenjuje kategoriju/potez — inače bi „jako rijetka” prepisala posebni toast.
  const kategorija =
    kaladont
      ? null
      : imaKategoriju
        ? tekstBravo(duljina, rijetkost, xpKategorije)
        : xpKategorije > 0
          ? `Bravo! Posebna riječ donijela ti je +${xpKategorije} XP`
          : null;
  const potez = kaladont || kategorija ? null : tekstPoteza(xpPoteza);

  const retci = spojiRetkeToastaNagrade([
    ...(kaladont ? [{ vrsta: 'kaladont' as const, tekst: kaladont }] : []),
    ...(kolekcija ? [{ vrsta: 'kolekcija' as const, tekst: kolekcija }] : []),
    ...(kategorija ? [{ vrsta: 'kategorija' as const, tekst: kategorija }] : []),
    ...(potez ? [{ vrsta: 'potez' as const, tekst: potez }] : []),
  ]);
  if (retci.length === 0) return null;
  return { retci };
}

export function spojiSadrzajToastaNagrade(
  postojeći: SadrzajToastaNagrade | null,
  novi: SadrzajToastaNagrade | null,
): SadrzajToastaNagrade | null {
  const retci = spojiRetkeToastaNagrade(postojeći?.retci, novi?.retci);
  return retci.length > 0 ? { retci } : null;
}

/**
 * Uzastopni vlastiti prihvati dok je toast još vidljiv:
 * običan XP se zbraja u `+N XP`, kolekcija broji riječi, celebracije ostaju istaknute.
 */
export function spojiUzastopneNagradePoteza(
  postojeći: SadrzajToastaNagrade | null,
  novi: SadrzajToastaNagrade | null,
): SadrzajToastaNagrade | null {
  if (!postojeći) return novi;
  if (!novi) return postojeći;

  const svi = [...postojeći.retci, ...novi.retci];
  const kaladont = [...svi].reverse().find((redak) => redak.vrsta === 'kaladont') ?? null;
  const kategorije = svi.filter((redak) => redak.vrsta === 'kategorija');
  const kategorija = kategorije.at(-1) ?? null;
  const xpRanijihKategorija = kategorije
    .slice(0, -1)
    .reduce((zbroj, redak) => zbroj + xpIzRetkaToasta(redak.tekst), 0);
  const eliminacija = spojiRetkeToastaNagrade(
    postojeći.retci.filter((redak) => redak.vrsta === 'eliminacija'),
    novi.retci.filter((redak) => redak.vrsta === 'eliminacija'),
  ).find((redak) => redak.vrsta === 'eliminacija') ?? null;
  const pobjeda = [...svi].reverse().find((redak) => redak.vrsta === 'pobjeda') ?? null;

  const kolekcije = svi.filter((redak) => redak.vrsta === 'kolekcija');
  const brojKolekcije = kolekcije.reduce((zbroj, redak) => zbroj + brojIzRetkaKolekcije(redak.tekst), 0);
  const prvaRijec = kolekcije.map((redak) => rijecIzRetkaKolekcije(redak.tekst)).find(Boolean) ?? null;
  const kolekcija =
    brojKolekcije > 0
      ? { vrsta: 'kolekcija' as const, tekst: tekstSazetkaKolekcije(brojKolekcije, prvaRijec) }
      : null;

  const potezRetci = svi.filter((redak) => redak.vrsta === 'potez');
  const zbrojXp =
    potezRetci.reduce((zbroj, redak) => zbroj + xpIzRetkaToasta(redak.tekst), 0) + xpRanijihKategorija;
  const visePoteza =
    potezRetci.length >= 2 ||
    potezRetci.some((redak) => jeSazetakXpPoteza(redak.tekst)) ||
    xpRanijihKategorija > 0;
  let potez: RedakToastaNagrade | null = null;
  if (zbrojXp > 0 && !kaladont) {
    if (visePoteza || kategorija) {
      // Više uzastopnih XP, ranija kategorija ili kategorija + kasniji običan XP: jedan sažetak.
      potez = { vrsta: 'potez', tekst: tekstSazetkaXpPoteza(zbrojXp) };
    } else {
      potez = { vrsta: 'potez', tekst: potezRetci[potezRetci.length - 1]!.tekst };
    }
  }

  const retci = spojiRetkeToastaNagrade([
    ...(kaladont ? [kaladont] : []),
    ...(kolekcija ? [kolekcija] : []),
    ...(kaladont ? [] : kategorija ? [kategorija] : []),
    ...(potez ? [potez] : []),
    ...(eliminacija ? [eliminacija] : []),
    ...(pobjeda ? [pobjeda] : []),
  ]);
  return retci.length > 0 ? { retci } : null;
}
