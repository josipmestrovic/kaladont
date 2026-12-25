/** Dijeljeni dohvat GET /profil s deduplikacijom i zaštitom od kasnih odgovora. */
import type { AvatarConfigV1 } from 'zajednicko';
import { sljedecaRevizijaDohvata } from './revizija-dohvata.js';

export type ProfilIskustvo = {
  razina: number;
  ukupno: number;
  uRazini: number;
  doIduce: number | null;
};

export type ProfilSnapshot = {
  igracId: string;
  nadimak: string;
  avatarId: number;
  rang: string | null;
  rang1v1: string | null;
  email: string | null;
  vrsta: 'gost' | 'registriran' | 'admin';
  avatarConfig: AvatarConfigV1 | null;
  avatarSlikaHash?: string | null;
  iskustvo?: ProfilIskustvo;
  /** Završene javne partije (N2+N3+N4); nedostaje dok sažetak nije stigao. */
  odigraneJavne?: number;
};

export type StatusProfila = 'prazno' | 'ucitavanje' | 'spreman' | 'greska';

export type ProfilApiOdgovor = {
  tijelo: ProfilSnapshot;
  authToken: string;
};

export type ProfilApi = (
  putanja: string,
  opcije?: RequestInit,
) => Promise<ProfilApiOdgovor>;

export type ProfilResursOvisnosti = {
  api: ProfilApi;
  oporavi401: (ocekivaniToken: string) => Promise<string | null>;
  jeApiGreska401: (greska: unknown) => boolean;
  dohvatiAuthTokenZa401: (greska: unknown) => string | null;
  dohvatiTrenutniAuthToken: () => string;
};

