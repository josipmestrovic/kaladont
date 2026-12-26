/**
 * Dnevni cilj treninga: prvi prirodni kraj dana, +50 XP za registriranog.
 */
import { and, eq } from 'drizzle-orm';
import {
  XP_DNEVNI_CILJ_TRENINGA,
  lokalniDatumIso,
  treningKvalificiraZaDnevniCilj,
  type DnevniCiljTreningaDto,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { dnevniCiljeviTreninga, igraci } from '../baza/shema.js';
import { dodijeliBonusXp } from '../iskustvo/bonus-xp.js';
import { emitirajPromjeneSanducica } from '../sanducic/okidaci.js';

export async function dohvatiDnevniCiljTreninga(
  igracId: string,
  sada = new Date(),
): Promise<DnevniCiljTreningaDto> {
  const lokalniDatum = lokalniDatumIso(sada);
  const [red] = await baza
    .select({ lokalniDatum: dnevniCiljeviTreninga.lokalniDatum })
    .from(dnevniCiljeviTreninga)
    .where(and(
      eq(dnevniCiljeviTreninga.igracId, igracId),
      eq(dnevniCiljeviTreninga.lokalniDatum, lokalniDatum),
    ))
    .limit(1);
  return {
    lokalniDatum,
    ispunjen: Boolean(red),
    xpBonusa: XP_DNEVNI_CILJ_TRENINGA,
    upravoIspunjen: false,
    xpNominal: 0,
    xpAwarded: 0,
  };
}

/** Serverski ishod: DTO za klijenta plus ukupni XP nakon zapisa za živu vezu. */
export type IshodDnevnogCiljaTreninga = DnevniCiljTreningaDto & {
  iskustvoUkupno: number;
};

export function javniDtoDnevnogCiljaTreninga(
  ishod: DnevniCiljTreningaDto | IshodDnevnogCiljaTreninga | null | undefined,
): DnevniCiljTreningaDto | undefined {
  if (!ishod) return undefined;
  return {
    lokalniDatum: ishod.lokalniDatum,
    ispunjen: ishod.ispunjen,
    xpBonusa: ishod.xpBonusa,
    upravoIspunjen: ishod.upravoIspunjen,
    xpNominal: ishod.xpNominal,
    xpAwarded: ishod.xpAwarded,
  };
}

export async function zabiljeziDnevniCiljTreninga(ulaz: {
  igracId: string;
  treningId: string;
  zavrsenoU: Date;
  razlogIspadanja: string | null | undefined;
}): Promise<IshodDnevnogCiljaTreninga | DnevniCiljTreningaDto | null> {
  if (!treningKvalificiraZaDnevniCilj(ulaz.razlogIspadanja)) {
    return dohvatiDnevniCiljTreninga(ulaz.igracId, ulaz.zavrsenoU);
  }

  const rezultat = await baza.transaction(async (tx) => {
    const [igrac] = await tx.select({
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
      obrisanAt: igraci.obrisanAt,
      iskustvoUkupno: igraci.iskustvoUkupno,
    }).from(igraci).where(eq(igraci.id, ulaz.igracId)).for('update');

    if (!igrac || igrac.upravljac !== 'covjek' || igrac.obrisanAt !== null) {
      return null;
    }

    const lokalniDatum = lokalniDatumIso(ulaz.zavrsenoU);
    const jeRegistriran = igrac.vrsta === 'registriran' || igrac.vrsta === 'admin';
    const [umetnut] = await tx.insert(dnevniCiljeviTreninga).values({
      igracId: ulaz.igracId,
      lokalniDatum,
      treningId: ulaz.treningId,
      nominalXp: jeRegistriran ? XP_DNEVNI_CILJ_TRENINGA : 0,
      awardedXp: 0,
      accountTypeAtCompletion: jeRegistriran ? 'registriran' : 'gost',
      zavrsenoAt: ulaz.zavrsenoU,
    }).onConflictDoNothing().returning({ lokalniDatum: dnevniCiljeviTreninga.lokalniDatum });

    if (!umetnut) {
      return {
        dto: {
          lokalniDatum,
          ispunjen: true,
          xpBonusa: XP_DNEVNI_CILJ_TRENINGA,
          upravoIspunjen: false,
          xpNominal: 0,
          xpAwarded: 0,
          iskustvoUkupno: igrac.iskustvoUkupno,
        } satisfies IshodDnevnogCiljaTreninga,
        sanducic: 0,
        novaDostignuca: [] as { id: string; novaRazina: number; maksimalnaRazina: number }[],
      };
    }

    if (!jeRegistriran) {
      return {
        dto: {
          lokalniDatum,
          ispunjen: true,
          xpBonusa: XP_DNEVNI_CILJ_TRENINGA,
          upravoIspunjen: true,
          xpNominal: 0,
          xpAwarded: 0,
          iskustvoUkupno: igrac.iskustvoUkupno,
        } satisfies IshodDnevnogCiljaTreninga,
        sanducic: 0,
        novaDostignuca: [],
      };
    }

    const xp = await dodijeliBonusXp({
      tx,
      igracId: ulaz.igracId,
      nominal: XP_DNEVNI_CILJ_TRENINGA,
      iskustvoUkupno: igrac.iskustvoUkupno,
      vrijeme: ulaz.zavrsenoU,
      izvorTip: 'trening_dnevni',
      izvorId: ulaz.treningId,
    });
    await tx.update(dnevniCiljeviTreninga).set({
      awardedXp: xp.awarded,
    }).where(and(
      eq(dnevniCiljeviTreninga.igracId, ulaz.igracId),
      eq(dnevniCiljeviTreninga.lokalniDatum, lokalniDatum),
    ));

    return {
      dto: {
        lokalniDatum,
        ispunjen: true,
        xpBonusa: XP_DNEVNI_CILJ_TRENINGA,
        upravoIspunjen: true,
        xpNominal: XP_DNEVNI_CILJ_TRENINGA,
        xpAwarded: xp.awarded,
        iskustvoUkupno: xp.iskustvoNakon,
      } satisfies IshodDnevnogCiljaTreninga,
      sanducic: xp.sanducic,
      novaDostignuca: xp.novaDostignuca,
    };
  });

  if (!rezultat) return null;
  if (rezultat.sanducic > 0 || rezultat.novaDostignuca.length > 0) {
    emitirajPromjeneSanducica([ulaz.igracId]);
  }
  return rezultat.dto;
}
