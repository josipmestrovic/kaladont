import { afterEach, describe, expect, it } from 'vitest';
import {
  biljeziPasivniPomak,
  deltaDoIso,
  dohvatiGeneracijuSata,
  dohvatiPomakSataMs,
  dohvatiSidroSesije,
  dohvatiZadnjiRttMs,
  evaluirajRttUzorak,
  imaUzorakSata,
  kvalitetaUzoraka,
  MAX_PASIVNI_SKOK_POMAKA_MS,
  MAX_RTT_MS,
  obiljeziUzorakZastarjelim,
  osigurajSidroSesije,
  pokusajPostavitiKvalitetanPomak,
  postaviKvalitetanPomak,
  preostaloDoIso,
  procijenjenoServerSadaMs,
  resetirajKlijentskiSatZaTestove,
  resetirajSatPartije,
  sekundaPrijelaza,
  smijePrihvatitiRttPomak,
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
    expect(
      preostaloDoIso({
        istekIso: istek,
        pomakSataMs: 1_000,
        sadaMonotonicMs: 0,
        ...baza,
      }),
    ).toBe(9_000);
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
    const serverSada = procijenjenoServerSadaMs({
      sadaMonotonicMs: 600,
      bazaMonotonicMs: 100,
      bazaWallMs: 1_000_000,
      pomakSataMs: 0,
    });
    expect(serverSada).toBe(1_000_500);
  });

  it('dva prikaza s istim sesijskim sidrom ostaju usklađena nakon skoka wall-clocka između „mountanja”', () => {
    // Sidro uhvaćeno pri prvom mountu.
    const sidro = osigurajSidroSesije({ monotonicMs: 1_000, wallMs: 5_000_000 });
    const istek = new Date(5_008_000).toISOString();
    postaviKvalitetanPomak(0, 1_000);

    const preostaloPrvi = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: dohvatiPomakSataMs(),
      sadaMonotonicMs: 1_000,
      ...sidro,
    });

    // Drugi mount kasnije: wall skočio, ali sesijsko sidro je isto.
    const sidroDrugi = osigurajSidroSesije({ monotonicMs: 9_999, wallMs: 99_000_000 });
    expect(sidroDrugi).toEqual(sidro);
    expect(dohvatiSidroSesije()).toEqual(sidro);

    const preostaloDrugi = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: dohvatiPomakSataMs(),
      sadaMonotonicMs: 3_000, // +2 s monotonic
      ...sidroDrugi,
    });

    expect(preostaloPrvi).toBe(8_000);
    expect(preostaloDrugi).toBe(6_000);
    expect(sekundaPrijelaza(preostaloPrvi, 8)).toBe(8);
    expect(sekundaPrijelaza(preostaloDrugi, 8)).toBe(6);
  });

  it('dva klijenta (različit wall, isti serverski deadline + pomak) → isti prikaz', () => {
    const istek = new Date(2_000_000).toISOString();
    // Klijent A: wall baza 1_000_000, pomak 0
    const a = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: 0,
      sadaMonotonicMs: 500,
      bazaMonotonicMs: 0,
      bazaWallMs: 1_000_000,
    });
    // Klijent B: wall baza 1_500_000 (sat kasni 500s? no — pomak kompenzira)
    // serverSada = bazaWall + proteklo + pomak = 1_500_000 + 500 + (-500_000) = 1_000_500
    const b = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: -500_000,
      sadaMonotonicMs: 500,
      bazaMonotonicMs: 0,
      bazaWallMs: 1_500_000,
    });
    expect(a).toBe(b);
    expect(sekundaPrijelaza(a, 10)).toBe(sekundaPrijelaza(b, 10));
  });

  it('valjana najava Brze igre: deltaDoIso ne ovisi o sirovom Date.now wall skoku', () => {
    const pocetakIso = new Date(1_002_000).toISOString();
    const sidro = uhvatiSidroSata({ monotonicMs: 0, wallMs: 1_000_000 });
    const delta = deltaDoIso({
      istekIso: pocetakIso,
      pomakSataMs: 0,
      sadaMonotonicMs: 500,
      ...sidro,
    });
    expect(delta).toBe(1_500);
    // Wall bi „sada” bio 9e9, ali elapsed ide preko mono → delta ista.
    expect(
      deltaDoIso({
        istekIso: pocetakIso,
        pomakSataMs: 0,
        sadaMonotonicMs: 500,
        bazaMonotonicMs: 0,
        bazaWallMs: 1_000_000,
      }),
    ).toBe(1_500);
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

  it('korekcija vremena neposredno prije isteka ne vraća završenu fazu', () => {
    const istek = new Date(1_000_400).toISOString();
    const sidro = uhvatiSidroSata({ monotonicMs: 0, wallMs: 1_000_000 });
    const prije = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: 0,
      sadaMonotonicMs: 200,
      ...sidro,
    });
    expect(sekundaPrijelaza(prije, 3)).toBe(1);

    // Korekcija kaže „više preostalo” — prikaz ostaje 1, ne skače na 2.
    const nakonKorekcije = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: -800,
      sadaMonotonicMs: 200,
      ...sidro,
    });
    const izracunata = sekundaPrijelaza(nakonKorekcije, 3);
    expect(uskladiPrikazanuSekundu({ izracunata, prikazana: 1 })).toBe(1);

    // Rok istekao — null, bez lažnog restarta.
    const isteklo = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: 500,
      sadaMonotonicMs: 200,
      ...sidro,
    });
    expect(isteklo).toBe(0);
    expect(sekundaPrijelaza(isteklo, 3)).toBeNull();
  });
});

