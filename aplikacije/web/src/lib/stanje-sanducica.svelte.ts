/**
 * Trajni sandučic: sažetak, toast najava, ACK pročitano/najavljeno.
 * Postojeći toastovi dostignuća ostaju odvojeni.
 */
import { tekstSanducicToasta, type SanducicPorukaSazetak } from 'zajednicko';
import { api } from './api.js';
import { apiUrl } from './api-url.js';
import { dohvatiAuthToken, osigurajAuthToken } from './identitet.js';
import { dohvatiSocket } from './socket.js';

const TRAJANJE_TOASTA_MS = 6000;

let brojNeprocitanih = $state(0);
let zaNajavu = $state<SanducicPorukaSazetak[]>([]);
let toastPoruka = $state<string | null>(null);
let toastIds = $state<string[]>([]);
let toastAkcijaFokus = $state(false);
/** Monotono raste nakon uspješnog sažetka / čišćenja — signal za lokalne liste. */
let revizija = $state(0);
let ucitavanje: Promise<void> | null = null;
let trebaPonovnoUcitati = false;
let pokrenuto = false;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
let putanja = '/';
let zavrsniEkranAktivan = false;
/** Paketi već najavljeni lokalno u ovoj sesiji (prije ACK-a). */
const lokalnoNajavljeno = new Set<string>();

export function dohvatiStanjeSanducica() {
  return {
    get brojNeprocitanih() {
      return brojNeprocitanih;
    },
    get zaNajavu() {
      return zaNajavu;
    },
    get toastPoruka() {
      return toastPoruka;
    },
    get toastIds() {
      return toastIds;
    },
    get revizija() {
      return revizija;
    },
  };
}

export function postaviPutanjuSanducica(nova: string): void {
  putanja = nova;
  if (!smijeToastati()) {
    // Potisni vidljivi toast bez ACK-a — inače bi timer označio poruke najavljenima
    // i one bi nestale iz završnog sažetka.
    zatvoriToast(false, true);
  }
  void razmotriNajavu();
}

export function postaviZavrsniEkranSanducica(aktivan: boolean): void {
  if (zavrsniEkranAktivan === aktivan) return;
  zavrsniEkranAktivan = aktivan;
  if (aktivan) zatvoriToast(false, true);
  else void razmotriNajavu();
}

function smijeToastati(): boolean {
  if (zavrsniEkranAktivan) return false;
  if (putanja === '/red') return false;
  if (putanja.startsWith('/partija/')) return false;
  if (putanja === '/obavijesti') return false;
  return true;
}

function ocistiLokalno(): void {
  brojNeprocitanih = 0;
  zaNajavu = [];
  lokalnoNajavljeno.clear();
  trebaPonovnoUcitati = false;
  revizija += 1;
  zatvoriToast(false, true);
}

export function ocistiStanjeSanducica(): void {
  ocistiLokalno();
}

/** Na `/` sažetak dolazi iz GET /naslovnica/sazetak — ne dupliciraj GET /sanducic/sazetak. */
function trebaSamostalniSazetak(): boolean {
  return putanja !== '/';
}

/**
 * Hidracija iz `GET /naslovnica/sazetak` — izbjegava zasebni GET /sanducic/sazetak na naslovnici.
 */
export function primijeniSazetakSanducicaIzNaslovnice(ulaz: {
  brojNeprocitanih: number;
  zaNajavu: SanducicPorukaSazetak[];
}): void {
  brojNeprocitanih = ulaz.brojNeprocitanih;
  zaNajavu = ulaz.zaNajavu.filter((p) => !lokalnoNajavljeno.has(p.id));
  revizija += 1;
  void razmotriNajavu();
}

async function potvrdiNajavu(ids: string[]): Promise<void> {
  const svjeze = ids.filter((id) => !lokalnoNajavljeno.has(id));
  if (svjeze.length === 0) return;
  for (const id of svjeze) lokalnoNajavljeno.add(id);
  try {
    await api('/sanducic/najavi', {
      method: 'POST',
      body: JSON.stringify({ ids: svjeze }),
    });
    zaNajavu = zaNajavu.filter((p) => !svjeze.includes(p.id));
  } catch {
    for (const id of svjeze) lokalnoNajavljeno.delete(id);
  }
}

function zatvoriToast(potvrdi: boolean, forsiranje = false): void {
  if (!forsiranje && toastAkcijaFokus && potvrdi === false && toastPoruka) return;
  const ids = toastIds;
  toastPoruka = null;
  toastIds = [];
  toastAkcijaFokus = false;
  if (toastTimer !== null) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (potvrdi && ids.length > 0) void potvrdiNajavu(ids);
}

export function zatvoriSanducicToast(): void {
  zatvoriToast(true);
}

export function postaviFokusSanducicToasta(fokus: boolean): void {
  toastAkcijaFokus = fokus;
}

function pokaziToast(poruke: SanducicPorukaSazetak[]): void {
  if (poruke.length === 0) return;
  const ids = poruke.map((p) => p.id);
  toastIds = ids;
  toastPoruka = tekstSanducicToasta(ids.length);
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    if (!toastAkcijaFokus) zatvoriToast(true);
  }, TRAJANJE_TOASTA_MS);
}

