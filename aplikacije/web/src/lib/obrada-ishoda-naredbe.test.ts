import { describe, expect, it } from 'vitest';
import {
  stvoriKontrolerSlanjaPoteza,
  type AktivniZahtjevPoteza,
} from './kontroler-slanja-poteza.js';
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

const baza = {
  aktualnaPartijaId: 'p1',
  aktualniTurnToken: 'tok-1',
  aktualniDraftRev: 3,
  trenutnaNormaliziranaRijec: 'sloboda',
  potvrdenMobilni: true,
  lokalniNaPotezu: true,
  terminalnoStanje: false,
};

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
        ...baza,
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
        ...baza,
      }).prihvati,
    ).toBe(false);
  });

  it('C04 FIX: uređivanje B tijekom pendinga — sticky A da, popup ne', () => {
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
      ...baza,
      aktualniDraftRev: 4,
      trenutnaNormaliziranaRijec: 'brod',
    });
    expect(odluka.prihvati).toBe(true);
    expect(odluka.evidentirajOdbijenu).toBe(true);
    expect(odluka.rijecZaEvidenciju).toBe('sloboda');
    expect(odluka.prikaziMobilniPopup).toBe(false);
    expect(odluka.stickyKod).toBe('ne_postoji');
    expect(odluka.stickyRijec).toBe('sloboda');
    expect(odluka.stickyAktivanZaTrenutniUnos).toBe(false);
  });

  it('C04 FIX: zakašnjeli ACK starog poteza ne sticky/popup novog', () => {
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-stari',
        ishod: 'odbijen',
        kod: 'RIJEC_NE_POSTOJI',
        poruka: 'x',
      },
      zahtjev: zahtjev({ turnToken: 'tok-stari' }),
      ...baza,
      aktualniTurnToken: 'tok-novi',
    });
    // ACK pripada zahtjevu (isti stari token), ali aktualni potez je novi.
    expect(odluka.prihvati).toBe(true);
    expect(odluka.stickyKod).toBeNull();
    expect(odluka.prikaziMobilniPopup).toBe(false);
  });

  it('C04 FIX: arhivirani ishod — evidencija da, bez popup/sticky/draft', () => {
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
      ...baza,
      arhiviraniIshod: true,
    });
    expect(odluka.prihvati).toBe(true);
    expect(odluka.evidentirajOdbijenu).toBe(true);
    expect(odluka.stickyKod).toBeNull();
    expect(odluka.prikaziMobilniPopup).toBe(false);
    expect(odluka.ocistiDraft).toBe(false);
  });

  it.each(['mobilni', 'desktop'] as const)(
    'C04 FIX: završna snimka čuva odbijenu riječ do ACK-a na %s putanji',
    (putanja) => {
      const kontroler = stvoriKontrolerSlanjaPoteza({ trajanjeCekanjaMs: 0 });
      const aktivni = kontroler.pokreniZahtjev({
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        vrsta: 'rijec',
        rijec: 'sloboda',
        putanja,
        igracId: 'ja',
        draftRev: 3,
      });
      expect(aktivni).not.toBeNull();

      kontroler.oslobodiBlokaduZadrziKontekst({
        partijaId: 'p1',
        requestId: 'r1',
      });
      expect(kontroler.dohvatiAktivni()).toBeNull();

      const potvrda = {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen' as const,
        kod: 'RIJEC_NE_POSTOJI',
        poruka: 'Riječ ne postoji.',
      };
      const zahtjevZaPotvrdu = kontroler.dohvatiZahtjevZaPotvrdu(potvrda);
      expect(zahtjevZaPotvrdu?.requestId).toBe('r1');
      expect(kontroler.potvrdaJeZaArhivu(potvrda)).toBe(true);

      const odluka = odlukaObradePotvrdeNaredbe({
        potvrda,
        zahtjev: zahtjevZaPotvrdu,
        ...baza,
        terminalnoStanje: true,
        arhiviraniIshod: true,
      });
      expect(odluka.prihvati).toBe(true);
      expect(odluka.evidentirajOdbijenu).toBe(true);
      expect(odluka.rijecZaEvidenciju).toBe('sloboda');
      expect(odluka.stickyKod).toBeNull();
      expect(odluka.prikaziMobilniPopup).toBe(false);
      expect(kontroler.primijeniPotvrdu(potvrda)).toBe(true);
      kontroler.ocistiArhiviraniKontekst(potvrda.requestId);
      expect(kontroler.dohvatiZahtjevZaPotvrdu(potvrda)).toBeNull();
    },
  );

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
      ...baza,
    });
    expect(odluka.prikaziMobilniPopup).toBe(true);
    expect(odluka.popupTekst).toBe('Riječ ne postoji');
    expect(odluka.stickyKod).toBe('ne_postoji');
  });

  it('C04 FIX: desktop tehnička greška preko ACK-a', () => {
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen',
        kod: 'NIJE_TVOJ_POTEZ',
        poruka: 'Nisi na potezu.',
      },
      zahtjev: zahtjev({ putanja: 'desktop' }),
      ...baza,
      potvrdenMobilni: false,
    });
    expect(odluka.prihvati).toBe(true);
    expect(odluka.desktopTehnickaPoruka).toBe('Nisi na potezu.');
    expect(odluka.desktopJezičnaObrada).toBe(false);
    expect(odluka.prikaziMobilniPopup).toBe(false);
  });

  it('C04 FIX: zakašnjeli desktop ACK starog poteza bez UX fallbacka', () => {
    const jezična = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-stari',
        ishod: 'odbijen',
        kod: 'KRIVA_SLOVA',
        poruka: 'Kriva slova.',
      },
      zahtjev: zahtjev({ putanja: 'desktop', turnToken: 'tok-stari', rijec: 'xx' }),
      ...baza,
      aktualniTurnToken: 'tok-novi',
      potvrdenMobilni: false,
    });
    expect(jezična.prihvati).toBe(true);
    expect(jezična.razrijesiTransport).toBe(true);
    expect(jezična.desktopJezičnaObrada).toBe(false);
    expect(jezična.desktopTehnickaPoruka).toBeNull();
    expect(jezična.stickyKod).toBeNull();

    const tehnicka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-stari',
        ishod: 'odbijen',
        kod: 'NIJE_TVOJ_POTEZ',
        poruka: 'Nisi na potezu.',
      },
      zahtjev: zahtjev({ putanja: 'desktop', turnToken: 'tok-stari' }),
      ...baza,
      aktualniTurnToken: 'tok-novi',
      potvrdenMobilni: false,
    });
    expect(tehnicka.desktopTehnickaPoruka).toBeNull();
  });

  it('C04 FIX: desktop ACK u terminalnom stanju bez UX fallbacka', () => {
    const odluka = odlukaObradePotvrdeNaredbe({
      potvrda: {
        partijaId: 'p1',
        requestId: 'r1',
        turnToken: 'tok-1',
        ishod: 'odbijen',
        kod: 'VLASTITO_IME',
        poruka: 'x',
      },
      zahtjev: zahtjev({ putanja: 'desktop' }),
      ...baza,
      potvrdenMobilni: false,
      terminalnoStanje: true,
    });
    expect(odluka.prihvati).toBe(true);
    expect(odluka.desktopJezičnaObrada).toBe(false);
    expect(odluka.desktopTehnickaPoruka).toBeNull();
  });

  it('C04 FIX: desktop jezične poruke ostaju preko ACK-a', () => {
    for (const [kod, poruka] of [
      ['RIJEC_NE_POSTOJI', 'ne postoji'],
      ['RIJEC_ISKORISTENA', 'već bila'],
      ['VLASTITO_IME', 'vlastito'],
      ['KRIVA_SLOVA', 'kriva'],
      ['NEDOPUSTENA_VRSTA', 'vrsta'],
      ['NIJE_OSNOVNI_OBLIK', 'oblik'],
      ['PREKRATKA_RIJEC', 'kratka'],
    ] as const) {
      const odluka = odlukaObradePotvrdeNaredbe({
        potvrda: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 'tok-1',
          ishod: 'odbijen',
          kod,
          poruka,
        },
        zahtjev: zahtjev({ putanja: 'desktop' }),
        ...baza,
        potvrdenMobilni: false,
      });
      expect(odluka.desktopJezičnaObrada, kod).toBe(true);
      expect(odluka.desktopTehnickaPoruka, kod).toBeNull();
    }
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
      ...baza,
    });
    expect(odluka.prikaziMobilniPopup).toBe(false);
    expect(odluka.mobilniTehnickaPoruka).toBe('Nisi na potezu.');
    expect(odluka.evidentirajOdbijenu).toBe(false);
  });

  it('C04 FIX: mobilni PREBRZO ostaje koreliran i suzdržan u terminalnom stanju', () => {
    const potvrda = {
      partijaId: 'p1',
      requestId: 'r1',
      turnToken: 'tok-1',
      ishod: 'odbijen' as const,
      kod: 'PREBRZO',
      poruka: 'Previše pokušaja. Pričekaj trenutak.',
    };
    const aktivna = odlukaObradePotvrdeNaredbe({
      potvrda,
      zahtjev: zahtjev(),
      ...baza,
    });
    expect(aktivna.prihvati).toBe(true);
    expect(aktivna.mobilniTehnickaPoruka).toBe(potvrda.poruka);
    expect(aktivna.prikaziMobilniPopup).toBe(false);
    expect(aktivna.evidentirajOdbijenu).toBe(false);

    expect(
      odlukaObradePotvrdeNaredbe({
        potvrda,
        zahtjev: zahtjev(),
        ...baza,
        terminalnoStanje: true,
      }).mobilniTehnickaPoruka,
    ).toBeNull();
    expect(
      odlukaObradePotvrdeNaredbe({
        potvrda,
        zahtjev: zahtjev(),
        ...baza,
        aktualniTurnToken: 'tok-drugi',
      }).mobilniTehnickaPoruka,
    ).toBeNull();
  });

  it('C04 FIX: terminalni zahtjev — idempotentno bez duplikata', () => {
    expect(
      odlukaObradePotvrdeNaredbe({
        potvrda: {
          partijaId: 'p1',
          requestId: 'r1',
          turnToken: 'tok-1',
          ishod: 'odbijen',
          kod: 'RIJEC_NE_POSTOJI',
          poruka: 'x',
        },
        zahtjev: zahtjev({ status: 'odbijen' }),
        ...baza,
      }).prihvati,
    ).toBe(false);
  });
});

