/**
 * Idempotentna dodjela bonus XP-a uz cap, sandučić razine i Iskusnjaru.
 */
import { eq, sql } from 'drizzle-orm';
import {
  DEFINICIJE_DOSTIGNUCA,
  MAKSIMALNO_ISKUSTVO,
  izracunajRazinuDostignuca,
  stanjeIskustva,
} from 'zajednicko';
import { dostignucaIgraca, igraci } from '../baza/shema.js';
import { stvoriPorukeXpRazina, stvoriPorukeZvjezdica } from '../sanducic/okidaci.js';
import type { TxSanducic } from '../sanducic/prekretnice.js';

export interface IshodBonusXp {
  awarded: number;
  iskustvoNakon: number;
  sanducic: number;
  novaDostignuca: { id: string; novaRazina: number; maksimalnaRazina: number }[];
}

export async function dodijeliBonusXp(ulaz: {
  tx: TxSanducic;
  igracId: string;
  nominal: number;
  iskustvoUkupno: number;
  vrijeme: Date;
  izvorTip: string;
  izvorId: string;
}): Promise<IshodBonusXp> {
  const room = Math.max(0, MAKSIMALNO_ISKUSTVO - ulaz.iskustvoUkupno);
  const awarded = Math.min(Math.max(0, ulaz.nominal), room);
  const novaDostignuca: IshodBonusXp['novaDostignuca'] = [];
  let sanducic = 0;
  let iskustvoNakon = ulaz.iskustvoUkupno;

  if (awarded <= 0) {
    return { awarded: 0, iskustvoNakon, sanducic, novaDostignuca };
  }

  const prije = stanjeIskustva(ulaz.iskustvoUkupno);
  await ulaz.tx.update(igraci).set({
    iskustvoUkupno: sql`least(${igraci.iskustvoUkupno} + ${awarded}, ${MAKSIMALNO_ISKUSTVO})`,
  }).where(eq(igraci.id, ulaz.igracId));
  iskustvoNakon = Math.min(MAKSIMALNO_ISKUSTVO, ulaz.iskustvoUkupno + awarded);
  const poslije = stanjeIskustva(iskustvoNakon);
  sanducic += await stvoriPorukeXpRazina({
    igracId: ulaz.igracId,
    razinaPrije: prije.razina,
    razinaPoslije: poslije.razina,
    tx: ulaz.tx,
    izvorTip: ulaz.izvorTip,
    izvorId: ulaz.izvorId,
  });

  const iskusnjara = DEFINICIJE_DOSTIGNUCA.find((d) => d.id === 'iskusnjara');
  if (iskusnjara) {
    const prijeZv = izracunajRazinuDostignuca(iskusnjara, prije.razina);
    const poslijeZv = izracunajRazinuDostignuca(iskusnjara, poslije.razina);
    if (poslijeZv > prijeZv) {
      await ulaz.tx.insert(dostignucaIgraca).values({
        igracId: ulaz.igracId,
        dostignuceId: 'iskusnjara',
        razina: poslijeZv,
        prvoOtkljucano: ulaz.vrijeme,
        zadnjeOtkljucavanje: ulaz.vrijeme,
      }).onConflictDoUpdate({
        target: [dostignucaIgraca.igracId, dostignucaIgraca.dostignuceId],
        set: { razina: poslijeZv, zadnjeOtkljucavanje: ulaz.vrijeme },
      });
      sanducic += await stvoriPorukeZvjezdica({
        igracId: ulaz.igracId,
        dostignuceId: 'iskusnjara',
        staraRazina: prijeZv,
        novaRazina: poslijeZv,
        tx: ulaz.tx,
        izvorTip: ulaz.izvorTip,
        izvorId: ulaz.izvorId,
      });
      novaDostignuca.push({
        id: 'iskusnjara',
        novaRazina: poslijeZv,
        maksimalnaRazina: iskusnjara.pragovi.length,
      });
    }
  }

  return { awarded, iskustvoNakon, sanducic, novaDostignuca };
}
