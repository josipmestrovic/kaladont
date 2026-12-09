import { describe, expect, it } from 'vitest';
import {
  istekaoPregled,
  jeNiskiProfil,
  makniPregledPointera,
  pokaziPregled,
  praznoStanjePregleda,
  profilTipkovnice,
  rasporedJeHrvatski,
  RED_2,
  rubTipke,
  sirinaBackspace,
  sirinaSlovneTipke,
  sirineDonjegReda,
  smijePrimijenitiGestu,
  sveSlovneTipke,
  zapamtiAktivacijuPointera,
  clickJeDuplikatPointera,
  smijeAktiviratiOtpustanjePointera,
  tockaJeUnutarPravokutnika,
  PROZOR_KLIKA_NAKON_POINTERA_MS,
  type AktivacijePointera,
} from './kaladont-tipkovnica.js';

describe('raspored i širina', () => {
  it('ima 27 hrvatskih slova u redovima 9/11/7, bez q/w/x/y', () => {
    expect(rasporedJeHrvatski()).toBe(true);
    expect(sveSlovneTipke()).toHaveLength(27);
    expect(RED_2.at(-2)).toBe('č');
    expect(RED_2.at(-1)).toBe('ć');
    for (const slovo of ['q', 'w', 'x', 'y']) {
      expect(sveSlovneTipke()).not.toContain(slovo);
    }
  });

  it('širina na 360/375/390 i Backspace 2K+2, bez safe area u formuli', () => {
    expect(sirinaSlovneTipke(360)).toBeCloseTo(28.7273, 2);
    expect(sirinaBackspace(sirinaSlovneTipke(360))).toBeCloseTo(59.4545, 2);
    expect(sirinaSlovneTipke(375)).toBeCloseTo(30.0909, 2);
    expect(sirinaSlovneTipke(390)).toBeCloseTo(31.4545, 2);
    expect(sirinaSlovneTipke(360)).toBeGreaterThanOrEqual(28);
  });
});

describe('visinski budžet', () => {
  it('standardni i niski profil ostaju u stropu, odvojeno od safe area', () => {
    const standard = profilTipkovnice(false);
    const niski = profilTipkovnice(true);
    expect(standard.visinaTipkovnice).toBe(190);
    expect(standard.visinaSklopa).toBe(252);
    expect(standard.visinaTipkovnice).toBeLessThanOrEqual(standard.stropTipkovnice);
    expect(standard.visinaSklopa).toBeLessThanOrEqual(standard.stropSklopa);
    expect(standard.visinaSklopa + 34).toBe(286);
    expect(niski.visinaTipke).toBe(36);
    expect(niski.visinaAkcije).toBe(40);
    expect(niski.visinaTipkovnice).toBe(166);
    expect(niski.visinaSklopa).toBe(222);
    expect(niski.visinaTipkovnice).toBeLessThanOrEqual(niski.stropTipkovnice);
    expect(niski.visinaSklopa).toBeLessThanOrEqual(niski.stropSklopa);
  });

  it('donji red: X je kvadrat, Enter puni ostatak, a bez X-a Enter je cijeli red', () => {
    const saX = sirineDonjegReda(360, true, 44);
    expect(saX.x).toBe(44);
    expect(saX.razmak).toBeGreaterThanOrEqual(12);
    expect(saX.enter).toBe(360 - 44 - 12);
    expect(saX.enter).toBeGreaterThan(saX.x);
    expect(sirineDonjegReda(360, false, 44)).toEqual({ x: 0, razmak: 0, enter: 360 });
  });

  it('niski profil je ispod 400 px visine hosta', () => {
    expect(jeNiskiProfil(399)).toBe(true);
    expect(jeNiskiProfil(400)).toBe(false);
    expect(jeNiskiProfil(null)).toBe(false);
  });
});

describe('preview i gesta poteza', () => {
  it('dva palca ostaju odvojena, a stari timeout ne gasi novi prikaz', () => {
    let stanje = praznoStanjePregleda();
    const lijevi = pokaziPregled(stanje, {
      pointerId: 1,
      tipkaId: 'a',
      znak: 'a',
      dopusteno: true,
    });
    stanje = lijevi.stanje;
    const desni = pokaziPregled(stanje, {
      pointerId: 2,
      tipkaId: 'š',
      znak: 'š',
      dopusteno: true,
    });
    stanje = desni.stanje;
    expect(stanje.zapisi).toHaveLength(2);
    const ponovo = pokaziPregled(stanje, {
      pointerId: 1,
      tipkaId: 'a',
      znak: 'a',
      dopusteno: true,
    });
    stanje = istekaoPregled(ponovo.stanje, 1, lijevi.generacija!);
    expect(stanje.zapisi.some((zapis) => zapis.pointerId === 1 && zapis.generacija === ponovo.generacija)).toBe(
      true,
    );
    expect(stanje.zapisi.some((zapis) => zapis.pointerId === 2)).toBe(true);
  });

  it('disabled tipka i odlazak pointera ne ostavljaju preview', () => {
    const stanje = praznoStanjePregleda();
    expect(
      pokaziPregled(stanje, { pointerId: 1, tipkaId: 'a', znak: 'a', dopusteno: false }).generacija,
    ).toBeNull();
    const pokazan = pokaziPregled(stanje, {
      pointerId: 1,
      tipkaId: 'a',
      znak: 'a',
      dopusteno: true,
    }).stanje;
    expect(makniPregledPointera(pokazan, 1).zapisi).toHaveLength(0);
  });

  it('gesta starog poteza ne smije proći u novi', () => {
    expect(smijePrimijenitiGestu('tok-1', 'tok-1')).toBe(true);
    expect(smijePrimijenitiGestu('tok-1', 'tok-2')).toBe(false);
    expect(smijePrimijenitiGestu(null, 'tok-2')).toBe(false);
  });

  it('rubne tipke se prepoznaju', () => {
    expect(rubTipke(0, 11)).toBe('lijevo');
    expect(rubTipke(10, 11)).toBe('desno');
    expect(rubTipke(4, 11)).toBe('sredina');
  });
});

