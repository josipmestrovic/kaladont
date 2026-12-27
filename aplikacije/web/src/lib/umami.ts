/** Cookieless Umami događaji — nikad ne smiju rušiti UI. */

declare global {
  interface Window {
    umami?: {
      track: (
        event: string,
        data?: Record<string, string>,
      ) => void | Promise<unknown>;
    };
  }
}

export type UmamiIzvor =
  | 'naslovnica'
  | 'izbornik_profila'
  | 'zavrsetak_partije'
  | 'zavrsetak_izazova'
  | 'zavrsetak_treninga'
  | 'profil'
  | 'dostignuca'
  | 'kolekcija'
  | 'footer'
  | 'misije'
  | 'ljestvice'
  | 'izazovi'
  | 'postavke'
  | 'prijava'
  | 'registracija'
  | 'potvrda_emaila'
  | 'reset_lozinke'
  | 'zaboravljena_lozinka'
  | 'zahvala'
  | 'avatar_editor'
  | 'obavijest_misije'
  | 'privatna_soba'
  | 'ostalo';

export type UmamiMod = 'brza_igra' | 'izazovi' | 'trening' | 'privatna_soba';

export type UmamiOdrediste =
  | 'ljestvice'
  | 'misije'
  | 'kolekcija'
  | 'dostignuca'
  | 'profil'
  | 'pravila'
  | 'blog'
  | 'o-igri'
  | 'novosti'
  | 'povratne-informacije';

export type UmamiPayloadi = {
  'mod-klik': { mod: UmamiMod; izvor: UmamiIzvor };
  'brza-igra-format': { format: 'dvoboj' | 'troboj'; izvor: UmamiIzvor };
  'navigacija-klik': { odrediste: UmamiOdrediste; izvor: UmamiIzvor };
  'registracija-klik': { izvor: UmamiIzvor; metoda?: 'google' | 'email' };
  'prijava-klik': { izvor: UmamiIzvor };
  'registracija-uspjesna': undefined;
  'privatna-soba-kreirana': undefined;
  'privatna-soba-link-kopiran': undefined;
  'avatar-uredjivanje-otvoreno': { izvor: UmamiIzvor };
  'avatar-spremljen': undefined;
  'povratne-informacije-poslane': undefined;
  'klijentska-greska': { status: string; putanja: string };
  'tutorial-pokrenut': { uredjaj: 'desktop' | 'mobile'; gost: 'da' | 'ne'; verzija: string };
  'tutorial-korak': { korak: string; akcija: 'viewed' | 'completed'; vrijeme_sec: string };
  'tutorial-odustao': { korak: string; vrijeme_sec: string; potezi: string; uredjaj: 'desktop' | 'mobile' };
  'tutorial-zavrsen': {
    ishod: 'win' | 'loss' | 'surrender';
    potezi: string;
    ukupno_poteza: string;
    trajanje_sec: string;
    botovi: string;
    nevaljani: string;
    prva_rijec_sec: string;
    uredjaj: 'desktop' | 'mobile';
  };
  'tutorial-rijec': {
    valjana: 'da' | 'ne';
    prva: 'da' | 'ne';
    opasna: 'da' | 'ne';
    vrijeme_ms: string;
    pokusaj: string;
    greska?: string;
  };
  'tutorial-predaja': { blokirano: 'da' | 'ne' };
  'tutorial-pomoc': { izbacio_bota: 'da' | 'ne' };
  'tutorial-auth': { vrsta: 'login' | 'signup'; mjesto: 'pre_tutorial' | 'post_tutorial' };
  'tutorial-nakon': { akcija: 'see_modes' | 'continue_play' | 'close' };
  'tutorial-prva-igra': {
    kontekst: 'javna' | 'privatna' | 'trening' | 'izazov';
    od_tutoriala_s: '0-30' | '31-60' | '61-180' | '181-600' | '601plus' | 'nepoznato';
  };
  'igra-zapoceta': {
    kontekst: 'javna' | 'privatna' | 'trening' | 'izazov';
    redni: '1' | '2' | '3plus';
    do_prve_s?: '0-30' | '31-60' | '61-180' | '181-600' | '601plus';
  };
  'tutorial-racun': undefined;
  'red-ulazak': { ljudi_u_redu: '1' | '2' | '3'; online_ljudi: '1' | '2-5' | '6-20' | '21plus' };
  'red-odustani': { ljudi_u_redu: '1' | '2' | '3'; online_ljudi: '1' | '2-5' | '6-20' | '21plus' };
  'red-online': { online_ljudi: '1' | '2-5' | '6-20' | '21plus' };
  'red-popuni-botove': { ljudi_u_redu: '1'; cekanje_s: '0-5' | '6-10' | '11-20' | '21plus' };
  dijeljenje: {
    vrsta:
      | 'partija'
      | 'ljestvica'
      | 'izazovi_ukupno'
      | 'izazov_pojedinacno'
      | 'profil'
      | 'dostignuce'
      | 'kolekcija'
      | 'dnevni_izazov'
      | 'privatna_soba';
    izvor: UmamiIzvor;
    nacin: 'native' | 'clipboard' | 'legacy';
  };
};

export type UmamiDogadjaj = keyof UmamiPayloadi;

type ArgumeniDogadjaja<T extends UmamiDogadjaj> = UmamiPayloadi[T] extends undefined
  ? [naziv: T]
  : [naziv: T, podaci: UmamiPayloadi[T]];

export function zabiljeziUmamiDogadjaj<T extends UmamiDogadjaj>(
  ...args: ArgumeniDogadjaja<T>
): void {
  if (typeof window === 'undefined') return;

  const [naziv, podaci] = args;
  try {
    const rezultat = podaci
      ? window.umami?.track(naziv, podaci)
      : window.umami?.track(naziv);
    if (rezultat != null && typeof (rezultat as PromiseLike<unknown>).then === 'function') {
      void Promise.resolve(rezultat).catch(() => {
        // namjerno prazno — analitika ne smije rušiti UI
      });
    }
  } catch {
    // namjerno prazno
  }
}
