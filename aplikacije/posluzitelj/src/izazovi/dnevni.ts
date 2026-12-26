/**
 * Izazov dana: čitanje stanja, dodjela na settlementu, replay XP-a nakon registracije.
 * Brojač `dnevniIzazoviZavrseni` raste samo na prvom insertu reda.
 */
import { and, eq, sql } from 'drizzle-orm';
import {
  DEFINICIJE_DOSTIGNUCA,
  ID_DOSTIGNUCA_DNEVNI_IZAZIVAC,
  XP_IZAZOV_DANA,
  dostupnostIzazova,
  izazovDanaZaDatum,
  izracunajRazinuDostignuca,
  lokalniDatumIso,
  type DnevniXpSettlement,
  type IdIzazova,
  type IzazovDanaDto,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import {
  dostignucaIgraca,
  igraci,
  napredakDostignucaIgraca,
  zavrseciDnevnogIzazova,
  zavrseciIzazova,
} from '../baza/shema.js';
import { dodijeliBonusXp } from '../iskustvo/bonus-xp.js';
import { stvoriPorukeZvjezdica } from '../sanducic/okidaci.js';
import type { TxSanducic } from '../sanducic/prekretnice.js';

export function prazanDnevniXp(): DnevniXpSettlement {
  return { nominal: 0, awarded: 0, upravoDodijeljen: false };
}

export async function izgradiDtoIzazovaDana(
  igracId: string,
  sada = new Date(),
): Promise<IzazovDanaDto> {
  const lokalniDatum = lokalniDatumIso(sada);
  const definicija = izazovDanaZaDatum(lokalniDatum);
  const [zavrseniRedovi, dnevni] = await Promise.all([
    baza
      .select({ challengeId: zavrseciIzazova.challengeId })
      .from(zavrseciIzazova)
      .where(eq(zavrseciIzazova.igracId, igracId)),
    baza
      .select({ lokalniDatum: zavrseciDnevnogIzazova.lokalniDatum })
      .from(zavrseciDnevnogIzazova)
      .where(and(
        eq(zavrseciDnevnogIzazova.igracId, igracId),
        eq(zavrseciDnevnogIzazova.lokalniDatum, lokalniDatum),
      ))
      .limit(1),
  ]);
  const zavrseni = new Set(zavrseniRedovi.map((r) => r.challengeId));
  return {
    lokalniDatum,
    challengeId: definicija.id,
    naziv: definicija.naziv,
    level: definicija.level,
    format: definicija.format,
    varijanta: definicija.varijanta,
    opisCilja: definicija.opisCilja,
    xpBonusa: XP_IZAZOV_DANA,
    dovrsenDanas: dnevni.length > 0,
    statusKataloga: dostupnostIzazova(definicija, zavrseni).status,
  };
}

async function uvecajBrojacIDostignuce(ulaz: {
  tx: TxSanducic;
  igracId: string;
  vrijeme: Date;
  izvorId: string;
}): Promise<{
  sanducic: number;
  novaDostignuca: { id: string; novaRazina: number; maksimalnaRazina: number }[];
}> {
  const definicija = DEFINICIJE_DOSTIGNUCA.find((d) => d.id === ID_DOSTIGNUCA_DNEVNI_IZAZIVAC);
  if (!definicija) throw new Error('Nedostaje definicija dostignuća Dnevni izazivač.');

  const [napredakPrije] = await ulaz.tx
    .select({ dnevniIzazoviZavrseni: napredakDostignucaIgraca.dnevniIzazoviZavrseni })
    .from(napredakDostignucaIgraca)
    .where(eq(napredakDostignucaIgraca.igracId, ulaz.igracId));
  const staraVrijednost = napredakPrije?.dnevniIzazoviZavrseni ?? 0;

  const [napredak] = await ulaz.tx.insert(napredakDostignucaIgraca).values({
    igracId: ulaz.igracId,
    dnevniIzazoviZavrseni: 1,
  }).onConflictDoUpdate({
    target: napredakDostignucaIgraca.igracId,
    set: {
      dnevniIzazoviZavrseni: sql`${napredakDostignucaIgraca.dnevniIzazoviZavrseni} + 1`,
      azurirano: new Date(),
    },
  }).returning({ dnevniIzazoviZavrseni: napredakDostignucaIgraca.dnevniIzazoviZavrseni });

  const novaVrijednost = napredak?.dnevniIzazoviZavrseni ?? staraVrijednost + 1;
  const prijeRazina = izracunajRazinuDostignuca(definicija, staraVrijednost);
  const poslijeRazina = izracunajRazinuDostignuca(definicija, novaVrijednost);
  if (poslijeRazina <= prijeRazina) {
    return { sanducic: 0, novaDostignuca: [] };
  }

  await ulaz.tx.insert(dostignucaIgraca).values({
    igracId: ulaz.igracId,
    dostignuceId: ID_DOSTIGNUCA_DNEVNI_IZAZIVAC,
    razina: poslijeRazina,
    prvoOtkljucano: ulaz.vrijeme,
    zadnjeOtkljucavanje: ulaz.vrijeme,
  }).onConflictDoUpdate({
    target: [dostignucaIgraca.igracId, dostignucaIgraca.dostignuceId],
    set: { razina: poslijeRazina, zadnjeOtkljucavanje: ulaz.vrijeme },
  });
  const sanducic = await stvoriPorukeZvjezdica({
    igracId: ulaz.igracId,
    dostignuceId: ID_DOSTIGNUCA_DNEVNI_IZAZIVAC,
    staraRazina: prijeRazina,
    novaRazina: poslijeRazina,
    tx: ulaz.tx,
    izvorTip: 'izazov_dana',
    izvorId: ulaz.izvorId,
  });
  return {
    sanducic,
    novaDostignuca: [{
      id: ID_DOSTIGNUCA_DNEVNI_IZAZIVAC,
      novaRazina: poslijeRazina,
      maksimalnaRazina: definicija.pragovi.length,
    }],
  };
}

export async function dodijeliIzazovDanaAkoVrijedi(ulaz: {
  tx: TxSanducic;
  igracId: string;
  challengeId: string;
  attemptId: string;
  startedAt: Date;
  dnevniDatum: string | null;
  status: string;
  vrstaIgraca: 'gost' | 'registriran' | 'admin';
  iskustvoUkupno: number;
  vrijeme: Date;
}): Promise<{
  dnevniXp: DnevniXpSettlement;
  iskustvoNakon: number;
  sanducic: number;
  novaDostignuca: { id: string; novaRazina: number; maksimalnaRazina: number }[];
}> {
  const prazan = {
    dnevniXp: prazanDnevniXp(),
    iskustvoNakon: ulaz.iskustvoUkupno,
    sanducic: 0,
    novaDostignuca: [] as { id: string; novaRazina: number; maksimalnaRazina: number }[],
  };
  if (ulaz.status !== 'uspjeh') return prazan;

  const dan = ulaz.dnevniDatum ?? lokalniDatumIso(ulaz.startedAt);
  if (izazovDanaZaDatum(dan).id !== ulaz.challengeId) return prazan;

  const jeRegistriran = ulaz.vrstaIgraca === 'registriran' || ulaz.vrstaIgraca === 'admin';
  const [umetnut] = await ulaz.tx.insert(zavrseciDnevnogIzazova).values({
    igracId: ulaz.igracId,
    lokalniDatum: dan,
    challengeId: ulaz.challengeId,
    attemptId: ulaz.attemptId,
    nominalXp: jeRegistriran ? XP_IZAZOV_DANA : 0,
    awardedXp: 0,
    accountTypeAtCompletion: jeRegistriran ? 'registriran' : 'gost',
    zavrsenoAt: ulaz.vrijeme,
  }).onConflictDoNothing().returning({
    lokalniDatum: zavrseciDnevnogIzazova.lokalniDatum,
  });

  if (!umetnut) {
    const [postojeci] = await ulaz.tx
      .select({
        nominalXp: zavrseciDnevnogIzazova.nominalXp,
        awardedXp: zavrseciDnevnogIzazova.awardedXp,
        attemptId: zavrseciDnevnogIzazova.attemptId,
      })
      .from(zavrseciDnevnogIzazova)
      .where(and(
        eq(zavrseciDnevnogIzazova.igracId, ulaz.igracId),
        eq(zavrseciDnevnogIzazova.lokalniDatum, dan),
      ));
    if (postojeci && postojeci.attemptId === ulaz.attemptId) {
      return {
        dnevniXp: {
          nominal: postojeci.nominalXp,
          awarded: postojeci.awardedXp,
          upravoDodijeljen: postojeci.awardedXp > 0 || postojeci.nominalXp > 0,
        },
        iskustvoNakon: ulaz.iskustvoUkupno,
        sanducic: 0,
        novaDostignuca: [],
      };
    }
    return prazan;
  }

  const brojac = await uvecajBrojacIDostignuce({
    tx: ulaz.tx,
    igracId: ulaz.igracId,
    vrijeme: ulaz.vrijeme,
    izvorId: ulaz.attemptId,
  });

  if (!jeRegistriran) {
    return {
      dnevniXp: { nominal: 0, awarded: 0, upravoDodijeljen: true },
      iskustvoNakon: ulaz.iskustvoUkupno,
      sanducic: brojac.sanducic,
      novaDostignuca: brojac.novaDostignuca,
    };
  }

  const xp = await dodijeliBonusXp({
    tx: ulaz.tx,
    igracId: ulaz.igracId,
    nominal: XP_IZAZOV_DANA,
    iskustvoUkupno: ulaz.iskustvoUkupno,
    vrijeme: ulaz.vrijeme,
    izvorTip: 'izazov_dana',
    izvorId: ulaz.attemptId,
  });
  await ulaz.tx.update(zavrseciDnevnogIzazova).set({
    awardedXp: xp.awarded,
  }).where(and(
    eq(zavrseciDnevnogIzazova.igracId, ulaz.igracId),
    eq(zavrseciDnevnogIzazova.lokalniDatum, dan),
  ));

  return {
    dnevniXp: { nominal: XP_IZAZOV_DANA, awarded: xp.awarded, upravoDodijeljen: true },
    iskustvoNakon: xp.iskustvoNakon,
    sanducic: brojac.sanducic + xp.sanducic,
    novaDostignuca: [...brojac.novaDostignuca, ...xp.novaDostignuca],
  };
}

/**
 * Registracija istog `igraci.id`: isplati 200 XP za gostujući red.
 * Brojač se NE uvećava — već je uvećan na prvom insertu.
 */
export async function migrirajGostIzazovDana(igracId: string, sada = new Date()): Promise<{
  xpStvarnoDodijeljeno: number;
  vecMigrirano: boolean;
}> {
  return baza.transaction(async (tx) => {
    const [igrac] = await tx.select({
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
      obrisanAt: igraci.obrisanAt,
      iskustvoUkupno: igraci.iskustvoUkupno,
    }).from(igraci).where(eq(igraci.id, igracId)).for('update');

    if (!igrac || igrac.upravljac !== 'covjek' || igrac.obrisanAt !== null) {
      return { xpStvarnoDodijeljeno: 0, vecMigrirano: true };
    }
    if (igrac.vrsta === 'gost') {
      return { xpStvarnoDodijeljeno: 0, vecMigrirano: false };
    }

    const danas = lokalniDatumIso(sada);
    const [red] = await tx
      .select()
      .from(zavrseciDnevnogIzazova)
      .where(and(
        eq(zavrseciDnevnogIzazova.igracId, igracId),
        eq(zavrseciDnevnogIzazova.lokalniDatum, danas),
      ))
      .for('update');

    if (!red) return { xpStvarnoDodijeljeno: 0, vecMigrirano: true };
    if (red.accountTypeAtCompletion !== 'gost' || red.nominalXp !== 0 || red.migriranoU) {
      return { xpStvarnoDodijeljeno: 0, vecMigrirano: true };
    }

    const xp = await dodijeliBonusXp({
      tx,
      igracId,
      nominal: XP_IZAZOV_DANA,
      iskustvoUkupno: igrac.iskustvoUkupno,
      vrijeme: sada,
      izvorTip: 'izazov_dana',
      izvorId: red.attemptId,
    });

    const [azuriran] = await tx.update(zavrseciDnevnogIzazova).set({
      nominalXp: XP_IZAZOV_DANA,
      awardedXp: xp.awarded,
      migriranoU: sada,
    }).where(and(
      eq(zavrseciDnevnogIzazova.igracId, igracId),
      eq(zavrseciDnevnogIzazova.lokalniDatum, danas),
      eq(zavrseciDnevnogIzazova.accountTypeAtCompletion, 'gost'),
      eq(zavrseciDnevnogIzazova.nominalXp, 0),
    )).returning({ awardedXp: zavrseciDnevnogIzazova.awardedXp });

    if (!azuriran) {
      return { xpStvarnoDodijeljeno: 0, vecMigrirano: true };
    }
    return { xpStvarnoDodijeljeno: xp.awarded, vecMigrirano: false };
  });
}

export function jeDanasnjiIzazovDana(challengeId: string, sada = new Date()): boolean {
  return izazovDanaZaDatum(lokalniDatumIso(sada)).id === challengeId;
}

export type { IdIzazova };
