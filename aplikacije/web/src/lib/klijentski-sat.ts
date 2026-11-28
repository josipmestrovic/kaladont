/**
 * Zajednički klijentski sat (#177).
 * Jedno sesijsko sidro (monotonic + wall) + RTT/pasivni pomak → procijenjeno serversko „sada”.
 * Čiste funkcije ostaju deterministične; store je tanki runtime omotač.
 */

/** Nakon ovog monotonic elapseda uzorak (RTT ili pasivni) smatra se zastarjelim. */
export const TTL_UZORKA_SATA_MS = 30_000;

/** Max |Δpomak| po jednom pasivnom updateu (sprječava jitter). */
export const MAX_PASIVNI_SKOK_POMAKA_MS = 250;

/** RTT iznad ovoga se odbacuje kao nekvalitetan. */
export const MAX_RTT_MS = 2_000;

/** |wallΔ − monoΔ| iznad ovoga → wall skok tijekom mjerenja. */
export const MAX_WALL_MONO_NESKLAD_MS = 75;

/** Max |Δpomak| pri zamjeni još svježeg RTT uzorka lošijim/sličnim. */
export const MAX_RTT_KOREKCIJA_MS = 500;

export type KvalitetaUzorakaSata = 'nema' | 'pasivni' | 'rtt';

export type SidroSata = {
  bazaMonotonicMs: number;
  bazaWallMs: number;
};

/** Hvata monotonic + wall u istom trenutku (otporno na skok sistemskog sata). */
export function uhvatiSidroSata(sada: {
  monotonicMs: number;
  wallMs: number;
}): SidroSata {
  return { bazaMonotonicMs: sada.monotonicMs, bazaWallMs: sada.wallMs };
}

/** Wall-clock procjena u trenutku mono, isključivo iz sidra (ne Date.now). */
export function wallIzSidra(sidro: SidroSata, sadaMonotonicMs: number): number {
  return sidro.bazaWallMs + (sadaMonotonicMs - sidro.bazaMonotonicMs);
}

/**
 * Pomak server−klijent prema sesijskom sidru.
 * Mora se koristiti za RTT i pasivni uzorak — inače skok Date.now nakon sidra kvari procjenu.
 */
export function pomakPremaSidru(ulaz: {
  serverMs: number;
  sidro: SidroSata;
  sadaMonotonicMs: number;
}): number {
  return ulaz.serverMs - wallIzSidra(ulaz.sidro, ulaz.sadaMonotonicMs);
}

export function procijenjenoServerSadaMs(ulaz: {
  sadaMonotonicMs: number;
  bazaMonotonicMs: number;
  bazaWallMs: number;
  pomakSataMs: number;
}): number {
  const proteklo = ulaz.sadaMonotonicMs - ulaz.bazaMonotonicMs;
  const sadaWall = ulaz.bazaWallMs + proteklo;
  return sadaWall + ulaz.pomakSataMs;
}

/** Preostalo ms do apsolutnog ISO roka; 0 ne znači eliminaciju / kraj faze. */
export function preostaloDoIso(ulaz: {
  istekIso: string;
  pomakSataMs: number;
  sadaMonotonicMs: number;
  bazaMonotonicMs: number;
  bazaWallMs: number;
}): number {
  const istek = Date.parse(ulaz.istekIso);
  if (!Number.isFinite(istek)) return 0;
  const serverSada = procijenjenoServerSadaMs(ulaz);
  return Math.max(0, istek - serverSada);
}

/**
 * Predznačeni pomak do roka (istek − serverSada). Negativno = rok je prošao.
 * Koristi se za „zastarjelu najavu”, ne za UI odbrojavanje.
 */
export function deltaDoIso(ulaz: {
  istekIso: string;
  pomakSataMs: number;
  sadaMonotonicMs: number;
  bazaMonotonicMs: number;
  bazaWallMs: number;
}): number | null {
  const istek = Date.parse(ulaz.istekIso);
  if (!Number.isFinite(istek)) return null;
  return istek - procijenjenoServerSadaMs(ulaz);
}

/**
 * Prijelazna sekunda: ceil, clamp 1…maxSek, null kad rok istekao.
 * Bez lažnog 0.
 */
export function sekundaPrijelaza(preostaloMs: number, maxSek: number): number | null {
  if (!(preostaloMs > 0) || maxSek < 1) return null;
  return Math.min(maxSek, Math.max(1, Math.ceil(preostaloMs / 1000)));
}

