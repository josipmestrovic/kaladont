/**
 * Red osobnih obavijesti o otključanim dostignućima.
 * Vuče nepročitane na ulazu, reconnectu i povratku na karticu, te sluša socket.
 * C07: tijekom mobilnog gameplaya potisni prolazni prikaz bez lažnog ACK-a.
 */
import type { NovostiDostignuca, ObavijestOtkljucanogDostignuca } from 'zajednicko';
import { api } from './api.js';
import { pustiAudio } from './audio-manager.js';
import { jeRegistriranKorisnik } from './identitet.js';
import {
  odbaciRedDostignucaBezAck,
  odlukaUbacajaDostignuca,
} from './obavijesti-dostignuca-c07.js';
import {
  jeKontekstProlaznihEfekataPotvrdjen,
  jePotiskivanjeProlaznihEfekata,
  pretplatiPromjenuPotiskivanjaProlaznihEfekata,
  type PromjenaPotiskivanjaProlaznihEfekata,
} from './prolazni-efekti-gameplay.js';
import { dohvatiSocket } from './socket.js';

const MAKSIMALNO_VIDLJIVIH = 3;
const TRAJANJE_MS = 4500;

let stavke = $state<ObavijestOtkljucanogDostignuca[]>([]);
const poznati = new Set<string>();
const potvrdeni = new Set<string>();
let red: ObavijestOtkljucanogDostignuca[] = [];
let pokrenuto = false;
let ucitavanje: Promise<void> | null = null;
let odjavaPotiskivanja: (() => void) | null = null;

export function dohvatiRedDostignuca() {
  return {
    get stavke() {
      return stavke;
    },
  };
}

/** Test-only uvid u internu (poznati / red / potvrdeni). */
export function dohvatiStanjeDostignucaZaTest() {
  return {
    stavke: [...stavke],
    red: [...red],
    poznati: new Set(poznati),
    potvrdeni: new Set(potvrdeni),
  };
}

function jePutanjaPartije(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.pathname.startsWith('/partija/');
}

/**
 * Cold-open race: GET/socket mogu stići prije page flaga.
 * Hold u redu bez prikaza dok page ne potvrdi poznati kontekst.
 */
function cekamoPotvrduMobilnogKontekstaNaPartiji(): boolean {
  if (!jePutanjaPartije()) return false;
  return !jeKontekstProlaznihEfekataPotvrdjen();
}

/** Ne promoviraj held stavke dok čekamo potvrdu ili dok traje potiskivanje. */
function smijePromoviratiIzReda(): boolean {
  if (jePotiskivanjeProlaznihEfekata()) return false;
  if (cekamoPotvrduMobilnogKontekstaNaPartiji()) return false;
  return true;
}

function prikaziJos(): boolean {
  if (!smijePromoviratiIzReda()) return false;
  const prije = stavke.length;
  while (stavke.length < MAKSIMALNO_VIDLJIVIH && red.length > 0) {
    const sljedeca = red.shift();
    if (!sljedeca) break;
    stavke = [...stavke, sljedeca];
    void potvrdi([sljedeca.id]);
    window.setTimeout(() => zatvoriDostignuce(sljedeca.id), TRAJANJE_MS);
  }
  return stavke.length > prije;
}

function primijeniOdbacivanje(ulaz: { ukloniVidljive: boolean }): void {
  const iduci = odbaciRedDostignucaBezAck(
    { poznati, red, stavke },
    { ukloniVidljive: ulaz.ukloniVidljive },
  );
  poznati.clear();
  for (const id of iduci.poznati) poznati.add(id);
  red = iduci.red;
  if (ulaz.ukloniVidljive) stavke = [];
}

/**
 * Ulazak u potiskivanje: isprazni red i vidljive popupove bez ACK-a.
 * Već poslane potvrde (potvrdeni) ostaju.
 */
export function odbaciNeprikazanoBezAck(ulaz: { ukloniVidljive?: boolean } = {}): void {
  primijeniOdbacivanje({ ukloniVidljive: ulaz.ukloniVidljive === true });
}

/** Desktop potvrda / izlazak iz holda — nastavi normalni prikaz. */
export function nastaviPrikazDostignucaNakonPotvrde(): void {
  if (!smijePromoviratiIzReda()) return;
  if (prikaziJos()) pustiAudio('dostignuce-otkljucano');
}

export function primijeniPotiskivanjeDostignuca(): void {
  odbaciNeprikazanoBezAck({ ukloniVidljive: true });
}

