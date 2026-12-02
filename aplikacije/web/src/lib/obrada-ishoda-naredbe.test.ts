import { describe, expect, it } from 'vitest';
import type { AktivniZahtjevPoteza } from './kontroler-slanja-poteza.js';
import {
  legacySmijeObradjivatiZahtjev,
  mobilniTekstJezičneGreske,
  odlukaObradePotvrdeNaredbe,
} from './obrada-ishoda-naredbe.js';

function zahtjev(p: Partial<AktivniZahtjevPoteza> = {}): AktivniZahtjevPoteza {
  return {
    partijaId: 'p1',
    requestId: 'r1',
    turnToken: 'tok-1',
    vrsta: 'rijec',
    rijec: 'sloboda',
    putanja: 'mobilni',
    igracId: 'ja',
    draftRev: 3,
    status: 'slanje',
    ...p,
  };
}

describe('odlukaObradePotvrdeNaredbe', () => {
  it('C04: odbija pogrešan partijaId / turnToken uz isti requestId', () => {
    const z = zahtjev();
    expect(
      odlukaObradePotvrdeNaredbe({
        potvrda: {
          partijaId: 'p-druga',
          requestId: 'r1',
          turnToken: 'tok-1',
          ishod: 'odbijen',
          kod: 'RIJEC_NE_POSTOJI',
          poruka: 'x',
        },
        zahtjev: z,
        aktualnaPartijaId: 'p1',
        aktualniDraftRev: 3,
        trenutnaNormaliziranaRijec: 'sloboda',
        potvrdenMobilni: true,
      }).prihvati,
    ).toBe(false);
    expect(
      odlukaObradePotvrdeNaredbe({
        potvrda: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 'tok-stari',
          ishod: 'odbijen',
          kod: 'RIJEC_NE_POSTOJI',
          poruka: 'x',
        },
        zahtjev: z,
        aktualnaPartijaId: 'p1',
        aktualniDraftRev: 3,
        trenutnaNormaliziranaRijec: 'sloboda',
        potvrdenMobilni: true,
      }).prihvati,
    ).toBe(false);
  });

  it('C04: odbijanje A dok je draft B — evidencija da, popup/sticky ne', () => {
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen',
        kod: 'RIJEC_NE_POSTOJI',
        poruka: 'sloboda ne postoji',
      },
      zahtjev: zahtjev({ draftRev: 3, rijec: 'sloboda' }),
      aktualnaPartijaId: 'p1',
      aktualniDraftRev: 4,
      trenutnaNormaliziranaRijec: 'brod',
      potvrdenMobilni: true,
    });
    expect(odluka.prihvati).toBe(true);
    expect(odluka.evidentirajOdbijenu).toBe(true);
    expect(odluka.rijecZaEvidenciju).toBe('sloboda');
    expect(odluka.prikaziMobilniPopup).toBe(false);
    expect(odluka.stickyKod).toBeNull();
  });

  it('C04: mobilni jezični popup za pripadajući draft', () => {
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen',
        kod: 'RIJEC_NE_POSTOJI',
        poruka: 'x',
      },
      zahtjev: zahtjev(),
      aktualnaPartijaId: 'p1',
      aktualniDraftRev: 3,
      trenutnaNormaliziranaRijec: 'sloboda',
      potvrdenMobilni: true,
    });
    expect(odluka.prikaziMobilniPopup).toBe(true);
    expect(odluka.popupTekst).toBe('Riječ ne postoji.');
    expect(odluka.stickyKod).toBe('ne_postoji');
  });

  it('C04: tehnički kod nije jezični popup', () => {
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen',
        kod: 'NIJE_TVOJ_POTEZ',
        poruka: 'Nisi na potezu.',
      },
      zahtjev: zahtjev(),
      aktualnaPartijaId: 'p1',
      aktualniDraftRev: 3,
      trenutnaNormaliziranaRijec: 'sloboda',
      potvrdenMobilni: true,
    });
    expect(odluka.prikaziMobilniPopup).toBe(false);
    expect(odluka.evidentirajOdbijenu).toBe(false);
  });
});

describe('legacySmijeObradjivatiZahtjev', () => {
  it('C04: mobilni in-flight se preskače', () => {
    expect(legacySmijeObradjivatiZahtjev({ zahtjev: zahtjev() })).toBe('preskoci_mobilni');
    expect(
      legacySmijeObradjivatiZahtjev({
        zahtjev: zahtjev({ putanja: 'desktop' }),
      }),
    ).toBe('desktop');
  });
});

describe('mobilniTekstJezičneGreske', () => {
  it('C04: mapira odobrene tekstove', () => {
    expect(mobilniTekstJezičneGreske({ kod: 'VLASTITO_IME', poruka: 'x' })).toBe(
      'Nema osobnih imena.',
    );
    expect(
      mobilniTekstJezičneGreske({ kod: 'KRIVA_SLOVA', poruka: 'x', prefiks: 'ab' }),
    ).toBe('Riječ mora početi na ab.');
  });
});
