import { and, eq, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { autentikacijskiIdentiteti } from '../baza/shema.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'insert' | 'select'>;

export const KLASA_ZAKLJUCAVANJA_PROVIDER_SUBJECTA = 1_784_120_343;

export async function zakljucajProviderSubject(
  provider: 'google',
  providerSubject: string,
  tx: Tx,
): Promise<void> {
  await tx.execute(
    sql`select pg_advisory_xact_lock(
      ${KLASA_ZAKLJUCAVANJA_PROVIDER_SUBJECTA},
      hashtext(${`${provider}:${providerSubject}`})
    )`,
  );
}

export async function pronadiPoProviderSubject(
  provider: 'google',
  providerSubject: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .select()
    .from(autentikacijskiIdentiteti)
    .where(
      and(
        eq(autentikacijskiIdentiteti.provider, provider),
        eq(autentikacijskiIdentiteti.providerSubject, providerSubject),
      ),
    )
    .limit(1);
  return red ?? null;
}

export async function pronadiPoIgracuIProvideru(
  igracId: string,
  provider: 'google',
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .select()
    .from(autentikacijskiIdentiteti)
    .where(
      and(
        eq(autentikacijskiIdentiteti.igracId, igracId),
        eq(autentikacijskiIdentiteti.provider, provider),
      ),
    )
    .limit(1);
  return red ?? null;
}

export async function poveziProviderIdentitet(
  igracId: string,
  provider: 'google',
  providerSubject: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .insert(autentikacijskiIdentiteti)
    .values({ igracId, provider, providerSubject })
    .returning();
  return red;
}

export function jeUniqueViolacijaProviderIdentiteta(greska: unknown): boolean {
  let trenutna: unknown = greska;
  for (let dubina = 0; dubina < 4 && trenutna && typeof trenutna === 'object'; dubina += 1) {
    const zapis = trenutna as { code?: string; constraint?: string; constraint_name?: string; cause?: unknown };
    if (zapis.code === '23505') {
      const c = zapis.constraint_name ?? zapis.constraint ?? '';
      return c.includes('autentikacijski_identiteti');
    }
    trenutna = zapis.cause;
  }
  return false;
}
