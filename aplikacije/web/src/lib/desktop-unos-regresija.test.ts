/**
 * Desktop unos: draftRev je interni — ponašanje tipkanja/kursora/sticky ostaje isto.
 */
import { describe, expect, it } from 'vitest';
import {
  izracunajRestoreSelekciju,
  normalizirajNastavak,
} from './mobilni-unos-vrijednost.js';
import { sljedeciDraftRev, trebaBumpDraftRev } from './mobilni-gameplay.js';
import {
  odlukaObradePotvrdeNaredbe,
} from './obrada-ishoda-naredbe.js';
import type { AktivniZahtjevPoteza } from './kontroler-slanja-poteza.js';

/** Isti tok kao page.normalizirajUnos / postaviNastavakRijeci. */
function simulirajDesktopUnos(ulaz: {
  stariNastavak: string;
  kandidat: string;
  draftRev: number;
  selectionStart: number;
  selectionEnd: number;
}) {
  const nova = normalizirajNastavak(ulaz.kandidat);
  const bump = trebaBumpDraftRev({
    staraVrijednost: ulaz.stariNastavak,
    novaVrijednost: nova,
  });
  const draftRev = bump ? sljedeciDraftRev(ulaz.draftRev) : ulaz.draftRev;
  const selekcija = izracunajRestoreSelekciju({
    staraVrijednost: ulaz.kandidat,
    novaVrijednost: nova,
    selectionStart: ulaz.selectionStart,
    selectionEnd: ulaz.selectionEnd,
  });
  return { nastavak: nova, draftRev, selekcija, bump };
}

describe('desktop unos regresija (#222 C04 FIX)', () => {
  it('pisanje / brisanje / case normalizacija / kursor', () => {
    let nastavak = '';
    let draftRev = 1;

    let r = simulirajDesktopUnos({
      stariNastavak: nastavak,
      kandidat: 'AB',
      draftRev,
      selectionStart: 2,
      selectionEnd: 2,
    });
    expect(r.nastavak).toBe('ab');
    expect(r.bump).toBe(true);
    expect(r.selekcija.start).toBe(2);
    nastavak = r.nastavak;
    draftRev = r.draftRev;

    r = simulirajDesktopUnos({
      stariNastavak: nastavak,
      kandidat: 'abC',
      draftRev,
      selectionStart: 3,
      selectionEnd: 3,
    });
    expect(r.nastavak).toBe('abc');
    expect(r.draftRev).toBe(draftRev + 1);
    nastavak = r.nastavak;
    draftRev = r.draftRev;

    r = simulirajDesktopUnos({
      stariNastavak: nastavak,
      kandidat: 'ab',
      draftRev,
      selectionStart: 2,
      selectionEnd: 2,
    });
    expect(r.nastavak).toBe('ab');
    expect(r.bump).toBe(true);

    // Ista vrijednost (samo case) — bez bumpa.
    r = simulirajDesktopUnos({
      stariNastavak: 'ab',
      kandidat: 'AB',
      draftRev: 5,
      selectionStart: 2,
      selectionEnd: 2,
    });
    expect(r.nastavak).toBe('ab');
    expect(r.bump).toBe(false);
    expect(r.draftRev).toBe(5);
  });

  it('ACK odbijanje čuva unos i postavlja sticky; draftRev interna', () => {
    const zahtjev: AktivniZahtjevPoteza = {
      partijaId: 'p1',
      requestId: 'r1',
      turnToken: 'tok-1',
      vrsta: 'rijec',
      rijec: 'davbj',
      putanja: 'desktop',
      igracId: 'ja',
      draftRev: 4,
      status: 'slanje',
    };
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen',
        kod: 'RIJEC_NE_POSTOJI',
        poruka: 'Ta riječ ne postoji u rječniku.',
      },
      zahtjev,
      aktualnaPartijaId: 'p1',
      aktualniTurnToken: 'tok-1',
      aktualniDraftRev: 4,
      trenutnaNormaliziranaRijec: 'davbj',
      potvrdenMobilni: false,
      lokalniNaPotezu: true,
      terminalnoStanje: false,
    });
    expect(odluka.ocistiDraft).toBe(false);
    expect(odluka.desktopJezičnaObrada).toBe(true);
    expect(odluka.stickyKod).toBe('ne_postoji');
    expect(odluka.stickyRijec).toBe('davbj');
    expect(odluka.stickyAktivanZaTrenutniUnos).toBe(true);
  });
});
