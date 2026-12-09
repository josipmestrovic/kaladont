/**
 * Geometrija, raspored i preview vlastite mobilne tipkovnice (#229).
 * Ne dira draft ni slanje — to ostaje na unosu i kontroleru.
 */

export const RED_1 = ['e', 'r', 't', 'z', 'u', 'i', 'o', 'p', 'š'] as const;
export const RED_2 = ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'č', 'ć'] as const;
export const RED_3 = ['c', 'v', 'b', 'n', 'm', 'đ', 'ž'] as const;
export const REDOVI_SLOVA = [RED_1, RED_2, RED_3] as const;

const ZABRANJENA = new Set(['q', 'w', 'x', 'y']);

export function sveSlovneTipke(): string[] {
  return REDOVI_SLOVA.flat();
}

export function rasporedJeHrvatski(): boolean {
  const slova = sveSlovneTipke();
  if (slova.length !== 27) return false;
  if (new Set(slova).size !== 27) return false;
  if (slova.some((slovo) => ZABRANJENA.has(slovo))) return false;
  return RED_2.length === 11 && RED_1.length === 9 && RED_3.length === 7;
}

/**
 * Ponovno pokreće CSS animaciju na elementu kad broj poraste.
 * Namjerno ne čita prefers-reduced-motion: potres odbijene riječi ostaje.
 */
export function ponoviPotres(node: HTMLElement, broj: number) {
  let zadnji = broj;
  const pokreni = () => {
    node.style.animation = 'none';
    void node.offsetWidth;
    node.style.animation = '';
  };
  if (broj > 0) pokreni();
  return {
    update(novi: number) {
      if (novi > 0 && novi !== zadnji) pokreni();
      zadnji = novi;
    },
  };
}

/** W je širina nakon bočnih safe-area rubova. 24 = padding 12+12, 20 = deset razmaka po 2 px. */
export function sirinaSlovneTipke(sirinaNakonSafeArea: number): number {
  return (sirinaNakonSafeArea - 24 - 20) / 11;
}

export function sirinaBackspace(sirinaSlova: number): number {
  return 2 * sirinaSlova + 2;
}

export type ProfilTipkovnice = {
  niski: boolean;
  visinaTipke: number;
  visinaAkcije: number;
  velicinaOznake: number;
  visinaTipkovnice: number;
  visinaSklopa: number;
  stropTipkovnice: number;
  stropSklopa: number;
};

/** Razmak između X i Entera u donjem redu. Ujedno padding iznad inputa. */
export const RAZMAK_DONJEG_REDA_PX = 12;

/**
 * Visine prije safe area. Safe area se dodaje jednom ispod donjeg reda i nije u ovim brojevima.
 * Sklop uključuje padding iznad inputa (`RAZMAK_DONJEG_REDA_PX`).
 * Donji red (X + Enter) ima istu visinu kao nekadašnji Pošalji.
 */
export function profilTipkovnice(niski: boolean): ProfilTipkovnice {
  if (niski) {
    return {
      niski: true,
      visinaTipke: 36,
      visinaAkcije: 40,
      velicinaOznake: 22,
      visinaTipkovnice: 166,
      visinaSklopa: 222,
      stropTipkovnice: 175,
      stropSklopa: 240,
    };
  }
  return {
    niski: false,
    visinaTipke: 40,
    visinaAkcije: 44,
    velicinaOznake: 22,
    visinaTipkovnice: 190,
    visinaSklopa: 252,
    stropTipkovnice: 200,
    stropSklopa: 270,
  };
}

/** Širine donjeg reda. Bez X-a Enter zauzima cijeli red; X je kvadrat visine akcije. */
export function sirineDonjegReda(
  sirinaReda: number,
  xVidljiv: boolean,
  visinaAkcije: number,
): { x: number; razmak: number; enter: number } {
  const sirina = Math.max(0, sirinaReda);
  if (!xVidljiv) return { x: 0, razmak: 0, enter: sirina };
  const x = Math.min(sirina, Math.max(0, visinaAkcije));
  const razmak = sirina > x ? Math.min(RAZMAK_DONJEG_REDA_PX, sirina - x) : 0;
  return { x, razmak, enter: Math.max(0, sirina - x - razmak) };
}

export function jeNiskiProfil(usableHeight: number | null | undefined): boolean {
  return usableHeight != null && Number.isFinite(usableHeight) && usableHeight < 400;
}

export type RubTipke = 'lijevo' | 'desno' | 'sredina';

export function rubTipke(indeks: number, brojURedu: number): RubTipke {
  if (brojURedu <= 1) return 'sredina';
  if (indeks <= 0) return 'lijevo';
  if (indeks >= brojURedu - 1) return 'desno';
  return 'sredina';
}