/**
 * Unutar iste faze/deadlinea prikazana sekunda smije samo pasti ili ostati
 * (sprječava „replay” 2→3 nakon korekcije pomaka).
 */
export function uskladiPrikazanuSekundu(ulaz: {
  izracunata: number | null;
  prikazana: number | null;
}): number | null {
  if (ulaz.izracunata == null) return null;
  if (ulaz.prikazana == null) return ulaz.izracunata;
  return Math.min(ulaz.prikazana, ulaz.izracunata);
}

export type RttUzorakUlaz = {
  serverVrijemeIso: string;
  klijentSlanjeWallMs: number;
  klijentPrijemWallMs: number;
  klijentSlanjeMonoMs: number;
  klijentPrijemMonoMs: number;
  /**
   * Sesijsko sidro — pomak se računa prema njemu (monotonic osnova).
   * Ako izostane, koristi se wall midpoint (samo za jednostavne testove).
   */
  sidro?: SidroSata;
};

export type RttUzorakIshod =
  | { ok: true; pomakMs: number; rttMs: number }
  | {
      ok: false;
      razlog: 'nevaljan_timestamp' | 'nevaljan_rtt' | 'wall_mono_nesklad' | 'rtt_predug';
    };

/** Validacija RTT uzorka: monotonic RTT + usklađenost wall/mono + timestamp. */
export function evaluirajRttUzorak(ulaz: RttUzorakUlaz): RttUzorakIshod {
  const serverMs = Date.parse(ulaz.serverVrijemeIso);
  if (!Number.isFinite(serverMs)) {
    return { ok: false, razlog: 'nevaljan_timestamp' };
  }

  const rttMs = ulaz.klijentPrijemMonoMs - ulaz.klijentSlanjeMonoMs;
  if (!Number.isFinite(rttMs) || rttMs < 0) {
    return { ok: false, razlog: 'nevaljan_rtt' };
  }
  if (rttMs > MAX_RTT_MS) {
    return { ok: false, razlog: 'rtt_predug' };
  }

  const wallDelta = ulaz.klijentPrijemWallMs - ulaz.klijentSlanjeWallMs;
  if (!Number.isFinite(wallDelta) || Math.abs(wallDelta - rttMs) > MAX_WALL_MONO_NESKLAD_MS) {
    return { ok: false, razlog: 'wall_mono_nesklad' };
  }

  const monoSredina = (ulaz.klijentSlanjeMonoMs + ulaz.klijentPrijemMonoMs) / 2;
  const pomakMs = ulaz.sidro
    ? pomakPremaSidru({
        serverMs,
        sidro: ulaz.sidro,
        sadaMonotonicMs: monoSredina,
      })
    : serverMs - (ulaz.klijentSlanjeWallMs + ulaz.klijentPrijemWallMs) / 2;
  return { ok: true, pomakMs, rttMs };
}

export function smijePrihvatitiRttPomak(ulaz: {
  noviPomakMs: number;
  noviRttMs: number;
  trenutniPomakMs: number;
  trenutnaKvaliteta: KvalitetaUzorakaSata;
  trenutniRttMs: number | null;
  uzorakZastarjeo: boolean;
  /** Generacija sata u trenutku slanja synca. */
  generacijaSynca: number;
  /** Trenutna generacija (nakon leave/nove partije raste). */
  generacijaSata: number;
}): boolean {
  if (ulaz.generacijaSynca !== ulaz.generacijaSata) return false;
  if (!Number.isFinite(ulaz.noviPomakMs) || !Number.isFinite(ulaz.noviRttMs)) return false;

  if (ulaz.trenutnaKvaliteta !== 'rtt' || ulaz.uzorakZastarjeo) {
    return true;
  }

  const trenutniRtt = ulaz.trenutniRttMs ?? Number.POSITIVE_INFINITY;
  // Lošiji (duži) RTT ne smije pregaziti svježi bolji uzorak.
  if (ulaz.noviRttMs > trenutniRtt * 1.25 && ulaz.noviRttMs > trenutniRtt + 50) {
    return false;
  }

  const skok = Math.abs(ulaz.noviPomakMs - ulaz.trenutniPomakMs);
  if (skok > MAX_RTT_KOREKCIJA_MS && ulaz.noviRttMs >= trenutniRtt) {
    return false;
  }

  return true;
}

// --- Store (jedan po klijentskoj sesiji / životnom ciklusu partije) ---

let pomakSataMs = 0;

type SlusateljPomakaSata = (ulaz: { prethodniPomakMs: number; noviPomakMs: number }) => void;
const slusateljiPomaka = new Set<SlusateljPomakaSata>();

