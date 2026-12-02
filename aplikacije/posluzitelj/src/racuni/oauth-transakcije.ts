import { and, eq, gt, isNull } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { baza } from '../baza/klijent.js';
import { oauthTransakcije } from '../baza/shema.js';
import { TTL_OAUTH_MS, type InicijalnaSesijaVrsta, type OAuthNamjera } from './auth-ishodi.js';
import { revalidirajInicijalnuSesiju } from './inicijalna-sesija.js';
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
  return put.startsWith('/') && !put.startsWith('//') && !put.includes('\\') && !put.includes('\n');
}

export async function stvoriOAuthTransakciju(ulaz: UlazNoveOAuthTransakcije, izvrsitelj: Izvrsitelj = baza) {
  if (!jeSiguranPovratniPut(ulaz.povratniPut)) throw new Error('Neispravan povratni put.');
  const stateToken = generirajOpaqueToken(PREFIKS_OAUTH);
  const sada = new Date();
  const [red] = await izvrsitelj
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
  return { red, stateToken };
}

export async function potrosiOAuthTransakciju(opcije: {
  stateToken: string;
  preglednikToken: string;
  namjera?: OAuthNamjera;
  izvrsitelj?: Izvrsitelj;
}) {
  const izvrsitelj = opcije.izvrsitelj ?? baza;
  const uvjeti = [
    eq(oauthTransakcije.stateHash, hashirajOpaqueToken(opcije.stateToken)),
    eq(oauthTransakcije.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
    gt(oauthTransakcije.istice, new Date()),
    isNull(oauthTransakcije.potrosenoAt),
  ];
  if (opcije.namjera) uvjeti.push(eq(oauthTransakcije.namjera, opcije.namjera));

  const [red] = await izvrsitelj
    .update(oauthTransakcije)
    .set({ potrosenoAt: new Date() })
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