export function ubaciObavijestiDostignuca(nove: readonly ObavijestOtkljucanogDostignuca[]): void {
  const odluka = odlukaUbacajaDostignuca({
    nove,
    poznati,
    potiskivanje: jePotiskivanjeProlaznihEfekata(),
    cekamoPotvrduNaPartiji: cekamoPotvrduMobilnogKontekstaNaPartiji(),
  });
  if (odluka.vrsta === 'preskoci') return;
  if (odluka.vrsta === 'potisni') {
    for (const id of odluka.poznatiIds) poznati.add(id);
    return;
  }
  for (const obavijest of odluka.svjeze) poznati.add(obavijest.id);
  red.push(...odluka.svjeze);
  if (odluka.vrsta === 'hold') return;
  if (prikaziJos()) pustiAudio('dostignuce-otkljucano');
}

export function zatvoriDostignuce(id: string): void {
  if (!stavke.some((stavka) => stavka.id === id)) return;
  stavke = stavke.filter((stavka) => stavka.id !== id);
  if (!smijePromoviratiIzReda()) return;
  prikaziJos();
}

export function ocistiObavijestiDostignuca(): void {
  poznati.clear();
  potvrdeni.clear();
  red = [];
  stavke = [];
}

async function potvrdi(ids: string[]): Promise<void> {
  const nepotvrdene = ids.filter((id) => !potvrdeni.has(id));
  if (nepotvrdene.length === 0) return;
  for (const id of nepotvrdene) potvrdeni.add(id);
  try {
    await api('/dostignuca/obavijesti/potvrdi', {
      method: 'POST',
      body: JSON.stringify({ ids: nepotvrdene }),
    });
  } catch {
    for (const id of nepotvrdene) potvrdeni.delete(id);
  }
}

async function ucitajNepotvrdene(): Promise<void> {
  if (!jeRegistriranKorisnik()) return;
  if (ucitavanje) return ucitavanje;
  ucitavanje = (async () => {
    try {
      const odgovor = await api<{ ok: true; obavijesti: ObavijestOtkljucanogDostignuca[] }>('/dostignuca/obavijesti');
      ubaciObavijestiDostignuca(odgovor.obavijesti);
      // ACK samo za stvarno prikazane stavke — nikad za hold/potisnuto.
      const nepotvrdeneNaEkranu = stavke.filter((stavka) => !potvrdeni.has(stavka.id)).map((stavka) => stavka.id);
      if (nepotvrdeneNaEkranu.length > 0) await potvrdi(nepotvrdeneNaEkranu);
    } catch {
      // Igra radi i bez pinga; sljedeći reconnect ili vidljivost pokušava ponovo.
    } finally {
      ucitavanje = null;
    }
  })();
  return ucitavanje;
}

function naPromjenuPotiskivanja(ulaz: PromjenaPotiskivanjaProlaznihEfekata): void {
  if (ulaz.aktivan) {
    primijeniPotiskivanjeDostignuca();
    return;
  }
  if (ulaz.napustanje) {
    if (ulaz.bioAktivan || !ulaz.bioPotvrdjen) {
      // Mobilni gameplay ili cold-open hold → poznati bez ACK-a.
      odbaciNeprikazanoBezAck({ ukloniVidljive: false });
      return;
    }
    // Potvrđeni desktop: flush reda u prikaz (+ ACK), ne gubi sesiju u poznati.
    nastaviPrikazDostignucaNakonPotvrde();
    return;
  }
  if (ulaz.bioAktivan) {
    // Izlazak iz potiskivanja (effect re-run): ne briši poznati; red je prazan.
    return;
  }
  if (ulaz.prvaPotvrda) {
    // Page potvrdio desktop (hold → prikaz).
    nastaviPrikazDostignucaNakonPotvrde();
  }
}

export function pokreniObavijestiDostignuca(): () => void {
  if (typeof window === 'undefined' || pokrenuto) return () => {};
  pokrenuto = true;

  const socket = dohvatiSocket();
  const naNovosti = (payload: NovostiDostignuca) => ubaciObavijestiDostignuca(payload.obavijesti ?? []);
  const naSpoj = () => { void ucitajNepotvrdene(); };
  const naVidljivost = () => {
    if (document.visibilityState === 'visible') void ucitajNepotvrdene();
  };
  const naIdentitet = () => {
    ocistiObavijestiDostignuca();
    void ucitajNepotvrdene();
  };

  socket.on('dostignuca:novosti', naNovosti);
  socket.on('connect', naSpoj);
  document.addEventListener('visibilitychange', naVidljivost);
  window.addEventListener('kaladont:identitet-promijenjen', naIdentitet);
  odjavaPotiskivanja = pretplatiPromjenuPotiskivanjaProlaznihEfekata(naPromjenuPotiskivanja);
  void ucitajNepotvrdene();

  return () => {
    socket.off('dostignuca:novosti', naNovosti);
    socket.off('connect', naSpoj);
    document.removeEventListener('visibilitychange', naVidljivost);
    window.removeEventListener('kaladont:identitet-promijenjen', naIdentitet);
    odjavaPotiskivanja?.();
    odjavaPotiskivanja = null;
    ocistiObavijestiDostignuca();
    pokrenuto = false;
  };
}
