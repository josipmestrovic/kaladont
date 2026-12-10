import { and, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { jeSiguranPovratniPut } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { oauthTransakcije } from '../baza/shema.js';
import { TTL_OAUTH_MS, type InicijalnaSesijaVrsta, type OAuthNamjera } from './auth-ishodi.js';
import { revalidirajInicijalnuSesiju, zakljucajInicijalnuSesiju } from './inicijalna-sesija.js';
import { opozoviAktivneAuthTokovePreglednika, zakljucajAuthPreglednik } from './auth-tok-preglednika.js';
import { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_OAUTH } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'insert' | 'select' | 'update'>;

export interface UlazNoveOAuthTransakcije {
  preglednikToken: string;
  namjera: OAuthNamjera;
  inicijalnaSesijaVrsta: InicijalnaSesijaVrsta;
  inicijalnaSesijaId: string;
  inicijalniIgracId: string;
  povratniPut: string;
  potvrdaDob16?: boolean;
  uvjetiVerzija?: string | null;
  uvjetiPrihvaceniAt?: Date | null;
  prijeOpoziva?: (nacrt: {
    stateToken: string;
    nonce: string;
    pkceVerifier: string;
  }) => void | Promise<void>;
}

export class OAuthInicijalnaSesijaNevaljanaError extends Error {
  readonly kod = 'SESIJA_NEVALJANA' as const;

  constructor() {
    super('Inicijalna sesija više nije valjana. Pokreni postupak ponovno.');
    this.name = 'OAuthInicijalnaSesijaNevaljanaError';
  }
}

function generirajPkceVerifier(): string {
  return randomBytes(32).toString('base64url');
}

function generirajNonce(): string {
  return randomBytes(16).toString('base64url');
}

export { jeSiguranPovratniPut } from 'zajednicko';

async function stvoriOAuthTransakcijuUTransakciji(
  ulaz: UlazNoveOAuthTransakcije,
  tx: Tx,
) {
  if (!jeSiguranPovratniPut(ulaz.povratniPut)) throw new Error('Neispravan povratni put.');
  const stateToken = generirajOpaqueToken(PREFIKS_OAUTH);
  const nonce = generirajNonce();
  const pkceVerifier = generirajPkceVerifier();

  await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
  const binding = await zakljucajInicijalnuSesiju(ulaz, tx);
  if (!binding) throw new OAuthInicijalnaSesijaNevaljanaError();

  await ulaz.prijeOpoziva?.({ stateToken, nonce, pkceVerifier });
  const sada = new Date();
  await opozoviAktivneAuthTokovePreglednika(ulaz.preglednikToken, tx, sada);
  const [red] = await tx
    .insert(oauthTransakcije)
    .values({
      stateHash: hashirajOpaqueToken(stateToken),
      nonce,
      pkceVerifier,
      preglednikHash: hashirajOpaqueToken(ulaz.preglednikToken),
      namjera: ulaz.namjera,
      inicijalnaSesijaVrsta: ulaz.inicijalnaSesijaVrsta,
      inicijalnaSesijaId: ulaz.inicijalnaSesijaId,
      inicijalniIgracId: ulaz.inicijalniIgracId,
      povratniPut: ulaz.povratniPut,
      potvrdaDob16: ulaz.potvrdaDob16 ?? false,
      uvjetiVerzija: ulaz.uvjetiVerzija ?? null,
      uvjetiPrihvaceniAt: ulaz.uvjetiPrihvaceniAt ?? null,
      stvoren: sada,
      istice: new Date(sada.getTime() + TTL_OAUTH_MS),
    })
    .returning();
  if (!red) throw new Error('Stvaranje OAuth transakcije nije uspjelo.');
  return { red, stateToken };
}

export async function stvoriOAuthTransakciju(ulaz: UlazNoveOAuthTransakcije, tx?: Tx) {
  if (tx) return stvoriOAuthTransakcijuUTransakciji(ulaz, tx);
  return baza.transaction((novaTx) => stvoriOAuthTransakcijuUTransakciji(ulaz, novaTx));
}

export async function dohvatiOAuthTransakciju(
  stateToken: string,
  preglednikToken: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .select()
    .from(oauthTransakcije)
    .where(
      and(
        eq(oauthTransakcije.stateHash, hashirajOpaqueToken(stateToken)),
        eq(oauthTransakcije.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        gt(oauthTransakcije.istice, new Date()),
        isNull(oauthTransakcije.potrosenoAt),
      ),
    )
    .limit(1);
  return red ?? null;
}

/** Atomski preuzima jednokratni state prije providerovog mrežnog poziva. */
export async function preuzmiOAuthTransakciju(opcije: {
  stateToken: string;
  preglednikToken: string;
}): Promise<typeof oauthTransakcije.$inferSelect | null> {
  return baza.transaction(async (tx) => {
    await zakljucajAuthPreglednik(opcije.preglednikToken, tx);
    const pregled = new Date();
    const [red] = await tx
      .select()
      .from(oauthTransakcije)
      .where(
        and(
          eq(oauthTransakcije.stateHash, hashirajOpaqueToken(opcije.stateToken)),
          eq(oauthTransakcije.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
          gt(oauthTransakcije.istice, pregled),
          isNull(oauthTransakcije.potrosenoAt),
        ),
      )
      .limit(1);
    if (!red || !(await zakljucajInicijalnuSesiju(red, tx))) return null;

    const [preuzet] = await tx
      .update(oauthTransakcije)
      .set({ potrosenoAt: sql`clock_timestamp()` })
      .where(
        and(
          eq(oauthTransakcije.id, red.id),
          eq(oauthTransakcije.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
          sql`${oauthTransakcije.istice} > clock_timestamp()`,
          isNull(oauthTransakcije.potrosenoAt),
        ),
      )
      .returning();
    return preuzet ?? null;
  });
}

/**
 * Nakon exchangea potvrđuje da je preuzeti flow još aktualan.
 * Novi start ga poništava postavljanjem `istice` na vrijeme opoziva.
 */
export async function zakljucajPreuzetuOAuthTransakciju(
  red: typeof oauthTransakcije.$inferSelect,
  preglednikToken: string,
  tx: Tx,
): Promise<typeof oauthTransakcije.$inferSelect | null> {
  const [aktivan] = await tx
    .select()
    .from(oauthTransakcije)
    .where(
      and(
        eq(oauthTransakcije.id, red.id),
        eq(oauthTransakcije.stateHash, red.stateHash),
        eq(oauthTransakcije.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        isNotNull(oauthTransakcije.potrosenoAt),
      ),
    )
    .for('update')
    .limit(1);
  return aktivan && aktivan.istice > new Date() ? aktivan : null;
}

export async function potrosiOAuthTransakciju(opcije: {
  stateToken: string;
  preglednikToken: string;
  namjera?: OAuthNamjera;
  izvrsitelj?: Izvrsitelj;
  sada?: Date;
}) {
  const izvrsitelj = opcije.izvrsitelj ?? baza;
  const sada = opcije.sada ?? new Date();
  const uvjeti = [
    eq(oauthTransakcije.stateHash, hashirajOpaqueToken(opcije.stateToken)),
    eq(oauthTransakcije.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
    gt(oauthTransakcije.istice, sada),
    isNull(oauthTransakcije.potrosenoAt),
  ];
  if (opcije.namjera) uvjeti.push(eq(oauthTransakcije.namjera, opcije.namjera));

  const [red] = await izvrsitelj
    .update(oauthTransakcije)
    .set({ potrosenoAt: sada })
    .where(and(...uvjeti))
    .returning();
  return red ?? null;
}

export async function revalidirajBindingOAuth(
  red: typeof oauthTransakcije.$inferSelect,
  izvrsitelj: Izvrsitelj = baza,
) {
  return revalidirajInicijalnuSesiju(red, izvrsitelj);
}
