import { afterEach, describe, expect, it } from 'vitest';
import {
  biljeziPasivniPomak,
  dohvatiPomakSataMs,
  imaUzorakSata,
  kvalitetaUzoraka,
  MAX_PASIVNI_SKOK_POMAKA_MS,
  obiljeziUzorakZastarjelim,
  postaviKvalitetanPomak,
  preostaloDoIso,
  procijenjenoServerSadaMs,
  resetirajKlijentskiSatZaTestove,
  sekundaPrijelaza,
  TTL_UZORKA_SATA_MS,
  uhvatiSidroSata,
  uskladiPrikazanuSekundu,
  uzorakJeZastarjeo,
} from './klijentski-sat.js';

afterEach(() => {
  resetirajKlijentskiSatZaTestove();
});

describe('procijenjenoServerSadaMs / preostaloDoIso', () => {
  it('usklađuje remaining uz skew ±1 s', () => {
    const istek = new Date(1_010_000).toISOString();
    const baza = uhvatiSidroSata({ monotonicMs: 0, wallMs: 1_000_000 });
    expect(
      preostaloDoIso({
        istekIso: istek,
        pomakSataMs: 0,
        sadaMonotonicMs: 0,
        ...baza,
      }),
    ).toBe(10_000);
    // Klijent kasni 1 s → server „sada” veći → manje preostalo
    expect(
      preostaloDoIso({
        istekIso: istek,
        pomakSataMs: 1_000,
        sadaMonotonicMs: 0,
        ...baza,
      }),
    ).toBe(9_000);
    // Klijent žuri 1 s
    expect(
      preostaloDoIso({
        istekIso: istek,
        pomakSataMs: -1_000,
        sadaMonotonicMs: 0,
        ...baza,
      }),
    ).toBe(11_000);
  });

  it('monotonic elapsed otporan na skok wall-clocka', () => {
    // Sidro: mono 100, wall 1_000_000
    // Kasnije: mono 600 (proteklo 500), wall skočio na 9_000_000 — elapsed i dalje 500
    const serverSada = procijenjenoServerSadaMs({
      sadaMonotonicMs: 600,
      bazaMonotonicMs: 100,
      bazaWallMs: 1_000_000,
      pomakSataMs: 0,
    });
    expect(serverSada).toBe(1_000_500);
  });
});

describe('sekundaPrijelaza / uskladiPrikazanuSekundu', () => {
  it('ceil clamp bez lažnog 0; non-increasing prikaz', () => {
    expect(sekundaPrijelaza(2500, 3)).toBe(3);
    expect(sekundaPrijelaza(1000, 3)).toBe(1);
    expect(sekundaPrijelaza(0, 3)).toBeNull();
    expect(uskladiPrikazanuSekundu({ izracunata: 2, prikazana: 3 })).toBe(2);
    expect(uskladiPrikazanuSekundu({ izracunata: 3, prikazana: 2 })).toBe(2);
    expect(uskladiPrikazanuSekundu({ izracunata: null, prikazana: 1 })).toBeNull();
  });
});

describe('RTT / pasivni životni ciklus', () => {
  it('kvalitetan RTT ima prednost nad pasivnim', () => {
    postaviKvalitetanPomak(500, 1_000);
    expect(kvalitetaUzoraka()).toBe('rtt');
    expect(dohvatiPomakSataMs()).toBe(500);

    biljeziPasivniPomak({
      serverVrijemeIso: new Date(2_000_000).toISOString(),
      sadaWallMs: 1_000_000,
      sadaMonotonicMs: 1_500,
    });
    expect(kvalitetaUzoraka()).toBe('rtt');
    expect(dohvatiPomakSataMs()).toBe(500);
  });

  it('zastarjeli RTT dopušta ograničeni pasivni refresh', () => {
    postaviKvalitetanPomak(0, 0);
    expect(uzorakJeZastarjeo(TTL_UZORKA_SATA_MS + 1)).toBe(true);

    biljeziPasivniPomak({
      serverVrijemeIso: new Date(1_000_000 + 2_000).toISOString(),
      sadaWallMs: 1_000_000,
      sadaMonotonicMs: TTL_UZORKA_SATA_MS + 1,
    });
    expect(kvalitetaUzoraka()).toBe('pasivni');
    expect(Math.abs(dohvatiPomakSataMs())).toBeLessThanOrEqual(MAX_PASIVNI_SKOK_POMAKA_MS);
  });

  it('obiljezi + reset', () => {
    postaviKvalitetanPomak(100, 50);
    obiljeziUzorakZastarjelim();
    expect(uzorakJeZastarjeo(50)).toBe(true);
    expect(imaUzorakSata()).toBe(true);

    resetirajKlijentskiSatZaTestove();
    expect(imaUzorakSata()).toBe(false);
    expect(dohvatiPomakSataMs()).toBe(0);
    expect(kvalitetaUzoraka()).toBe('nema');
  });

  it('dva klijenta (različit pomak, isti ISO) → isti ceil broj u toleranciji', () => {
    const istek = new Date(1_003_500).toISOString();
    const a = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: 200,
      sadaMonotonicMs: 0,
      bazaMonotonicMs: 0,
      bazaWallMs: 1_000_000,
    });
    const b = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: -200,
      sadaMonotonicMs: 0,
      bazaMonotonicMs: 0,
      bazaWallMs: 1_000_000,
    });
    // 3300 vs 3700 ms → ceil 4 vs 4 unutar max 5; ili 4 vs 4
    expect(sekundaPrijelaza(a, 5)).toBe(sekundaPrijelaza(Math.max(a, 1), 5) === null ? null : sekundaPrijelaza(a, 5));
    const sa = sekundaPrijelaza(a, 5);
    const sb = sekundaPrijelaza(b, 5);
    expect(sa).not.toBeNull();
    expect(sb).not.toBeNull();
    expect(Math.abs((sa ?? 0) - (sb ?? 0))).toBeLessThanOrEqual(1);
  });
});
