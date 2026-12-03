import { and, eq, gt, isNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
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
}

function generirajPkceVerifier(): string {
  return randomBytes(32).toString('base64url');
}

function generirajNonce(): string {
  return randomBytes(16).toString('base64url');
}

/** Validira lokalni relativni put (allowlist potpun u C03). */
export function jeSiguranPovratniPut(put: string): boolean {
  if (
    !put.startsWith('/')
    || put.startsWith('//')
    || /[\\\u0000-\u001f\u007f]/.test(put)
  ) {
    return false;
  }
  try {
    const dekodirano = decodeURIComponent(put);
    if (
      dekodirano.startsWith('//')
      || dekodirano.includes('\\')
      || /[\u0000-\u001f\u007f]/.test(dekodirano)
    ) {
      return false;
    }
    const url = new URL(put, 'https://kaladont.local');
    return url.origin === 'https://kaladont.local';
  } catch {
    return false;
  }
}

async function stvoriOAuthTransakcijuUTransakciji(
  ulaz: UlazNoveOAuthTransakcije,
  tx: Tx,
) {
  if (!jeSiguranPovratniPut(ulaz.povratniPut)) throw new Error('Neispravan povratni put.');
  const stateToken = generirajOpaqueToken(PREFIKS_OAUTH);

  await zakljucajAuthPreglednik(ulaz.preglednikToken, tx);
  const binding = await zakljucajInicijalnuSesiju(ulaz, tx);
  if (!binding) throw new Error('Inicijalna sesija više nije valjana.');

  const sada = new Date();
  await opozoviAktivneAuthTokovePreglednika(ulaz.preglednikToken, tx, sada);
  const [red] = await tx
    .insert(oauthTransakcije)
    .values({
      stateHash: hashirajOpaqueToken(stateToken),
      nonce: generirajNonce(),
      pkceVerifier: generirajPkceVerifier(),
      preglednikHash: hashirajOpaqueToken(ulaz.preglednikToken),
      namjera: ulaz.namjera,
      inicijalnaSesijaVrsta: ulaz.inicijalnaSesijaVrsta,
      inicijalnaSesijaId: ulaz.inicijalnaSesijaId,
      inicijalniIgracId: ulaz.inicijalniIgracId,
      povratniPut: ulaz.povratniPut,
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
