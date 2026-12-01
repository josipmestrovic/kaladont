import { and, eq, gt } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { igraci, sesije } from '../baza/shema.js';
import type { InicijalnaSesijaVrsta } from './auth-ishodi.js';
import { jeGostSesijskiToken, jeSesijskiToken } from './sesije.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'select'>;

export interface SnimakInicijalneSesije {
  vrsta: InicijalnaSesijaVrsta;
  sesijaId: string;
  igracId: string;
}

/**
 * Revalidira snimljeni dokaz gost/registrirane sesije.
 * Nestanak ili opoziv sesije → neuspjeh (kontrolirani restart u C03+), ne tihi gubitak bindinga.
 */
export async function revalidirajInicijalnuSesiju(
  snimak: {
    inicijalnaSesijaVrsta: string;
    inicijalnaSesijaId: string | null;
    inicijalniIgracId: string | null;
  },
  izvrsitelj: Izvrsitelj = baza,
): Promise<SnimakInicijalneSesije | null> {
  if (!snimak.inicijalnaSesijaId || !snimak.inicijalniIgracId) return null;
  if (snimak.inicijalnaSesijaVrsta !== 'gost' && snimak.inicijalnaSesijaVrsta !== 'registriran') return null;

  const [sesija] = await izvrsitelj
    .select({
      id: sesije.id,
      igracId: sesije.igracId,
      istek: sesije.istek,
      vrsta: igraci.vrsta,
    })
    .from(sesije)
    .innerJoin(igraci, eq(igraci.id, sesije.igracId))
    .where(and(eq(sesije.id, snimak.inicijalnaSesijaId), gt(sesije.istek, new Date())))
    .limit(1);

  if (!sesija) return null;
  if (sesija.igracId !== snimak.inicijalniIgracId) return null;

  if (snimak.inicijalnaSesijaVrsta === 'gost') {
    if (sesija.vrsta !== 'gost') return null;
  } else if (sesija.vrsta !== 'registriran' && sesija.vrsta !== 'admin') {
    return null;
  }

  return {
    vrsta: snimak.inicijalnaSesijaVrsta,
    sesijaId: sesija.id,
    igracId: sesija.igracId,
  };
}

export function odrediVrstuInicijalneSesijeIzTokena(token: string): InicijalnaSesijaVrsta | null {
  if (!jeSesijskiToken(token)) return null;
  return jeGostSesijskiToken(token) ? 'gost' : 'registriran';
}
