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
  osigurajPasivniUzorakIzIso,
  osigurajSidroSesije,
  pokusajPostavitiKvalitetanPomak,
  pomakPremaSidru,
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
  wallIzSidra,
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

describe('pomak prema sesijskom sidru nakon skoka Date.now', () => {
  it('pasivni uzorak ignorira promijenjeni Date.now i drži ispravnu procjenu', () => {
    const sidro = osigurajSidroSesije({ monotonicMs: 0, wallMs: 1_000_000 });
    // Sistemski sat skočio — sirovi Date.now bi dao pogrešan pomak.
    biljeziPasivniPomak({
      serverVrijemeIso: new Date(1_000_000 + 2_000 + 500).toISOString(),
      sadaMonotonicMs: 2_000,
      sadaWallMs: 9_000_000,
      sidro,
    });
    expect(dohvatiPomakSataMs()).toBe(500);
    expect(
      procijenjenoServerSadaMs({
        sadaMonotonicMs: 3_000,
        bazaMonotonicMs: sidro.bazaMonotonicMs,
        bazaWallMs: sidro.bazaWallMs,
        pomakSataMs: dohvatiPomakSataMs(),
      }),
    ).toBe(1_003_500);
  });

  it('valjani RTT nakon skoka Date.now računa pomak prema sidru', () => {
    const sidro = osigurajSidroSesije({ monotonicMs: 100, wallMs: 1_000_000 });
    // mono sredina = 150 → wallIzSidra = 1_000_050; želimo pomak 200 → server = 1_000_250
    const ishod = evaluirajRttUzorak({
      serverVrijemeIso: new Date(1_000_250).toISOString(),
      klijentSlanjeWallMs: 9_000_000,
      klijentPrijemWallMs: 9_000_100,
      klijentSlanjeMonoMs: 100,
      klijentPrijemMonoMs: 200,
      sidro,
    });
    expect(ishod.ok).toBe(true);
    if (!ishod.ok) return;
    expect(wallIzSidra(sidro, 150)).toBe(1_000_050);
    expect(ishod.pomakMs).toBe(200);
    expect(pomakPremaSidru({ serverMs: 1_000_250, sidro, sadaMonotonicMs: 150 })).toBe(200);

    pokusajPostavitiKvalitetanPomak({
      pomakMs: ishod.pomakMs,
      rttMs: ishod.rttMs,
      sadaMonotonicMs: 200,
      generacijaSynca: dohvatiGeneracijuSata(),
    });
    // serverSada = 1_000_000 + (200-100) + 200 = 1_000_300
    expect(
      preostaloDoIso({
        istekIso: new Date(1_010_000).toISOString(),
        pomakSataMs: dohvatiPomakSataMs(),
        sadaMonotonicMs: 200,
        ...sidro,
      }),
    ).toBe(9_700);
  });
});

describe('usidreni fallback (bez zamrzavanja)', () => {
  it('osigurajPasivniUzorakIzIso jednom — remaining pada s monotonic elapsed', () => {
    const serverIso = new Date(1_000_000).toISOString();
    const istek = new Date(1_010_000).toISOString();
    osigurajPasivniUzorakIzIso(serverIso, { monotonicMs: 0, wallMs: 1_000_000 });
    expect(imaUzorakSata()).toBe(true);
    expect(kvalitetaUzoraka()).toBe('pasivni');
    const pomak = dohvatiPomakSataMs();
    const sidro = dohvatiSidroSesije()!;

    const t0 = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: pomak,
      sadaMonotonicMs: 0,
      ...sidro,
    });
    const t1 = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: pomak, // isti usidreni pomak — ne re-računaj po ticku
      sadaMonotonicMs: 2_000,
      ...sidro,
    });
    expect(t0).toBe(10_000);
    expect(t1).toBe(8_000);

    // Stari bug: pomak = serverMs - wallSada(now) → remaining uvijek istek-serverMs.
    const zamrznutiPomakNaT1 = Date.parse(serverIso) - wallIzSidra(sidro, 2_000);
    const zamrznuto = preostaloDoIso({
      istekIso: istek,
      pomakSataMs: zamrznutiPomakNaT1,
      sadaMonotonicMs: 2_000,
      ...sidro,
    });
    expect(zamrznuto).toBe(10_000); // dokaz da bi re-računanje zamrznulo
    expect(t1).not.toBe(zamrznuto);

    // Ponovni poziv ne mijenja usidreni pomak.
    osigurajPasivniUzorakIzIso(serverIso, { monotonicMs: 5_000, wallMs: 9_000_000 });
    expect(dohvatiPomakSataMs()).toBe(pomak);
  });
});
