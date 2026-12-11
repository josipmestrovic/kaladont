import { afterEach, describe, expect, it } from 'vitest';
import {
  akcijaNakonPregledaZavrsenePartije,
  brojZavrsenihPartijaZaTestove,
  jePartijaPoznatoZavrsena,
  odlukaPrikazaRutePartije,
  oznaciPartijuZavrsenom,
  resetirajZavrsenePartijeZaTestove,
  smijeHeuristikaRuteProglasitiNedostupnom,
  trebaOcistitiStorePriNavigaciji,
  trebaPostavitiPartijuNedostupnu,
} from './zavrsene-partije.js';

describe('odlukaPrikazaRutePartije (#192)', () => {
  it('zadržava rezultate kad je kraj još u storeu za istu rutu', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
        krajPartijaId: 'p1',
        prikaziRezultate: true,
        poznatoZavrsena: true,
      }),
    ).toBe('rezultati');
  });

  it('zadržava završni tijek (odbrojavanje) prije otkrivanja rezultata', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
        krajPartijaId: 'p1',
        prikaziRezultate: false,
        poznatoZavrsena: true,
      }),
    ).toBe('zavrsni_tijek');
  });

  it('Back / ponovni ulazak bez store kraja pokazuje informativno stanje', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: null,
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: true,
      }),
    ).toBe('zavrsena_info');
  });

  it('stara završena ruta A dok je aktivna partija B → info, ne rezultati B', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'A',
        stanjePartijaId: 'B',
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: true,
      }),
    ).toBe('zavrsena_info');
  });

  it('ne prikazuje rezultate tuđe partije na trenutačnoj ruti', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'A',
        stanjePartijaId: 'B',
        krajPartijaId: 'B',
        prikaziRezultate: true,
        poznatoZavrsena: false,
      }),
    ).toBe('nepoznato');
  });

  it('ne tvrdi završetak samo zbog praznog stanja', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: null,
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: false,
      }),
    ).toBe('nepoznato');
  });

  it('aktivna partija na ovoj ruti ima prednost nad nepoznatim', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: 'p1',
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: false,
      }),
    ).toBe('aktivna');
  });

  it('autoritativna nedostupnost napušta nepoznato učitavanje (#187 cold-open)', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: null,
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: false,
        partijaNedostupna: true,
      }),
    ).toBe('zavrsena_info');
  });

  it('druga živa partija u storeu (kao partijaNedostupna) ne ostaje na učitavanju', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'A',
        stanjePartijaId: 'B',
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: false,
        partijaNedostupna: true,
      }),
    ).toBe('zavrsena_info');
  });

  it('završeni ostatak druge partije ostaje nepoznato dok cold-open sync ne odluči', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'A',
        stanjePartijaId: 'B',
        krajPartijaId: 'B',
        prikaziRezultate: false,
        poznatoZavrsena: false,
        partijaNedostupna: false,
      }),
    ).toBe('nepoznato');
  });

  it('poznato završena ima prednost nad zastavicom nedostupnosti', () => {
    expect(
      odlukaPrikazaRutePartije({
        rutaPartijaId: 'p1',
        stanjePartijaId: null,
        krajPartijaId: null,
        prikaziRezultate: false,
        poznatoZavrsena: true,
        partijaNedostupna: true,
      }),
    ).toBe('zavrsena_info');
  });
});

describe('akcijaNakonPregledaZavrsenePartije (#192)', () => {
  it('očisti i emitiraj izadji samo kad store drži završenu partiju', () => {
    expect(
      akcijaNakonPregledaZavrsenePartije({
        zavrsenaPartijaId: 'A',
        stanjePartijaId: 'A',
      }),
    ).toEqual({ oznaciId: 'A', ocistiLokalno: true, emitirajIzadji: true });
  });

  it('stara završena A uz aktivnu B: samo označi, bez čišćenja i bez izadji', () => {
    expect(
      akcijaNakonPregledaZavrsenePartije({
        zavrsenaPartijaId: 'A',
        stanjePartijaId: 'B',
      }),
    ).toEqual({ oznaciId: 'A', ocistiLokalno: false, emitirajIzadji: false });
  });

  it('prazan store na info ekranu: samo označi (ne pali napustioPartiju)', () => {
    expect(
      akcijaNakonPregledaZavrsenePartije({
        zavrsenaPartijaId: 'A',
        stanjePartijaId: null,
      }),
    ).toEqual({ oznaciId: 'A', ocistiLokalno: false, emitirajIzadji: false });
  });

  it('bez ID-a ne radi ništa', () => {
    expect(
      akcijaNakonPregledaZavrsenePartije({
        zavrsenaPartijaId: null,
        stanjePartijaId: 'B',
      }),
    ).toBeNull();
  });
});

