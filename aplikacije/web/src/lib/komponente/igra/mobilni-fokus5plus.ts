/**
 * C06: histereza aktivacije fokusa + lazy učitavanje chromea za privatne 5+.
 * Geometrija dolazi isključivo iz C03 usableHeight — ne mjeri skraćeni fokus layout.
 */

import { ucitajKomponentu, ucitajSRetryjem } from '../../dinamicni-ucitavac.js';

/** Ulaz u fokus kad raspoloživa visina padne na ovaj prag ili niže. */
export const PRAG_ULAZ_FOKUSA_PX = 440;
/** Izlaz iz fokusa tek kad raspoloživa visina ponovno dosegne ovaj prag ili više. */
export const PRAG_IZLAZ_FOKUSA_PX = 520;

export function trebaFokusPrikaz(opts: {
  aktivan: boolean;
  usableHeight: number | null | undefined;
}): boolean {
  const usable = opts.usableHeight;
  if (usable == null || !Number.isFinite(usable)) return opts.aktivan;
  if (!opts.aktivan && usable <= PRAG_ULAZ_FOKUSA_PX) return true;
  if (opts.aktivan && usable >= PRAG_IZLAZ_FOKUSA_PX) return false;
  return opts.aktivan;
}

export type ModulFokusa5Plus = typeof import('./MobilniFokus5Plus.svelte').default;

/** Najviše dva pokušaja učitavanja ukupno; keš dijeli uspješan modul. */
export function ucitajMobilniFokus5Plus(): Promise<ModulFokusa5Plus> {
  return ucitajSRetryjem(
    () =>
      ucitajKomponentu(
        'MobilniFokus5Plus',
        () => import('./MobilniFokus5Plus.svelte'),
      ),
    2,
  );
}
