/**
 * Čitanje/pisanje pokušaja i završetaka Izazova.
 */
import { and, eq, inArray, isNull, lt } from 'drizzle-orm';
import {
  izgradiAgregateLevela,
  izgradiStavkuKataloga,
  izracunajZvjezdiceIzazivaca,
  jeIdIzazova,
  KATALOG_IZAZOVA,
  VERZIJA_DEFINICIJE_IZAZOVA,
  izgradiMilestoneNagradeDto,
  type CiljeviIzazova,
  type DefinicijaIzazova,
  type FormatIzazova,
  type IdIzazova,
  type LevelIzazova,
  type NapredakIzazovaDto,
  type OdgovorKatalogaIzazova,
  type ProfilBotaIzazova,
  type StatusPokusajaIzazova,
  type TrajanjePotezaIzazovaMs,
  type VarijantaIzazova,
} from 'zajednicko';
import { VERZIJA_PROFILA_BOTA } from '../bot/profili-bota.js';
import { baza } from '../baza/klijent.js';
import { dnevniCiljeviTreninga, igraci, nagradeMilestoneIzazova, pokusajiIzazova, zavrseciDnevnogIzazova, zavrseciIzazova } from '../baza/shema.js';
import { izgradiDtoIzazovaDana } from './dnevni.js';

export const ROK_GOST_IZAZOV_MS = 30 * 24 * 60 * 60 * 1000;

export interface SnapshotPokusajaIzazova {
  challengeId: IdIzazova;
  definitionVersion: number;
  naziv: string;
  level: LevelIzazova;
  format: FormatIzazova;
  varijanta: VarijantaIzazova;
  mod: DefinicijaIzazova['mod'];
  pravila: DefinicijaIzazova['pravila'];
  profileId: ProfilBotaIzazova;
  botProfileVersion: number;
  /** Rok čovjeka. */
  turnDurationMs: TrajanjePotezaIzazovaMs;
  /** Rok bota (0 = bez poteznog timera). */
  botTurnDurationMs: 0 | TrajanjePotezaIzazovaMs;
  brojIgraca: 2 | 3 | 4;
  ciljevi: CiljeviIzazova;
  xp: number;
}

export type RedakPokusajaIzazova = typeof pokusajiIzazova.$inferSelect;

export async function dohvatiZavrseneChallengeIds(igracId: string): Promise<Set<string>> {
  const redovi = await baza
    .select({ challengeId: zavrseciIzazova.challengeId })
    .from(zavrseciIzazova)
    .where(eq(zavrseciIzazova.igracId, igracId));
  return new Set(redovi.map((r) => r.challengeId));
}

export async function dohvatiAwardedXpMap(igracId: string): Promise<Map<string, number>> {
  const redovi = await baza
    .select({
      challengeId: zavrseciIzazova.challengeId,
      awardedXp: zavrseciIzazova.awardedXp,
    })
    .from(zavrseciIzazova)
    .where(eq(zavrseciIzazova.igracId, igracId));
  return new Map(redovi.map((r) => [r.challengeId, r.awardedXp]));
}

export async function dohvatiAktivniPokusaj(igracId: string): Promise<RedakPokusajaIzazova | null> {
  const [redak] = await baza
    .select()
    .from(pokusajiIzazova)
    .where(and(
      eq(pokusajiIzazova.igracId, igracId),
      inArray(pokusajiIzazova.status, ['rezerviran', 'u_tijeku']),
    ))
    .limit(1);
  return redak ?? null;
}

export async function dohvatiPokusajPoId(attemptId: string): Promise<RedakPokusajaIzazova | null> {
  const [redak] = await baza
    .select()
    .from(pokusajiIzazova)
    .where(eq(pokusajiIzazova.id, attemptId))
    .limit(1);
  return redak ?? null;
}

export async function dohvatiPokusajPoRequestId(
  igracId: string,
  requestId: string,
): Promise<RedakPokusajaIzazova | null> {
  const [redak] = await baza
    .select()
    .from(pokusajiIzazova)
    .where(and(
      eq(pokusajiIzazova.igracId, igracId),
      eq(pokusajiIzazova.requestId, requestId),
    ))
    .limit(1);
  return redak ?? null;
}

