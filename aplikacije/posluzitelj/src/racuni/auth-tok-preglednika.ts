import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import {
  autentikacijskiHandoff,
  oauthTransakcije,
  registracijeNaCekanju,
} from '../baza/shema.js';
import {
  SCRUB_GOOGLE_LINK_PROOFA,
  SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
} from './auth-scrub.js';
import { hashirajEmailZaAuthZastitu } from './auth-email-zastita.js';
import { hashirajOpaqueToken } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];

export const KLASA_ZAKLJUCAVANJA_AUTH_PREGLEDNIKA = 1_784_120_342;

export async function zakljucajAuthPreglednik(preglednikToken: string, tx: Tx): Promise<void> {
  const preglednikHash = hashirajOpaqueToken(preglednikToken);
  await zakljucajAuthPreglednikPoHashu(preglednikHash, tx);
}

export async function zakljucajAuthPreglednikPoHashu(
  preglednikHash: string,
  tx: Tx,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_AUTH_PREGLEDNIKA}, hashtext(${preglednikHash}))`,
  );
}

/**
 * Jedan aktivni auth tok po pregledniku. Pozivatelj mora prethodno zaključati preglednik.
 */
export async function opozoviAktivneAuthTokovePreglednika(
  preglednikToken: string,
  tx: Tx,
  sada = new Date(),
): Promise<void> {
  const preglednikHash = hashirajOpaqueToken(preglednikToken);

  const aktivniPending = await tx
    .select({
      id: registracijeNaCekanju.id,
      email: registracijeNaCekanju.email,
      ponovnoSlanjeAt: registracijeNaCekanju.ponovnoSlanjeAt,
    })
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.preglednikHash, preglednikHash),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, sada),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .orderBy(registracijeNaCekanju.id);
  for (const pending of aktivniPending) {
    const emailLimitHash =
      pending.email && pending.ponovnoSlanjeAt
        ? hashirajEmailZaAuthZastitu(pending.email)
        : null;
    await tx
      .update(registracijeNaCekanju)
      .set({
        status: 'opozvana',
        ...SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU,
        emailLimitHash,
      })
      .where(
        and(
          eq(registracijeNaCekanju.id, pending.id),
          eq(registracijeNaCekanju.preglednikHash, preglednikHash),
          eq(registracijeNaCekanju.status, 'aktivna'),
          gt(registracijeNaCekanju.istice, sada),
          isNull(registracijeNaCekanju.potrosenoAt),
        ),
      )
      .returning({ id: registracijeNaCekanju.id });
  }

  await tx
    .update(oauthTransakcije)
    .set({ potrosenoAt: sada, istice: sada })
    .where(
      and(
        eq(oauthTransakcije.preglednikHash, preglednikHash),
        gt(oauthTransakcije.istice, sada),
      ),
    );

  await tx
    .update(autentikacijskiHandoff)
    .set({ potrosenoAt: sada, ...SCRUB_GOOGLE_LINK_PROOFA })
    .where(
      and(
        eq(autentikacijskiHandoff.preglednikHash, preglednikHash),
        gt(autentikacijskiHandoff.istice, sada),
        isNull(autentikacijskiHandoff.potrosenoAt),
      ),
    );
}

export async function zapocniAktivniAuthTokPreglednika(
  preglednikToken: string,
  tx: Tx,
  sada = new Date(),
): Promise<void> {
  await zakljucajAuthPreglednik(preglednikToken, tx);
  await opozoviAktivneAuthTokovePreglednika(preglednikToken, tx, sada);
}
