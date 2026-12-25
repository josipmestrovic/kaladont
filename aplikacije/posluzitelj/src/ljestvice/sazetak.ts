/**
 * Izgradnja sažetka ljestvice bez HTTP sloja — dijeli `/ljestvice/sazetak` i `/naslovnica/sazetak`.
 */
import {
  METRIKE_NAPRETKA_LJESTVICA,
  METRIKE_VREMENSKE_LJESTVICA,
  RAZDOBLJA_JAVNIH_LJESTVICA,
  izdvojiRangiraneSazetke,
  odaberiSazetakLjestvice,
  type KandidatSazetkaLjestvice,
  type OdgovorSazetkaLjestvice,
} from 'zajednicko';
import { konfiguracija } from '../konfiguracija.js';
import { dohvatiPoredakNapretka, pozicijaNapretka } from './servis-napredak.js';
import { dohvatiPoredak, obuhvatiRazdoblja, pozicijaIgraca } from './servis.js';

const JAVNI_MODOVI_LJESTVICE = ['dva_igraca', 'tri_igraca'] as const;

export async function izgradiOdgovorSazetkaLjestvice(
  igracId: string | null,
  sada = new Date(),
  opcije?: { iskljucen?: boolean },
): Promise<OdgovorSazetkaLjestvice> {
  const izracunatoU = sada.toISOString();
  if (!igracId || opcije?.iskljucen) {
    return { ok: true, status: { vrsta: 'neutralan' }, rangirani: [], izracunatoU };
  }

  const obuhvati = obuhvatiRazdoblja(sada, new Date(konfiguracija.LJESTVICE_POCETAK));
  const kandidati: KandidatSazetkaLjestvice[] = [];

  await Promise.all([
    ...JAVNI_MODOVI_LJESTVICE.flatMap((mod) =>
      METRIKE_VREMENSKE_LJESTVICA.flatMap((metrika) =>
        RAZDOBLJA_JAVNIH_LJESTVICA.map(async (razdoblje) => {
          const obuhvat = obuhvati[razdoblje];
          if (obuhvat.zakljucano) return;
          const poredak = await dohvatiPoredak(mod, metrika, razdoblje, obuhvat.od, obuhvat.doUpita, sada);
          kandidati.push({ metrika, razdoblje, mod, pozicija: pozicijaIgraca(poredak, igracId, opcije) });
        }),
      ),
    ),
    ...METRIKE_NAPRETKA_LJESTVICA.map(async (metrika) => {
      const poredak = await dohvatiPoredakNapretka(metrika, sada);
      kandidati.push({ metrika, razdoblje: null, pozicija: pozicijaNapretka(poredak, igracId, opcije) });
    }),
  ]);

  return {
    ok: true,
    status: odaberiSazetakLjestvice(kandidati),
    rangirani: izdvojiRangiraneSazetke(kandidati),
    izracunatoU,
  };
}
