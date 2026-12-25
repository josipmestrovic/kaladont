/**
 * Rječnik u memoriji (ADR-007 + ADR-013): Map<rijec, grupe> + Map<prvaDva, rijec[]>.
 * Baza je izvor istine, ali igra ne pita bazu ni za jedan potez. Nazivi grupa se
 * kanoniziraju (jedan string objekt po grupi) pa su reference jeftine kao brojevi.
 */
import type { RazlogMrtvihSlova, RjecnikSucelje, VrstaRijeci } from 'zajednicko';
import { asc, eq, gt, and } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { rijeci, vlastitaImena } from '../baza/shema.js';
import { grafemi, prvaDva, zadnjaDva } from 'zajednicko';
import {
  nijeSistemskoOtvaranjeNaKa,
  odaberiRezervnuPocetnuRijec,
  odaberiSigurnuPocetnuRijec,
  POCETNI_SEED_SIGURNIH_RIJECI,
} from './pocetne-rijeci.js';
import { ucitajSigurnePocetneRijeciIzBaze } from './sigurni-skup.js';
import { CHECKPOINT_ZAPISA, BUDZET_SLICE_MS } from '../bot/raspored-odziva.js';
import { izgradiRepertoarBotova, type SnimkaRepertoara, UpraviteljRepertoara } from '../bot/repertoar.js';
import {
  izgradiIndeksSigurnostiPocetnika,
  type IndeksSigurnostiPocetnika,
  type OblikZaIndeksSigurnosti,
} from '../bot/indeks-sigurnosti-pocetnika.js';
import {
  izgradiSnimkuPoolova,
  UpraviteljPoolova,
  type SnimkaPoolova,
} from '../bot/poolovi-indeks.js';
import { uskladiPoolovePriPokretanju } from '../bot/poolovi-trajno.js';
import { uskladiPovezaneLekseme } from './povezane-lekseme.js';
import { ocistiMemorijuNajopasnijihRijeci } from '../ljestvice/najopasnije-rijeci.js';

const VELICINA_STRANICE = 50_000; // keyset paginacija - 1,2 M redaka ne materijalizirati odjednom

export interface KategorijaRjecnika {
  vrsta: VrstaRijeci;
  brojOblika: number;
}

export interface CiljeviRijeci {
  rijetke: { ukupno: number; niska: number; srednja: number; jaka: number };
  duge: { ukupno: number; duga: number; srednja: number; jaka: number };
}

export interface RjecnikUMemoriji extends RjecnikSucelje {
  brojRijeci(): number;
  frekvencijaZa(rijec: string): number | null;
  brojKolekcijskihGrupa(): number;
  brojKolekcijskihGrupaPoVrsti(): Map<VrstaRijeci, number>;
  brojKolekcijskihGrupaZaVrste(vrste: readonly VrstaRijeci[]): number;
  brojDugihOblika(): number;
  brojRijetkihOblika(): number;
  brojDugihOblikaPoTieru(): readonly number[];
  brojRijetkihOblikaPoTieru(): readonly number[];
  /** Broj oblika po kategoriji, sortirano silazno (GET /rjecnik/statistika, naslovnica). */
  brojPoKategoriji(): KategorijaRjecnika[];
  ciljeviRijeci(): CiljeviRijeci;
  /** Je li riječ igriva uz dane potrošene grupe i filtre (bez skeniranja cijelog prefiksa). */
  jeIgrivaRijec(
    rijec: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): boolean;
  /** Jedan prolaz po prefiksu: null = živ nastavak; inače razlog mrtvih slova. */
  stanjePrefiksa(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): RazlogMrtvihSlova | null;
  /**
   * Postoji li igriva riječ na prefiksu — nastavivo, s predajom kontrole.
   * `otkazano` nije isto što i false.
   */
  imaSlobodnuRijecNaNastavivo(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    predaj: () => Promise<void>,
    aktivan: () => boolean,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): Promise<boolean | 'otkazano'>;
  /** Igrive riječi na prefiks, bez kopiranja indeksa; redoslijed je redoslijed indeksa, ne rang. */
  igriviKandidati(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): Iterable<string>;
  /** Raste pri svakom ponovnom učitavanju; potez odabran pod starom verzijom treba ponovno provjeriti. */
  verzijaRjecnika(): number;
  /** Ponovno učita rječnik iz baze i zamijeni zajedničke podatke in-place. */
  ponovoUcitaj(): Promise<void>;
  /** Brza inkrementalna izmjena nakon admin UPSERT-a — bez punog učitavanja. */
  primijeniUbaci(zapis: {
    rijec: string;
    prvaDva: string;
    vrste: readonly VrstaRijeci[];
    grupe: readonly string[];
    frekvencija?: number;
  }): void;
  /** Brzo uklanjanje iz memorije nakon soft-deletea — bez punog učitavanja. */
  primijeniUklanjanje(rijec: string): void;
  /** Skupno uklanjanje: jedna bump verzije rječnika. */
  primijeniUklanjanja(rijeciUlaz: readonly string[]): void;
  /** Zajednički botov repertoar (256+256 po prefiksu). */
  repertoarBotova(): SnimkaRepertoara;
  verzijaRepertoara(): number;
  /** Predračunati nastavci za početnik bota; gradi se uz repertoar. */
  indeksSigurnostiPocetnika(): IndeksSigurnostiPocetnika;
  /** Zajednička snimka taktičkih poolova (C09). */
  pooloviBotova(): SnimkaPoolova;
  verzijaPoolova(): number;
  /** Ponovno učitaj članstva poolova iz baze i objavi snimku. */
  obnoviPoolove(): Promise<void>;
  /** Kljucevi početnih prefiksa u RAM mapi (za izgradnju repertoara). */
  prefiksiRjecnika(): readonly string[];
  rijeciNaPrefiksu(prefiks: string): readonly string[];
  /** Trenutni skup sigurnih početnih riječi (runtime). */
  popisSigurnihPocetnih(): readonly string[];
  jeUSigurnomSkupu(rijec: string): boolean;
  /** Inkrementalno dodavanje u in-memory sigurni skup (nakon DB inserta). */
  dodajUSigurniSkupMemoriju(rijec: string): void;
  /** Inkrementalno uklanjanje iz in-memory sigurnog skupa (nakon DB deletea). */
  ukloniIzSigurnogSkupaMemoriju(rijec: string): void;
}

