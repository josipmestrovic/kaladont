import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StanjeMisijaDto } from 'zajednicko';
import {
  KLJUC_GOST_MISIJA,
  obrisiGostMisijePohranu,
  primijeniGostPohranuNaStanje,
  primijeniMetrikeNaGostPohranu,
  procitajGostMisijePohranu,
  spremiGostMisijePohranu,
  uskladiGostPohranuSaStanjem,
} from './misije-gost-pohrana.js';

function stanje(overrides: Partial<StanjeMisijaDto> = {}): StanjeMisijaDto {
  return {
    ok: true,
    stanjeVerzija: 1,
    serverVrijemeIso: '2026-12-26T12:00:00.000Z',
    vremenskaZona: 'Europe/Zagreb',
    obracunUTijeku: false,
    novosti: { dnevne: false, tjedne: false },
    dnevne: {
      kapacitet: 3,
      aktivne: [{
        dodjelaId: 'd1',
        slot: 1,
        vrsta: 'dnevna',
        predlozakId: 'D01',
        verzijaDefinicije: 1,
        status: 'aktivna',
        naziv: 'Dvije igre',
        opis: 'Završi 2 javne igre.',
        metrika: 'partije',
        kontekst: 'javna',
        mod: 'oba',
        napredak: 0,
        cilj: 2,
        xpNagrada: 200,
        dostupnaOdIso: '2026-12-26T00:00:00.000Z',
        istjeceU: null,
        zavrsenaU: null,
        nagrada: null,
        zamjena: { dopustena: false, razlog: 'Gost ne može mijenjati misije.' },
      }],
      danasDovrsene: [],
      sljedeciDotokU: '2026-12-27T00:00:00.000Z',
    },
    tjedne: {
      pocetakIso: '2026-12-21T23:00:00.000Z',
      krajIso: '2026-12-28T23:00:00.000Z',
      misije: [{
        dodjelaId: 'w1',
        slot: 1,
        vrsta: 'tjedna',
        predlozakId: 'W01',
        verzijaDefinicije: 1,
        status: 'aktivna',
        naziv: 'Redoviti igrač',
        opis: 'Završi 15 javnih igara.',
        metrika: 'partije',
        kontekst: 'javna',
        mod: 'oba',
        napredak: 0,
        cilj: 15,
        xpNagrada: 2000,
        dostupnaOdIso: '2026-12-21T23:00:00.000Z',
        istjeceU: '2026-12-28T23:00:00.000Z',
        zavrsenaU: null,
        nagrada: null,
        zamjena: { dopustena: false, razlog: null },
      }],
    },
    zamjene: {
      dnevna: { preostalo: 1, obnovaU: '2026-12-27T00:00:00.000Z' },
      tjedna: { preostalo: 1, obnovaU: '2026-12-27T00:00:00.000Z' },
    },
    ...overrides,
  };
}

