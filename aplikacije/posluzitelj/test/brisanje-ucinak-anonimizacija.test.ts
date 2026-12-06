/**
 * C01 (#242): brisanje nulira samo polje obrisanog igrača u ucinak_posebne_rijeci.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { baza } from '../src/baza/klijent.js';
import { igraci, partije, ucinakPosebneRijeci } from '../src/baza/shema.js';
import { anonimizirajUcinakPosebneRijeci } from '../src/racuni/brisanje.js';
import { priznajSaljiDalje, priznajStaruSkolu } from '../src/dostignuca/dodjela-pr13.js';

const PREFIKS = `bris-ucinak-${Date.now()}`;
const cistaci: Array<() => Promise<void>> = [];

async function noviIgrac(nadimak: string): Promise<string> {
  const [red] = await baza
    .insert(igraci)
    .values({
      vrsta: 'registriran',
      upravljac: 'covjek',
      nadimak: `${PREFIKS}-${nadimak}-${randomUUID().slice(0, 4)}`,
      email: `${PREFIKS}-${nadimak}-${randomUUID().slice(0, 6)}@example.com`,
      lozinkaHash: 'x',
      emailPotvrdjen: true,
    })
    .returning({ id: igraci.id });
  cistaci.push(async () => {
    await baza.delete(igraci).where(eq(igraci.id, red!.id));
  });
  return red!.id;
}

async function novaPartija(pravila: 'klasicni' | 'ka_zna' = 'klasicni'): Promise<string> {
  const id = randomUUID();
  await baza.insert(partije).values({
    id,
    mod: 'tri_igraca',
    status: 'u_tijeku',
    pravila,
    spojeniDvoboj: false,
  });
  cistaci.push(async () => {
    await baza.delete(ucinakPosebneRijeci).where(eq(ucinakPosebneRijeci.partijaId, id));
    await baza.delete(partije).where(eq(partije.id, id));
  });
  return id;
}

describe('brisanje — anonimizacija ucinak_posebne_rijeci', () => {
  afterAll(async () => {
    for (const cisti of cistaci.reverse()) await cisti();
  });

  it('brisanje žrtve čuva uzročnika; brisanje uzročnika čuva žrtvu; nevezani netaknuti', async () => {
    const uzrocnikId = await noviIgrac('Uzrok');
    const zrtvaId = await noviIgrac('Zrtva');
    const treciId = await noviIgrac('Treci');
    const partijaId = await novaPartija('klasicni');

    await baza.insert(ucinakPosebneRijeci).values([
      {
        partijaId,
        redniBroj: 1,
        rijec: 'kaladont',
        uzrocnikId,
        zrtvaId,
        vrstaMete: 'sljedeci',
        brojAktivnihPrije: 3,
        ucinak: 'eliminacija',
      },
      {
        partijaId,
        redniBroj: 2,
        rijec: 'kalodont',
        uzrocnikId: treciId,
        zrtvaId: uzrocnikId,
        vrstaMete: 'sljedeci',
        brojAktivnihPrije: 3,
        ucinak: 'eliminacija',
      },
    ]);

    await baza.transaction((tx) => anonimizirajUcinakPosebneRijeci(tx, zrtvaId));
    const [nakonZrtve] = await baza
      .select()
      .from(ucinakPosebneRijeci)
      .where(and(eq(ucinakPosebneRijeci.partijaId, partijaId), eq(ucinakPosebneRijeci.redniBroj, 1)));
    expect(nakonZrtve?.uzrocnikId).toBe(uzrocnikId);
    expect(nakonZrtve?.zrtvaId).toBeNull();

    const [nevezani] = await baza
      .select()
      .from(ucinakPosebneRijeci)
      .where(and(eq(ucinakPosebneRijeci.partijaId, partijaId), eq(ucinakPosebneRijeci.redniBroj, 2)));
    expect(nevezani?.uzrocnikId).toBe(treciId);
    expect(nevezani?.zrtvaId).toBe(uzrocnikId);

    await baza.transaction((tx) => anonimizirajUcinakPosebneRijeci(tx, uzrocnikId));
    const [nakonUzrocnika] = await baza
      .select()
      .from(ucinakPosebneRijeci)
      .where(and(eq(ucinakPosebneRijeci.partijaId, partijaId), eq(ucinakPosebneRijeci.redniBroj, 1)));
    expect(nakonUzrocnika?.uzrocnikId).toBeNull();
    expect(nakonUzrocnika?.zrtvaId).toBeNull();

    const [nevezani2] = await baza
      .select()
      .from(ucinakPosebneRijeci)
      .where(and(eq(ucinakPosebneRijeci.partijaId, partijaId), eq(ucinakPosebneRijeci.redniBroj, 2)));
    expect(nevezani2?.uzrocnikId).toBe(treciId);
    expect(nevezani2?.zrtvaId).toBeNull();
  });

  it('oba polja se nuliraju kad obrisani ID stoji na oba', async () => {
    const istiId = await noviIgrac('Oba');
    const partijaId = await novaPartija('ka_zna');
    await baza.insert(ucinakPosebneRijeci).values({
      partijaId,
      redniBroj: 1,
      rijec: 'kaladont',
      uzrocnikId: istiId,
      zrtvaId: istiId,
      vrstaMete: 'prethodni',
      brojAktivnihPrije: 2,
      ucinak: 'eliminacija',
    });

    await baza.transaction((tx) => anonimizirajUcinakPosebneRijeci(tx, istiId));
    const [red] = await baza
      .select()
      .from(ucinakPosebneRijeci)
      .where(eq(ucinakPosebneRijeci.partijaId, partijaId));
    expect(red?.uzrocnikId).toBeNull();
    expect(red?.zrtvaId).toBeNull();
  });

  it('preživjeli uzročnik zadržava dokaz za Šalji dalje i Staru školu nakon anonimizacije žrtve', async () => {
    const uzrocnikId = await noviIgrac('Prezivjeli');
    const zrtvaId = await noviIgrac('Obrisana');
    const zavrsenoU = new Date('2026-12-01T12:00:00.000Z');

    const klasicna = await novaPartija('klasicni');
    await baza.insert(ucinakPosebneRijeci).values({
      partijaId: klasicna,
      redniBroj: 1,
      rijec: 'kaladont',
      uzrocnikId,
      zrtvaId,
      vrstaMete: 'sljedeci',
      brojAktivnihPrije: 3,
      ucinak: 'eliminacija',
    });
    await baza.transaction((tx) => anonimizirajUcinakPosebneRijeci(tx, zrtvaId));
    const salji = await baza.transaction((tx) =>
      priznajSaljiDalje(tx, {
        igracId: uzrocnikId,
        partijaId: klasicna,
        pravila: 'klasicni',
        zavrsenoU,
      }),
    );
    expect(salji.doprinosUmetnut).toBe(true);

    // Stara škola trenutačno nije ostvariva (NEDOSTIZNA), ali filter i dalje čita uzrocnikId.
    const zrtva2 = await noviIgrac('Obrisana2');
    const kazna = await novaPartija('ka_zna');
    await baza.insert(ucinakPosebneRijeci).values({
      partijaId: kazna,
      redniBroj: 1,
      rijec: 'kaladont',
      uzrocnikId,
      zrtvaId: zrtva2,
      vrstaMete: 'prethodni',
      brojAktivnihPrije: 2,
      ucinak: 'eliminacija',
    });
    await baza.transaction((tx) => anonimizirajUcinakPosebneRijeci(tx, zrtva2));
    const [dokazStara] = await baza
      .select({
        uzrocnikId: ucinakPosebneRijeci.uzrocnikId,
        zrtvaId: ucinakPosebneRijeci.zrtvaId,
        vrstaMete: ucinakPosebneRijeci.vrstaMete,
      })
      .from(ucinakPosebneRijeci)
      .where(eq(ucinakPosebneRijeci.partijaId, kazna));
    expect(dokazStara).toEqual({
      uzrocnikId,
      zrtvaId: null,
      vrstaMete: 'prethodni',
    });

    // Bez očuvanog uzrocnika priznajStaruSkolu bi odmah vratio prazan ishod zbog !pogodak.
    const stara = await baza.transaction((tx) =>
      priznajStaruSkolu(tx, {
        igracId: uzrocnikId,
        partijaId: kazna,
        pravila: 'ka_zna',
        odabranaPravila: 'ka_zna',
        spojeniDvoboj: false,
        zavrsenoU,
      }),
    );
    expect(stara).toEqual({ doprinosUmetnut: false, novaDostignuca: [], noveObavijesti: [] });
  });
});
