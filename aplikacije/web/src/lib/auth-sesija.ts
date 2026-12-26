import { apiUrl } from './api-url.js';
import { dohvatiAuthToken, spremiSesijskiToken, zapocniAuthPrijelaz } from './identitet.js';
import { migrirajGostMisije, noviIdempotencyKey } from './misije-klijent.js';
import { obrisiGostMisijePohranu } from './misije-gost-pohrana.js';
import { osvjeziSocketIdentitet } from './socket.js';
import { oznaciTutorialOdradenim, tutorialOdradenIzPohrane } from './tutorial-stanje.js';
import { zabiljeziUmamiDogadjaj } from './umami.js';

async function uskladiGostMisijeNakonSesije(postojeciRacun: boolean): Promise<void> {
  if (postojeciRacun) {
    obrisiGostMisijePohranu();
    return;
  }
  try {
    await migrirajGostMisije(noviIdempotencyKey());
    obrisiGostMisijePohranu();
  } catch {
    // Lokalni zapis ostaje za retry; registracija je već uspjela.
  }
}

async function opozoviZakasnjeniSesijskiToken(
  sesijskiToken: string,
): Promise<void> {
  let zadnjaGreska: unknown;
  for (let pokusaj = 0; pokusaj < 2; pokusaj += 1) {
    try {
      const odgovor = await fetch(apiUrl('/racuni/sesija/opozovi-zastarjelu'), {
        method: 'POST',
        credentials: 'include',
        keepalive: true,
        signal: AbortSignal.timeout(5_000),
        headers: {
          authorization: `Bearer ${sesijskiToken}`,
        },
      });
      if (odgovor.ok) return;
      zadnjaGreska = new Error(
        `Zakašnjela sesija nije opozvana (${odgovor.status}).`,
      );
    } catch (greska) {
      zadnjaGreska = greska;
    }
  }
  throw new Error(
    'Identitet se promijenio, ali zastarjela sesija nije sigurno opozvana. Osvježi karticu.',
    { cause: zadnjaGreska },
  );
}

export async function primijeniAutentificiranuSesiju(
  sesijskiToken: string,
  ocekivaniToken: string,
  opcije: { postojeciRacun?: boolean } = {},
): Promise<boolean> {
  const postojeciRacun = Boolean(opcije.postojeciRacun);
  if (dohvatiAuthToken() === sesijskiToken) {
    if (postojeciRacun && typeof localStorage !== 'undefined') {
      oznaciTutorialOdradenim(localStorage);
    }
    return true;
  }
  if (dohvatiAuthToken() !== ocekivaniToken) {
    await opozoviZakasnjeniSesijskiToken(sesijskiToken);
    return false;
  }
  const zavrsiPrijelaz = zapocniAuthPrijelaz();
  try {
    spremiSesijskiToken(sesijskiToken, { postojeciRacun });
    const osvjezavanjeSocketa = osvjeziSocketIdentitet().catch(() => {});
    if (dohvatiAuthToken() !== sesijskiToken) {
      await opozoviZakasnjeniSesijskiToken(sesijskiToken);
      zavrsiPrijelaz();
      return false;
    }
    window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
    await uskladiGostMisijeNakonSesije(postojeciRacun);
    if (!postojeciRacun && typeof localStorage !== 'undefined' && tutorialOdradenIzPohrane(localStorage)) {
      zabiljeziUmamiDogadjaj('tutorial-racun');
    }
    void osvjezavanjeSocketa.finally(zavrsiPrijelaz);
    return true;
  } catch (greska) {
    zavrsiPrijelaz();
    throw greska;
  }
}
