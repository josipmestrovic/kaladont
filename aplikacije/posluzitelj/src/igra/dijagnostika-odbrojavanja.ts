/**
 * Staging/dev dijagnostika prijelaznih odbrojavanja (#177 Commit 1).
 * Isključeno u produkciji; bez PII; no-op kad je flag off.
 */
import { konfiguracija } from '../konfiguracija.js';

export type FazaOdbrojavanja = 'pocetak' | 'medurunda' | 'rezultati';

export type ServerskiDogadajOdbrojavanja =
  | 'announce'
  | 'schedule'
  | 'fire'
  | 'izbor_rijeci'
  | 'runda_emit';

/** Statička inventura — usklađena s kodom na mainu (#177). */
export const INVENTURA_PRIJELAZNIH_ODBROJAVANJA = {
  pocetakPartijeMs: 3_000,
  medurundaIzborSustavaMs: 5_000,
  rezultatiJavnaPrivatnaIzazovMs: 8_000,
  rezultatiTreningMs: 3_000,
} as const;

export function dijagnostikaOdbrojavanjaOmogucena(): boolean {
  if (konfiguracija.NODE_ENV === 'production') return false;
  return konfiguracija.DIJAGNOSTIKA_ODBROJAVANJA === 'true';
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
  deadlineIso: string;
  serverNowMs: number;
  odgodaMs?: number;
  delayMs?: number;
  kasnjenjeVsDeadlineMs?: number;
  kasnjenjeVsScheduleMs?: number;
  trajanjeIzborMs?: number;
}): void {
  if (!dijagnostikaOdbrojavanjaOmogucena()) return;
  const red = {
    izvor: 'server',
    dogadaj: ulaz.dogadaj,
    traceId: traceIdOdbrojavanja({
      partijaId: ulaz.partijaId,
      faza: ulaz.faza,
      deadlineIso: ulaz.deadlineIso,
    }),
    partijaId: ulaz.partijaId,
    kontekst: ulaz.kontekst,
    faza: ulaz.faza,
    deadlineIso: ulaz.deadlineIso,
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
}
