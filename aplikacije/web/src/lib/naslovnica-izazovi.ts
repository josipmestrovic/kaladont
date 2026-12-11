/** Tekst kartice Izazovi na naslovnici. Napredak se ne prikazuje da visina stavke ostane stalna. */
import { BROJ_AKTIVNIH_IZAZOVA } from 'zajednicko';

export type PrikazIzazovaKartice = { vrsta: 'default'; opis: string };

export function defaultOpisIzazova(ukupno = BROJ_AKTIVNIH_IZAZOVA): string {
  return `Prelazi ${ukupno} sve težih nivoa.`;
}

export function prikazIzazovaKartice(): PrikazIzazovaKartice {
  return { vrsta: 'default', opis: defaultOpisIzazova() };
}