async function razmotriNajavu(): Promise<void> {
  if (!smijeToastati()) return;
  const kandidati = zaNajavu.filter((p) => !lokalnoNajavljeno.has(p.id));
  if (kandidati.length === 0) return;
  if (toastPoruka) {
    // Proširi već otvoreni paket da ACK na zatvaranje pokrije i kasnije ID-eve.
    const poznati = new Set(toastIds);
    if (kandidati.every((p) => poznati.has(p.id)) && kandidati.length === toastIds.length) return;
    pokaziToast(kandidati);
    return;
  }
  pokaziToast(kandidati);
}

/** Broj za završni sažetak; ACK nakon prikaza. */
export function dohvatiBrojZaZavrsniSazetak(): number {
  return zaNajavu.filter((p) => !lokalnoNajavljeno.has(p.id)).length;
}

export async function potvrdiZavrsniSazetak(): Promise<void> {
  const ids = zaNajavu.filter((p) => !lokalnoNajavljeno.has(p.id)).map((p) => p.id);
  if (ids.length === 0) return;
  await potvrdiNajavu(ids);
}

export async function osvjeziSazetakSanducica(): Promise<void> {
  const token = await osigurajAuthToken();
  if (!token) {
    ocistiLokalno();
    return;
  }
  if (ucitavanje) {
    // Ne gubi događaje koji stignu usred GET-a — nakon završetka ponovi dohvat.
    trebaPonovnoUcitati = true;
    return ucitavanje;
  }

  ucitavanje = (async () => {
    do {
      trebaPonovnoUcitati = false;
      try {
        const odgovor = await api<{ ok: true; brojNeprocitanih: number; zaNajavu: SanducicPorukaSazetak[] }>(
          '/sanducic/sazetak',
        );
        brojNeprocitanih = odgovor.brojNeprocitanih;
        zaNajavu = odgovor.zaNajavu.filter((p) => !lokalnoNajavljeno.has(p.id));
        revizija += 1;
      } catch {
        // Sandučic nije kritičan za igru.
      }
    } while (trebaPonovnoUcitati);
    // Najavu tek nakon konačnog sažetka — inače prvi prolaz otvori toast, a kasniji ID-evi ostanu van ACK-a.
    await razmotriNajavu();
  })().finally(() => {
    ucitavanje = null;
    if (trebaPonovnoUcitati) void osvjeziSazetakSanducica();
  });

  return ucitavanje;
}

export async function oznaciSanducicProcitane(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await api('/sanducic/procitano', {
    method: 'POST',
    body: JSON.stringify({ ids }),
  });
  for (const id of ids) lokalnoNajavljeno.add(id);
  await osvjeziSazetakSanducica();
}

export async function oznaciSavSanducicProcitanim(
  doAt = new Date(),
  opcije?: { keepalive?: boolean },
): Promise<void> {
  // onDestroy/unload: ne awaitaj osigurajAuthToken — inače fetch nikad ne krene.
  if (opcije?.keepalive) {
    const token = dohvatiAuthToken();
    if (!token) return;
    void fetch(apiUrl('/sanducic/procitano-sve'), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ doAt: doAt.toISOString() }),
      keepalive: true,
    });
    // SPA izlazak: optimistično makni badge; socket/sazetak potvrđuje.
    brojNeprocitanih = 0;
    revizija += 1;
    void osvjeziSazetakSanducica();
    return;
  }
  await api('/sanducic/procitano-sve', {
    method: 'POST',
    body: JSON.stringify({ doAt: doAt.toISOString() }),
  });
  await osvjeziSazetakSanducica();
}

export async function obrisiSavSanducic(): Promise<void> {
  await api('/sanducic/obrisi-sve', { method: 'POST', body: '{}' });
  ocistiLokalno();
  await osvjeziSazetakSanducica();
}

export function pokreniSanducic(): () => void {
  if (typeof window === 'undefined' || pokrenuto) return () => {};
  pokrenuto = true;
  putanja = window.location.pathname;

  const socket = dohvatiSocket();
  // Prvi connect ne smije duplicirati bootstrap; reconnect mora osvježiti.
  let imaoSpojenje = socket.connected;
  const naPromjenu = () => {
    void osvjeziSazetakSanducica();
  };
  const naSpoj = () => {
    if (!imaoSpojenje) {
      imaoSpojenje = true;
      return;
    }
    void osvjeziSazetakSanducica();
  };
  const naVidljivost = () => {
    if (document.visibilityState !== 'visible') return;
    if (!trebaSamostalniSazetak()) return;
    void osvjeziSazetakSanducica();
  };
  const naIdentitet = () => {
    ocistiLokalno();
    if (!trebaSamostalniSazetak()) return;
    void osvjeziSazetakSanducica();
  };

  socket.on('sanducic:promjena', naPromjenu);
  socket.on('connect', naSpoj);
  document.addEventListener('visibilitychange', naVidljivost);
  window.addEventListener('kaladont:identitet-promijenjen', naIdentitet);
  // Na `/` sažetak dolazi iz naslovnica/sazetak (Header + page).
  if (trebaSamostalniSazetak()) void osvjeziSazetakSanducica();

  return () => {
    socket.off('sanducic:promjena', naPromjenu);
    socket.off('connect', naSpoj);
    document.removeEventListener('visibilitychange', naVidljivost);
    window.removeEventListener('kaladont:identitet-promijenjen', naIdentitet);
    ocistiLokalno();
    pokrenuto = false;
  };
}