export async function izgradiOdgovorKataloga(
  igracId: string,
  omogucen: boolean,
): Promise<OdgovorKatalogaIzazova> {
  const [zavrseni, awardedXp, aktivni, milestoneRedovi, dnevni] = await Promise.all([
    dohvatiZavrseneChallengeIds(igracId),
    dohvatiAwardedXpMap(igracId),
    dohvatiAktivniPokusaj(igracId),
    baza
      .select({
        prag: nagradeMilestoneIzazova.prag,
        awardedXp: nagradeMilestoneIzazova.awardedXp,
      })
      .from(nagradeMilestoneIzazova)
      .where(eq(nagradeMilestoneIzazova.igracId, igracId)),
    izgradiDtoIzazovaDana(igracId),
  ]);

  const katalog = KATALOG_IZAZOVA.map((d) =>
    izgradiStavkuKataloga(d, { zavrseni, awardedXpPoId: awardedXp }),
  );

  const zavrseniAktivni = [...zavrseni].filter((id): id is IdIzazova => jeIdIzazova(id));
  const napredak: NapredakIzazovaDto = {
    zavrseniChallengeIds: zavrseniAktivni,
    aktivniPokusaj: aktivni && jeIdIzazova(aktivni.challengeId)
      ? {
        attemptId: aktivni.id,
        challengeId: aktivni.challengeId,
        status: aktivni.status as StatusPokusajaIzazova,
        partijaId: aktivni.partijaId,
      }
      : null,
    izazivacZvjezdice: izracunajZvjezdiceIzazivaca(zavrseni),
    leveli: izgradiAgregateLevela(zavrseni),
    milestoneNagrade: izgradiMilestoneNagradeDto(
      new Map(milestoneRedovi.map((r) => [r.prag, r.awardedXp])),
    ),
  };

  return {
    ok: true,
    omogucen,
    definitionVersion: VERZIJA_DEFINICIJE_IZAZOVA,
    katalog,
    napredak,
    dnevni: omogucen ? dnevni : null,
  };
}

export function napraviSnapshot(definicija: DefinicijaIzazova): SnapshotPokusajaIzazova {
  return {
    challengeId: definicija.id,
    definitionVersion: VERZIJA_DEFINICIJE_IZAZOVA,
    naziv: definicija.naziv,
    level: definicija.level,
    format: definicija.format,
    varijanta: definicija.varijanta,
    mod: definicija.mod,
    pravila: definicija.pravila,
    profileId: definicija.profileId,
    botProfileVersion: VERZIJA_PROFILA_BOTA,
    turnDurationMs: definicija.turnDurationMs,
    botTurnDurationMs: definicija.botTurnDurationMs,
    brojIgraca: definicija.brojIgraca,
    ciljevi: { ...definicija.ciljevi },
    xp: definicija.xp,
  };
}

export async function umetniRezerviraniPokusaj(ulaz: {
  igracId: string;
  requestId: string;
  definicija: DefinicijaIzazova;
  accountTypeAtStart: 'gost' | 'registriran';
  seed: string;
  dnevniDatum?: string | null;
  dnevniZaobilazakZakljucavanja?: boolean;
}): Promise<RedakPokusajaIzazova> {
  const snapshot = napraviSnapshot(ulaz.definicija);
  return baza.transaction(async (tx) => {
    const [aktivan] = await tx
      .select({ id: igraci.id })
      .from(igraci)
      .where(
        and(
          eq(igraci.id, ulaz.igracId),
          eq(igraci.upravljac, 'covjek'),
          isNull(igraci.obrisanAt),
        ),
      )
      .for('update')
      .limit(1);
    if (!aktivan) throw new Error('RACUN_NEAKTIVAN');
    const [redak] = await tx
      .insert(pokusajiIzazova)
      .values({
        igracId: ulaz.igracId,
        challengeId: ulaz.definicija.id,
        requestId: ulaz.requestId,
        definitionVersion: VERZIJA_DEFINICIJE_IZAZOVA,
        botProfileVersion: snapshot.botProfileVersion,
        snapshot,
        status: 'rezerviran',
        settlementState: 'nije_potrebno',
        accountTypeAtStart: ulaz.accountTypeAtStart,
        seed: ulaz.seed,
        dnevniDatum: ulaz.dnevniDatum ?? null,
        dnevniZaobilazakZakljucavanja: Boolean(ulaz.dnevniZaobilazakZakljucavanja),
        metrics: {},
      })
      .returning();
    if (!redak) throw new Error('Umetanje pokušaja Izazova nije vratilo redak');
    return redak;
  });
}

