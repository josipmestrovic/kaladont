import { describe, expect, it } from 'vitest';
import { porukaNovogIzdanja } from '../src/email.js';
import { izdajTokenOdjaveIzdanja, provjeriTokenOdjaveIzdanja } from '../src/racuni/tokeni.js';
import {
  izdanjeZaOznaku,
  posaljiObavijestIzdanja,
  smijePrimitiObavijestIzdanja,
  type KandidatObavijesti,
} from '../src/racuni/obavijest-izdanja.js';

const izdanje = {
  naslov: 'Brza igra',
  datumHr: '11. 12. 2026.',
  stavke: ['Tri formata', 'Novi rang'],
  poveznicaNovosti: 'https://kaladont.hr/novosti#izdanje-2026-12-11',
  poveznicaOdjave: 'https://kaladont.hr/odjava-izdanja?token=tajna',
};

function kandidat(preko: Partial<KandidatObavijesti> = {}): KandidatObavijesti {
  return {
    id: '1',
    email: 'a@example.com',
    vrsta: 'registriran',
    upravljac: 'covjek',
    emailPotvrdjen: true,
    obrisan: false,
    primaObavijesti: true,
    vecPoslano: false,
    ...preko,
  };
}

describe('obavijest o izdanju', () => {
  it('predložak sadrži naslov, stavke, datum, novosti i odjavu, bez oznake', () => {
    const poruka = porukaNovogIzdanja(izdanje);
    expect(poruka.predmet).toBe('Brza igra');
    expect(poruka.tekst).toContain('11. 12. 2026.');
    expect(poruka.tekst).toContain('- Tri formata');
    expect(poruka.tekst).toContain(izdanje.poveznicaNovosti);
    expect(poruka.tekst).toContain(izdanje.poveznicaOdjave);
    expect(poruka.html).toContain('Pogledaj novosti');
    expect(poruka.html).toContain('Kaladont');
    expect(poruka.tekst).not.toContain('v2026');
    expect(poruka.html).not.toContain('<script');
  });

  it('bježi HTML u stavkama', () => {
    const poruka = porukaNovogIzdanja({
      ...izdanje,
      stavke: ['<b>ne</b>'],
    });
    expect(poruka.html).toContain('&lt;b&gt;ne&lt;/b&gt;');
    expect(poruka.html).not.toContain('<b>ne</b>');
  });

  it('prilagođeni sastav nosi predmet, uvod, kurirane stavke i CTA na naslovnicu', () => {
    const poruka = porukaNovogIzdanja({
      ...izdanje,
      predmet: 'Poboljšali smo Kaladont, isprobaj novu verziju!',
      uvod: 'Bok!\n\nKaladont.hr je dobio novu verziju. Neke od novosti su:',
      gumb: 'Isprobaj novi Kaladont',
      poveznicaNaslovna: 'https://kaladont.hr',
      stavke: ['Tri formata'],
    });
    expect(poruka.predmet).toBe('Poboljšali smo Kaladont, isprobaj novu verziju!');
    expect(poruka.tekst).toContain('Bok!');
    expect(poruka.tekst).toContain('- Tri formata');
    expect(poruka.tekst).toContain('Sve novosti: https://kaladont.hr/novosti#izdanje-2026-12-11');
    expect(poruka.tekst).toContain('Isprobaj: https://kaladont.hr');
    expect(poruka.tekst).toContain(izdanje.poveznicaOdjave);
    expect(poruka.html).toContain('Isprobaj novi Kaladont');
    expect(poruka.html).toContain('href="https://kaladont.hr"');
    expect(poruka.html).toContain('href="https://kaladont.hr/novosti#izdanje-2026-12-11"');
    expect(poruka.html).toContain('>Kaladont.hr</a>');
    expect(poruka.html).not.toContain('<script');
  });

  it('oznaka pronalazi datirani zapis i hrvatski datum', () => {
    expect(izdanjeZaOznaku([
      { objavljeno: null, naslov: 'Skica', stavke: [] },
      { objavljeno: '2026-12-11', naslov: 'Brza igra', stavke: ['A'] },
      { objavljeno: '2026-12-11', nastavak: 1, naslov: 'Dopuna', stavke: ['B'] },
    ], 'v2026.12.11.1')).toMatchObject({
      sidro: 'izdanje-2026-12-11-1',
      datumHr: '11. 12. 2026.',
      naslov: 'Dopuna',
    });
  });

  it('bira samo potvrđene žive račune koji nisu odjavljeni ni već obaviješteni', () => {
    expect(smijePrimitiObavijestIzdanja(kandidat())).toBe(true);
    expect(smijePrimitiObavijestIzdanja(kandidat({ vrsta: 'gost' }))).toBe(false);
    expect(smijePrimitiObavijestIzdanja(kandidat({ emailPotvrdjen: false }))).toBe(false);
    expect(smijePrimitiObavijestIzdanja(kandidat({ obrisan: true }))).toBe(false);
    expect(smijePrimitiObavijestIzdanja(kandidat({ primaObavijesti: false }))).toBe(false);
    expect(smijePrimitiObavijestIzdanja(kandidat({ vecPoslano: true }))).toBe(false);
    expect(smijePrimitiObavijestIzdanja(kandidat({ email: null }))).toBe(false);
  });

  it('token odjave vrijedi i ne prima izmjenu', () => {
    const token = izdajTokenOdjaveIzdanja('igrac-1');
    expect(provjeriTokenOdjaveIzdanja(token)).toEqual({ igracId: 'igrac-1' });
    expect(provjeriTokenOdjaveIzdanja(`${token}x`)).toBeNull();
  });

  it('suhi prolaz ne šalje, a drugi prolaz ne šalje već poslane', async () => {
    const poslani: string[] = [];
    const suho = await posaljiObavijestIzdanja({
      kandidati: [kandidat(), kandidat({ id: '2', vecPoslano: true })],
      suho: true,
      poslji: async (email) => {
        poslani.push(email);
        return 'poslano';
      },
      oznaciPoslano: async () => {},
    });
    expect(suho).toMatchObject({ poslano: 1, preskoceno: 1, suho: true });
    expect(poslani).toEqual([]);

    const oznaceni: string[] = [];
    const stvarno = await posaljiObavijestIzdanja({
      kandidati: [kandidat(), kandidat({ id: '2', vecPoslano: true })],
      suho: false,
      poslji: async () => 'poslano',
      oznaciPoslano: async (id) => {
        oznaceni.push(id);
      },
    });
    expect(stvarno.poslano).toBe(1);
    expect(oznaceni).toEqual(['1']);
  });

  it('nepotvrđeno slanje ne označava primatelja i razmak ide između poruka', async () => {
    const cekanja: number[] = [];
    const izvjestaj = await posaljiObavijestIzdanja({
      kandidati: [kandidat(), kandidat({ id: '2', email: 'b@example.com' })],
      suho: false,
      razmakMs: 600,
      cekaj: async (ms) => {
        cekanja.push(ms);
      },
      poslji: async (email) => (email === 'a@example.com' ? 'nepotvrdeno' : 'poslano'),
      oznaciPoslano: async () => {},
    });
    expect(izvjestaj).toMatchObject({ poslano: 1, nepotvrdeno: 1, odbijeno: 0 });
    expect(cekanja).toEqual([600]);
  });

  it('footer predloška bježi HTML u naslovu', () => {
    const poruka = porukaNovogIzdanja({ ...izdanje, naslov: '<i>x</i>' });
    expect(poruka.html).toContain('&lt;i&gt;x&lt;/i&gt;');
    expect(poruka.html).not.toContain('<i>x</i>');
  });
});
