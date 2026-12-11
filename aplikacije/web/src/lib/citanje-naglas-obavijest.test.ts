import { describe, expect, it } from 'vitest';
import {
  KLJUC_POTVRDE_CITANJA,
  ishodPotvrdePoveznice,
  poveznicaUputaZaGlas,
  sazetakCitanjaNaglas,
} from './citanje-naglas-obavijest.js';

describe('obavijest čitanja naglas', () => {
  it('prikazuje kratki tekst bez platforme i popisa jezika', () => {
    const sazetak = sazetakCitanjaNaglas({ podrzavaSintezu: true, hrvatskiGlas: true });
    expect(sazetak).toEqual({
      naslov: 'Čitanje naglas odigranih riječi unutar igre',
      uvod: 'Kaladont čita odigrane riječi koristeći glasove tvog uređaja. Za ispravan izgovor potreban je hrvatski glas.',
      napomena: null,
      napomenaUpozorenje: false,
      tekstPoveznice: 'Upute za postavljanje glasa',
      tekstGumba: 'Razumijem',
    });
    expect(`${sazetak.naslov} ${sazetak.uvod}`).not.toMatch(/platform|preglednika|glasova/i);
  });

  it('dodaje crveno upozorenje samo bez hrvatskog glasa ili bez sinteze', () => {
    const bezGlasa = sazetakCitanjaNaglas({ podrzavaSintezu: true, hrvatskiGlas: false });
    expect(bezGlasa.napomena).toBe(
      'Hrvatski glas nije pronađen. Bolje isključi čitanje naglas — bez hrvatskog glasa neće dobro zvučati.',
    );
    expect(bezGlasa.napomenaUpozorenje).toBe(true);

    const bezSinteze = sazetakCitanjaNaglas({ podrzavaSintezu: false, hrvatskiGlas: false });
    expect(bezSinteze.napomena).toBe('Ovaj preglednik ne podržava čitanje naglas.');
    expect(bezSinteze.napomenaUpozorenje).toBe(true);
  });

  it('poveznica zatvara popup, navigacija ostaje, čitanje ostaje uključeno', () => {
    const zapisi = new Map<string, string>();
    const href = poveznicaUputaZaGlas('Windows');
    const ishod = ishodPotvrdePoveznice({
      platforma: 'Windows',
      glasUkljucen: true,
      dohvatiPohranu: () => ({
        setItem(kljuc, vrijednost) {
          zapisi.set(kljuc, vrijednost);
        },
      }),
    });

    expect(ishod.zatvoriPopup).toBe(true);
    expect(ishod.href).toBe(href);
    expect(ishod.href).toBe('/pravila-kaladonta/pristupacnost#upute-windows');
    expect(ishod.sprecavaNavigaciju).toBe(false);
    expect(ishod.glasUkljucen).toBe(true);
    expect(zapisi.get(KLJUC_POTVRDE_CITANJA)).toBe('true');
  });
});