describe('legacySmijeObradjivatiZahtjev', () => {
  it('C04 FIX: bilo koji moderni zahtjev se preskače (i desktop)', () => {
    expect(legacySmijeObradjivatiZahtjev({ zahtjev: zahtjev() })).toBe('preskoci_naredbu');
    expect(
      legacySmijeObradjivatiZahtjev({
        zahtjev: zahtjev({ putanja: 'desktop', status: 'slanje' }),
      }),
    ).toBe('preskoci_naredbu');
    expect(
      legacySmijeObradjivatiZahtjev({
        zahtjev: zahtjev({ putanja: 'desktop', status: 'odbijen' }),
      }),
    ).toBe('preskoci_naredbu');
    expect(legacySmijeObradjivatiZahtjev({ zahtjev: null })).toBe('nema_zahtjeva');
  });
});

describe('mobilniTekstJezičneGreske', () => {
  it('C04: mapira odobrene tekstove', () => {
    expect(mobilniTekstJezičneGreske({ kod: 'VLASTITO_IME', poruka: 'x' })).toBe(
      'Nema osobnih imena i naziva.',
    );
    expect(
      mobilniTekstJezičneGreske({ kod: 'KRIVA_SLOVA', poruka: 'x', prefiks: 'ab' }),
    ).toBe('Riječ mora početi na ab.');
    expect(
      mobilniTekstJezičneGreske({
        kod: 'RIJEC_ISKORISTENA',
        poruka: "Već je iskorišten oblik te riječi: 'dobar'.",
      }),
    ).toBe('Oblik te riječi već iskorišten: dobar.');
  });
});
