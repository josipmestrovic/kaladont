import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';
import {
  BRZA_IGRA,
  jeJavnaKombinacijaAktivna,
  jePoznatiPravilnik,
  type ModPartije,
  type PravilnikPartije,
} from 'zajednicko';

const PUTANJA_DVOBOJ_KLASICNI = '/red?mod=dva_igraca&pravila=klasicni';

/**
 * Javni /red: aktivni Klasični Dvoboj ili Troboj.
 * `/red?mod=dva_igraca` bez pravilnika ide na Klasični Dvoboj, ne na KA-ZNA.
 */
export const load: PageLoad = ({ url }) => {
  const queryMod = url.searchParams.get('mod');
  const queryPravila = url.searchParams.get('pravila');

  if (queryMod == null && queryPravila == null) {
    throw redirect(302, BRZA_IGRA.putanja);
  }

  const trazeniMod: ModPartije =
    queryMod === 'dva_igraca' || queryMod === 'tri_igraca' || queryMod === 'cetiri_igraca'
      ? queryMod
      : BRZA_IGRA.mod;
  const trazenaPravila: PravilnikPartije = jePoznatiPravilnik(queryPravila)
    ? queryPravila
    : 'klasicni';

  if (
    jeJavnaKombinacijaAktivna(trazeniMod, trazenaPravila)
    && queryMod === trazeniMod
    && (queryPravila === trazenaPravila || queryPravila == null)
  ) {
    if (queryPravila == null) {
      throw redirect(302, putanjaZaMod(trazeniMod));
    }
    return {
      mod: trazeniMod,
      pravila: trazenaPravila,
      obavijestLegacy: url.searchParams.get('obavijest') === 'legacy',
    };
  }

  const cilj = trazeniMod === 'dva_igraca' ? PUTANJA_DVOBOJ_KLASICNI : BRZA_IGRA.putanja;
  throw redirect(302, `${cilj}&obavijest=legacy`);
};

function putanjaZaMod(mod: ModPartije): string {
  return mod === 'dva_igraca' ? PUTANJA_DVOBOJ_KLASICNI : BRZA_IGRA.putanja;
}
