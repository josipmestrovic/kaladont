import { apiUrl } from './api-url.js';
import { dohvatiAuthToken, jeRegistriranKorisnik, spremiSesijskiToken, zapocniAuthPrijelaz } from './identitet.js';
import { migrirajGostMisije, noviIdempotencyKey } from './misije-klijent.js';
import { api } from './api.js';
import { obrisiGostMisijePohranu, procitajGostMisijePohranu } from './misije-gost-pohrana.js';
import { osvjeziSocketIdentitet } from './socket.js';
import { oznaciTutorialOdradenim, tutorialOdradenIzPohrane } from './tutorial-stanje.js';
import { zabiljeziUmamiDogadjaj } from './umami.js';

export async function osigurajMigracijuGostMisija(): Promise<boolean> {
  try {
    await migrirajGostMisije(noviIdempotencyKey());
    obrisiGostMisijePohranu();
    return true;
  } catch {
    // Lokalni zapis ostaje za retry; registracija je već uspjela.
    return false;
  }
}

type OdgovorMigracijeDnevnogGosta = {
  ok?: boolean;
  xpStvarnoDodijeljeno?: number;
  vecMigrirano?: boolean;
};

async function osvjeziPrikazNakonDnevneMigracije(): Promise<void> {
  try {
    const [{ invalidirajProfil, osigurajProfil }, naslovnica] = await Promise.all([
      import('./stanje-profila.svelte.js'),
      import('./stanje-naslovnica.svelte.js'),
    ]);
    invalidirajProfil();
    naslovnica.invalidirajNaslovnicaSazetak();
    await Promise.all([
      osigurajProfil({ forsaj: true }),
      naslovnica.osigurajNaslovnicaSazetak({ forsaj: true }),
    ]);
  } catch {
    // Prikaz se osvježi na sljedećem dohvatu profila ili sažetka.
  }
}

/** Idempotentna isplata 200 XP za današnji gostujući Izazov dana. Sigurno za retry. */
export async function osigurajMigracijuGostIzazovaDana(): Promise<boolean> {
  if (!jeRegistriranKorisnik()) return false;
  try {
    const odgovor = await api<OdgovorMigracijeDnevnogGosta>('/izazovi/migriraj-dnevni-gosta', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    if ((odgovor.xpStvarnoDodijeljeno ?? 0) > 0) {
      await osvjeziPrikazNakonDnevneMigracije();
    }
    return true;
  } catch {
    // Registracija je već uspjela; sljedeći posjet ponavlja isplatu.
    return false;
  }
}

async function uskladiGostMisijeNakonSesije(postojeciRacun: boolean): Promise<void> {
  if (!postojeciRacun) {
    await osigurajMigracijuGostMisija();
    await osigurajMigracijuGostIzazovaDana();
    return;
  }
  // Dnevni XP ne ovisi o lokalnom zapisu misija; retry i nakon prijave.
  await osigurajMigracijuGostIzazovaDana();
  const pohrana = procitajGostMisijePohranu();
  if (!pohrana) return;
  try {
    const profil = await fetch(apiUrl('/profil'), {
      headers: { authorization: `Bearer ${dohvatiAuthToken()}` },
    });
    if (profil.ok) {
      const tijelo = (await profil.json()) as { igracId?: string };
      if (tijelo.igracId && tijelo.igracId === pohrana.igracId) {
        await osigurajMigracijuGostMisija();
        return;
      }
    }
  } catch {
    // Ako profil nije dostupan, lokalni zapis se briše kao prijava u drugi račun.
  }
  obrisiGostMisijePohranu();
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
