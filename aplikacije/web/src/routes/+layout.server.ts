import { env } from '$env/dynamic/private';
import {
  KOLACIC_TUTORIAL_ODRADEN,
  NAZIV_KOLACICA_SESIJE,
  trebaSsrTutorialGate,
} from '$lib/tutorial-stanje.js';
import type { LayoutServerLoad } from './$types.js';

/** Jedini dopušteni tracker origin (usklađeno s CSP u Caddyfile). */
const DOPUSTENI_UMAMI_URL = 'https://analitika.kaladont.hr';

/**
 * Runtime env (isti digest na staging/prod): prazan URL ili website ID = tracker isključen.
 * Ne peći VITE_/PUBLIC_ vrijednosti u build — vidi ADR-012.
 * `okruzenje` ide preko `$env/dynamic/private` jer Vite inače zamijeni `process.env.NODE_ENV`
 * literalom `"production"` pri buildu (staging/prod dijele digest).
 */
export const load: LayoutServerLoad = ({ cookies, request, url }) => {
  const umamiUrl = (env.PUBLIC_UMAMI_URL || env.UMAMI_URL || process.env.PUBLIC_UMAMI_URL || process.env.UMAMI_URL || '')
    .trim()
    .replace(/\/$/, '');
  const websiteId = (env.PUBLIC_UMAMI_WEBSITE_ID || env.UMAMI_WEBSITE_ID || process.env.PUBLIC_UMAMI_WEBSITE_ID || process.env.UMAMI_WEBSITE_ID || '').trim();
  const ukljucen = umamiUrl === DOPUSTENI_UMAMI_URL && websiteId.length > 0;
  return {
    umami: ukljucen ? { url: umamiUrl, websiteId } : null,
    /** Autoritativni runtime okoliš (isti digest staging/prod) — ADR-012; ne hostname. */
    okruzenje: env.NODE_ENV ?? 'development',
    /** Novi gost na `/` dobiva tutorial ekran već u SSR-u; crawler i postojeći igrač vide naslovnicu. */
    tutorialGateNaNaslovnici: trebaSsrTutorialGate({
      putanja: url.pathname,
      userAgent: request.headers.get('user-agent'),
      imaSesijskiKolacic: Boolean(cookies.get(NAZIV_KOLACICA_SESIJE)),
      tutorialOdradenKolacic: cookies.get(KOLACIC_TUTORIAL_ODRADEN) === '1',
    }),
  };
};
