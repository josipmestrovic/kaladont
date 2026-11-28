/**
 * Staging/dev dijagnostika prijelaznih odbrojavanja (#177 Commit 1).
 * Isključeno u produkciji; bez PII; no-op kad je flag off.
 */
import {
  MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  ODGODA_POCETKA_PARTIJE_MS,
  ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS,
  ODGODA_PRIKAZA_REZULTATA_MS,
  ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
  TRAJANJE_IZBORA_SUSTAVA_MS,
} from 'zajednicko';
import { konfiguracija } from '../konfiguracija.js';

export type FazaOdbrojavanja = 'pocetak' | 'medurunda' | 'rezultati';

export type ServerskiDogadajOdbrojavanja =
  | 'announce'
  | 'schedule'
  | 'fire'
  | 'izbor_rijeci'
  | 'runda_emit'
  | 'prep_start'
  | 'client_ready'
  | 'ready_timeout';

/** Statička inventura — usklađena sa shared konstantama (#177 Commit 4–5). */
export const INVENTURA_PRIJELAZNIH_ODBROJAVANJA = {
  pocetakPartijeMs: ODGODA_POCETKA_PARTIJE_MS,
  maxCekanjeSpremnostiPocetkaMs: MAX_CEKANJE_SPREMNOSTI_POCETKA_MS,
  medurundaIzborSustavaMs: TRAJANJE_IZBORA_SUSTAVA_MS,
  rezultatiJavnaPrivatnaMs: ODGODA_PRIKAZA_REZULTATA_MS,
  rezultatiTreningMs: ODGODA_PRIKAZA_REZULTATA_TRENING_MS,
  rezultatiIzazovMs: ODGODA_PRIKAZA_REZULTATA_IZAZOV_MS,
} as const;

/** Čista gate logika — produkcija uvijek off bez obzira na flag. */
export function dijagnostikaOdbrojavanjaOmogucenaZa(
  okruzenje: string,
  flag: string | undefined,
): boolean {
  if (okruzenje === 'production') return false;
  return flag === 'true';
}

export function dijagnostikaOdbrojavanjaOmogucena(): boolean {
  return dijagnostikaOdbrojavanjaOmogucenaZa(
    konfiguracija.NODE_ENV,
    konfiguracija.DIJAGNOSTIKA_ODBROJAVANJA,
  );
}

export function traceIdOdbrojavanja(ulaz: {
  partijaId: string;
  faza: FazaOdbrojavanja;
  deadlineIso: string;
}): string {
  return `${ulaz.partijaId}|${ulaz.faza}|${ulaz.deadlineIso}`;
}

export function zabiljeziServerskoOdbrojavanje(ulaz: {
  dogadaj: ServerskiDogadajOdbrojavanja;
  partijaId: string;
  kontekst: string;
  faza: FazaOdbrojavanja;
  deadlineIso?: string;
  serverNowMs: number;
  odgodaMs?: number;
  delayMs?: number;
  kasnjenjeVsDeadlineMs?: number;
  kasnjenjeVsScheduleMs?: number;
  trajanjeIzborMs?: number;
}): void {
  if (!dijagnostikaOdbrojavanjaOmogucena()) return;
  try {
    const deadlineIso = ulaz.deadlineIso ?? '';
    const red = {
      izvor: 'server',
      dogadaj: ulaz.dogadaj,
      traceId: traceIdOdbrojavanja({
        partijaId: ulaz.partijaId,
        faza: ulaz.faza,
        deadlineIso,
      }),
      partijaId: ulaz.partijaId,
      kontekst: ulaz.kontekst,
      faza: ulaz.faza,
      ...(deadlineIso ? { deadlineIso } : {}),
      serverNowIso: new Date(ulaz.serverNowMs).toISOString(),
      ...(ulaz.odgodaMs !== undefined ? { odgodaMs: ulaz.odgodaMs } : {}),
      ...(ulaz.delayMs !== undefined ? { delayMs: ulaz.delayMs } : {}),
      ...(ulaz.kasnjenjeVsDeadlineMs !== undefined
        ? { kasnjenjeVsDeadlineMs: ulaz.kasnjenjeVsDeadlineMs }
        : {}),
      ...(ulaz.kasnjenjeVsScheduleMs !== undefined
        ? { kasnjenjeVsScheduleMs: ulaz.kasnjenjeVsScheduleMs }
        : {}),
      ...(ulaz.trajanjeIzborMs !== undefined ? { trajanjeIzborMs: ulaz.trajanjeIzborMs } : {}),
    };
    console.info('[odbrojavanje]', JSON.stringify(red));
  } catch {
    // Dijagnostika nikad ne smije prekinuti motor partije.
  }
}