describe('gostujuća pohrana misija', () => {
  const memorija = new Map<string, string>();

  beforeEach(() => {
    memorija.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => memorija.get(k) ?? null,
      setItem: (k: string, v: string) => { memorija.set(k, v); },
      removeItem: (k: string) => { memorija.delete(k); },
    });
  });

  it('pokvaren JSON se briše', () => {
    memorija.set(KLJUC_GOST_MISIJA, '{nije-json');
    expect(procitajGostMisijePohranu()).toBeNull();
    expect(memorija.has(KLJUC_GOST_MISIJA)).toBe(false);
  });

  it('primjenjuje javnu igru na D01 i W01 samo jednom', () => {
    const s = stanje();
    let pohrana = uskladiGostPohranuSaStanjem('igrac-1', s, null);
    const metrike = {
      izvorId: 'igra-1',
      kontekst: 'javna' as const,
      mod: 'tri_igraca' as const,
      igracId: 'igrac-1',
      zavrsenoU: '2026-12-26T12:00:00.000Z',
      plasman: 2,
      nacinIspadanja: 'ne_znam',
      prihvaceneRijeci: 3,
      najduziNiz: 2,
      dugeRijeci: 0,
      jakoDugeRijeci: 0,
      rijetkeRijeci: 0,
      jakoRijetkeRijeci: 0,
      dugeIRijetkeRijeci: 0,
      eliminacije: 0,
      kaladontIzvedbe: 0,
      razlicitiPoceci: ['ka'],
      pravila: 'klasicni' as const,
      odabranaPravila: 'klasicni' as const,
      spojeniDvoboj: false,
      uspjesniDokazi: 0,
      kaladontSljedeciUzTriPlus: 0,
    };
    pohrana = primijeniMetrikeNaGostPohranu(pohrana, s, metrike);
    pohrana = primijeniMetrikeNaGostPohranu(pohrana, s, metrike);
    expect(pohrana.dodjele.d1?.napredak).toBe(1);
    expect(pohrana.dodjele.w1?.napredak).toBe(1);
    const prikaz = primijeniGostPohranuNaStanje(s, pohrana);
    expect(prikaz.dnevne.aktivne[0]?.napredak).toBe(1);
  });

  it('kasna metrika ne napreduje misiju dodijeljenu nakon igre', () => {
    const s = stanje();
    s.dnevne.aktivne[0]!.dostupnaOdIso = '2026-12-27T00:00:00.000Z';
    let pohrana = uskladiGostPohranuSaStanjem('igrac-1', s, null);
    pohrana = primijeniMetrikeNaGostPohranu(pohrana, s, {
      izvorId: 'igra-kasna',
      kontekst: 'javna',
      mod: 'tri_igraca',
      igracId: 'igrac-1',
      zavrsenoU: '2026-12-26T12:00:00.000Z',
      plasman: 1,
      nacinIspadanja: 'pobjednik',
      prihvaceneRijeci: 3,
      najduziNiz: 2,
      dugeRijeci: 0,
      jakoDugeRijeci: 0,
      rijetkeRijeci: 0,
      jakoRijetkeRijeci: 0,
      dugeIRijetkeRijeci: 0,
      eliminacije: 0,
      kaladontIzvedbe: 0,
      razlicitiPoceci: ['ka'],
      pravila: 'klasicni',
      odabranaPravila: 'klasicni',
      spojeniDvoboj: false,
      uspjesniDokazi: 0,
      kaladontSljedeciUzTriPlus: 0,
    });
    expect(pohrana.dodjele.d1).toBeUndefined();
  });

  it('tjedni reset briše tjedni napredak, a dnevni ostaje', () => {
    const s = stanje();
    const pohrana = uskladiGostPohranuSaStanjem('igrac-1', s, null);
    pohrana.dodjele.d1 = {
      predlozakId: 'D01', vrsta: 'dnevna', napredak: 1, cilj: 2, podstanje: {}, dovrsenaLokalno: false,
    };
    pohrana.dodjele.w1 = {
      predlozakId: 'W01', vrsta: 'tjedna', napredak: 4, cilj: 15, podstanje: {}, dovrsenaLokalno: false,
    };
    spremiGostMisijePohranu(pohrana);
    const noviTjedan = stanje({
      tjedne: { ...s.tjedne, pocetakIso: '2026-12-28T23:00:00.000Z' },
    });
    const uskladjeno = uskladiGostPohranuSaStanjem('igrac-1', noviTjedan, procitajGostMisijePohranu());
    expect(uskladjeno.dodjele.d1?.napredak).toBe(1);
    expect(uskladjeno.dodjele.w1).toBeUndefined();
  });

  it('drugi igracId odbacuje stari zapis', () => {
    const s = stanje();
    const pohrana = uskladiGostPohranuSaStanjem('igrac-1', s, null);
    pohrana.dodjele.d1 = {
      predlozakId: 'D01', vrsta: 'dnevna', napredak: 2, cilj: 2, podstanje: {}, dovrsenaLokalno: true,
    };
    const drugi = uskladiGostPohranuSaStanjem('igrac-2', s, pohrana);
    expect(drugi.igracId).toBe('igrac-2');
    expect(drugi.dodjele.d1).toBeUndefined();
    obrisiGostMisijePohranu();
    expect(procitajGostMisijePohranu()).toBeNull();
  });
});
