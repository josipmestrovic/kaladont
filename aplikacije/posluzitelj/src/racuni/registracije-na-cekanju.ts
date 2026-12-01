import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { baza } from '../baza/klijent.js';
import { registracijeNaCekanju } from '../baza/shema.js';
import {
  TTL_PENDING_EMAIL_MS,
  type InicijalnaSesijaVrsta,
  type MetodaRegistracijeNaCekanju,
  type StatusRegistracijeNaCekanju,
} from './auth-ishodi.js';
import { revalidirajInicijalnuSesiju } from './inicijalna-sesija.js';
import { generirajOpaqueToken, hashirajOpaqueToken, PREFIKS_PENDING } from './opaque-tokeni.js';

type Tx = Parameters<Parameters<typeof baza.transaction>[0]>[0];
type Izvrsitelj = Pick<Tx, 'execute' | 'insert' | 'select' | 'update'>;

/** Odvojena klasa od zaključavanja nadimaka. */
export const KLASA_ZAKLJUCAVANJA_PENDING_EMAILA = 1_784_120_341;

export async function zakljucajPendingEmail(email: string, izvrsitelj: Izvrsitelj): Promise<void> {
  await izvrsitelj.execute(sql`select pg_advisory_xact_lock(${KLASA_ZAKLJUCAVANJA_PENDING_EMAILA}, hashtext(${email}))`);
}

export interface UlazNoveRegistracijeNaCekanju {
  preglednikToken: string;
  metoda: MetodaRegistracijeNaCekanju;
  email?: string | null;
  lozinkaHash?: string | null;
  providerSubject?: string | null;
  inicijalnaSesijaVrsta: InicijalnaSesijaVrsta;
  inicijalnaSesijaId: string;
  inicijalniIgracId: string;
  emailPotvrdjen?: boolean;
}

export async function stvoriRegistracijuNaCekanju(ulaz: UlazNoveRegistracijeNaCekanju, izvrsitelj: Izvrsitelj = baza) {
  const token = generirajOpaqueToken(PREFIKS_PENDING);
  const potvrdaToken =
    ulaz.metoda === 'email' && !ulaz.emailPotvrdjen ? generirajOpaqueToken(PREFIKS_PENDING) : null;
  const sada = new Date();
  const istice = new Date(sada.getTime() + TTL_PENDING_EMAIL_MS);

  if (ulaz.metoda === 'email' && ulaz.email) {
    await zakljucajPendingEmail(ulaz.email, izvrsitelj);
    await izvrsitelj
      .update(registracijeNaCekanju)
      .set({ status: 'opozvana' })
      .where(
        and(
          eq(registracijeNaCekanju.email, ulaz.email),
          eq(registracijeNaCekanju.status, 'aktivna'),
          gt(registracijeNaCekanju.istice, sada),
        ),
      );
  }

  const [red] = await izvrsitelj
    .insert(registracijeNaCekanju)
    .values({
      tokenHash: hashirajOpaqueToken(token),
      preglednikHash: hashirajOpaqueToken(ulaz.preglednikToken),
      metoda: ulaz.metoda,
      email: ulaz.email ?? null,
      emailPotvrdjen: ulaz.emailPotvrdjen ?? false,
      lozinkaHash: ulaz.lozinkaHash ?? null,
      providerSubject: ulaz.providerSubject ?? null,
      inicijalnaSesijaVrsta: ulaz.inicijalnaSesijaVrsta,
      inicijalnaSesijaId: ulaz.inicijalnaSesijaId,
      inicijalniIgracId: ulaz.inicijalniIgracId,
      status: 'aktivna',
      potvrdaEmailTokenHash: potvrdaToken ? hashirajOpaqueToken(potvrdaToken) : null,
      stvoren: sada,
      istice,
    })
    .returning();

  return { red, token, potvrdaEmailToken: potvrdaToken };
}

export async function dohvatiAktivnuRegistracijuPoTokenu(
  token: string,
  preglednikToken: string,
  izvrsitelj: Izvrsitelj = baza,
) {
  const [red] = await izvrsitelj
    .select()
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.tokenHash, hashirajOpaqueToken(token)),
        eq(registracijeNaCekanju.preglednikHash, hashirajOpaqueToken(preglednikToken)),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, new Date()),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .limit(1);
  return red ?? null;
}

/** Resend rotira confirmation token; ne produžuje `istice`. */
export async function rotirajPotvrduEmaila(id: string, izvrsitelj: Izvrsitelj = baza) {
  const potvrdaToken = generirajOpaqueToken(PREFIKS_PENDING);
  const [postojeci] = await izvrsitelj
    .select({ broj: registracijeNaCekanju.ponovnoSlanjeBroj })
    .from(registracijeNaCekanju)
    .where(
      and(
        eq(registracijeNaCekanju.id, id),
        eq(registracijeNaCekanju.status, 'aktivna'),
        gt(registracijeNaCekanju.istice, new Date()),
        isNull(registracijeNaCekanju.potrosenoAt),
      ),
    )
    .limit(1);
  if (!postojeci) return null;
  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({
      potvrdaEmailTokenHash: hashirajOpaqueToken(potvrdaToken),
      ponovnoSlanjeBroj: postojeci.broj + 1,
      ponovnoSlanjeAt: new Date(),
    })
    .where(eq(registracijeNaCekanju.id, id))
    .returning();
  return red ? { red, potvrdaEmailToken: potvrdaToken } : null;
}

export async function potrosiRegistracijuNaCekanju(opcije: {
  token: string;
  preglednikToken: string;
  metoda?: MetodaRegistracijeNaCekanju;
  status?: StatusRegistracijeNaCekanju;
  izvrsitelj?: Izvrsitelj;
}) {
  const izvrsitelj = opcije.izvrsitelj ?? baza;
  const uvjeti = [
    eq(registracijeNaCekanju.tokenHash, hashirajOpaqueToken(opcije.token)),
    eq(registracijeNaCekanju.preglednikHash, hashirajOpaqueToken(opcije.preglednikToken)),
    eq(registracijeNaCekanju.status, opcije.status ?? 'aktivna'),
    gt(registracijeNaCekanju.istice, new Date()),
    isNull(registracijeNaCekanju.potrosenoAt),
  ];
  if (opcije.metoda) uvjeti.push(eq(registracijeNaCekanju.metoda, opcije.metoda));

  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({ potrosenoAt: new Date(), status: 'potrosena' })
    .where(and(...uvjeti))
    .returning();
  return red ?? null;
}

export async function opozoviRegistracijuNaCekanju(id: string, izvrsitelj: Izvrsitelj = baza) {
  const [red] = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({ status: 'opozvana' })
    .where(and(eq(registracijeNaCekanju.id, id), eq(registracijeNaCekanju.status, 'aktivna')))
    .returning();
  return red ?? null;
}

export async function oznaciIstekleRegistracijeNaCekanju(izvrsitelj: Izvrsitelj = baza): Promise<number> {
  const rezultat = await izvrsitelj
    .update(registracijeNaCekanju)
    .set({ status: 'istekla' })
    .where(and(eq(registracijeNaCekanju.status, 'aktivna'), sql`${registracijeNaCekanju.istice} <= now()`))
    .returning({ id: registracijeNaCekanju.id });
  return rezultat.length;
}

export async function revalidirajBindingRegistracije(
  red: typeof registracijeNaCekanju.$inferSelect,
  izvrsitelj: Izvrsitelj = baza,
) {
  return revalidirajInicijalnuSesiju(red, izvrsitelj);
}