describe('oznaciPartijuZavrsenom', () => {
  afterEach(() => {
    resetirajZavrsenePartijeZaTestove();
  });

  it('bilježi potvrđeni kraj za Back / ponovni ulazak', () => {
    expect(jePartijaPoznatoZavrsena('abc')).toBe(false);
    oznaciPartijuZavrsenom('abc');
    expect(jePartijaPoznatoZavrsena('abc')).toBe(true);
  });

  it('ograničava memorijski Set na 40 zapisa', () => {
    for (let i = 0; i < 45; i += 1) {
      oznaciPartijuZavrsenom(`p-${i}`);
    }
    expect(brojZavrsenihPartijaZaTestove()).toBe(40);
    expect(jePartijaPoznatoZavrsena('p-0')).toBe(false);
    expect(jePartijaPoznatoZavrsena('p-4')).toBe(false);
    expect(jePartijaPoznatoZavrsena('p-5')).toBe(true);
    expect(jePartijaPoznatoZavrsena('p-44')).toBe(true);
  });
});

describe('trebaPostavitiPartijuNedostupnu (#187)', () => {
  afterEach(() => {
    resetirajZavrsenePartijeZaTestove();
  });

  it('NEMA_PARTIJE uz lokalni kraj → ne nedostupna', () => {
    expect(
      trebaPostavitiPartijuNedostupnu({
        syncPartijaId: 'p1',
        lokalniKrajPartijaId: 'p1',
        poznatoZavrsena: false,
      }),
    ).toBe(false);
  });

  it('NEMA_PARTIJE uz sesijski zapis završene → ne nedostupna', () => {
    oznaciPartijuZavrsenom('p1');
    expect(
      trebaPostavitiPartijuNedostupnu({
        syncPartijaId: 'p1',
        lokalniKrajPartijaId: null,
      }),
    ).toBe(false);
  });

  it('stvarno nedostupna bez kraja → nedostupna', () => {
    expect(
      trebaPostavitiPartijuNedostupnu({
        syncPartijaId: 'p1',
        lokalniKrajPartijaId: null,
        poznatoZavrsena: false,
      }),
    ).toBe(true);
  });
});

describe('trebaOcistitiStorePriNavigaciji (#200 / #208)', () => {
  it('odlazak na /obavijesti ne čisti store (forward izlet)', () => {
    expect(trebaOcistitiStorePriNavigaciji({ odredistePathname: '/obavijesti' })).toBe(false);
  });

  it('odlazak na profil zadržava završni ekran (#293)', () => {
    expect(trebaOcistitiStorePriNavigaciji({ odredistePathname: '/profil' })).toBe(false);
    expect(trebaOcistitiStorePriNavigaciji({ odredistePathname: '/profil/javni/abc' })).toBe(false);
  });

  it('odlazak na naslovnu čisti store', () => {
    expect(trebaOcistitiStorePriNavigaciji({ odredistePathname: '/' })).toBe(true);
  });

  it('nepoznato odredište čisti store', () => {
    expect(trebaOcistitiStorePriNavigaciji({ odredistePathname: null })).toBe(true);
  });
});

describe('smijeHeuristikaRuteProglasitiNedostupnom (#187)', () => {
  it('neslaganje rute i storea uz spreman socket ne proglašava nedostupnost (spori sync)', () => {
    expect(
      smijeHeuristikaRuteProglasitiNedostupnom({
        ocekivaniId: 'p1',
        stanjePartijaId: null,
        socketSpremno: true,
        syncUTijekuIliOcekivan: true,
      }),
    ).toBe(false);
  });

  it('čak i bez sync-a u tijeku heuristika sama ne smije proglasiti nedostupnost', () => {
    expect(
      smijeHeuristikaRuteProglasitiNedostupnom({
        ocekivaniId: 'p1',
        stanjePartijaId: 'druga',
        socketSpremno: true,
        syncUTijekuIliOcekivan: false,
      }),
    ).toBe(false);
  });
});
