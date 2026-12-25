/**
 * Popuna javnog reda botovima (ADR-017, docs/02-pravila-igre/botovi.md).
 * Polazište je `usaoU` najstarijeg čovjeka; pragovi su kumulativni (1/2/3 bota), ograničeni
 * praznim mjestima i fondom. Nova partija nikad ne nastaje bez barem jednog čovjeka.
 */
import type { RezultatPokretanja } from '../igra/politika-ucinka.js';
import type { FondBotova, Rezervacija } from '../bot/fond.js';
import type { RedCekanja, StavkaReda } from './red-cekanja.js';

/** Pragovi po veličini stola (ne po ključu reda). Brza igra (Troboj): fiksno 10/20 s. */
export const PRAGOVI_POPUNE_MS: Record<'dva_igraca' | 'tri_igraca' | 'cetiri_igraca', readonly number[]> = {
  dva_igraca: [30_000],
  tri_igraca: [10_000, 20_000],
  cetiri_igraca: [20_000, 30_000, 40_000],
};

export function pragoviPopuneZaOkruzenje(okruzenje: string, brziRazvoj = true): typeof PRAGOVI_POPUNE_MS {
  return okruzenje === 'development' && brziRazvoj
    ? { dva_igraca: [1_000], tri_igraca: [1_000, 1_000], cetiri_igraca: [1_000, 1_000, 1_000] }
    : PRAGOVI_POPUNE_MS;
}

export function dopustenoBotova(najstarijiUsaoU: number, sada: number, pragovi: readonly number[]): number {
  const proteklo = sada - najstarijiUsaoU;
  return pragovi.filter((prag) => proteklo >= prag).length;
}

export function sljedeciPragMs(najstarijiUsaoU: number, sada: number, pragovi: readonly number[]): number | null {
  const proteklo = sada - najstarijiUsaoU;
  const prag = pragovi.find((kandidat) => kandidat > proteklo);
  return prag === undefined ? null : najstarijiUsaoU + prag - sada;
}

export type IshodPopuneOdmah =
  | 'pokrenuto'
  | 'nije_sam'
  | 'nema_ljudi'
  | 'onemoguceno'
  | 'nema_botova'
  | 'u_tijeku';

export interface PrikazCekaonicePopune {
  brojLjudi: number;
  smijePopunitiBotovima: boolean;
  /** true dok je popuna uključena i stol još nije pun / u pokretanju. */
  popunaOmogucena: boolean;
  najstarijiUsaoUMs: number | null;
  sljedeciBotUlazMs: number | null;
  cekaSlobodnogBota: boolean;
}

export interface OvisnostiPopune {
  red: RedCekanja;
  fond: FondBotova;
  velicinaStola: number;
  /**
   * Jedinstveni ID rezervacijske grupe po ključu reda (PR06).
   * Bez toga bi tri reda iste veličine dijelila `popuna-3` i bot bi mogao biti rezerviran dvostruko.
   */
  grupaId?: string;
  pragoviMs: readonly number[];
  odstupanjaMs?: readonly number[];
  dohvatiRaspored?: () => { pragoviMs: readonly number[]; odstupanjaMs?: readonly number[] };
  rng?: () => number;
  omogucena: () => boolean;
  /** Pokreće stol ljudi + botova; vraća rezultat motora. */
  pokreniStol: (stol: StavkaReda[]) => Promise<RezultatPokretanja>;
  /** Bot je još vezan uz partiju (igra ili se rezultat sprema). */
  botJeZauzet: (igracId: string) => boolean;
  naPromjenu?: () => void;
  sada?: () => number;
  zakazi?: (posao: () => void, ms: number) => NodeJS.Timeout;
  otkazi?: (handle: NodeJS.Timeout) => void;
}

export class PopunaReda {
  private rezervacije: Rezervacija[] = [];
  private timer: NodeJS.Timeout | null = null;
  private pokretanjeUTijeku = false;
  private readonly grupaId: string;
  private readonly sada: () => number;
  private readonly zakazi: (posao: () => void, ms: number) => NodeJS.Timeout;
  private readonly otkazi: (handle: NodeJS.Timeout) => void;
  private brojacGrupa = 0;
  private pragoviEpizode: number[] | null = null;

  constructor(private readonly ovisnosti: OvisnostiPopune) {
    this.grupaId = ovisnosti.grupaId ?? `popuna-${ovisnosti.velicinaStola}`;
    this.sada = ovisnosti.sada ?? Date.now;
    this.zakazi = ovisnosti.zakazi ?? ((posao, ms) => setTimeout(posao, ms));
    this.otkazi = ovisnosti.otkazi ?? ((handle) => clearTimeout(handle));
  }