describe('evaluirajRttUzorak', () => {
  it('prihvaća usklađen wall/mono uzorak', () => {
    const ishod = evaluirajRttUzorak({
      serverVrijemeIso: new Date(1_000_050).toISOString(),
      klijentSlanjeWallMs: 1_000_000,
      klijentPrijemWallMs: 1_000_100,
      klijentSlanjeMonoMs: 10,
      klijentPrijemMonoMs: 110,
    });
    expect(ishod.ok).toBe(true);
    if (ishod.ok) {
      expect(ishod.rttMs).toBe(100);
      expect(ishod.pomakMs).toBe(0);
    }
  });

  it('odbija skok sistemskog sata tijekom RTT mjerenja', () => {
    const ishod = evaluirajRttUzorak({
      serverVrijemeIso: new Date(1_000_050).toISOString(),
      klijentSlanjeWallMs: 1_000_000,
      klijentPrijemWallMs: 1_005_000, // wall skočio +5s
      klijentSlanjeMonoMs: 10,
      klijentPrijemMonoMs: 110, // mono samo +100ms
    });
    expect(ishod).toEqual({ ok: false, razlog: 'wall_mono_nesklad' });
  });

  it('odbija spor / nevaljan RTT', () => {
    expect(
      evaluirajRttUzorak({
        serverVrijemeIso: new Date(1_000_000).toISOString(),
        klijentSlanjeWallMs: 1_000_000,
        klijentPrijemWallMs: 1_000_000 + MAX_RTT_MS + 1,
        klijentSlanjeMonoMs: 0,
        klijentPrijemMonoMs: MAX_RTT_MS + 1,
      }),
    ).toEqual({ ok: false, razlog: 'rtt_predug' });

    expect(
      evaluirajRttUzorak({
        serverVrijemeIso: 'nije-iso',
        klijentSlanjeWallMs: 1,
        klijentPrijemWallMs: 2,
        klijentSlanjeMonoMs: 1,
        klijentPrijemMonoMs: 2,
      }),
    ).toEqual({ ok: false, razlog: 'nevaljan_timestamp' });
  });
});

describe('RTT / pasivni životni ciklus', () => {
  it('kvalitetan RTT ima prednost nad pasivnim', () => {
    postaviKvalitetanPomak(500, 1_000, 40);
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

  it('zastarjeli RTT i pasivni TTL dopuštaju ograničeni refresh', () => {
    postaviKvalitetanPomak(0, 0, 30);
    expect(uzorakJeZastarjeo(TTL_UZORKA_SATA_MS + 1)).toBe(true);

    biljeziPasivniPomak({
      serverVrijemeIso: new Date(1_000_000 + 2_000).toISOString(),
      sadaWallMs: 1_000_000,
      sadaMonotonicMs: TTL_UZORKA_SATA_MS + 1,
    });
    expect(kvalitetaUzoraka()).toBe('pasivni');
    expect(Math.abs(dohvatiPomakSataMs())).toBeLessThanOrEqual(MAX_PASIVNI_SKOK_POMAKA_MS);
    expect(uzorakJeZastarjeo(TTL_UZORKA_SATA_MS + 1 + TTL_UZORKA_SATA_MS + 1)).toBe(true);
  });

  it('zakašnjeli ACK prethodne partije (stara generacija) se odbacuje', () => {
    const genPrije = dohvatiGeneracijuSata();
    postaviKvalitetanPomak(100, 10, 40);
    expect(dohvatiPomakSataMs()).toBe(100);

    resetirajSatPartije(); // nova partija
    expect(dohvatiGeneracijuSata()).toBe(genPrije + 1);
    expect(imaUzorakSata()).toBe(false);

    const prihvacen = pokusajPostavitiKvalitetanPomak({
      pomakMs: 999,
      rttMs: 20,
      sadaMonotonicMs: 50,
      generacijaSynca: genPrije, // stari sync
    });
    expect(prihvacen).toBe(false);
    expect(dohvatiPomakSataMs()).toBe(0);
    expect(imaUzorakSata()).toBe(false);
  });

  it('lošiji RTT ne pregazi bolji svježi uzorak', () => {
    expect(
      smijePrihvatitiRttPomak({
        noviPomakMs: 200,
        noviRttMs: 400,
        trenutniPomakMs: 100,
        trenutnaKvaliteta: 'rtt',
        trenutniRttMs: 50,
        uzorakZastarjeo: false,
        generacijaSynca: 0,
        generacijaSata: 0,
      }),
    ).toBe(false);

    postaviKvalitetanPomak(100, 0, 50);
    expect(
      pokusajPostavitiKvalitetanPomak({
        pomakMs: 200,
        rttMs: 400,
        sadaMonotonicMs: 10,
        generacijaSynca: 0,
      }),
    ).toBe(false);
    expect(dohvatiPomakSataMs()).toBe(100);
    expect(dohvatiZadnjiRttMs()).toBe(50);
  });

  it('obiljezi + reset', () => {
    postaviKvalitetanPomak(100, 50, 20);
    obiljeziUzorakZastarjelim();
    expect(uzorakJeZastarjeo(50)).toBe(true);
    expect(imaUzorakSata()).toBe(true);

    resetirajKlijentskiSatZaTestove();
    expect(imaUzorakSata()).toBe(false);
    expect(dohvatiPomakSataMs()).toBe(0);
    expect(kvalitetaUzoraka()).toBe('nema');
    expect(dohvatiSidroSesije()).toBeNull();
  });
});
