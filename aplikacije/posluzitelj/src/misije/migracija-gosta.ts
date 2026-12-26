import { and, asc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import {
  DEFINICIJE_DOSTIGNUCA,
  MAKSIMALNO_ISKUSTVO,
  definicijaMisije,
  izracunajRazinuDostignuca,
  primijeniMetrikuNaDodjelu,
  smijePrimitiMisijskiNapredak,
  stanjeIskustva,
  type MetrikeMisijaIgre,
  type StanjeMisijaDto,
} from 'zajednicko';
import { priznajDovrsenuMisiju, priznajTjedniPaketAkoKompletan } from '../dostignuca/dodjela.js';
import {
  dodjeleMisija,
  doprinosiMisijama,
  dostignucaIgraca,
  igraci,
  misijeGostMetrici,
  misijeMigracijeGosta,
  nagradeMisija,
  stanjeMisijaIgraca,
} from '../baza/shema.js';
import { stvoriPorukeZvjezdica } from '../sanducic/okidaci.js';
import { izgradiStanjeMisijaDto } from './dto.js';
import { dohvatiSveGostMetrikeMisija } from './gost-metrici.js';
import { osigurajStanjeMisija } from './stanje.js';
import type { MisijeSatRng, MisijeTx, PodstanjeMisije, SnapshotMisije } from './tipovi.js';
import { zadaniSatRng } from './tipovi.js';

export interface RezultatMigracijeGosta {
  stanje: StanjeMisijaDto;
  xpStvarnoDodijeljeno: number;
  vecMigrirano: boolean;
}

export async function primijeniJednuMetriku(
  tx: MisijeTx,
  metrike: MetrikeMisijaIgre,
  opcije: { isplatiXp: boolean } = { isplatiXp: true },
): Promise<number> {
  if (!smijePrimitiMisijskiNapredak(metrike)) return 0;

  const kandidati = await tx.select().from(dodjeleMisija).where(and(
    eq(dodjeleMisija.igracId, metrike.igracId),
    or(
      and(eq(dodjeleMisija.vrsta, 'dnevna'), eq(dodjeleMisija.status, 'aktivna')),
      and(
        eq(dodjeleMisija.vrsta, 'tjedna'),
        inArray(dodjeleMisija.status, ['aktivna', 'istekla']),
        or(isNull(dodjeleMisija.istjeceU), gt(dodjeleMisija.istjeceU, metrike.zavrsenoU)),
      ),
    ),
  )).orderBy(asc(dodjeleMisija.vrsta), asc(dodjeleMisija.dostupnaOd), asc(dodjeleMisija.id));

  const dovrseneZaIsplatu: typeof kandidati = [];

  for (const dodjela of kandidati) {
    if (dodjela.dostupnaOd.getTime() > metrike.zavrsenoU.getTime()) continue;
    const defPredloska = definicijaMisije(dodjela.predlozakId);
    if (defPredloska && defPredloska.aktivna === false) continue;

    const [doprinos] = await tx.insert(doprinosiMisijama).values({
      dodjelaId: dodjela.id,
      igracId: metrike.igracId,
      kontekstIzvora: metrike.kontekst,
      izvorId: metrike.izvorId,
      delta: {},
    }).onConflictDoNothing().returning({ id: doprinosiMisijama.id });
    if (!doprinos) continue;

    const snapshot = dodjela.snapshot as SnapshotMisije;
    const rezultat = primijeniMetrikuNaDodjelu({
      predlozakId: dodjela.predlozakId,
      snapshot,
      napredak: dodjela.napredak,
      podstanje: (dodjela.podstanje ?? {}) as PodstanjeMisije,
      metrike,
    });
    await tx.update(doprinosiMisijama).set({ delta: rezultat.deltaOpis }).where(eq(doprinosiMisijama.id, doprinos.id));
    if (rezultat.noviNapredak === dodjela.napredak) continue;

    const dovrsena = rezultat.noviNapredak >= dodjela.cilj;
    await tx.update(dodjeleMisija).set({
      napredak: rezultat.noviNapredak,
      podstanje: rezultat.novoPodstanje,
      status: dovrsena ? 'dovrsena' : dodjela.status,
      zavrsenaU: dovrsena ? metrike.zavrsenoU : null,
    }).where(eq(dodjeleMisija.id, dodjela.id));

    if (dovrsena) dovrseneZaIsplatu.push({ ...dodjela, napredak: rezultat.noviNapredak });
  }

  if (!opcije.isplatiXp || dovrseneZaIsplatu.length === 0) return 0;

  const [xpRed] = await tx.select({ iskustvoUkupno: igraci.iskustvoUkupno })
    .from(igraci).where(eq(igraci.id, metrike.igracId)).for('update');
  let trenutnoUkupno = xpRed?.iskustvoUkupno ?? 0;
  let misijskiXpStvarno = 0;

  for (const dodjela of dovrseneZaIsplatu) {
    const snapshot = dodjela.snapshot as SnapshotMisije;
    const nominalno = snapshot.xp;
    const stvarno = Math.min(nominalno, Math.max(0, MAKSIMALNO_ISKUSTVO - trenutnoUkupno));
    misijskiXpStvarno += stvarno;
    trenutnoUkupno += stvarno;
    await tx.insert(nagradeMisija).values({
      dodjelaId: dodjela.id,
      igracId: metrike.igracId,
      xpNominalno: nominalno,
      xpStvarno: stvarno,
      kontekstIzvora: metrike.kontekst,
      izvorId: metrike.izvorId,
      dodijeljenaU: metrike.zavrsenoU,
    }).onConflictDoNothing();
    await priznajDovrsenuMisiju(tx, {
      igracId: metrike.igracId,
      dodjelaId: dodjela.id,
      zavrsenoU: metrike.zavrsenoU,
    });
    if (dodjela.vrsta === 'tjedna' && dodjela.ciklusId) {
      await priznajTjedniPaketAkoKompletan(tx, {
        igracId: metrike.igracId,
        ciklusId: dodjela.ciklusId,
        zavrsenoU: metrike.zavrsenoU,
      });
    }
  }

  if (misijskiXpStvarno > 0) {
    await tx.update(igraci).set({
      iskustvoUkupno: sql`least(${igraci.iskustvoUkupno} + ${misijskiXpStvarno}, ${MAKSIMALNO_ISKUSTVO})`,
    }).where(eq(igraci.id, metrike.igracId));
  }

  const iskusnjara = DEFINICIJE_DOSTIGNUCA.find((d) => d.id === 'iskusnjara');
  if (iskusnjara && misijskiXpStvarno > 0) {
    const poslije = stanjeIskustva(trenutnoUkupno);
    const prije = stanjeIskustva(trenutnoUkupno - misijskiXpStvarno);
    const prijeZv = izracunajRazinuDostignuca(iskusnjara, prije.razina);
    const poslijeZv = izracunajRazinuDostignuca(iskusnjara, poslije.razina);
    if (poslijeZv > prijeZv) {
      await tx.insert(dostignucaIgraca).values({
        igracId: metrike.igracId,
        dostignuceId: 'iskusnjara',
        razina: poslijeZv,
        prvoOtkljucano: metrike.zavrsenoU,
        zadnjeOtkljucavanje: metrike.zavrsenoU,
      }).onConflictDoUpdate({
        target: [dostignucaIgraca.igracId, dostignucaIgraca.dostignuceId],
        set: { razina: poslijeZv, zadnjeOtkljucavanje: metrike.zavrsenoU },
      });
      await stvoriPorukeZvjezdica({
        igracId: metrike.igracId,
        dostignuceId: 'iskusnjara',
        staraRazina: prijeZv,
        novaRazina: poslijeZv,
        tx,
        izvorTip: 'partija',
        izvorId: metrike.izvorId,
      });
    }
  }

  return misijskiXpStvarno;
}

async function isplatiNedodijeljeneNagrade(
  tx: MisijeTx,
  igracId: string,
  sada: Date,
): Promise<number> {
  const dovrsene = await tx.select().from(dodjeleMisija).where(and(
    eq(dodjeleMisija.igracId, igracId),
    eq(dodjeleMisija.status, 'dovrsena'),
  ));
  if (dovrsene.length === 0) return 0;

  const postojece = await tx.select({ dodjelaId: nagradeMisija.dodjelaId })
    .from(nagradeMisija)
    .where(eq(nagradeMisija.igracId, igracId));
  const vecIsplacene = new Set(postojece.map((r) => r.dodjelaId));
  const zaIsplatu = dovrsene.filter((d) => !vecIsplacene.has(d.id));
  if (zaIsplatu.length === 0) return 0;

  const [xpRed] = await tx.select({ iskustvoUkupno: igraci.iskustvoUkupno })
    .from(igraci).where(eq(igraci.id, igracId)).for('update');
  let trenutnoUkupno = xpRed?.iskustvoUkupno ?? 0;
  let misijskiXpStvarno = 0;

  for (const dodjela of zaIsplatu) {
    const snapshot = dodjela.snapshot as SnapshotMisije;
    const nominalno = snapshot.xp;
    const stvarno = Math.min(nominalno, Math.max(0, MAKSIMALNO_ISKUSTVO - trenutnoUkupno));
    misijskiXpStvarno += stvarno;
    trenutnoUkupno += stvarno;
    const [doprinos] = await tx.select({
      kontekstIzvora: doprinosiMisijama.kontekstIzvora,
      izvorId: doprinosiMisijama.izvorId,
    }).from(doprinosiMisijama).where(eq(doprinosiMisijama.dodjelaId, dodjela.id)).limit(1);
    await tx.insert(nagradeMisija).values({
      dodjelaId: dodjela.id,
      igracId,
      xpNominalno: nominalno,
      xpStvarno: stvarno,
      kontekstIzvora: doprinos?.kontekstIzvora ?? 'javna',
      izvorId: doprinos?.izvorId ?? dodjela.id,
      dodijeljenaU: dodjela.zavrsenaU ?? sada,
    }).onConflictDoNothing();
    await priznajDovrsenuMisiju(tx, {
      igracId,
      dodjelaId: dodjela.id,
      zavrsenoU: dodjela.zavrsenaU ?? sada,
    });
    if (dodjela.vrsta === 'tjedna' && dodjela.ciklusId) {
      await priznajTjedniPaketAkoKompletan(tx, {
        igracId,
        ciklusId: dodjela.ciklusId,
        zavrsenoU: dodjela.zavrsenaU ?? sada,
      });
    }
  }

  if (misijskiXpStvarno > 0) {
    await tx.update(igraci).set({
      iskustvoUkupno: sql`least(${igraci.iskustvoUkupno} + ${misijskiXpStvarno}, ${MAKSIMALNO_ISKUSTVO})`,
    }).where(eq(igraci.id, igracId));
  }

  const iskusnjara = DEFINICIJE_DOSTIGNUCA.find((d) => d.id === 'iskusnjara');
  if (iskusnjara && misijskiXpStvarno > 0) {
    const poslije = stanjeIskustva(trenutnoUkupno);
    const prije = stanjeIskustva(trenutnoUkupno - misijskiXpStvarno);
    const prijeZv = izracunajRazinuDostignuca(iskusnjara, prije.razina);
    const poslijeZv = izracunajRazinuDostignuca(iskusnjara, poslije.razina);
    if (poslijeZv > prijeZv) {
      await tx.insert(dostignucaIgraca).values({
        igracId,
        dostignuceId: 'iskusnjara',
        razina: poslijeZv,
        prvoOtkljucano: sada,
        zadnjeOtkljucavanje: sada,
      }).onConflictDoUpdate({
        target: [dostignucaIgraca.igracId, dostignucaIgraca.dostignuceId],
        set: { razina: poslijeZv, zadnjeOtkljucavanje: sada },
      });
      await stvoriPorukeZvjezdica({
        igracId,
        dostignuceId: 'iskusnjara',
        staraRazina: prijeZv,
        novaRazina: poslijeZv,
        tx,
        izvorTip: 'partija',
        izvorId: zaIsplatu[0]!.id,
      });
    }
  }

  return misijskiXpStvarno;
}

export async function migrirajGostMisije(
  tx: MisijeTx,
  igracId: string,
  idempotencyKey: string,
  satRng: MisijeSatRng = zadaniSatRng,
): Promise<RezultatMigracijeGosta> {
  const sada = satRng.sada();
  const [postojeći] = await tx.select().from(misijeMigracijeGosta)
    .where(eq(misijeMigracijeGosta.igracId, igracId))
    .for('update');
  if (postojeći) {
    return {
      stanje: await izgradiStanjeMisijaDto(tx, igracId, satRng),
      xpStvarnoDodijeljeno: postojeći.xpStvarno,
      vecMigrirano: true,
    };
  }

  await osigurajStanjeMisija(tx, igracId, satRng);
  const metrike = await dohvatiSveGostMetrikeMisija(tx, igracId);
  for (const m of metrike) {
    await primijeniJednuMetriku(tx, m, { isplatiXp: false });
  }
  const xpStvarno = await isplatiNedodijeljeneNagrade(tx, igracId, sada);

  await tx.insert(misijeMigracijeGosta).values({
    igracId,
    idempotencyKey,
    xpStvarno,
    migriranoU: sada,
  }).onConflictDoNothing();

  await tx.delete(misijeGostMetrici).where(eq(misijeGostMetrici.igracId, igracId));

  await tx.update(stanjeMisijaIgraca).set({
    verzijaStanja: sql`${stanjeMisijaIgraca.verzijaStanja} + 1`,
  }).where(eq(stanjeMisijaIgraca.igracId, igracId));

  return {
    stanje: await izgradiStanjeMisijaDto(tx, igracId, satRng),
    xpStvarnoDodijeljeno: xpStvarno,
    vecMigrirano: false,
  };
}
