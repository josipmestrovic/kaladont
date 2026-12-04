import { dohvatiAuthToken, spremiSesijskiToken, zapocniAuthPrijelaz } from './identitet.js';
import { osvjeziSocketIdentitet } from './socket.js';

export async function primijeniAutentificiranuSesiju(
  sesijskiToken: string,
  ocekivaniToken: string,
): Promise<boolean> {
  if (dohvatiAuthToken() === sesijskiToken) return true;
  if (dohvatiAuthToken() !== ocekivaniToken) return false;
  const zavrsiPrijelaz = zapocniAuthPrijelaz();
  try {
    spremiSesijskiToken(sesijskiToken);
    await osvjeziSocketIdentitet().catch(() => {});
    if (dohvatiAuthToken() !== sesijskiToken) return false;
    window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
    return true;
  } finally {
    zavrsiPrijelaz();
  }
}