/** Pretplata na promjenu pomaka (audio re-schedule). Vraća unsubscribe. */
export function pretplatiNaPromjenuPomakaSata(fn: SlusateljPomakaSata): () => void {
  slusateljiPomaka.add(fn);
  return () => slusateljiPomaka.delete(fn);
}

function obavijestiPromjenuPomaka(prethodniPomakMs: number, noviPomakMs: number): void {
  if (prethodniPomakMs === noviPomakMs) return;
  for (const fn of slusateljiPomaka) {
    try {
      fn({ prethodniPomakMs, noviPomakMs });
    } catch {
      /* slušatelj ne smije rušiti sat */
    }
  }
}
let kvaliteta: KvalitetaUzorakaSata = 'nema';
let uzorakMonotonicMs = 0;
let uzorakZastarjel = false;
let zadnjiRttMs: number | null = null;
let sidroSesije: SidroSata | null = null;
let generacijaSata = 0;

export function dohvatiGeneracijuSata(): number {
  return generacijaSata;
}

export function dohvatiPomakSataMs(): number {
  return pomakSataMs;
}

export function dohvatiZadnjiRttMs(): number | null {
  return zadnjiRttMs;
}

/** True kad postoji bilo kakav (RTT ili pasivni) uzorak. */
export function imaUzorakSata(): boolean {
  return kvaliteta !== 'nema';
}

export function kvalitetaUzoraka(): KvalitetaUzorakaSata {
  return kvaliteta;
}

/** Jedno sidro za sve prikaze iste sesije/partije. */
export function osigurajSidroSesije(sada?: {
  monotonicMs: number;
  wallMs: number;
}): SidroSata {
  if (!sidroSesije) {
    if (sada) {
      sidroSesije = uhvatiSidroSata(sada);
    } else {
      const monotonicMs =
        typeof performance !== 'undefined' && typeof performance.now === 'function'
          ? performance.now()
          : Date.now();
      sidroSesije = uhvatiSidroSata({ monotonicMs, wallMs: Date.now() });
    }
  }
  return sidroSesije;
}

export function dohvatiSidroSesije(): SidroSata | null {
  return sidroSesije;
}

export function uzorakJeZastarjeo(sadaMonotonicMs: number): boolean {
  if (kvaliteta === 'nema') return true;
  if (uzorakZastarjel) return true;
  return sadaMonotonicMs - uzorakMonotonicMs > TTL_UZORKA_SATA_MS;
}

export function obiljeziUzorakZastarjelim(): void {
  if (kvaliteta !== 'nema') uzorakZastarjel = true;
}

/**
 * Pokušaj postaviti RTT pomak uz politiku kvalitete / generacije.
 * @returns je li prihvaćen
 */
export function pokusajPostavitiKvalitetanPomak(ulaz: {
  pomakMs: number;
  rttMs: number;
  sadaMonotonicMs: number;
  generacijaSynca: number;
}): boolean {
  if (
    !smijePrihvatitiRttPomak({
      noviPomakMs: ulaz.pomakMs,
      noviRttMs: ulaz.rttMs,
      trenutniPomakMs: pomakSataMs,
      trenutnaKvaliteta: kvaliteta,
      trenutniRttMs: zadnjiRttMs,
      uzorakZastarjeo: uzorakJeZastarjeo(ulaz.sadaMonotonicMs),
      generacijaSynca: ulaz.generacijaSynca,
      generacijaSata,
    })
  ) {
    return false;
  }
  const prethodni = pomakSataMs;
  pomakSataMs = ulaz.pomakMs;
  kvaliteta = 'rtt';
  uzorakMonotonicMs = ulaz.sadaMonotonicMs;
  uzorakZastarjel = false;
  zadnjiRttMs = ulaz.rttMs;
  obavijestiPromjenuPomaka(prethodni, pomakSataMs);
  return true;
}

/** @deprecated Koristi pokusajPostavitiKvalitetanPomak — zadržano za jednostavne testove. */
export function postaviKvalitetanPomak(pomakMs: number, sadaMonotonicMs: number, rttMs = 0): void {
  pokusajPostavitiKvalitetanPomak({
    pomakMs,
    rttMs,
    sadaMonotonicMs,
    generacijaSynca: generacijaSata,
  });
}

/**
 * Pasivni serverVrijemeIso (jednosmjerno).
 * Pomak se računa prema sesijskom sidru (ne sirovom Date.now).
 * Smije postaviti/osvježiti samo ako nema RTT ili je uzorak zastario; skok ograničen.
 */
