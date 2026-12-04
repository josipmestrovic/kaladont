import { apiUrl } from './api-url.js';
import { dohvatiAuthToken, spremiSesijskiToken, zapocniAuthPrijelaz } from './identitet.js';
import { osvjeziSocketIdentitet } from './socket.js';

async function opozoviZakasnjeniSesijskiToken(
  sesijskiToken: string,
): Promise<void> {
  let zadnjaGreska: unknown;
  for (let pokusaj = 0; pokusaj < 2; pokusaj += 1) {
    try {
      const odgovor = await fetch(apiUrl('/racuni/odjava'), {
        method: 'POST',
        credentials: 'include',
        signal: AbortSignal.timeout(5_000),
        body: JSON.stringify({}),
        headers: {
          'content-type': 'application/json',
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
    'Identitet se promijenio, ali zastarjeli auth kolačić nije sigurno očišćen. Osvježi karticu.',
    { cause: zadnjaGreska },
  );
}

export async function primijeniAutentificiranuSesiju(
  sesijskiToken: string,
  ocekivaniToken: string,
): Promise<boolean> {
  if (dohvatiAuthToken() === sesijskiToken) return true;
  if (dohvatiAuthToken() !== ocekivaniToken) {
    await opozoviZakasnjeniSesijskiToken(sesijskiToken);
    return false;
  }
  const zavrsiPrijelaz = zapocniAuthPrijelaz();
  try {
    spremiSesijskiToken(sesijskiToken);
    const osvjezavanjeSocketa = osvjeziSocketIdentitet().catch(() => {});
    if (dohvatiAuthToken() !== sesijskiToken) {
      await opozoviZakasnjeniSesijskiToken(sesijskiToken);
      zavrsiPrijelaz();
      return false;
    }
    window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
    void osvjezavanjeSocketa.finally(zavrsiPrijelaz);
    return true;
  } catch (greska) {
    zavrsiPrijelaz();
    throw greska;
  }
}
