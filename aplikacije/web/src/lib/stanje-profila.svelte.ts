/**
 * Klijentski snapshot profila dijeljen između Headera i naslovnice.
 * Jedan in-flight GET /profil po ciklusu; invalidacija pri promjeni identiteta.
 * Samo u browseru — bez SSR mutable singletona.
 */
import { browser } from '$app/environment';
import { apiSAuthTokenom, ApiGreska } from '$lib/api.js';
import {
  dohvatiAuthToken,
  osvjeziGostSesijuNakon401,
} from '$lib/identitet.js';
import {
  stvoriProfilResurs,
  type ProfilResurs,
  type ProfilSnapshot,
  type StatusProfila,
} from '$lib/profil-resurs.js';
import type { AvatarConfigV1 } from 'zajednicko';

/** Mutirajuća kutija — Svelte ne dopušta reassign exportanog `$state`. */
export const stanjeProfila = $state<{
  profil: ProfilSnapshot | null;
  status: StatusProfila;
  potpun: boolean;
}>({
  profil: null,
  status: 'prazno',
  potpun: false,
});

let resurs: ProfilResurs | null = null;
let osluskujePromjenuIdentiteta = false;

function sinkroniziraj() {
  if (!resurs) return;
  stanjeProfila.profil = resurs.snapshot;
  stanjeProfila.status = resurs.status;
  stanjeProfila.potpun = resurs.potpun;
}

function osigurajResurs(): ProfilResurs | null {
  if (!browser) return null;
  if (!resurs) {
    resurs = stvoriProfilResurs({
      api: apiSAuthTokenom,
      oporavi401: (ocekivaniToken) =>
        osvjeziGostSesijuNakon401({
          ocekivaniToken,
        }),
      jeApiGreska401: (greska) => greska instanceof ApiGreska && greska.status === 401,
      dohvatiAuthTokenZa401: (greska) =>
        greska instanceof ApiGreska ? greska.dohvatiAuthTokenZaZahtjev() : null,
      dohvatiTrenutniAuthToken: dohvatiAuthToken,
    });
    resurs.pretplatiSe(sinkroniziraj);
    sinkroniziraj();
    if (!osluskujePromjenuIdentiteta) {
      osluskujePromjenuIdentiteta = true;
      window.addEventListener('kaladont:identitet-promijenjen', () => {
        const aktivni = osigurajResurs();
        if (!aktivni) return;
        aktivni.invalidiraj();
        void aktivni.osiguraj({ forsaj: true });
      });
    }
  }
  return resurs;
}

export function osigurajProfil(opcije?: { forsaj?: boolean; pokusaji?: number }): Promise<void> {
  const aktivni = osigurajResurs();
  if (!aktivni) return Promise.resolve();
  return aktivni.osiguraj(opcije);
}

export function invalidirajProfil(): void {
  osigurajResurs()?.invalidiraj();
}

export function azurirajAvatarProfila(avatarConfig: AvatarConfigV1, avatarSlikaHash: string | null = null): void {
  osigurajResurs()?.azurirajAvatar(avatarConfig, avatarSlikaHash);
}

/** Hidracija snapshota iz `/naslovnica/sazetak` (Header dijeli podatke bez GET /profil). */
export function postaviProfilIzSazetka(
  snapshot: ProfilSnapshot,
  authToken: string,
  revizijaDohvata: number,
): void {
  osigurajResurs()?.postaviIzSazetka(snapshot, authToken, revizijaDohvata);
}

export type { ProfilSnapshot, StatusProfila };
