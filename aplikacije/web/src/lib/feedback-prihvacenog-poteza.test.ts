/**
 * Regresija slijeda događaja (#189): feedback iz autoritativnog potez:prihvacen,
 * ne iz naknadnog globalnog stanja / coalesce timeouta.
 */
import { describe, expect, it } from 'vitest';
import {
  odrediEfektPrihvacenogPoteza,
  TRAJANJE_TOASTA_NAGRADE_MS,
  type NagradaZaRijec,
  type OtkljucavanjeRijeci,
  type StavkaIskustva,
} from 'zajednicko';
import {
  izracunajFeedbackPrihvacenogPoteza,
  type FeedbackPrihvacenogPoteza,
} from './feedback-prihvacenog-poteza.js';
import {
  praznoStanjeToastaNagrade,
  prijaviFeedbackToastaNagrade,
  toastNagradeJeVidljiv,
  type StanjeKontroleraToastaNagrade,
} from './toast-nagrade-poteza.js';

function stavka(vrsta: StavkaIskustva['vrsta'], iskustvo: number): StavkaIskustva {
  return { vrsta, naziv: vrsta, kolicina: 1, poStavci: iskustvo, iskustvo };
}

const nagradaDuga: NagradaZaRijec = {
  intenzitet: 'mali',
  rijetkost: null,
  duljina: 'duga',
  tekst: 'duga',
  kategorija: 'duge',
  otkljucano: null,
  ukupno: null,
};

function otkljucavanje(dijelovi: Partial<OtkljucavanjeRijeci> & { oblik: string }): OtkljucavanjeRijeci {
  return {
    partijaId: 'p1',
    oblik: dijelovi.oblik,
    osnovneRijeci: dijelovi.osnovneRijeci ?? [dijelovi.oblik],
    novaOsnovnaRijec: dijelovi.novaOsnovnaRijec ?? true,
    dugaKategorija: dijelovi.dugaKategorija ?? null,
    rijetkaKategorija: dijelovi.rijetkaKategorija ?? null,
    noviDugiOblik: dijelovi.noviDugiOblik ?? false,
    noviRijetkiOblik: dijelovi.noviRijetkiOblik ?? false,
    iskustvo: dijelovi.iskustvo ?? [],
  };
}

/** Simulacija klijentskog slijeda: toast + jedan burst po potezu. */
function obradiPotez(
  toast: StanjeKontroleraToastaNagrade,
  ulaz: {
    mojPotez: boolean;
    dogadajId: string;
    rijec: string;
    nagrada?: NagradaZaRijec | null;
    iskustvo?: StavkaIskustva[];
    otkljucavanje?: OtkljucavanjeRijeci | null;
    /** Protivnik ne dobiva otkljucavanje u payloadu. */
    stripOtkljucavanjeZaProtivnika?: boolean;
  },
  sadaMs: number,
  vidjeniDogadaji: Set<string> = new Set(),
): { toast: StanjeKontroleraToastaNagrade; feedback: FeedbackPrihvacenogPoteza | null; efekt: ReturnType<typeof odrediEfektPrihvacenogPoteza> } {
  const otkljucavanjePayload =
    !ulaz.mojPotez || ulaz.stripOtkljucavanjeZaProtivnika
      ? undefined
      : ulaz.otkljucavanje;
  const feedback = izracunajFeedbackPrihvacenogPoteza({
    mojPotez: ulaz.mojPotez,
    dozvvoliJednokratniEfekt: true,
    dogadajId: ulaz.dogadajId,
    rijec: ulaz.rijec,
    nagrada: ulaz.nagrada ?? null,
    iskustvo: ulaz.iskustvo ?? [],
    otkljucavanje: otkljucavanjePayload,
  });
  const noviToast = prijaviFeedbackToastaNagrade(
    toast,
    feedback,
    false,
    sadaMs,
    vidjeniDogadaji,
  );
  const efekt =
    ulaz.mojPotez
      ? odrediEfektPrihvacenogPoteza(ulaz.rijec, ulaz.iskustvo ?? [], ulaz.nagrada ?? null, {
          novaOsnovnaRijec: Boolean(otkljucavanjePayload?.novaOsnovnaRijec),
        })
      : null;
  return { toast: noviToast, feedback, efekt };
}

