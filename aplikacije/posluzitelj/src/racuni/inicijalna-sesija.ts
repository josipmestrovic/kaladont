import { and, eq, gt, inArray, isNull } from 'drizzle-orm';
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

export interface ZakljucaniSnimakInicijalneSesije extends SnimakInicijalneSesije {
  tokenHash: string;
}

/** Rezultat revalidacije: razlikuje tok bez bindinga od nestale/opozvane sesije. */
export type IshodRevalidacijeInicijalneSesije =
  | { stanje: 'nije_trazeno' }
  | ({ stanje: 'valjan' } & SnimakInicijalneSesije)
  | { stanje: 'nedostaje_ili_opozvano' };

function jeValjanaVrsta(
  snimakVrsta: string,
  vrstaIgraca: typeof igraci.$inferSelect['vrsta'],
): boolean {
  if (snimakVrsta === 'gost') return vrstaIgraca === 'gost';
  return snimakVrsta === 'registriran' && (vrstaIgraca === 'registriran' || vrstaIgraca === 'admin');
}

/**
 * Revalidira snimljeni dokaz gost/registrirane sesije.
 * Nestanak, opoziv, soft-delete ili bot → neuspjeh (kontrolirani restart u C03+), ne tihi gubitak bindinga.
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
      upravljac: igraci.upravljac,
      obrisanAt: igraci.obrisanAt,
    })
    .from(sesije)
    .innerJoin(igraci, eq(igraci.id, sesije.igracId))
    .where(
      and(
        eq(sesije.id, snimak.inicijalnaSesijaId),
        gt(sesije.istek, new Date()),
        isNull(igraci.obrisanAt),
        eq(igraci.upravljac, 'covjek'),
      ),
    )
    .limit(1);

  if (!sesija) return null;
  if (sesija.igracId !== snimak.inicijalniIgracId) return null;

  if (!jeValjanaVrsta(snimak.inicijalnaSesijaVrsta, sesija.vrsta)) return null;

  return {
    vrsta: snimak.inicijalnaSesijaVrsta,
    sesijaId: sesija.id,
    igracId: sesija.igracId,
  };
}

/**
 * Zaključava igrača prije sesije kako bi account-delete, finish i FK opoziv koristili isti redoslijed.
 */
export async function zakljucajInicijalnuSesiju(
  snimak: {
    inicijalnaSesijaVrsta: string;
    inicijalnaSesijaId: string | null;
    inicijalniIgracId: string | null;
  },
  tx: Tx,
  opcije?: { prijeZakljucavanjaSesije?: () => void | Promise<void> },
): Promise<ZakljucaniSnimakInicijalneSesije | null> {
  return zakljucajInicijalnuSesijuIIgrace(snimak, tx, [], opcije);
}

export async function zakljucajInicijalnuSesijuIIgrace(
  snimak: {
    inicijalnaSesijaVrsta: string;
    inicijalnaSesijaId: string | null;
    inicijalniIgracId: string | null;
  },
  tx: Tx,
  dodatniIgracId: readonly string[] = [],
  opcije?: { prijeZakljucavanjaSesije?: () => void | Promise<void> },
): Promise<ZakljucaniSnimakInicijalneSesije | null> {
  if (!snimak.inicijalnaSesijaId || !snimak.inicijalniIgracId) return null;
  if (snimak.inicijalnaSesijaVrsta !== 'gost' && snimak.inicijalnaSesijaVrsta !== 'registriran') return null;

  const igracId = [...new Set([snimak.inicijalniIgracId, ...dodatniIgracId])].sort();
  const igraciZakljucani = await tx
    .select({
      id: igraci.id,
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
      obrisanAt: igraci.obrisanAt,
    })
    .from(igraci)
    .where(inArray(igraci.id, igracId))
    .orderBy(igraci.id)
    .for('update');
  const igrac = igraciZakljucani.find((red) => red.id === snimak.inicijalniIgracId);
  if (
    !igrac
    || igrac.obrisanAt
    || igrac.upravljac !== 'covjek'
    || !jeValjanaVrsta(snimak.inicijalnaSesijaVrsta, igrac.vrsta)
  ) {
    return null;
  }

  await opcije?.prijeZakljucavanjaSesije?.();

  const [sesija] = await tx
    .select({
      id: sesije.id,
      igracId: sesije.igracId,
      tokenHash: sesije.tokenHash,
      istek: sesije.istek,
    })
    .from(sesije)
    .where(eq(sesije.id, snimak.inicijalnaSesijaId))
    .for('update')
    .limit(1);
  if (!sesija || sesija.igracId !== igrac.id || sesija.istek <= new Date()) return null;

  return {
    vrsta: snimak.inicijalnaSesijaVrsta,
    sesijaId: sesija.id,
    igracId: igrac.id,
    tokenHash: sesija.tokenHash,
  };
}

/**
 * Za handoff: `inicijalna_sesija_vrsta IS NULL` = tok bez inicijalne sesije;
 * inače valjan snimak ili eksplicitni neuspjeh (opoziv/brisanje).
 */
export async function razrijesiInicijalnuSesiju(
  snimak: {
    inicijalnaSesijaVrsta: string | null;
    inicijalnaSesijaId: string | null;
    inicijalniIgracId: string | null;
  },
  izvrsitelj: Izvrsitelj = baza,
): Promise<IshodRevalidacijeInicijalneSesije> {
  if (snimak.inicijalnaSesijaVrsta == null) {
    return { stanje: 'nije_trazeno' };
  }
  const valjan = await revalidirajInicijalnuSesiju(
    {
      inicijalnaSesijaVrsta: snimak.inicijalnaSesijaVrsta,
      inicijalnaSesijaId: snimak.inicijalnaSesijaId,
      inicijalniIgracId: snimak.inicijalniIgracId,
    },
    izvrsitelj,
  );
  return valjan ? { stanje: 'valjan', ...valjan } : { stanje: 'nedostaje_ili_opozvano' };
}

export function odrediVrstuInicijalneSesijeIzTokena(token: string): InicijalnaSesijaVrsta | null {
  if (!jeSesijskiToken(token)) return null;
  return jeGostSesijskiToken(token) ? 'gost' : 'registriran';
}
