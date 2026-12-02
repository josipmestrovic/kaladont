/**
 * Jedinstvenost nadimaka za aktivne registrirane ljude/admine + rezervacije bot kataloga.
 * Partial UNIQUE je backstop human/human; ovaj servis štiti i human/bot utrke.
 */
import { and, eq, ne, sql } from 'drizzle-orm';
import {
  jeOdobrenNadimakBota,
  jeValjanNadimak,
  KANON_MALA_SLOVA,
  KANON_VELIKA_SLOVA,
  kanonizirajNadimak,
  PORUKA_NEVALJANOG_NADIMKA,
  PORUKA_ZAUZETOG_NADIMKA,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { botovi, igraci } from '../baza/shema.js';

/** Druga klasa od fonda botova (1_784_120_339) — zaključavanje po kanonskom imenu. */
export const KLASA_ZAKLJUCAVANJA_NADIMKA = 1_784_120_340;
export const NAZIV_INDEKSA_NADIMKA = 'uq_igraci_nadimak_kanonski_aktivni_ljudi';

export type KodDostupnostiNadimka = 'dostupan' | 'NEVALJAN_NADIMAK' | 'NADIMAK_ZAUZET';

export type RezultatDostupnostiNadimka =
  | { ok: true; status: 'dostupan'; nadimak: string }
  | { ok: false; status: 'NEVALJAN_NADIMAK'; greska: string }
  | { ok: false; status: 'NADIMAK_ZAUZET'; greska: string };

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'execute' | 'select'>;

/** SQL izraz kanonizacije — mora ostati u paritetu s `kanonizirajNadimak` u TS-u. */
export function sqlKanonNadimka(stupac = igraci.nadimak) {
  return sql`translate(${stupac}, ${KANON_VELIKA_SLOVA}, ${KANON_MALA_SLOVA})`;
}

export function jeUniqueViolacijaNadimka(greska: unknown): boolean {
  let trenutna: unknown = greska;
  for (let dubina = 0; dubina < 4 && trenutna && typeof trenutna === 'object'; dubina += 1) {
    const zapis = trenutna as {
      code?: string;
      constraint?: string;
      constraint_name?: string;
      cause?: unknown;
    };
    if (zapis.code === '23505') {
      const constraint = zapis.constraint_name ?? zapis.constraint ?? '';
      return constraint.includes(NAZIV_INDEKSA_NADIMKA);
    }
    trenutna = zapis.cause;
  }
  return false;
}

export async function zakljucajKanonskiNadimak(tx: Tx, kanonski: string): Promise<void> {
  await tx.execute(sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_NADIMKA}, hashtext(${kanonski}))`);
}

/** Gosti i soft-delete ne rezerviraju; imenovani botovi i aktivni ljudi/admini da. */
export function sqlUvjetZauzetostiNadimka() {
  return sql`(
    (
      ${igraci.upravljac} = 'covjek'
      and ${igraci.vrsta} in ('registriran', 'admin')
      and ${igraci.obrisanAt} is null
    )
    or (
      ${igraci.upravljac} = 'bot'
      and ${botovi.tip} = 'imenovani'
    )
  )`;
}

async function nadjiZauzetost(
  izvrsitelj: Izvrsitelj,
  kanonski: string,
  iskljuciIgracId?: string,
): Promise<boolean> {
  const uvjeti = [
    sql`${sqlKanonNadimka()} = ${kanonski}`,
    sqlUvjetZauzetostiNadimka(),
  ];
  if (iskljuciIgracId) {
    uvjeti.push(ne(igraci.id, iskljuciIgracId));
  }

  const [red] = await izvrsitelj
    .select({ id: igraci.id })
    .from(igraci)
    .leftJoin(botovi, eq(botovi.igracId, igraci.id))
    .where(and(...uvjeti))
    .limit(1);
  return Boolean(red);
}

function jeRezerviranBotKatalog(kanonski: string): boolean {
  // Katalog uspoređujemo kanonski; `jeOdobrenNadimakBota` već radi case-insensitive.
  return jeOdobrenNadimakBota(kanonski);
}

export async function provjeriDostupnostNadimka(
  nadimak: string,
  opcije: { iskljuciIgracId?: string; izvrsitelj?: Izvrsitelj } = {},
): Promise<RezultatDostupnostiNadimka> {
  if (!jeValjanNadimak(nadimak)) {
    return { ok: false, status: 'NEVALJAN_NADIMAK', greska: PORUKA_NEVALJANOG_NADIMKA };
  }

  const kanonski = kanonizirajNadimak(nadimak);
  const izvrsitelj = opcije.izvrsitelj ?? baza;

  if (jeRezerviranBotKatalog(kanonski)) {
    if (!opcije.iskljuciIgracId) {
      return { ok: false, status: 'NADIMAK_ZAUZET', greska: PORUKA_ZAUZETOG_NADIMKA };
    }
    const [vlasnik] = await izvrsitelj
      .select({ nadimak: igraci.nadimak })
      .from(igraci)
      .where(eq(igraci.id, opcije.iskljuciIgracId))
      .limit(1);
    if (!vlasnik || kanonizirajNadimak(vlasnik.nadimak) !== kanonski) {
      return { ok: false, status: 'NADIMAK_ZAUZET', greska: PORUKA_ZAUZETOG_NADIMKA };
    }
  }

  if (await nadjiZauzetost(izvrsitelj, kanonski, opcije.iskljuciIgracId)) {
    return { ok: false, status: 'NADIMAK_ZAUZET', greska: PORUKA_ZAUZETOG_NADIMKA };
  }

  return { ok: true, status: 'dostupan', nadimak };
}

/**
 * Transakcijski claim za ljudskog igrača (registracija / promjena nadimka).
 * Pozivatelj mora biti unutar transakcije; lock ide prije upisa.
 */
export async function zatraziLjudskiNadimak(
  tx: Tx,
  nadimak: string,
  opcije: { iskljuciIgracId?: string } = {},
): Promise<RezultatDostupnostiNadimka> {
  if (!jeValjanNadimak(nadimak)) {
    return { ok: false, status: 'NEVALJAN_NADIMAK', greska: PORUKA_NEVALJANOG_NADIMKA };
  }
  const kanonski = kanonizirajNadimak(nadimak);
  await zakljucajKanonskiNadimak(tx, kanonski);
  return provjeriDostupnostNadimka(nadimak, { ...opcije, izvrsitelj: tx });
}

/**
 * Za bot create/reactivate unutar postojeće transakcije (nakon fond locka).
 * Ne rezervira katalog protiv bota — botovi smiju uzeti odobrene kataloge.
 * Gosti i soft-delete ne blokiraju.
 */
export async function jeNadimakSlobodanZaBota(
  tx: Tx,
  nadimak: string,
  zauzetiUBatchu: ReadonlySet<string>,
): Promise<boolean> {
  const kanonski = kanonizirajNadimak(nadimak);
  if (zauzetiUBatchu.has(kanonski)) return false;
  await zakljucajKanonskiNadimak(tx, kanonski);
  return !(await nadjiZauzetost(tx, kanonski));
}
