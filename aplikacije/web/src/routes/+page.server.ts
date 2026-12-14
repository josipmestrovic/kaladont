import { env } from '$env/dynamic/private';
import { istaknute, kartica, sveObjave } from '$lib/blog/ucitaj.js';
import type { JavnaOcjena } from '$lib/seo.js';
import type { PageServerLoad } from './$types.js';

function istaknuteKartice() {
  return istaknute(sveObjave()).map(kartica);
}

/**
 * Prosjek se čita iz API-ja u istom procesu (127.0.0.1), da Schema.org bude u prvom HTML-u.
 * Ako API nije dostupan, naslovnica ostaje bez ocjene.
 */
export const load: PageServerLoad = async () => {
  const port = env.PORT || process.env.PORT || '3000';
  const istaknuteObjave = istaknuteKartice();
  try {
    const odgovor = await fetch(`http://127.0.0.1:${port}/api/javna-ocjena`, {
      signal: AbortSignal.timeout(1500),
    });
    if (!odgovor.ok) return { ocjena: null, istaknute: istaknuteObjave };
    const tijelo = (await odgovor.json()) as {
      ok?: boolean;
      prosjek?: number | null;
      brojOcjena?: number;
      brojRecenzija?: number;
    };
    if (!tijelo.ok || typeof tijelo.prosjek !== 'number' || !tijelo.brojOcjena) {
      return { ocjena: null, istaknute: istaknuteObjave };
    }
    const ocjena: JavnaOcjena = {
      prosjek: tijelo.prosjek,
      brojOcjena: tijelo.brojOcjena,
      brojRecenzija: tijelo.brojRecenzija ?? tijelo.brojOcjena,
    };
    return { ocjena, istaknute: istaknuteObjave };
  } catch {
    return { ocjena: null, istaknute: istaknuteObjave };
  }
};