/** CAS: rezerviran → u_tijeku + partijaId (nakon uspješnog starta motora). */
export async function oznaciPokusajUTijeku(
  attemptId: string,
  partijaId: string,
): Promise<RedakPokusajaIzazova | null> {
  const [redak] = await baza
    .update(pokusajiIzazova)
    .set({
      status: 'u_tijeku',
      partijaId,
    })
    .where(and(
      eq(pokusajiIzazova.id, attemptId),
      eq(pokusajiIzazova.status, 'rezerviran'),
    ))
    .returning();
  return redak ?? null;
}

/** Označi pokušaj tehničkim prekidom (npr. stub motora u PR01). */
export async function oznaciTehnickiPrekinuto(attemptId: string): Promise<RedakPokusajaIzazova | null> {
  const sada = new Date();
  const [redak] = await baza
    .update(pokusajiIzazova)
    .set({
      status: 'tehnicki_prekinuto',
      terminalAt: sada,
      resultsVisibleAt: sada,
      settlementState: 'nije_potrebno',
    })
    .where(and(
      eq(pokusajiIzazova.id, attemptId),
      inArray(pokusajiIzazova.status, ['rezerviran', 'u_tijeku']),
    ))
    .returning();
  return redak ?? null;
}

/**
 * Boot recovery: nedovršeni rezerviran/u_tijeku → tehnicki_prekinuto
 * (uz postojeći ponistiPartijeUTijekuUBazi za partije).
 */
export async function oznaciNedovrsenePokusajeTehnickimPrekidom(): Promise<number> {
  const sada = new Date();
  const redovi = await baza
    .update(pokusajiIzazova)
    .set({
      status: 'tehnicki_prekinuto',
      terminalAt: sada,
      resultsVisibleAt: sada,
      settlementState: 'nije_potrebno',
    })
    .where(inArray(pokusajiIzazova.status, ['rezerviran', 'u_tijeku']))
    .returning({ id: pokusajiIzazova.id });
  return redovi.length;
}

/**
 * Briše pokušaje i završetke gostiju neaktivnih ≥ 30 dana.
 * Ne briše shared `igraci` zapise.
 */
export async function ocistiStareGostIzazove(sada = new Date()): Promise<{ pokusaji: number; zavrseci: number }> {
  const granica = new Date(sada.getTime() - ROK_GOST_IZAZOV_MS);

  const neaktivniGosti = await baza
    .select({ id: igraci.id })
    .from(igraci)
    .where(and(eq(igraci.vrsta, 'gost'), lt(igraci.zadnjaAktivnost, granica)));
  const gostIds = neaktivniGosti.map((g) => g.id);

  let brojZavrsaka = 0;
  let brojPokusaja = 0;

  if (gostIds.length > 0) {
    await baza
      .delete(nagradeMilestoneIzazova)
      .where(inArray(nagradeMilestoneIzazova.igracId, gostIds));
    // Dnevni reci prije pokušaja: attempt_id ima ON DELETE CASCADE, ali eksplicitni redoslijed ostaje siguran.
    await baza
      .delete(zavrseciDnevnogIzazova)
      .where(inArray(zavrseciDnevnogIzazova.igracId, gostIds));
    await baza
      .delete(dnevniCiljeviTreninga)
      .where(inArray(dnevniCiljeviTreninga.igracId, gostIds));
    const obrisaniZavrsaci = await baza
      .delete(zavrseciIzazova)
      .where(inArray(zavrseciIzazova.igracId, gostIds))
      .returning({ challengeId: zavrseciIzazova.challengeId });
    brojZavrsaka += obrisaniZavrsaci.length;

    const obrisaniPokusaji = await baza
      .delete(pokusajiIzazova)
      .where(and(
        inArray(pokusajiIzazova.igracId, gostIds),
        inArray(pokusajiIzazova.status, ['uspjeh', 'neuspjeh', 'tehnicki_prekinuto']),
      ))
      .returning({ id: pokusajiIzazova.id });
    brojPokusaja += obrisaniPokusaji.length;
  }

  // Stari terminalni gostovski pokušaji bez reference u završecima (uspjeh ostaje dok se gost ne očisti gore).
  const stariTerminalni = await baza
    .delete(pokusajiIzazova)
    .where(and(
      eq(pokusajiIzazova.accountTypeAtStart, 'gost'),
      lt(pokusajiIzazova.terminalAt, granica),
      inArray(pokusajiIzazova.status, ['neuspjeh', 'tehnicki_prekinuto']),
    ))
    .returning({ id: pokusajiIzazova.id });
  brojPokusaja += stariTerminalni.length;

  return { pokusaji: brojPokusaja, zavrseci: brojZavrsaka };
}
