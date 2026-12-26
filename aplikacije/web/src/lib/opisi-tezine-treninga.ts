import type { ProfilBotaIzazova } from 'zajednicko';

/** Kratki opis ponašanja bota na setupu Treninga — usklađen s POLUGE_PROFILA_BOTA i štednjom Početnika. */
export const OPISI_TEZINE_TRENINGA: Readonly<Record<ProfilBotaIzazova, string>> = {
  pocetnik: 'Čuva te: ostavlja riječi s više nastavaka i češće kaže da ne zna.',
  iskusni: 'Igra uravnoteženo: ponekad napadne težim završetkom, ponekad zastane.',
  majstor: 'Rijetko zastane i češće ostavlja teške nastavke.',
  velemajstor: 'Gotovo uvijek bira jaku riječ i rijetko predaje.',
};

export function opisTezineTreninga(profil: ProfilBotaIzazova): string {
  return OPISI_TEZINE_TRENINGA[profil];
}