type DogadajTipke =
  | { vrsta: 'pointerup'; tipkaId: string; vrijeme: number; primijeni: boolean }
  | { vrsta: 'click'; tipkaId: string; vrijeme: number };

/** Isti redoslijed kao komponenta: pointerup pamti tipku i upisuje samo valjanu gestu; click u prozoru se guta. */
function primijeniDogadaje(dogadaji: readonly DogadajTipke[]): string[] {
  let aktivacije: AktivacijePointera = {};
  const upis: string[] = [];
  for (const dogadaj of dogadaji) {
    if (dogadaj.vrsta === 'pointerup') {
      aktivacije = zapamtiAktivacijuPointera(aktivacije, dogadaj.tipkaId, dogadaj.vrijeme);
      if (dogadaj.primijeni) upis.push(dogadaj.tipkaId);
      continue;
    }
    if (!clickJeDuplikatPointera(aktivacije, dogadaj.tipkaId, dogadaj.vrijeme)) {
      upis.push(dogadaj.tipkaId);
    }
  }
  return upis;
}

describe('click nakon pointera', () => {
  it('prozor je između 300 i 500 ms', () => {
    expect(PROZOR_KLIKA_NAKON_POINTERA_MS).toBeGreaterThanOrEqual(300);
    expect(PROZOR_KLIKA_NAKON_POINTERA_MS).toBeLessThanOrEqual(500);
  });

  it('pointerup pa zakašnjeli click iste tipke ne upisuje dvaput', () => {
    const upis = primijeniDogadaje([
      { vrsta: 'pointerup', tipkaId: 'slovo-k', vrijeme: 1_000, primijeni: true },
      { vrsta: 'click', tipkaId: 'slovo-k', vrijeme: 1_000 + PROZOR_KLIKA_NAKON_POINTERA_MS },
    ]);
    expect(upis).toEqual(['slovo-k']);
  });

  it('čisti click bez pointera upisuje tipku', () => {
    expect(primijeniDogadaje([{ vrsta: 'click', tipkaId: 'slovo-a', vrijeme: 1_000 }])).toEqual([
      'slovo-a',
    ]);
  });

  it('brzi dodir dviju različitih tipki upisuje obje', () => {
    const upis = primijeniDogadaje([
      { vrsta: 'pointerup', tipkaId: 'slovo-a', vrijeme: 1_000, primijeni: true },
      { vrsta: 'pointerup', tipkaId: 'slovo-b', vrijeme: 1_030, primijeni: true },
      { vrsta: 'click', tipkaId: 'slovo-a', vrijeme: 1_080 },
      { vrsta: 'click', tipkaId: 'slovo-b', vrijeme: 1_090 },
    ]);
    expect(upis).toEqual(['slovo-a', 'slovo-b']);
  });

  it('odbijena gesta ne upisuje ništa, ni kad click stigne u novi potez', () => {
    const upis = primijeniDogadaje([
      { vrsta: 'pointerup', tipkaId: 'slovo-k', vrijeme: 1_000, primijeni: false },
      { vrsta: 'click', tipkaId: 'slovo-k', vrijeme: 1_000 + PROZOR_KLIKA_NAKON_POINTERA_MS },
    ]);
    expect(upis).toEqual([]);
  });
});

describe('otpuštanje Pošalji i Ne znam', () => {
  const pritisak = {
    button: 0,
    pointerId: 4,
    zapamceniPointerId: 4,
    unutar: true,
    onemogucen: false,
  };

  it('aktivira samo isti pritisak koji je još na gumbu', () => {
    expect(smijeAktiviratiOtpustanjePointera(pritisak)).toBe(true);
    expect(tockaJeUnutarPravokutnika(10, 10, { left: 0, right: 20, top: 0, bottom: 20 })).toBe(true);
  });

  it('ne aktivira klizanje van, tuđi pointer ni onemogućen gumb', () => {
    expect(smijeAktiviratiOtpustanjePointera({ ...pritisak, unutar: false })).toBe(false);
    expect(smijeAktiviratiOtpustanjePointera({ ...pritisak, zapamceniPointerId: null })).toBe(false);
    expect(smijeAktiviratiOtpustanjePointera({ ...pritisak, pointerId: 9 })).toBe(false);
    expect(smijeAktiviratiOtpustanjePointera({ ...pritisak, onemogucen: true })).toBe(false);
    expect(tockaJeUnutarPravokutnika(21, 10, { left: 0, right: 20, top: 0, bottom: 20 })).toBe(false);
  });
});