export function stvoriProfilResurs(ovisnosti: ProfilResursOvisnosti) {
  let snapshot: ProfilSnapshot | null = null;
  let status: StatusProfila = 'prazno';
  let potpun = false;
  let authToken = '';
  let generacija = 0;
  /** Generacija zadnjeg uspješnog punog GET /profil. */
  let generacijaSnapshota = -1;
  let inFlight: Promise<void> | null = null;
  let revizijaSnapshot = 0;
  let revizijaAktivnogDohvata = 0;
  let odgodeniSazetak:
    | { profil: ProfilSnapshot; authToken: string; revizija: number }
    | null = null;
  let zatrazenPuniProfil = false;
  const pretplatnici = new Set<() => void>();

  function objavi() {
    for (const cb of pretplatnici) cb();
  }

  function postavi(
    novi: ProfilSnapshot | null,
    noviStatus: StatusProfila,
    noviPotpun: boolean,
    noviAuthToken: string,
  ) {
    if (!novi) {
      revizijaSnapshot = 0;
    }
    snapshot = novi;
    status = noviStatus;
    potpun = noviPotpun;
    authToken = noviAuthToken;
    objavi();
  }

  function postaviGresku(): void {
    const trenutniToken = ovisnosti.dohvatiTrenutniAuthToken();
    if (
      odgodeniSazetak
      && odgodeniSazetak.authToken === trenutniToken
    ) {
      const sazetak = odgodeniSazetak;
      odgodeniSazetak = null;
      revizijaSnapshot = sazetak.revizija;
      postavi(
        sazetak.profil,
        'greska',
        false,
        sazetak.authToken,
      );
      return;
    }
    if (!potpun && snapshot && authToken === trenutniToken) {
      postavi(snapshot, 'greska', false, authToken);
      return;
    }
    odgodeniSazetak = null;
    postavi(null, 'greska', false, '');
  }

  async function dohvati(mojaGeneracija: number, pokusaji: number): Promise<void> {
    if (!snapshot) {
      status = 'ucitavanje';
      objavi();
    }

    let oporavakOdrađen = false;
    let promjenaIdentitetaOdradena = false;
    let pokusaj = 0;
    while (pokusaj < pokusaji) {
      if (mojaGeneracija !== generacija) return;
      try {
        const revizijaDohvata = sljedecaRevizijaDohvata();
        revizijaAktivnogDohvata = revizijaDohvata;
        const { tijelo: odgovor, authToken } = await ovisnosti.api('/profil');
        if (mojaGeneracija !== generacija) return;
        if (ovisnosti.dohvatiTrenutniAuthToken() !== authToken) {
          if (
            promjenaIdentitetaOdradena
            || !ovisnosti.dohvatiTrenutniAuthToken()
          ) {
            postaviGresku();
            return;
          }
          promjenaIdentitetaOdradena = true;
          postavi(null, 'ucitavanje', false, '');
          continue;
        }
        let puniOdgovor = odgovor;
        let primijenjenaRevizija = revizijaDohvata;
        if (
          odgodeniSazetak
          && odgodeniSazetak.revizija > primijenjenaRevizija
          && odgodeniSazetak.authToken === authToken
          && odgodeniSazetak.profil.igracId === odgovor.igracId
        ) {
          puniOdgovor = { ...odgovor, ...odgodeniSazetak.profil };
          primijenjenaRevizija = odgodeniSazetak.revizija;
        }
        odgodeniSazetak = null;
        revizijaSnapshot = primijenjenaRevizija;
        postavi(puniOdgovor, 'spreman', true, authToken);
        generacijaSnapshota = mojaGeneracija;
        return;
      } catch (greska) {
        if (mojaGeneracija !== generacija) return;
        if (!oporavakOdrađen && ovisnosti.jeApiGreska401(greska)) {
          oporavakOdrađen = true;
          const ocekivaniToken = ovisnosti.dohvatiAuthTokenZa401(greska);
          if (!ocekivaniToken) {
            postaviGresku();
            return;
          }
          const noviToken = await ovisnosti
            .oporavi401(ocekivaniToken)
            .catch(() => null);
          if (mojaGeneracija !== generacija) return;
          if (
            !noviToken
            || ovisnosti.dohvatiTrenutniAuthToken() !== noviToken
          ) {
            postaviGresku();
            return;
          }
          if (mojaGeneracija !== generacija) return;
          continue;
        }
        pokusaj += 1;
        if (pokusaj < pokusaji) await new Promise((r) => setTimeout(r, 250 * pokusaj));
      }
    }
    if (mojaGeneracija !== generacija) return;
    postaviGresku();
  }

  let vlasnikCiklusa: object | null = null;

  async function izvrsiOsiguranje(pokusaji: number, ciklus: object): Promise<void> {
    for (;;) {
      const mojaGeneracija = generacija;
      await dohvati(mojaGeneracija, pokusaji);
      // Invalidacija ili noviji ciklus preuzima dohvat; odspojena petlja ne smije nastaviti.
      if (vlasnikCiklusa !== ciklus) return;
      if (mojaGeneracija === generacija) return;
      // Noviji forsaj već upisao puni profil, ili je invalidacija ugasila ovaj ciklus.
      if (generacijaSnapshota === generacija && potpun) return;
      if (status === 'prazno') return;
    }
  }

  async function osiguraj(opcije: { forsaj?: boolean; pokusaji?: number } = {}): Promise<void> {
    zatrazenPuniProfil = true;
    if (opcije.forsaj) {
      generacija += 1;
      if (inFlight) {
        await inFlight.catch(() => {});
      }
      // Drugi paralelni forsaj već pokrenuo novi dohvat — pridruži se umjesto ranog returna.
      if (inFlight) {
        await inFlight;
        return;
      }
      // Prethodni vlasnik je već dovršio zamjenski dohvat za ovu generaciju.
      if (generacijaSnapshota === generacija && potpun && status === 'spreman') {
        return;
      }
    } else if (inFlight) {
      await inFlight;
      return;
    }

    const ciklus = {};
    const ovajDohvat = izvrsiOsiguranje(opcije.pokusaji ?? 3, ciklus);
    vlasnikCiklusa = ciklus;
    inFlight = ovajDohvat;
    try {
      await ovajDohvat;
    } finally {
      if (inFlight === ovajDohvat) {
        inFlight = null;
        revizijaAktivnogDohvata = 0;
      }
      if (vlasnikCiklusa === ciklus) {
        vlasnikCiklusa = null;
      }
    }
  }

  function invalidiraj() {
    generacija += 1;
    generacijaSnapshota = -1;
    vlasnikCiklusa = null;
    inFlight = null;
    odgodeniSazetak = null;
    postavi(null, 'prazno', false, '');
  }

  function azurirajAvatar(avatarConfig: AvatarConfigV1, avatarSlikaHash: string | null = null) {
    if (!snapshot) return;
    postavi(
      { ...snapshot, avatarConfig, avatarSlikaHash },
      status === 'greska' || status === 'prazno' ? 'spreman' : status,
      potpun,
      authToken,
    );
  }

  /** Hidracija iz `GET /naslovnica/sazetak` — bez zasebnog GET /profil. */
  function postaviIzSazetka(
    novi: ProfilSnapshot,
    tokenSazetka: string,
    revizijaSazetka: number,
  ) {
    if (
      tokenSazetka !== ovisnosti.dohvatiTrenutniAuthToken()
    ) return;
    if (revizijaSazetka <= revizijaSnapshot) return;
    if (inFlight) {
      if (revizijaSazetka <= revizijaAktivnogDohvata) return;
      if (
        !odgodeniSazetak
        || revizijaSazetka > odgodeniSazetak.revizija
      ) {
        odgodeniSazetak = {
          profil: novi,
          authToken: tokenSazetka,
          revizija: revizijaSazetka,
        };
      }
      return;
    }
    if (
      potpun
      && snapshot
      && snapshot.igracId === novi.igracId
      && authToken === tokenSazetka
    ) {
      revizijaSnapshot = revizijaSazetka;
      postavi({ ...snapshot, ...novi }, 'spreman', true, tokenSazetka);
      return;
    }
    const trebaPuniProfil = zatrazenPuniProfil;
    revizijaSnapshot = revizijaSazetka;
    postavi(novi, 'spreman', false, tokenSazetka);
    if (trebaPuniProfil) void osiguraj({ forsaj: true });
  }

  return {
    get snapshot() {
      return snapshot;
    },
    get status() {
      return status;
    },
    get potpun() {
      return potpun;
    },
    get generacija() {
      return generacija;
    },
    get imaInFlight() {
      return inFlight !== null;
    },
    osiguraj,
    invalidiraj,
    azurirajAvatar,
    postaviIzSazetka,
    pretplatiSe(cb: () => void) {
      pretplatnici.add(cb);
      return () => {
        pretplatnici.delete(cb);
      };
    },
  };
}

export type ProfilResurs = ReturnType<typeof stvoriProfilResurs>;
