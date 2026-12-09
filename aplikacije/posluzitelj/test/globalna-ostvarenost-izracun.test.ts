import { describe, expect, it } from 'vitest';
import {
  DEFINICIJE_DOSTIGNUCA,
  jeDostignuceVidljivo,
  MAKSIMALNA_RAZINA,
  ukupnoIskustvoZaRazinu,
} from 'zajednicko';
import {
  ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI,
  izracunajSnimkuGlobalneOstvarenosti,
  kreirajCacheGlobalneOstvarenosti,
  postotakZaPrikazKartice,
  serijalizirajGlobalnuOstvarenost,
  TTL_GLOBALNE_OSTVARENOSTI_MS,
  ulaziUNazivnikGlobalneOstvarenosti,
  type SnimkaGlobalneOstvarenosti,
  type UlazIgracaGlobalneOstvarenosti,
} from '../src/dostignuca/globalna-ostvarenost-izracun.js';

function igrac(iskustvoUkupno: number, razine: Record<string, number> = {}): UlazIgracaGlobalneOstvarenosti {
  return {
    iskustvoUkupno,
    najboljiNizAktivnosti: 0,
    spremljeneRazine: new Map(Object.entries(razine)),
    brojac: null,
  };
}

describe('izračun globalne ostvarenosti', () => {
  it('kumulativni XP postoci ne rastu, a LVL 1 je 100 %', () => {
    const snimka = izracunajSnimkuGlobalneOstvarenosti([
      igrac(ukupnoIskustvoZaRazinu(20)),
      igrac(0),
    ]);
    expect(snimka.nazivnik).toBe(2);
    expect(snimka.poRaziniIskustva).toHaveLength(MAKSIMALNA_RAZINA + 1);
    expect(snimka.poRaziniIskustva[1]).toBe(100);
    expect(snimka.poRaziniIskustva[20]).toBe(50);
    expect(snimka.poRaziniIskustva[21]).toBe(0);
    for (let razina = 1; razina < MAKSIMALNA_RAZINA; razina += 1) {
      expect(snimka.poRaziniIskustva[razina]).toBeGreaterThanOrEqual(snimka.poRaziniIskustva[razina + 1]!);
    }
  });

  it('igrač na LVL 20 ulazi u LVL 1–20', () => {
    const snimka = izracunajSnimkuGlobalneOstvarenosti([
      igrac(ukupnoIskustvoZaRazinu(20)),
    ]);
    for (let razina = 1; razina <= 20; razina += 1) {
      expect(snimka.poRaziniIskustva[razina]).toBe(100);
    }
    expect(snimka.poRaziniIskustva[21]).toBe(0);
  });

  it('igrač s 5 ★ ulazi u 1–5 ★', () => {
    const snimka = izracunajSnimkuGlobalneOstvarenosti([
      igrac(0, { glas_zajednice: 5 }),
      igrac(0, { glas_zajednice: 2 }),
    ]);
    const postotci = snimka.poDostignucu.get('glas_zajednice');
    expect(postotci?.[1]).toBe(100);
    expect(postotci?.[2]).toBe(100);
    expect(postotci?.[3]).toBe(50);
    expect(postotci?.[5]).toBe(50);
  });

  it('prazan uzorak daje null, ne 0 %', () => {
    const snimka = izracunajSnimkuGlobalneOstvarenosti([]);
    expect(snimka.nazivnik).toBe(0);
    expect(snimka.poRaziniIskustva[1]).toBeNull();
    expect(snimka.poDostignucu.get('glas_zajednice')?.[1]).toBeNull();
    const redovi = serijalizirajGlobalnuOstvarenost(snimka);
    expect(redovi.filter((red) => red.id === ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI)).toHaveLength(MAKSIMALNA_RAZINA);
    expect(redovi.every((red) => red.postotak === null)).toBe(true);
  });

  it('postotak zvjezdice jednak je onome na profilu za istu snimku', () => {
    const snimka = izracunajSnimkuGlobalneOstvarenosti([
      igrac(0, { glas_zajednice: 5 }),
      igrac(0),
    ]);
    const red = serijalizirajGlobalnuOstvarenost(snimka)
      .find((stavka) => stavka.id === 'glas_zajednice' && stavka.razina === 5);
    expect(red?.postotak).toBe(postotakZaPrikazKartice(snimka, 'glas_zajednice', 5));
    expect(red?.postotak).toBe(50);
  });

  it('serijalizacija uključuje sve vidljive zvjezdice i 0 %', () => {
    const snimka = izracunajSnimkuGlobalneOstvarenosti([igrac(0)]);
    const redovi = serijalizirajGlobalnuOstvarenost(snimka);
    const vidljive = DEFINICIJE_DOSTIGNUCA.filter((d) => jeDostignuceVidljivo(d.id));
    const ocekivanoZvjezdica = vidljive.reduce((zbroj, d) => zbroj + d.pragovi.length, 0);
    expect(redovi.filter((red) => red.id !== ID_ISKUSTVA_GLOBALNE_OSTVARENOSTI)).toHaveLength(ocekivanoZvjezdica);
    expect(redovi.some((red) => red.id === 'dvostruka_kruna')).toBe(false);
    expect(redovi.find((red) => red.id === 'glas_zajednice' && red.razina === 1)?.postotak).toBe(0);
  });
});