  /** Rezervirani botovi kao sudionici koji čekaju, za prikaz u čekaonici. */
  rezerviraniBotovi(): StavkaReda[] {
    return this.rezervacije.map((rezervacija) => this.ovisnosti.fond.stavkaReda(rezervacija.igracId));
  }

  jePokretanjeUTijeku(): boolean {
    return this.pokretanjeUTijeku;
  }

  /** Read-only snimka za čekaonicu; ne mijenja rezervacije ni timere. */
  prikazCekaonice(): PrikazCekaonicePopune {
    const ljudi = this.ovisnosti.red.stanje().filter((stavka) => stavka.upravljac !== 'bot');
    const brojLjudi = ljudi.length;
    if (brojLjudi === 0) {
      return {
        brojLjudi,
        smijePopunitiBotovima: false,
        popunaOmogucena: false,
        najstarijiUsaoUMs: null,
        sljedeciBotUlazMs: null,
        cekaSlobodnogBota: false,
      };
    }
    const najstarijiUsaoUMs = Math.min(...ljudi.map((stavka) => stavka.usaoU));
    const nedostaje = Math.max(0, this.ovisnosti.velicinaStola - brojLjudi);
    const slobodni = this.ovisnosti.fond.stanje().slobodni;
    const popunaOmogucena = this.ovisnosti.omogucena() && nedostaje > 0 && !this.pokretanjeUTijeku;
    const mozePopunitiOdmah =
      brojLjudi === 1
      && popunaOmogucena
      && this.rezervacije.length + slobodni >= nedostaje;
    if (!popunaOmogucena) {
      return {
        brojLjudi,
        smijePopunitiBotovima: mozePopunitiOdmah,
        popunaOmogucena,
        najstarijiUsaoUMs,
        sljedeciBotUlazMs: null,
        cekaSlobodnogBota: false,
      };
    }
    const pragovi = this.pragoviEpizode
      ?? (this.ovisnosti.dohvatiRaspored?.() ?? this.ovisnosti).pragoviMs;
    const sada = this.sada();
    const zaKoliko = sljedeciPragMs(najstarijiUsaoUMs, sada, pragovi);
    const dopusteno = Math.min(nedostaje, dopustenoBotova(najstarijiUsaoUMs, sada, pragovi));
    const cekaSlobodnogBota =
      this.rezervacije.length < nedostaje
      && dopusteno > this.rezervacije.length
      && slobodni === 0;
    return {
      brojLjudi,
      smijePopunitiBotovima: mozePopunitiOdmah,
      popunaOmogucena,
      najstarijiUsaoUMs,
      sljedeciBotUlazMs: cekaSlobodnogBota || zaKoliko === null ? null : sada + zaKoliko,
      cekaSlobodnogBota,
    };
  }

  /**
   * Odmah popuni preostala mjesta botovima. Dopušteno samo uz točno jednog čovjeka.
   * Cijeli kritični dio je sinkron: nema `await` između čitanja broja ljudi i pokretanja stola.
   */
  popuniOdmah(): IshodPopuneOdmah {
    if (this.pokretanjeUTijeku) return 'u_tijeku';
    if (!this.ovisnosti.omogucena()) return 'onemoguceno';
    const ljudi = this.ovisnosti.red.stanje().filter((stavka) => stavka.upravljac !== 'bot');
    if (ljudi.length === 0) return 'nema_ljudi';
    if (ljudi.length !== 1) return 'nije_sam';

    this.otkaziTimer();
    const covjek = ljudi[0]!;
    const nedostaje = Math.max(0, this.ovisnosti.velicinaStola - 1);
    const pocetniBrojRezervacija = this.rezervacije.length;
    while (this.rezervacije.length < nedostaje) {
      const rezervacija = this.ovisnosti.fond.rezerviraj(this.grupaId, [covjek.igracId]);
      if (!rezervacija) {
        while (this.rezervacije.length > pocetniBrojRezervacija) {
          const visak = this.rezervacije.pop()!;
          this.ovisnosti.fond.oslobodi(visak);
        }
        this.osvjezi();
        return 'nema_botova';
      }
      this.rezervacije.push(rezervacija);
    }
    this.pokreni([covjek]);
    return 'pokrenuto';
  }