export type PregledZapis = {
  pointerId: number;
  tipkaId: string;
  znak: string;
  generacija: number;
};

export type StanjePregleda = {
  brojac: number;
  zapisi: PregledZapis[];
};

export function praznoStanjePregleda(): StanjePregleda {
  return { brojac: 0, zapisi: [] };
}

export function pokaziPregled(
  stanje: StanjePregleda,
  ulaz: { pointerId: number; tipkaId: string; znak: string; dopusteno: boolean },
): { stanje: StanjePregleda; generacija: number | null } {
  if (!ulaz.dopusteno) return { stanje, generacija: null };
  const generacija = stanje.brojac + 1;
  const zapisi = stanje.zapisi.filter((zapis) => zapis.pointerId !== ulaz.pointerId);
  zapisi.push({
    pointerId: ulaz.pointerId,
    tipkaId: ulaz.tipkaId,
    znak: ulaz.znak,
    generacija,
  });
  return { stanje: { brojac: generacija, zapisi }, generacija };
}

export function makniPregledPointera(stanje: StanjePregleda, pointerId: number): StanjePregleda {
  return { brojac: stanje.brojac, zapisi: stanje.zapisi.filter((zapis) => zapis.pointerId !== pointerId) };
}

/** Stari timeout ne smije sakriti noviju generaciju istog pointera. */
export function istekaoPregled(
  stanje: StanjePregleda,
  pointerId: number,
  generacija: number,
): StanjePregleda {
  return {
    brojac: stanje.brojac,
    zapisi: stanje.zapisi.filter(
      (zapis) => !(zapis.pointerId === pointerId && zapis.generacija === generacija),
    ),
  };
}

export function smijePrimijenitiGestu(
  pocetniTurnToken: string | null | undefined,
  aktualniTurnToken: string | null | undefined,
): boolean {
  const pocetni = pocetniTurnToken?.trim() || null;
  const aktualni = aktualniTurnToken?.trim() || null;
  return pocetni != null && pocetni === aktualni;
}

/**
 * Koliko dugo click iste tipke nakon pointerup-a nije novi unos.
 * Spori Android zna click poslati i nakon 50 ms; prozor mora pokriti taj zaostatak,
 * a da brzi dodir dviju različitih tipki i dalje upiše obje.
 */
export const PROZOR_KLIKA_NAKON_POINTERA_MS = 400;

/** Zadnje vrijeme pointer aktivacije po tipki. Click bez zapisa i dalje vrijedi. */
export type AktivacijePointera = Readonly<Record<string, number>>;

export function zapamtiAktivacijuPointera(
  aktivacije: AktivacijePointera,
  tipkaId: string,
  vrijemeMs: number,
): AktivacijePointera {
  return { ...aktivacije, [tipkaId]: vrijemeMs };
}

/** Click iste tipke unutar prozora je eho pointera, uključujući odbijenu gestu. */
export function clickJeDuplikatPointera(
  aktivacije: AktivacijePointera,
  tipkaId: string,
  vrijemeMs: number,
  prozorMs = PROZOR_KLIKA_NAKON_POINTERA_MS,
): boolean {
  const pocetak = aktivacije[tipkaId];
  if (pocetak == null || !Number.isFinite(pocetak) || !Number.isFinite(vrijemeMs)) return false;
  const proteklo = vrijemeMs - pocetak;
  return proteklo >= 0 && proteklo <= prozorMs;
}

export type Pravokutnik = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

/** Točka otpuštanja je još na gumbu, uključujući rub. */
export function tockaJeUnutarPravokutnika(
  x: number,
  y: number,
  pravokutnik: Pravokutnik,
): boolean {
  return (
    x >= pravokutnik.left &&
    x <= pravokutnik.right &&
    y >= pravokutnik.top &&
    y <= pravokutnik.bottom
  );
}

/**
 * Pošalji i Ne znam: samo isti pritisak koji je počeo na gumbu i završio na njemu.
 * Klizanje prsta van ne aktivira, čak i kad touch capture ipak pošalje pointerup.
 */
export function smijeAktiviratiOtpustanjePointera(ulaz: {
  button: number;
  pointerId: number;
  zapamceniPointerId: number | null;
  unutar: boolean;
  onemogucen: boolean;
}): boolean {
  return (
    ulaz.button === 0 &&
    ulaz.zapamceniPointerId != null &&
    ulaz.zapamceniPointerId === ulaz.pointerId &&
    ulaz.unutar &&
    !ulaz.onemogucen
  );
}