describe('nazivnik globalne ostvarenosti', () => {
  const ukljucen = {
    upravljac: 'covjek',
    obrisanAt: null,
    vrsta: 'registriran',
    dovrseneIgre: 1,
    nadimak: 'Ana',
  };

  it('prima registriranog i admina', () => {
    expect(ulaziUNazivnikGlobalneOstvarenosti(ukljucen)).toBe(true);
    expect(ulaziUNazivnikGlobalneOstvarenosti({ ...ukljucen, vrsta: 'admin' })).toBe(true);
  });

  it('isključuje botove, goste i Testni igrač', () => {
    expect(ulaziUNazivnikGlobalneOstvarenosti({ ...ukljucen, upravljac: 'bot' })).toBe(false);
    expect(ulaziUNazivnikGlobalneOstvarenosti({ ...ukljucen, vrsta: 'gost' })).toBe(false);
    expect(ulaziUNazivnikGlobalneOstvarenosti({ ...ukljucen, nadimak: 'Testni igrač 3' })).toBe(false);
  });
});

describe('cache globalne ostvarenosti', () => {
  function snimka(izracunatoU: number): SnimkaGlobalneOstvarenosti {
    return {
      nazivnik: 1,
      poDostignucu: new Map(),
      poRaziniIskustva: [null, 100],
      izracunatoU,
    };
  }

  it('unutar 5 min vraća isti izracunatoU, a nakon isteka novi', async () => {
    const cache = kreirajCacheGlobalneOstvarenosti(TTL_GLOBALNE_OSTVARENOSTI_MS);
    let poziv = 0;
    const izracunaj = () => {
      poziv += 1;
      return Promise.resolve(snimka(poziv === 1 ? 1_000 : 1_000 + TTL_GLOBALNE_OSTVARENOSTI_MS));
    };

    const prva = await cache.dohvati(izracunaj, 1_000);
    const unutar = await cache.dohvati(izracunaj, 1_000 + TTL_GLOBALNE_OSTVARENOSTI_MS - 1);
    expect(unutar?.izracunatoU).toBe(prva?.izracunatoU);
    expect(poziv).toBe(1);

    const nakon = await cache.dohvati(izracunaj, 1_000 + TTL_GLOBALNE_OSTVARENOSTI_MS);
    expect(nakon?.izracunatoU).toBe(1_000 + TTL_GLOBALNE_OSTVARENOSTI_MS);
    expect(nakon?.izracunatoU).not.toBe(prva?.izracunatoU);
    expect(poziv).toBe(2);
  });
});
