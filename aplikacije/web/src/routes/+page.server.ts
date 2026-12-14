import { env } from '$env/dynamic/private';
import { istaknute, kartica, sveObjave } from '$lib/blog/ucitaj.js';
import type { JavnaOcjena } from '$lib/seo.js';
import type { PageServerLoad } from './$types.js';

function istaknuteKartice() {
  return istaknute(sveObjave()).map(kartica);
}

/**
 * Baza API-ja za SSR. U devu i E2E-u web i API su odvojeni procesi, pa ide ista adresa
 * kao Vite proxy. U produkciji su u istom procesu i slušaju na PORT.
 */
function adresaApija(): string {
  const proxy = (env.VITE_PROXY_ADRESA_POSLUZITELJA || env.VITE_ADRESA_POSLUZITELJA || '').trim();
  if (proxy) return proxy.replace(/\/+$/, '');
  const port = env.PORT || process.env.PORT || '3000';
  return `http://127.0.0.1:${port}`;
}

/**
 * Prosjek se čita iz API-ja da Schema.org bude u prvom HTML-u.
 * Ako API nije dostupan, naslovnica ostaje bez ocjene.
 */
export const load: PageServerLoad = async () => {
  const istaknuteObjave = istaknuteKartice();
  try {
    const odgovor = await fetch(`${adresaApija()}/api/javna-ocjena`, {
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