export function biljeziPasivniPomak(ulaz: {
  serverVrijemeIso: string;
  sadaMonotonicMs: number;
  /** Sesijsko sidro; ako izostane, osigurava se / koristi postojeće. */
  sidro?: SidroSata;
  /**
   * Samo za prvo sidrenje kad sidro još ne postoji.
   * Zanemaruje se kad sidro već postoji — sprječava korištenje promijenjenog Date.now.
   */
  sadaWallMs?: number;
}): void {
  const serverMs = Date.parse(ulaz.serverVrijemeIso);
  if (!Number.isFinite(serverMs)) return;

  const sidro =
    ulaz.sidro ??
    osigurajSidroSesije({
      monotonicMs: ulaz.sadaMonotonicMs,
      wallMs: ulaz.sadaWallMs ?? Date.now(),
    });

  const predlozeni = pomakPremaSidru({
    serverMs,
    sidro,
    sadaMonotonicMs: ulaz.sadaMonotonicMs,
  });
  if (!Number.isFinite(predlozeni)) return;

  const smijeOsvjeziti =
    kvaliteta === 'nema' ||
    kvaliteta === 'pasivni' ||
    uzorakJeZastarjeo(ulaz.sadaMonotonicMs);

  if (!smijeOsvjeziti) return;

  const prethodni = pomakSataMs;
  if (kvaliteta === 'nema') {
    pomakSataMs = predlozeni;
  } else {
    const delta = predlozeni - pomakSataMs;
    const ograniceni =
      Math.sign(delta) * Math.min(Math.abs(delta), MAX_PASIVNI_SKOK_POMAKA_MS);
    pomakSataMs += ograniceni;
  }
  kvaliteta = 'pasivni';
  uzorakMonotonicMs = ulaz.sadaMonotonicMs;
  uzorakZastarjel = false;
  zadnjiRttMs = null;
  obavijestiPromjenuPomaka(prethodni, pomakSataMs);
}

/**
 * Jednom usidri pasivni uzorak iz valjanog serverVrijemeIso.
 * Ne poništava monotonic elapsed — za razliku od re-računanja pomaka na svakom ticku.
 */
export function osigurajPasivniUzorakIzIso(
  serverVrijemeIso: string,
  sada?: { monotonicMs: number; wallMs: number },
): void {
  if (!serverVrijemeIso || imaUzorakSata()) return;
  const monotonicMs =
    sada?.monotonicMs ??
    (typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now());
  const wallMs = sada?.wallMs ?? Date.now();
  const sidro = osigurajSidroSesije({ monotonicMs, wallMs });
  biljeziPasivniPomak({
    serverVrijemeIso,
    sadaMonotonicMs: monotonicMs,
    sidro,
  });
}

/** Preostalo uz sesijsko sidro + trenutni pomak (runtime). */
export function preostaloDoIsoSesije(
  istekIso: string,
  sadaMonotonicMs: number,
  pomakOverride?: number,
): number {
  const sidro = osigurajSidroSesije();
  return preostaloDoIso({
    istekIso,
    pomakSataMs: pomakOverride ?? pomakSataMs,
    sadaMonotonicMs,
    bazaMonotonicMs: sidro.bazaMonotonicMs,
    bazaWallMs: sidro.bazaWallMs,
  });
}

export function deltaDoIsoSesije(
  istekIso: string,
  sadaMonotonicMs: number,
  pomakOverride?: number,
): number | null {
  const sidro = osigurajSidroSesije();
  return deltaDoIso({
    istekIso,
    pomakSataMs: pomakOverride ?? pomakSataMs,
    sadaMonotonicMs,
    bazaMonotonicMs: sidro.bazaMonotonicMs,
    bazaWallMs: sidro.bazaWallMs,
  });
}

/** Na napuštanje partije / stvarnu novu partiju — novo sidro + novi pomak. */
export function resetirajSatPartije(): void {
  pomakSataMs = 0;
  kvaliteta = 'nema';
  uzorakMonotonicMs = 0;
  uzorakZastarjel = false;
  zadnjiRttMs = null;
  sidroSesije = null;
  generacijaSata += 1;
}

export function resetirajKlijentskiSatZaTestove(): void {
  pomakSataMs = 0;
  kvaliteta = 'nema';
  uzorakMonotonicMs = 0;
  uzorakZastarjel = false;
  zadnjiRttMs = null;
  sidroSesije = null;
  generacijaSata = 0;
  slusateljiPomaka.clear();
}