  /** Ponovno izračunaj rokove i rezervacije; zvati pri ulasku, izlasku, isteku praga i oslobađanju bota. */
  osvjezi(): void {
    this.otkaziTimer();
    this.oslobodiZauzeteNakonPartije();
    if (this.pokretanjeUTijeku) return;
    const ljudi = this.ovisnosti.red.stanje().filter((stavka) => stavka.upravljac !== 'bot');
    if (ljudi.length === 0 || !this.ovisnosti.omogucena()) {
      if (ljudi.length === 0) this.pragoviEpizode = null;
      this.oslobodiSve();
      this.ovisnosti.naPromjenu?.();
      return;
    }

    const sada = this.sada();
    for (let indeks = this.rezervacije.length - 1; indeks >= 0; indeks -= 1) {
      const rezervacija = this.rezervacije[indeks]!;
      if (this.ovisnosti.fond.jeAktivan(rezervacija.igracId)) continue;
      this.rezervacije.splice(indeks, 1);
      this.ovisnosti.fond.oslobodi(rezervacija);
    }
    if (this.pragoviEpizode === null) {
      const raspored = this.ovisnosti.dohvatiRaspored?.() ?? this.ovisnosti;
      this.pragoviEpizode = raspored.pragoviMs.map((prag, indeks) => {
        const odstupanje = raspored.odstupanjaMs?.[indeks] ?? 0;
        return Math.max(0, prag + ((this.ovisnosti.rng ?? Math.random)() * 2 - 1) * odstupanje);
      }).sort((prvi, drugi) => prvi - drugi);
    }
    const najstariji = Math.min(...ljudi.map((stavka) => stavka.usaoU));
    const nedostaje = Math.max(0, this.ovisnosti.velicinaStola - ljudi.length);
    const dopusteno = Math.min(nedostaje, dopustenoBotova(najstariji, sada, this.pragoviEpizode));

    while (this.rezervacije.length > dopusteno) {
      const visak = this.rezervacije.pop()!;
      this.ovisnosti.fond.oslobodi(visak);
    }
    while (this.rezervacije.length < dopusteno) {
      const rezervacija = this.ovisnosti.fond.rezerviraj(this.grupaId, ljudi.map((covjek) => covjek.igracId));
      if (!rezervacija) break; // fond iscrpljen: čeka se čovjek ili oslobađanje bota
      this.rezervacije.push(rezervacija);
    }

    if (this.rezervacije.length > 0 && ljudi.length + this.rezervacije.length >= this.ovisnosti.velicinaStola) {
      this.ovisnosti.naPromjenu?.();
      this.pokreni(ljudi.slice(0, this.ovisnosti.velicinaStola - this.rezervacije.length));
      return;
    }

    const zaKoliko = sljedeciPragMs(najstariji, sada, this.pragoviEpizode);
    if (zaKoliko !== null && dopusteno < nedostaje) {
      this.timer = this.zakazi(() => {
        this.timer = null;
        this.osvjezi();
      }, Math.max(0, zaKoliko));
    }
    this.ovisnosti.naPromjenu?.();
  }

  zaustavi(): void {
    this.otkaziTimer();
    this.oslobodiSve();
  }

  private pokreni(ljudi: StavkaReda[]): void {
    this.pragoviEpizode = null;
    const rezervacije = this.rezervacije;
    this.rezervacije = [];
    this.brojacGrupa += 1;
    for (const covjek of ljudi) this.ovisnosti.red.izadji(covjek.igracId);
    for (const rezervacija of rezervacije) this.ovisnosti.fond.oznaci(rezervacija, 'pokretanje');
    const stol = [...ljudi, ...rezervacije.map((rezervacija) => this.ovisnosti.fond.stavkaReda(rezervacija.igracId))];
    this.pokretanjeUTijeku = true;
    this.ovisnosti.naPromjenu?.();
    void this.ovisnosti.pokreniStol(stol)
      .then((rezultat) => {
        if (rezultat === 'pokrenuta') {
          for (const rezervacija of rezervacije) this.ovisnosti.fond.oznaci(rezervacija, 'u_partiji');
        } else {
          for (const rezervacija of rezervacije) this.ovisnosti.fond.oslobodi(rezervacija);
        }
      }, () => {
        for (const rezervacija of rezervacije) this.ovisnosti.fond.oslobodi(rezervacija);
      })
      .finally(() => {
        this.pokretanjeUTijeku = false;
        this.osvjezi();
      });
  }

  private oslobodiZauzeteNakonPartije(): void {
    this.ovisnosti.fond.oslobodiZavrsene(this.ovisnosti.botJeZauzet);
  }

  private oslobodiSve(): void {
    for (const rezervacija of this.rezervacije) this.ovisnosti.fond.oslobodi(rezervacija);
    this.rezervacije = [];
  }

  private otkaziTimer(): void {
    if (!this.timer) return;
    this.otkazi(this.timer);
    this.timer = null;
  }
}
