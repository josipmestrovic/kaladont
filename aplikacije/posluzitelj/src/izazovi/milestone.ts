/**
 * Idempotentna dodjela milestone nagrada Izazova unutar settlement transakcije.
 */
import { eq, sql } from 'drizzle-orm';
import {
  MAKSIMALNO_ISKUSTVO,
  NAZIVI_MILESTONE_IZAZOVA,
  TIP_SANDUCIC_IZAZOV_MILESTONE,
  XP_MILESTONE_IZAZOVA,
  brojJedinstvenihZavrsenihIzazova,
  izgradiMilestoneNagradeDto,
  pragoviMilestoneZaBroj,
  stanjeIskustva,
  type StavkaMilestoneIzazovaDto,
} from 'zajednicko';
import { igraci, nagradeMilestoneIzazova } from '../baza/shema.js';
import { stvoriPorukeXpRazina } from '../sanducic/okidaci.js';
import { stvoriPoruku } from '../sanducic/servis.js';
import { pokusajOstvaritiPrekretnicu, type TxSanducic } from '../sanducic/prekretnice.js';

export interface DodijeljeniMilestoneIzazova {
  prag: 15 | 30 | 45 | 60;
  awardedXp: number;
}

export async function dohvatiMilestoneNagradeIgraca(
  tx: TxSanducic,
  igracId: string,
): Promise<StavkaMilestoneIzazovaDto[]> {
  const redovi = await tx
    .select({
      prag: nagradeMilestoneIzazova.prag,
      awardedXp: nagradeMilestoneIzazova.awardedXp,
    })
    .from(nagradeMilestoneIzazova)
    .where(eq(nagradeMilestoneIzazova.igracId, igracId));
  return izgradiMilestoneNagradeDto(new Map(redovi.map((r) => [r.prag, r.awardedXp])));
}

export async function dodijeliMilestoneNagradeIzazova(ulaz: {
  tx: TxSanducic;
  igracId: string;
  zavrseni: ReadonlySet<string>;
  iskustvoUkupno: number;
  izvorId: string;
}): Promise<{
  nove: DodijeljeniMilestoneIzazova[];
  iskustvoNakon: number;
  sanducic: number;
}> {
  const broj = brojJedinstvenihZavrsenihIzazova(ulaz.zavrseni);
  const pragovi = pragoviMilestoneZaBroj(broj);
  const nove: DodijeljeniMilestoneIzazova[] = [];
  let iskustvo = ulaz.iskustvoUkupno;
  let sanducic = 0;

  for (const prag of pragovi) {
    const nominal = XP_MILESTONE_IZAZOVA[prag];
    const room = Math.max(0, MAKSIMALNO_ISKUSTVO - iskustvo);
    const awarded = Math.min(nominal, room);
    const [umetnut] = await ulaz.tx
      .insert(nagradeMilestoneIzazova)
      .values({
        igracId: ulaz.igracId,
        prag,
        nominalXp: nominal,
        awardedXp: awarded,
      })
      .onConflictDoNothing()
      .returning({ prag: nagradeMilestoneIzazova.prag, awardedXp: nagradeMilestoneIzazova.awardedXp });
    if (!umetnut) continue;

    if (awarded > 0) {
      const prije = stanjeIskustva(iskustvo);
      await ulaz.tx.update(igraci).set({
        iskustvoUkupno: sql`least(${igraci.iskustvoUkupno} + ${awarded}, ${MAKSIMALNO_ISKUSTVO})`,
      }).where(eq(igraci.id, ulaz.igracId));
      iskustvo = Math.min(MAKSIMALNO_ISKUSTVO, iskustvo + awarded);
      const poslije = stanjeIskustva(iskustvo);
      sanducic += await stvoriPorukeXpRazina({
        igracId: ulaz.igracId,
        razinaPrije: prije.razina,
        razinaPoslije: poslije.razina,
        tx: ulaz.tx,
        izvorTip: 'izazov_milestone',
        izvorId: ulaz.izvorId,
      });
    }

    const kljuc = `izazov_milestone:${prag}`;
    const novaPrekretnica = await pokusajOstvaritiPrekretnicu(ulaz.igracId, kljuc, ulaz.tx);
    if (novaPrekretnica) {
      const red = await stvoriPoruku({
        igracId: ulaz.igracId,
        tip: TIP_SANDUCIC_IZAZOV_MILESTONE,
        deduplikacijskiKljuc: kljuc,
        podaci: { prag, awardedXp: awarded, naziv: NAZIVI_MILESTONE_IZAZOVA[prag] },
        izvorTip: 'izazov_milestone',
        izvorId: ulaz.izvorId,
      }, { tx: ulaz.tx, emitiraj: false });
      if (red) sanducic += 1;
    }

    nove.push({ prag, awardedXp: awarded });
  }

  return { nove, iskustvoNakon: iskustvo, sanducic };
}
