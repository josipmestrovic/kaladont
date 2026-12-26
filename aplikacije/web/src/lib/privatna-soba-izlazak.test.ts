import { describe, expect, it } from 'vitest';
import {
  jePrivatnaPartijaJosAktivna,
  trebaNapustitiPrivatnuSobuPriOdlasku,
} from './privatna-soba-izlazak.js';

describe('jePrivatnaPartijaJosAktivna', () => {
  it('drži članstvo dok rezultati još nisu stigli', () => {
    expect(
      jePrivatnaPartijaJosAktivna({
        jePrivatna: true,
        partijaId: 'p1',
        imaKraj: false,
        statusSpremanja: 'spremanje_rezultata',
      }),
    ).toBe(true);
    expect(
      jePrivatnaPartijaJosAktivna({
        jePrivatna: true,
        partijaId: 'p1',
        imaKraj: true,
        statusSpremanja: 'rezultati_spremljeni',
      }),
    ).toBe(false);
  });
});

describe('trebaNapustitiPrivatnuSobuPriOdlasku', () => {
  it('ne dira javnu ni živu privatnu partiju', () => {
    expect(
      trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: false,
        zivaPrivatnaPartija: false,
        kodSobe: 'ABC234',
        odredistePathname: '/izazovi',
      }),
    ).toBe(false);
    expect(
      trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: true,
        zivaPrivatnaPartija: true,
        kodSobe: 'ABC234',
        odredistePathname: '/izazovi',
      }),
    ).toBe(false);
  });

  it('ostavlja člana u istom lobbyju i na drugoj partiji', () => {
    expect(
      trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: true,
        zivaPrivatnaPartija: false,
        kodSobe: 'ABC234',
        odredistePathname: '/soba/ABC234',
      }),
    ).toBe(false);
    expect(
      trebaNapustitiPrivatnuSobuPriOdlasku({
        jePrivatna: true,
        zivaPrivatnaPartija: false,
        kodSobe: 'ABC234',
        odredistePathname: '/partija/00000000-0000-4000-8000-000000000001',
      }),
    ).toBe(false);
  });

  it('izlazi pri odlasku na /izazovi, profil i naslovnicu', () => {
    for (const putanja of ['/izazovi', '/profil', '/', '/obavijesti']) {
      expect(
        trebaNapustitiPrivatnuSobuPriOdlasku({
          jePrivatna: true,
          zivaPrivatnaPartija: false,
          kodSobe: 'ABC234',
          odredistePathname: putanja,
        }),
      ).toBe(true);
    }
  });
});