describe('slijed feedbacka prihvaćenog poteza', () => {
  it('vlastiti potez: jedan toast s kolekcijom+kategorijom iz istog payloada', () => {
    const { toast, feedback, efekt } = obradiPotez(
      praznoStanjeToastaNagrade(),
      {
        mojPotez: true,
        dogadajId: 'potez-1',
        rijec: 'carevina',
        nagrada: nagradaDuga,
        iskustvo: [stavka('potezi', 5), stavka('duge_rijeci', 10)],
        otkljucavanje: otkljucavanje({
          oblik: 'carevina',
          novaOsnovnaRijec: true,
          dugaKategorija: 'duga',
        }),
      },
      0,
    );

    expect(feedback?.dogadajId).toBe('potez-1');
    expect(toast.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘carevina’ dodana je u tvoju kolekciju!' },
      {
        vrsta: 'kategorija',
        tekst: 'Bravo! Odigrana duga riječ donijela ti je +10 XP',
      },
    ]);
    expect(efekt).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'mali',
      zvuk: null,
    });
    expect(toastNagradeJeVidljiv(toast)).toBe(true);
  });

  it('protivnikov potez ne otvara toast niti burst iz vlastitih podataka', () => {
    const vidjeni = new Set<string>();
    let stanje = praznoStanjeToastaNagrade();
    // Prvo vlastiti potez — toast ostaje na ekranu.
    ({ toast: stanje } = obradiPotez(
      stanje,
      {
        mojPotez: true,
        dogadajId: 'moj-1',
        rijec: 'stol',
        iskustvo: [stavka('potezi', 5)],
        otkljucavanje: otkljucavanje({ oblik: 'stol' }),
      },
      0,
      vidjeni,
    ));
    const istekPrije = stanje.istekMs;
    const sadrzajPrije = stanje.sadrzaj;

    // Protivnik: bez otkljucavanja; lokalni autor ne smije ponovno sastaviti toast iz starog stanja.
    const rezultat = obradiPotez(
      stanje,
      {
        mojPotez: false,
        dogadajId: 'protivnik-1',
        rijec: 'lampa',
        nagrada: nagradaDuga,
        iskustvo: [stavka('potezi', 5), stavka('duge_rijeci', 10)],
        otkljucavanje: otkljucavanje({ oblik: 'lampa' }),
        stripOtkljucavanjeZaProtivnika: true,
      },
      500,
      vidjeni,
    );

    expect(rezultat.feedback).toBeNull();
    expect(rezultat.efekt).toBeNull();
    expect(rezultat.toast.sadrzaj).toEqual(sadrzajPrije);
    expect(rezultat.toast.dogadajId).toBe('moj-1');
    expect(rezultat.toast.istekMs).toBe(istekPrije);
  });

  it('ponovljeni potez:prihvacen ne resetira trajanje toasta niti drugi burst', () => {
    const vidjeni = new Set<string>();
    let stanje = praznoStanjeToastaNagrade();
    const payload = {
      mojPotez: true as const,
      dogadajId: 'replay-1',
      rijec: 'prepoznavanje',
      nagrada: nagradaDuga,
      iskustvo: [stavka('potezi', 5), stavka('duge_rijeci', 10)],
      otkljucavanje: otkljucavanje({ oblik: 'prepoznavanje', dugaKategorija: 'duga' }),
    };

    const prvi = obradiPotez(stanje, payload, 1_000, vidjeni);
    stanje = prvi.toast;
    expect(stanje.istekMs).toBe(1_000 + TRAJANJE_TOASTA_NAGRADE_MS);
    expect(prvi.efekt?.intenzitetKonfeta).toBe('mali');

    // Replay istog dogadajId — toast ne mijenja istek; efekt bi i dalje bio isti,
    // ali trebamJednokratniEfekt na klijentu sprječava drugi burst (simuliramo: ne zovemo efekt ponovno).
    const drugi = prijaviFeedbackToastaNagrade(stanje, prvi.feedback, false, 3_000, vidjeni);
    expect(drugi.istekMs).toBe(stanje.istekMs);
    expect(drugi.sadrzaj).toEqual(stanje.sadrzaj);
  });

  it('Kaladont: caps toast + XP, ne kategorija; jedan veliki burst', () => {
    const { toast, efekt } = obradiPotez(
      praznoStanjeToastaNagrade(),
      {
        mojPotez: true,
        dogadajId: 'kaladont-1',
        rijec: 'kaladont',
        nagrada: { ...nagradaDuga, rijetkost: 'jako_rijetka' },
        iskustvo: [stavka('kaladont', 100)],
        otkljucavanje: otkljucavanje({
          oblik: 'kaladont',
          novaOsnovnaRijec: false,
          rijetkaKategorija: 'jako_rijetka',
        }),
      },
      0,
    );

    expect(efekt).toEqual({
      vrsta: 'kaladont',
      intenzitetKonfeta: 'veliki',
      zvuk: 'aplauz-kaladont',
    });
    expect(toast.sadrzaj?.retci).toEqual([
      { vrsta: 'kaladont', tekst: 'BRAVO! ODIGRAO SI KALADONT! +100 XP' },
    ]);
    expect(toast.dogadajId).toBe('kaladont-1');
  });

  it('kalodont: isti caps toast kao kaladont', () => {
    const { toast } = obradiPotez(
      praznoStanjeToastaNagrade(),
      {
        mojPotez: true,
        dogadajId: 'kalodont-1',
        rijec: 'kalodont',
        iskustvo: [stavka('kaladont', 100)],
      },
      0,
    );
    expect(toast.sadrzaj?.retci).toEqual([
      { vrsta: 'kaladont', tekst: 'BRAVO! ODIGRAO SI KALADONT! +100 XP' },
    ]);
  });

  it('samo nova kolekcija: mali burst i „dodana je” iz istog payloada', () => {
    const { toast, efekt } = obradiPotez(
      praznoStanjeToastaNagrade(),
      {
        mojPotez: true,
        dogadajId: 'kolekcija-1',
        rijec: 'pt',
        iskustvo: [stavka('potezi', 5)],
        otkljucavanje: otkljucavanje({ oblik: 'pt', osnovneRijeci: ['pt'] }),
      },
      0,
    );

    expect(efekt).toEqual({
      vrsta: 'duza_rijetka',
      intenzitetKonfeta: 'mali',
      zvuk: null,
    });
    expect(toast.sadrzaj?.retci).toEqual([
      { vrsta: 'kolekcija', tekst: 'Riječ ‘pt’ dodana je u tvoju kolekciju!' },
      { vrsta: 'potez', tekst: 'Prihvaćena riječ +5 XP' },
    ]);
  });

  it('rijec:otkljucana sama ne proizvodi toast — treba potez:prihvacen payload', () => {
    // Kasno globalno otključavanje bez dogadajId poteza → nema feedbacka.
    expect(
      izracunajFeedbackPrihvacenogPoteza({
        mojPotez: true,
        dozvvoliJednokratniEfekt: true,
        dogadajId: null,
        nagrada: null,
        iskustvo: [],
        otkljucavanje: otkljucavanje({ oblik: 'kasno' }),
      }),
    ).toBeNull();
  });
});
