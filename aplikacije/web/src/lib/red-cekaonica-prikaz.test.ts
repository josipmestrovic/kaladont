import { describe, expect, it } from 'vitest';
import type { StanjeReda } from 'zajednicko';
import {
  brojLjudiURedu,
  kantaCekanjaSek,
  kantaLjudiURedu,
  kantaOnlineLjudi,
  preostaloDoUlaskaBotaMs,
  sekundeDoUlaskaBota,
  popunaBotovaAktivna,
  smijePrikazatiGumbPopune,
  tekstOdbrojavanjaBota,
  tekstOnlineIgraca,
  tekstOnlineIgracaPopup,
  trebaObjasnjenjePopune,
} from './red-cekaonica-prikaz.js';

function stanje(djelomicno: Partial<StanjeReda> & Pick<StanjeReda, 'mjesta'>): StanjeReda {
  return {
    mojIgracId: 'ja',
    mod: 'tri_igraca',
    prosjekCekanjaSek: 0,
    ...djelomicno,
  };
}

const covjek = {
  igracId: 'ja',
  nadimak: 'Ja',
  jeGost: true,
  jeBot: false,
  avatarId: 0,
  avatarConfig: null,
  avatarRevision: 0,
  rang: null,
  razina: 1,
  odigrane: 0,
  prosjekBodova: 0,
  postotakPobjeda: 0,
  trenutniNiz: 0,
  razinaVatre: 0 as const,
};

const bot = { ...covjek, igracId: 'bot', nadimak: 'Bot', jeGost: false, jeBot: true };

describe('red-cekaonica-prikaz', () => {
  it('gumb popune vidi se samo uz jednog čovjeka', () => {
    const sam = stanje({
      mjesta: [covjek, null, null],
      brojLjudiURedu: 1,
      smijePopunitiBotovima: true,
    });
    const dvojica = stanje({
      mjesta: [covjek, { ...covjek, igracId: 'drugi' }, null],
      brojLjudiURedu: 2,
      smijePopunitiBotovima: false,
      sljedeciBotUlazIso: '2026-12-25T10:00:10.000Z',
    });
    expect(smijePrikazatiGumbPopune(sam)).toBe(true);
    expect(smijePrikazatiGumbPopune(dvojica)).toBe(false);
    expect(trebaObjasnjenjePopune(dvojica)).toBe(true);
    expect(trebaObjasnjenjePopune(sam)).toBe(false);
  });

  it('copy i objašnjenje popune skrivaju se kad popuna botovima nije aktivna', () => {
    const bezPopune = stanje({
      mjesta: [covjek, { ...covjek, igracId: 'drugi' }, null],
      brojLjudiURedu: 2,
      smijePopunitiBotovima: false,
      sljedeciBotUlazIso: null,
      cekaSlobodnogBota: false,
    });
    expect(popunaBotovaAktivna(bezPopune)).toBe(false);
    expect(trebaObjasnjenjePopune(bezPopune)).toBe(false);
    expect(popunaBotovaAktivna(stanje({
      mjesta: [covjek, null, null],
      smijePopunitiBotovima: true,
    }))).toBe(true);
    expect(popunaBotovaAktivna(stanje({
      mjesta: [covjek, { ...covjek, igracId: 'drugi' }, null],
      brojLjudiURedu: 2,
      popunaBotovimaOmogucena: true,
      smijePopunitiBotovima: false,
      sljedeciBotUlazIso: null,
      cekaSlobodnogBota: false,
    }))).toBe(true);
    expect(trebaObjasnjenjePopune(stanje({
      mjesta: [covjek, { ...covjek, igracId: 'drugi' }, null],
      brojLjudiURedu: 2,
      popunaBotovimaOmogucena: true,
      smijePopunitiBotovima: false,
      sljedeciBotUlazIso: null,
      cekaSlobodnogBota: false,
    }))).toBe(true);
  });

  it('broj ljudi zanemaruje botove na sjedalima', () => {
    expect(brojLjudiURedu(stanje({ mjesta: [covjek, bot, null] }))).toBe(1);
  });

  it('countdown koristi serverski ISO, ne lokalni prag', () => {
    const preostalo = preostaloDoUlaskaBotaMs({
      sljedeciBotUlazIso: '2026-12-25T10:00:10.000Z',
      serverVrijemeIso: '2026-12-25T10:00:00.000Z',
      primljenoUMs: 1_000,
      sadaMs: 3_500,
    });
    expect(preostalo).toBe(7_500);
    expect(sekundeDoUlaskaBota(preostalo!)).toBe(8);
    expect(tekstOdbrojavanjaBota(8)).toBe('Botovi ulaze za 8 s');
    expect(tekstOdbrojavanjaBota(1)).toBe('Botovi ulaze za 1 s');
  });

  it('novi serverski rok zamjenjuje prethodni i kad preostalo poraste', () => {
    const stari = preostaloDoUlaskaBotaMs({
      sljedeciBotUlazIso: '2026-12-25T10:00:05.000Z',
      serverVrijemeIso: '2026-12-25T10:00:00.000Z',
      primljenoUMs: 0,
      sadaMs: 1_000,
    });
    const novi = preostaloDoUlaskaBotaMs({
      sljedeciBotUlazIso: '2026-12-25T10:00:12.000Z',
      serverVrijemeIso: '2026-12-25T10:00:01.000Z',
      primljenoUMs: 1_000,
      sadaMs: 1_000,
    });
    expect(stari).toBe(4_000);
    expect(novi).toBe(11_000);
  });

  it('online tekst koristi točan copy', () => {
    expect(tekstOnlineIgraca(3)).toBe('Online igrača: 3');
    expect(tekstOnlineIgracaPopup(3)).toBe('Trenutno 3 igrača online');
  });

  it('Umami kante ne šalju sirove identifikatore', () => {
    expect(kantaOnlineLjudi(1)).toBe('1');
    expect(kantaOnlineLjudi(4)).toBe('2-5');
    expect(kantaOnlineLjudi(21)).toBe('21plus');
    expect(kantaLjudiURedu(2)).toBe('2');
    expect(kantaCekanjaSek(0)).toBe('0-5');
    expect(kantaCekanjaSek(12)).toBe('11-20');
  });
});