export interface OpcijeUcitavanjaRjecnika {
  /** Ako je false, čista vlastita imena nisu igriva, ali ostaju prepoznatljiva (VLASTITO_IME). */
  dopustiVlastitaImena?: boolean;
}

export async function ucitajRjecnik(opcije?: OpcijeUcitavanjaRjecnika): Promise<RjecnikUMemoriji> {
  const dopustiVlastitaImena = opcije?.dopustiVlastitaImena !== false;
  // let (ne const) - ponovoUcitaj() mora moći zamijeniti sadržaj bez mijenjanja referenci koje
  // motor-partije.ts već drži na ovaj objekt (closures ispod vide novo stanje odmah)
  let rijecGrupe = new Map<string, string | readonly string[]>();
  let rijecFrekvencija = new Map<string, number>();
  let rijecVrste = new Map<string, VrstaRijeci | readonly VrstaRijeci[]>();
  let skupVlastitihImena = new Set<string>();
  let poPrefiksu = new Map<string, string[]>();
  let pocetneImenickeRijeci: string[] = [];
  let sigurnePocetneRijeci: string[] = [...POCETNI_SEED_SIGURNIH_RIJECI];
  let kategorije: KategorijaRjecnika[] = [];
  let brojKolekcijskih = 0;
  let kolekcijskihPoVrsti = new Map<VrstaRijeci, number>();
  let kolekcijskihKljuceviPoVrsti = new Map<VrstaRijeci, Set<string>>();
  /** Broj oblika koji drže kolekcijski ključ (globalno / po vrsti) — za inkrementalni add/remove. */
  let kolekcijskiBrojac = new Map<string, number>();
  let kolekcijskiBrojacPoVrsti = new Map<VrstaRijeci, Map<string, number>>();
  let rijetkiOblici: [Set<string>, Set<string>, Set<string>] = [new Set(), new Set(), new Set()];
  let rijetkeGrupe: [Set<string>, Set<string>, Set<string>] = [new Set(), new Set(), new Set()];
  let rijetkeGrupeBrojac: [Map<string, number>, Map<string, number>, Map<string, number>] = [
    new Map(),
    new Map(),
    new Map(),
  ];
  let dugeRijeci: [Set<string>, Set<string>, Set<string>] = [new Set(), new Set(), new Set()];
  let brojDugih = 0;
  let brojRijetkih = 0;
  let brojDugihPoTieru: readonly number[] = [0, 0, 0];
  let brojRijetkihPoTieru: readonly number[] = [0, 0, 0];
  let ciljevi: CiljeviRijeci = { rijetke: { ukupno: 0, niska: 0, srednja: 0, jaka: 0 }, duge: { ukupno: 0, duga: 0, srednja: 0, jaka: 0 } };
  let verzija = 0;
  const upraviteljRepertoara = new UpraviteljRepertoara();
  let indeksSigurnosti = izgradiIndeksSigurnostiPocetnika([], 0);
  const upraviteljPoolova = new UpraviteljPoolova();
  let generacijaPoolova = 0;
  let rebuildRepertoaraZakazan = false;
  let rebuildRepertoaraUTijeku = false;

  function izvorZaRepertoar(): Parameters<typeof izgradiRepertoarBotova>[0] {
    return {
      prefiksi: () => poPrefiksu.keys(),
      rijeciNaPrefiksu: (prefiks) => poPrefiksu.get(prefiks) ?? [],
      frekvencijaZa,
      grupeZa,
      jeOsnovniOblik,
      jePostojecaRijec,
    };
  }

  function obliciZaIndeksSigurnosti(): OblikZaIndeksSigurnosti[] {
    const oblici: OblikZaIndeksSigurnosti[] = [];
    for (const rijec of rijecGrupe.keys()) {
      if (!jePostojecaRijec(rijec)) continue;
      oblici.push({
        rijec,
        prvaDva: prvaDva(rijec),
        zadnjaDva: zadnjaDva(rijec),
        grupe: grupeZa(rijec),
        frekvencija: rijecFrekvencija.get(rijec) ?? 0,
      });
    }
    return oblici;
  }

  function obnoviIndeksSigurnostiPocetnika(): void {
    const pocetak = performance.now();
    indeksSigurnosti = izgradiIndeksSigurnostiPocetnika(obliciZaIndeksSigurnosti(), verzija);
    const ms = Math.round(performance.now() - pocetak);
    console.info(
      `Indeks sigurnosti početnika: ${indeksSigurnosti.pocetnoPoPrefiksu.size} prefiksa, verzija ${indeksSigurnosti.verzijaRjecnika}, ${ms} ms`,
    );
  }

  /** Sinkroni rebuild (npr. nakon punog učitavanja). */
  function obnoviRepertoarBotova(): void {
    const pocetak = performance.now();
    const snimka = izgradiRepertoarBotova(izvorZaRepertoar(), verzija);
    upraviteljRepertoara.objavi(snimka);
    obnoviIndeksSigurnostiPocetnika();
    const ms = Math.round(performance.now() - pocetak);
    console.info(
      `Repertoar botova: ${snimka.poPrefiksu.size} prefiksa, generacija ${snimka.generacija}, ${ms} ms`,
    );
  }

  async function obnoviPooloveIzBaze(): Promise<void> {
    try {
      const clanovi = await uskladiPoolovePriPokretanju();
      generacijaPoolova += 1;
      const snimka = izgradiSnimkuPoolova({
        clanovi,
        jeAktivnaURjecnika: (rijec) => rijecGrupe.has(rijec),
        verzijaRjecnika: verzija,
        generacija: generacijaPoolova,
      });
      upraviteljPoolova.objavi(snimka);
      console.info(
        `Poolovi botova: ${snimka.clanovi.size} aktivnih članova, generacija ${snimka.generacija}`,
      );
    } catch (greska) {
      // Tablica možda još nije migrirana (stari testovi) — prazna snimka samo pri prvom učitavanju.
      // Živu snimku ne briši: blip/seed race ne smije ugasiti agresivnost do sljedećeg uspjeha.
      console.warn('Učitavanje bot poolova nije uspjelo; zadržavam postojeću snimku ako postoji.', greska);
      if (upraviteljPoolova.dohvati().clanovi.size === 0) {
        upraviteljPoolova.objavi(izgradiSnimkuPoolova({
          clanovi: [],
          jeAktivnaURjecnika: () => false,
          verzijaRjecnika: verzija,
          generacija: generacijaPoolova,
        }));
      }
    }
  }

  /** Spoji više admin izmjena u jedan rebuild (setImmediate). */
  function zakaziObnovuRepertoara(): void {
    rebuildRepertoaraZakazan = true;
    if (rebuildRepertoaraUTijeku) return;
    rebuildRepertoaraUTijeku = true;
    setImmediate(() => {
      try {
        while (rebuildRepertoaraZakazan) {
          rebuildRepertoaraZakazan = false;
          obnoviRepertoarBotova();
        }
      } finally {
        rebuildRepertoaraUTijeku = false;
        if (rebuildRepertoaraZakazan) zakaziObnovuRepertoara();
      }
    });
  }

  function kljucKolekcije(grupa: string): string {
    return grupa.split(':').slice(0, 2).join(':');
  }

  function rarityTierZa(rijec: string, frekvencija: number): number {
    const brojGrafema = grafemi(rijec).length;
    return frekvencija === 0 && brojGrafema >= 4 ? 2 : frekvencija <= 9 ? 1 : frekvencija <= 99 ? 0 : -1;
  }

  function duljinaTierZa(rijec: string): number {
    const brojGrafema = grafemi(rijec).length;
    return brojGrafema >= 15 ? 2 : brojGrafema >= 12 ? 1 : brojGrafema >= 10 ? 0 : -1;
  }

  function jeKolekcijskiKljucDostupan(kljuc: string): boolean {
    return dopustiVlastitaImena || !kljuc.startsWith('vlastito_ime:');
  }

  function osvjeziIzvedeneBrojace(): void {
    // Kad su čista vlastita imena isključena iz igre, ne broje se ni u kolekcijskim ukupno
    // (inače bi traka „Vlastita imena” i ukupnoDostupno ostali nedostižni).
    brojKolekcijskih = [...kolekcijskiBrojac.keys()].filter(jeKolekcijskiKljucDostupan).length;
    kolekcijskihPoVrsti = new Map(
      [...kolekcijskiBrojacPoVrsti.entries()]
        .filter(([vrsta]) => dopustiVlastitaImena || vrsta !== 'vlastito_ime')
        .map(([vrsta, mapa]) => [vrsta, [...mapa.keys()].filter(jeKolekcijskiKljucDostupan).length]),
    );
    kolekcijskihKljuceviPoVrsti = new Map(
      [...kolekcijskiBrojacPoVrsti.entries()]
        .filter(([vrsta]) => dopustiVlastitaImena || vrsta !== 'vlastito_ime')
        .map(([vrsta, mapa]) => [vrsta, new Set([...mapa.keys()].filter(jeKolekcijskiKljucDostupan))]),
    );
    brojDugih = dugeRijeci.reduce((zbroj, skup) => zbroj + skup.size, 0);
    brojRijetkih = rijetkiOblici.reduce((zbroj, skup) => zbroj + skup.size, 0);
    brojDugihPoTieru = dugeRijeci.map((skup) => skup.size);
    brojRijetkihPoTieru = rijetkiOblici.map((skup) => skup.size);
    ciljevi = {
      rijetke: {
        niska: rijetkeGrupe[0].size,
        srednja: rijetkeGrupe[1].size,
        jaka: rijetkeGrupe[2].size,
        ukupno: ciljevi.rijetke.ukupno || 81037,
      },
      duge: {
        duga: dugeRijeci[0].size,
        srednja: dugeRijeci[1].size,
        jaka: dugeRijeci[2].size,
        ukupno: ciljevi.duge.ukupno || 379193,
      },
    };
  }

  function dodajKolekcijskeKljuceve(grupe: readonly string[], vrste: readonly VrstaRijeci[]): void {
    const kljucevi = [...new Set(grupe.map(kljucKolekcije))];
    for (const kljuc of kljucevi) {
      kolekcijskiBrojac.set(kljuc, (kolekcijskiBrojac.get(kljuc) ?? 0) + 1);
      for (const vrsta of vrste) {
        const mapa = kolekcijskiBrojacPoVrsti.get(vrsta) ?? new Map<string, number>();
        mapa.set(kljuc, (mapa.get(kljuc) ?? 0) + 1);
        kolekcijskiBrojacPoVrsti.set(vrsta, mapa);
      }
    }
  }

  function ukloniKolekcijskeKljuceve(grupe: readonly string[], vrste: readonly VrstaRijeci[]): void {
    const kljucevi = [...new Set(grupe.map(kljucKolekcije))];
    for (const kljuc of kljucevi) {
      const globalno = (kolekcijskiBrojac.get(kljuc) ?? 0) - 1;
      if (globalno <= 0) kolekcijskiBrojac.delete(kljuc);
      else kolekcijskiBrojac.set(kljuc, globalno);
      for (const vrsta of vrste) {
        const mapa = kolekcijskiBrojacPoVrsti.get(vrsta);
        if (!mapa) continue;
        const trenutno = (mapa.get(kljuc) ?? 0) - 1;
        if (trenutno <= 0) mapa.delete(kljuc);
        else mapa.set(kljuc, trenutno);
        if (mapa.size === 0) kolekcijskiBrojacPoVrsti.delete(vrsta);
      }
    }
  }

  function dodajRijetkostIDuljinu(rijec: string, grupe: readonly string[], frekvencija: number): void {
    const rarityTier = rarityTierZa(rijec, frekvencija);
    if (rarityTier >= 0) {
      rijetkiOblici[rarityTier]!.add(rijec);
      const brojac = rijetkeGrupeBrojac[rarityTier]!;
      for (const grupa of grupe) {
        brojac.set(grupa, (brojac.get(grupa) ?? 0) + 1);
        rijetkeGrupe[rarityTier]!.add(grupa);
      }
    }
    const duljinaTier = duljinaTierZa(rijec);
    if (duljinaTier >= 0) dugeRijeci[duljinaTier]!.add(rijec);
  }

  function ukloniRijetkostIDuljinu(rijec: string, grupe: readonly string[], frekvencija: number): void {
    const rarityTier = rarityTierZa(rijec, frekvencija);
    if (rarityTier >= 0) {
      rijetkiOblici[rarityTier]!.delete(rijec);
      const brojac = rijetkeGrupeBrojac[rarityTier]!;
      const skup = rijetkeGrupe[rarityTier]!;
      for (const grupa of grupe) {
        const trenutno = (brojac.get(grupa) ?? 0) - 1;
        if (trenutno <= 0) {
          brojac.delete(grupa);
          skup.delete(grupa);
        } else {
          brojac.set(grupa, trenutno);
        }
      }
    }
    const duljinaTier = duljinaTierZa(rijec);
    if (duljinaTier >= 0) dugeRijeci[duljinaTier]!.delete(rijec);
  }

  async function ucitaj(): Promise<void> {
    const novoRijecGrupe = new Map<string, string | readonly string[]>();
    const novoRijecFrekvencija = new Map<string, number>();
    const novoRijecVrste = new Map<string, VrstaRijeci | readonly VrstaRijeci[]>();
    const noviSkupVlastitihImena = new Set<string>();
    const novoPoPrefiksu = new Map<string, string[]>();
    const novePocetneImenickeRijeci: string[] = [];
    const noviBrojPoVrsti = new Map<VrstaRijeci, number>();
    const noveKolekcijske = new Set<string>();
    const noveKolekcijskePoVrsti = new Map<VrstaRijeci, Set<string>>();
    const loadRijetkeGrupe = [new Set<string>(), new Set<string>(), new Set<string>()];
    const loadRijetkiOblici = [new Set<string>(), new Set<string>(), new Set<string>()];
    const loadDugeRijeci = [new Set<string>(), new Set<string>(), new Set<string>()];
    const kanon = new Map<string, string>();
    const kanoniziraj = (vrijednost: string): string => {
      const postojeci = kanon.get(vrijednost);
      if (postojeci) return postojeci;
      kanon.set(vrijednost, vrijednost);
      return vrijednost;
    };

    // #199: prije učitavanja u memoriju — ciljane leksemske poveznice (idempotentno).
    try {
      const ishod = await uskladiPovezaneLekseme();
      if (!ishod.preskoceno) {
        console.info(`Povezane lekseme: ažurirano ${ishod.azurirano} oblika`);
      }
    } catch (greska) {
      console.warn('Usklađivanje povezanih leksema nije uspjelo; nastavljam s postojećim grupama.', greska);
    }

    const propnRetci = await baza.select({ rijec: vlastitaImena.rijec, leme: vlastitaImena.leme, frekvencija: vlastitaImena.frekvencija }).from(vlastitaImena);
    for (const redak of propnRetci) {
      noviSkupVlastitihImena.add(redak.rijec);
      if (novoRijecGrupe.has(redak.rijec)) continue;
      const svi = grafemi(redak.rijec);
      if (svi.length < 2) continue;
      const grupe = (redak.leme.length > 0 ? redak.leme : [redak.rijec]).map((lema) => kanoniziraj(`vlastito_ime:${lema}`));
      for (const grupa of grupe) {
        const kljuc = grupa.split(':').slice(0, 2).join(':');
        noveKolekcijske.add(kljuc);
        const skup = noveKolekcijskePoVrsti.get('vlastito_ime') ?? new Set<string>();
        skup.add(kljuc);
        noveKolekcijskePoVrsti.set('vlastito_ime', skup);
      }
      novoRijecGrupe.set(redak.rijec, grupe.length === 1 ? grupe[0]! : grupe);
      novoRijecFrekvencija.set(redak.rijec, redak.frekvencija);
      novoRijecVrste.set(redak.rijec, 'vlastito_ime');
      noviBrojPoVrsti.set('vlastito_ime', (noviBrojPoVrsti.get('vlastito_ime') ?? 0) + 1);
      const prefiks = kanoniziraj(prvaDva(redak.rijec));
      const lista = novoPoPrefiksu.get(prefiks);
      if (lista) lista.push(redak.rijec);
      else novoPoPrefiksu.set(prefiks, [redak.rijec]);
    }

    let zadnjaRijec = '';
    for (;;) {
      const stranica = await baza
        .select({ rijec: rijeci.rijec, prvaDva: rijeci.prvaDva, vrste: rijeci.vrste, grupe: rijeci.grupe, frekvencija: rijeci.frekvencija })
        .from(rijeci)
        .where(zadnjaRijec ? and(eq(rijeci.aktivna, true), gt(rijeci.rijec, zadnjaRijec)) : eq(rijeci.aktivna, true))
        .orderBy(asc(rijeci.rijec))
        .limit(VELICINA_STRANICE);
      if (stranica.length === 0) break;
      zadnjaRijec = stranica[stranica.length - 1]!.rijec;

      for (const redak of stranica) {
        const grupe = redak.grupe.map(kanoniziraj);
        for (const grupa of grupe) {
          const kljuc = grupa.split(':').slice(0, 2).join(':');
          noveKolekcijske.add(kljuc);
          for (const vrsta of redak.vrste as VrstaRijeci[]) {
            const skup = noveKolekcijskePoVrsti.get(vrsta) ?? new Set<string>();
            skup.add(kljuc);
            noveKolekcijskePoVrsti.set(vrsta, skup);
          }
        }
        const brojGrafema = grafemi(redak.rijec).length;
        const rarityTier = redak.frekvencija === 0 && brojGrafema >= 4 ? 2 : redak.frekvencija <= 9 ? 1 : redak.frekvencija <= 99 ? 0 : -1;
        if (rarityTier >= 0) {
          loadRijetkiOblici[rarityTier]!.add(redak.rijec);
          for (const grupa of grupe) loadRijetkeGrupe[rarityTier]!.add(grupa);
        }
        const duljinaTier = brojGrafema >= 15 ? 2 : brojGrafema >= 12 ? 1 : brojGrafema >= 10 ? 0 : -1;
        if (duljinaTier >= 0) loadDugeRijeci[duljinaTier]!.add(redak.rijec);
        const vrste = (redak.vrste as VrstaRijeci[]).map(kanoniziraj) as VrstaRijeci[];
        novoRijecGrupe.set(redak.rijec, grupe.length === 1 ? grupe[0]! : grupe);
        novoRijecFrekvencija.set(redak.rijec, redak.frekvencija);
        novoRijecVrste.set(redak.rijec, vrste.length === 1 ? vrste[0]! : vrste);
        if (redak.rijec.length < 6 && grupe.includes(`imenica:${redak.rijec}`)) {
          novePocetneImenickeRijeci.push(redak.rijec);
        }
        const kljucPrefiksa = kanoniziraj(redak.prvaDva);
        const lista = novoPoPrefiksu.get(kljucPrefiksa);
        if (lista) lista.push(redak.rijec);
        else novoPoPrefiksu.set(kljucPrefiksa, [redak.rijec]);
        for (const vrsta of redak.vrste as VrstaRijeci[]) {
          noviBrojPoVrsti.set(vrsta, (noviBrojPoVrsti.get(vrsta) ?? 0) + 1);
        }
      }
      if (stranica.length < VELICINA_STRANICE) break;
    }

    rijecGrupe = novoRijecGrupe;
    rijecFrekvencija = novoRijecFrekvencija;
    rijecVrste = novoRijecVrste;
    skupVlastitihImena = noviSkupVlastitihImena;
    poPrefiksu = novoPoPrefiksu;
    pocetneImenickeRijeci = novePocetneImenickeRijeci;
    try {
      // Uspješan load (uključivo prazan skup) zamjenjuje seed; catch samo za nestalu tablicu.
      sigurnePocetneRijeci = await ucitajSigurnePocetneRijeciIzBaze();
    } catch {
      // Tablica možda još nije migrirana u testovima — zadrži seed.
    }
    kategorije = [...noviBrojPoVrsti.entries()]
      .map(([vrsta, brojOblika]) => ({ vrsta, brojOblika }))
      .sort((a, b) => b.brojOblika - a.brojOblika);

    // Refcount kolekcija + live setovi rijetkih/dugih — potrebno za inkrementalne admin izmjene.
    const noviKolekcijskiBrojac = new Map<string, number>();
    const noviKolekcijskiBrojacPoVrsti = new Map<VrstaRijeci, Map<string, number>>();
    for (const [rijec, grupeRaw] of novoRijecGrupe) {
      const grupe = typeof grupeRaw === 'string' ? [grupeRaw] : [...grupeRaw];
      const vrsteRaw = novoRijecVrste.get(rijec);
      const vrste = vrsteRaw === undefined ? [] : typeof vrsteRaw === 'string' ? [vrsteRaw] : [...vrsteRaw];
      for (const kljuc of new Set(grupe.map(kljucKolekcije))) {
        noviKolekcijskiBrojac.set(kljuc, (noviKolekcijskiBrojac.get(kljuc) ?? 0) + 1);
        for (const vrsta of vrste) {
          const mapa = noviKolekcijskiBrojacPoVrsti.get(vrsta) ?? new Map<string, number>();
          mapa.set(kljuc, (mapa.get(kljuc) ?? 0) + 1);
          noviKolekcijskiBrojacPoVrsti.set(vrsta, mapa);
        }
      }
    }
    kolekcijskiBrojac = noviKolekcijskiBrojac;
    kolekcijskiBrojacPoVrsti = noviKolekcijskiBrojacPoVrsti;

    rijetkiOblici = [
      new Set(loadRijetkiOblici[0]),
      new Set(loadRijetkiOblici[1]),
      new Set(loadRijetkiOblici[2]),
    ];
    rijetkeGrupe = [
      new Set(loadRijetkeGrupe[0]),
      new Set(loadRijetkeGrupe[1]),
      new Set(loadRijetkeGrupe[2]),
    ];
    rijetkeGrupeBrojac = [new Map(), new Map(), new Map()];
    for (let tier = 0; tier < 3; tier += 1) {
      for (const rijec of rijetkiOblici[tier]!) {
        const grupeRaw = novoRijecGrupe.get(rijec);
        if (grupeRaw === undefined) continue;
        const grupe = typeof grupeRaw === 'string' ? [grupeRaw] : grupeRaw;
        for (const grupa of grupe) {
          rijetkeGrupeBrojac[tier]!.set(grupa, (rijetkeGrupeBrojac[tier]!.get(grupa) ?? 0) + 1);
        }
      }
    }
    dugeRijeci = [new Set(loadDugeRijeci[0]), new Set(loadDugeRijeci[1]), new Set(loadDugeRijeci[2])];

    ciljevi = {
      rijetke: { niska: 0, srednja: 0, jaka: 0, ukupno: 81037 },
      duge: { duga: 0, srednja: 0, jaka: 0, ukupno: 379193 },
    };
    osvjeziIzvedeneBrojace();
    verzija += 1;
    obnoviRepertoarBotova();
    await obnoviPooloveIzBaze();
    ocistiMemorijuNajopasnijihRijeci();
  }

  function grupeZa(rijec: string): readonly string[] {
    const grupe = rijecGrupe.get(rijec);
    if (grupe === undefined) return [];
    return typeof grupe === 'string' ? [grupe] : grupe;
  }

  function frekvencijaZa(rijec: string): number | null {
    return rijecFrekvencija.get(rijec) ?? null;
  }

  function jeVlastitoIme(rijec: string): boolean {
    return skupVlastitihImena.has(rijec);
  }

  function vrsteZa(rijec: string): readonly VrstaRijeci[] {
    const v = rijecVrste.get(rijec);
    if (v === undefined) return [];
    return typeof v === 'string' ? [v] : v;
  }

  /** Čisto vlastito ime/naziv — sve vrste su vlastito_ime (preklopljene opće riječi ostaju igrive). */
  function jeCistoVlastitoIme(rijec: string): boolean {
    const vrste = vrsteZa(rijec);
    return vrste.length > 0 && vrste.every((vrsta) => vrsta === 'vlastito_ime');
  }

  function jePostojecaRijec(rijec: string): boolean {
    if (!rijecGrupe.has(rijec)) return false;
    if (!dopustiVlastitaImena && jeCistoVlastitoIme(rijec)) return false;
    return true;
  }

  function jeOsnovniOblik(rijec: string): boolean {
    const grupe = grupeZa(rijec);
    if (grupe.length === 0) return false;
    // Riječ je lema/osnovni oblik ako barem jedna njena grupa navodi istu riječ kao lemu
    return grupe.some((grupa) => {
      const dijelovi = grupa.split(':');
      if (dijelovi.length < 2) return false;
      const lema = dijelovi[1];
      const stupanj = dijelovi[2];
      // Za pridjeve/priloge tražimo pozitiv
      if (stupanj && stupanj !== 'poz') return false;
      return lema === rijec;
    });
  }

  /** Igriva = postoji u bazi, pripada dopuštenoj vrsti i nijedna njena grupa nije potrošena (RS-28/RS-29). */
  function jeIgriva(
    rijec: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): boolean {
    if (!jePostojecaRijec(rijec)) return false;
    const grupe = rijecGrupe.get(rijec);
    if (grupe === undefined) return false;

    if (minDuljinaRijeci && minDuljinaRijeci > 0 && rijec.length < minDuljinaRijeci) {
      return false;
    }

    if (dopusteneVrste) {
      const v = vrsteZa(rijec);
      if (v.length > 0 && !v.some((vrsta) => dopusteneVrste.has(vrsta))) return false;
    }

    if (samoOsnovniOblici && !jeOsnovniOblik(rijec)) {
      return false;
    }

    if (typeof grupe === 'string') return !iskoristeneGrupe.has(grupe);
    return grupe.every((grupa) => !iskoristeneGrupe.has(grupa));
  }

  function postojeRijeciNa(dvaGrafema: string): boolean {
    const lista = poPrefiksu.get(dvaGrafema);
    if (!lista) return false;
    for (const rijec of lista) {
      if (jePostojecaRijec(rijec)) return true;
    }
    return false;
  }

  /** Jedan prolaz po `poPrefiksu`: prva igriva → null; inače baza vs. iskorišteno. */
  function stanjePrefiksaJedanProlaz(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): RazlogMrtvihSlova | null {
    const lista = poPrefiksu.get(dvaGrafema);
    if (!lista) return 'mrtva_slova_baza';
    let vidjenaPostojeca = false;
    for (const rijec of lista) {
      if (jePostojecaRijec(rijec)) vidjenaPostojeca = true;
      if (jeIgriva(rijec, iskoristeneGrupe, dopusteneVrste, samoOsnovniOblici, minDuljinaRijeci)) {
        return null;
      }
    }
    return vidjenaPostojeca ? 'mrtva_slova_iskoristeno' : 'mrtva_slova_baza';
  }

  function stanjePrefiksa(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): RazlogMrtvihSlova | null {
    return stanjePrefiksaJedanProlaz(
      dvaGrafema,
      iskoristeneGrupe,
      dopusteneVrste,
      samoOsnovniOblici,
      minDuljinaRijeci,
    );
  }

  async function imaSlobodnuRijecNaNastavivo(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    predaj: () => Promise<void>,
    aktivan: () => boolean,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): Promise<boolean | 'otkazano'> {
    const lista = poPrefiksu.get(dvaGrafema);
    if (!lista) return false;
    let n = 0;
    let pocetakSlicea = performance.now();
    for (const rijec of lista) {
      n += 1;
      if (jeIgriva(rijec, iskoristeneGrupe, dopusteneVrste, samoOsnovniOblici, minDuljinaRijeci)) {
        return true;
      }
      const budzetIstekao = performance.now() - pocetakSlicea >= BUDZET_SLICE_MS;
      if (n % CHECKPOINT_ZAPISA === 0 || budzetIstekao) {
        await predaj();
        pocetakSlicea = performance.now();
        if (!aktivan()) return 'otkazano';
      }
    }
    return false;
  }

  function imaSlobodnuRijecNa(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): boolean {
    const lista = poPrefiksu.get(dvaGrafema);
    if (!lista) return false;
    for (const rijec of lista) {
      if (jeIgriva(rijec, iskoristeneGrupe, dopusteneVrste, samoOsnovniOblici, minDuljinaRijeci)) return true;
    }
    return false;
  }

  function* igriviKandidati(
    dvaGrafema: string,
    iskoristeneGrupe: ReadonlySet<string>,
    dopusteneVrste?: ReadonlySet<VrstaRijeci>,
    samoOsnovniOblici?: boolean,
    minDuljinaRijeci?: number,
  ): Generator<string> {
    const lista = poPrefiksu.get(dvaGrafema);
    if (!lista) return;
    for (const rijec of lista) {
      if (jeIgriva(rijec, iskoristeneGrupe, dopusteneVrste, samoOsnovniOblici, minDuljinaRijeci)) yield rijec;
    }
  }

  function ukloniOblikIzMemorije(rijec: string): void {
    const grupe = grupeZa(rijec);
    const vrste = vrsteZa(rijec);
    const frekvencija = rijecFrekvencija.get(rijec) ?? 0;
    if (!rijecGrupe.has(rijec)) return;

    ukloniKolekcijskeKljuceve(grupe, vrste);
    ukloniRijetkostIDuljinu(rijec, grupe, frekvencija);

    rijecGrupe.delete(rijec);
    rijecFrekvencija.delete(rijec);
    rijecVrste.delete(rijec);
    skupVlastitihImena.delete(rijec);
    const prefiks = prvaDva(rijec);
    const lista = poPrefiksu.get(prefiks);
    if (lista) {
      const nova = lista.filter((r) => r !== rijec);
      if (nova.length === 0) poPrefiksu.delete(prefiks);
      else poPrefiksu.set(prefiks, nova);
    }
    pocetneImenickeRijeci = pocetneImenickeRijeci.filter((r) => r !== rijec);
    if (vrste.length > 0) {
      const mapa = new Map(kategorije.map((k) => [k.vrsta, k.brojOblika]));
      for (const vrsta of vrste) {
        const trenutno = mapa.get(vrsta) ?? 0;
        if (trenutno <= 1) mapa.delete(vrsta);
        else mapa.set(vrsta, trenutno - 1);
      }
      kategorije = [...mapa.entries()]
        .map(([vrsta, brojOblika]) => ({ vrsta, brojOblika }))
        .sort((a, b) => b.brojOblika - a.brojOblika);
    }
  }

  function primijeniUklanjanje(rijecUlaz: string): void {
    primijeniUklanjanja([rijecUlaz]);
  }

  function primijeniUklanjanja(rijeciUlaz: readonly string[]): void {
    let bilo = false;
    const uklonjene = new Set<string>();
    for (const rijecUlaz of rijeciUlaz) {
      const rijec = rijecUlaz.normalize('NFC').trim().toLowerCase();
      if (!rijecGrupe.has(rijec)) continue;
      ukloniOblikIzMemorije(rijec);
      uklonjene.add(rijec);
      bilo = true;
    }
    if (!bilo) return;
    osvjeziIzvedeneBrojace();
    verzija += 1;
    upraviteljRepertoara.filtrirajUklonjene(uklonjene, verzija);
    zakaziObnovuRepertoara();
    ocistiMemorijuNajopasnijihRijeci();
  }

  function primijeniUbaci(zapis: {
    rijec: string;
    prvaDva: string;
    vrste: readonly VrstaRijeci[];
    grupe: readonly string[];
    frekvencija?: number;
  }): void {
    const rijec = zapis.rijec.normalize('NFC').trim().toLowerCase();
    if (rijecGrupe.has(rijec)) ukloniOblikIzMemorije(rijec);

    const grupe = [...zapis.grupe];
    const vrste = [...zapis.vrste];
    const frekvencija = zapis.frekvencija ?? 0;
    rijecGrupe.set(rijec, grupe.length === 1 ? grupe[0]! : grupe);
    rijecFrekvencija.set(rijec, frekvencija);
    rijecVrste.set(rijec, vrste.length === 1 ? vrste[0]! : vrste);
    if (vrste.includes('vlastito_ime')) skupVlastitihImena.add(rijec);
    else skupVlastitihImena.delete(rijec);

    const prefiks = zapis.prvaDva.normalize('NFC').toLowerCase();
    const lista = poPrefiksu.get(prefiks);
    if (lista) {
      if (!lista.includes(rijec)) lista.push(rijec);
    } else {
      poPrefiksu.set(prefiks, [rijec]);
    }

    if (rijec.length < 6 && grupe.includes(`imenica:${rijec}`) && !pocetneImenickeRijeci.includes(rijec)) {
      pocetneImenickeRijeci.push(rijec);
    }

    dodajKolekcijskeKljuceve(grupe, vrste);
    dodajRijetkostIDuljinu(rijec, grupe, frekvencija);

    const mapa = new Map(kategorije.map((k) => [k.vrsta, k.brojOblika]));
    for (const vrsta of vrste) {
      mapa.set(vrsta, (mapa.get(vrsta) ?? 0) + 1);
    }
    kategorije = [...mapa.entries()]
      .map(([vrsta, brojOblika]) => ({ vrsta, brojOblika }))
      .sort((a, b) => b.brojOblika - a.brojOblika);
    osvjeziIzvedeneBrojace();
    verzija += 1;
    zakaziObnovuRepertoara();
    ocistiMemorijuNajopasnijihRijeci();
  }

  await ucitaj();

  return {
    brojRijeci: () => rijecGrupe.size,
    brojKolekcijskihGrupa: () => brojKolekcijskih,
    brojKolekcijskihGrupaPoVrsti: () => new Map(kolekcijskihPoVrsti),
    brojKolekcijskihGrupaZaVrste: (vrste) => new Set(vrste.flatMap((vrsta) => [...(kolekcijskihKljuceviPoVrsti.get(vrsta) ?? [])])).size,
    brojDugihOblika: () => brojDugih,
    brojRijetkihOblika: () => brojRijetkih,
    brojDugihOblikaPoTieru: () => [...brojDugihPoTieru],
    brojRijetkihOblikaPoTieru: () => [...brojRijetkihPoTieru],
    brojPoKategoriji: () => kategorije,
    ciljeviRijeci: () => ciljevi,
    jePostojecaRijec,
    jeVlastitoIme,
    grupeZa,
    frekvencijaZa,
    vrsteZa,
    jeOsnovniOblik,
    jeIgrivaRijec: jeIgriva,
    postojeRijeciNa,
    stanjePrefiksa,
    imaSlobodnuRijecNa,
    imaSlobodnuRijecNaNastavivo,
    igriviKandidati,
    verzijaRjecnika: () => verzija,
    nasumicnaPocetnaRijec: (iskoristeneGrupe, dopusteneVrste, samoOsnovniOblici, minDuljinaRijeci) => {
      const jeIgrivaPocetna = (rijec: string, potroseneGrupe: ReadonlySet<string>, vrste?: ReadonlySet<VrstaRijeci>) =>
        jeIgriva(rijec, potroseneGrupe, vrste, samoOsnovniOblici, minDuljinaRijeci);
      const imaSlobodanNastavak = (rijec: string) => {
        const nakonOdabira = new Set(iskoristeneGrupe);
        for (const grupa of grupeZa(rijec)) nakonOdabira.add(grupa);
        return imaSlobodnuRijecNa(zadnjaDva(rijec), nakonOdabira, dopusteneVrste, samoOsnovniOblici, minDuljinaRijeci);
      };

      // Put 1: odobreni (sigurni) skup — 2-ply; kandidati na „ka” se preskaču.
      const sigurnaRijec = odaberiSigurnuPocetnuRijec({
        iskoristeneGrupe,
        dopusteneVrste,
        kandidati: sigurnePocetneRijeci,
        grupeZa,
        vrsteZa,
        rijeciNa: (prefiks) => poPrefiksu.get(prefiks) ?? [],
        jeIgriva: jeIgrivaPocetna,
      });
      if (sigurnaRijec) return { rijec: sigurnaRijec, izvor: 'sigurni_skup' };

      // Put 2: rezervni imenički (kratke imenice).
      if (!dopusteneVrste || dopusteneVrste.has('imenica')) {
        const rezervnaImenica = odaberiRezervnuPocetnuRijec({
          kandidati: pocetneImenickeRijeci,
          iskoristeneGrupe,
          dopusteneVrste,
          jeIgriva: jeIgrivaPocetna,
          imaSlobodanNastavak,
        });
        if (rezervnaImenica) return { rijec: rezervnaImenica, izvor: 'rezervni_odabir' };
      }

      // Put 3: rezervni kratki — iteracija po mapi (bez kopiranja ~1,2 M ključeva).
      for (const [rijec] of rijecGrupe) {
        if (rijec.length >= 6) continue;
        if (!nijeSistemskoOtvaranjeNaKa(rijec)) continue;
        if (!jeIgrivaPocetna(rijec, iskoristeneGrupe, dopusteneVrste)) continue;
        if (!imaSlobodanNastavak(rijec)) continue;
        return { rijec, izvor: 'rezervni_odabir' };
      }

      return null;
    },
    repertoarBotova: () => upraviteljRepertoara.dohvati(),
    verzijaRepertoara: () => upraviteljRepertoara.verzija(),
    indeksSigurnostiPocetnika: () => indeksSigurnosti,
    pooloviBotova: () => upraviteljPoolova.dohvati(),
    verzijaPoolova: () => upraviteljPoolova.verzija(),
    obnoviPoolove: obnoviPooloveIzBaze,
    prefiksiRjecnika: () => [...poPrefiksu.keys()],
    rijeciNaPrefiksu: (prefiks: string) => poPrefiksu.get(prefiks) ?? [],
    ponovoUcitaj: ucitaj,
    primijeniUbaci,
    primijeniUklanjanje,
    primijeniUklanjanja,
    popisSigurnihPocetnih: () => sigurnePocetneRijeci,
    jeUSigurnomSkupu: (rijec) => sigurnePocetneRijeci.includes(rijec.normalize('NFC').trim().toLowerCase()),
    dodajUSigurniSkupMemoriju: (rijec) => {
      const normalizirana = rijec.normalize('NFC').trim().toLowerCase();
      // Runtime skip: ne dodaj u memoriju ako završava na „ka” (admin put već odbija).
      if (!nijeSistemskoOtvaranjeNaKa(normalizirana)) return;
      if (!sigurnePocetneRijeci.includes(normalizirana)) {
        sigurnePocetneRijeci = [...sigurnePocetneRijeci, normalizirana].sort((a, b) => a.localeCompare(b, 'hr'));
      }
    },
    ukloniIzSigurnogSkupaMemoriju: (rijec) => {
      const normalizirana = rijec.normalize('NFC').trim().toLowerCase();
      sigurnePocetneRijeci = sigurnePocetneRijeci.filter((r) => r !== normalizirana);
    },
  };
}
