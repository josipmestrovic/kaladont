import { and, eq, isNull, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import {
  autentikacijskiHandoff,
  oauthTransakcije,
  registracijeNaCekanju,
} from '../baza/shema.js';
import {
  SCRUB_GOOGLE_LINK_PROOFA,
  SCRUB_REGISTRACIJE_NA_CEKANJU,
} from './auth-scrub.js';
import { hashirajOpaqueToken } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];

export const KLASA_ZAKLJUCAVANJA_AUTH_PREGLEDNIKA = 1_784_120_342;

export async function zakljucajAuthPreglednik(preglednikToken: string, tx: Tx): Promise<void> {
  const preglednikHash = hashirajOpaqueToken(preglednikToken);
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

  await tx
    .update(registracijeNaCekanju)
    .set({ status: 'opozvana', ...SCRUB_REGISTRACIJE_NA_CEKANJU })
    .where(
      and(
        eq(registracijeNaCekanju.preglednikHash, preglednikHash),
        eq(registracijeNaCekanju.status, 'aktivna'),
      ),
    );

  await tx
    .update(oauthTransakcije)
    .set({ potrosenoAt: sada })
    .where(
      and(
        eq(oauthTransakcije.preglednikHash, preglednikHash),
        isNull(oauthTransakcije.potrosenoAt),
      ),
    );

  await tx
    .update(autentikacijskiHandoff)
    .set({ potrosenoAt: sada, ...SCRUB_GOOGLE_LINK_PROOFA })
    .where(
      and(
        eq(autentikacijskiHandoff.preglednikHash, preglednikHash),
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
