/**
 * C03: feature-gated email onboarding (pending → potvrda → finish).
 * Legacy POST /racuni/registracija ostaje; ove rute su 404 dok je EMAIL_ONBOARDING_OMOGUCEN=false.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { hash as argonHash } from '@node-rs/argon2';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import {
  AKTUALNA_VERZIJA_UVJETA,
  MAKSIMALNA_DULJINA_NADIMKA,
  MINIMALNA_DULJINA_NADIMKA,
  PORUKA_NEVALJANOG_NADIMKA,
  UZORAK_NADIMKA,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { igraci } from '../baza/shema.js';
import { porukaPotvrdeEmaila, pokusajPoslatiEmail } from '../email.js';
import { konfiguracija } from '../konfiguracija.js';
import { COOLDOWN_PENDING_RESEND_MS, MAKS_PENDING_RESEND_BROJ } from './auth-ishodi.js';
import { dohvatiSesijuZahtjeva } from './autentikacija.js';
import { normalizirajEmail } from './email.js';
import {
  dohvatiPendingToken,
  dohvatiPreglednikToken,
  obrisiPendingKolacic,
  postaviPendingKolacic,
  postaviPreglednikKolacic,
  postaviSesijskiKolacic,
} from './kolacici.js';
import { generirajOpaqueToken, PREFIKS_PREGLEDNIK } from './opaque-tokeni.js';
import {
  GreskaDovrsavanjaRegistracije,
  dovrsiEmailRegistraciju,
} from './registracija-dovrsi.js';
import {
  EmailZauzetError,
  KonfliktVerificiranogPendinga,
  ResendCooldownError,
  ResendLimitError,
  dohvatiAktivnuRegistracijuPoTokenu,
  jeKonfliktVerificiranogPendinga,
  potvrdiEmailRegistracijeNaCekanju,
  preostaliResendCooldownMs,
  rotirajPotvrduEmaila,
  stvoriRegistracijuNaCekanju,
} from './registracije-na-cekanju.js';
import { jeGostSesijskiToken, jeSesijskiToken } from './sesije.js';
import type { OpcijeAuthRateLimita } from './rute.js';

const ShemaPocetka = z.object({
  email: z.string().email(),
  lozinka: z.string().min(8),
});

const ShemaPotvrde = z.object({
  token: z.string().min(1),
});

const ShemaDovrsavanja = z.object({
  nadimak: z
    .string()
    .min(MINIMALNA_DULJINA_NADIMKA, PORUKA_NEVALJANOG_NADIMKA)
    .max(MAKSIMALNA_DULJINA_NADIMKA, PORUKA_NEVALJANOG_NADIMKA)
    .regex(UZORAK_NADIMKA, PORUKA_NEVALJANOG_NADIMKA),
  potvrdaDob16: z.literal(true, { message: 'Potvrdi da imaš najmanje 16 godina.' }),
  prihvacamUvjete: z.literal(true, { message: 'Prihvati Uvjete korištenja.' }),
});

function onboardingOmogucen(): boolean {
  return process.env.EMAIL_ONBOARDING_OMOGUCEN === 'true';
}

function javnaPoveznica(putanja: string): string {
  return new URL(putanja, konfiguracija.JAVNA_ADRESA).toString();
}

function osigurajPreglednikToken(zahtjev: FastifyRequest): string {
  return dohvatiPreglednikToken(zahtjev) ?? generirajOpaqueToken(PREFIKS_PREGLEDNIK);
}

function zaglavljaBezSpremanja(odgovor: import('fastify').FastifyReply): void {
  odgovor.header('Cache-Control', 'no-store');
  odgovor.header('Referrer-Policy', 'no-referrer');
}

function dohvatiSiroviSesijskiToken(zahtjev: FastifyRequest): string | null {
  const header = zahtjev.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice('Bearer '.length);
  return zahtjev.cookies?.kaladont_sesija ?? null;
}

/** Svi kandidati (Bearer + cookie) — gost bearer ne smije sakriti registrirani cookie. */
function dohvatiSveSesijskeTokene(zahtjev: FastifyRequest): string[] {
  const tokeni: string[] = [];
  const header = zahtjev.headers.authorization;
  if (header?.startsWith('Bearer ')) tokeni.push(header.slice('Bearer '.length));
  const kolacic = zahtjev.cookies?.kaladont_sesija;
  if (kolacic) tokeni.push(kolacic);
  return [...new Set(tokeni)];
}

function imaRegistriranuSesijuUZahtjevu(zahtjev: FastifyRequest): boolean {
  return dohvatiSveSesijskeTokene(zahtjev).some(
    (token) => jeSesijskiToken(token) && !jeGostSesijskiToken(token),
  );
}

async function posaljiPotvrduPending(
  app: FastifyInstance,
  email: string,
  potvrdaEmailToken: string,
): Promise<void> {
  const poveznica = javnaPoveznica(`/potvrda-registracije?token=${encodeURIComponent(potvrdaEmailToken)}`);
  // Kontekst bez email adrese / tokena — logovi ne smiju nositi tajne.
  await pokusajPoslatiEmail(app.log, email, porukaPotvrdeEmaila(poveznica), 'pending-potvrda');
}

function odgovorResendCooldown(
  odgovor: import('fastify').FastifyReply,
  preostaloMs: number,
) {
  return odgovor.code(429).send({
    ok: false,
    kod: 'RESEND_COOLDOWN',
    greska: 'Pričekaj prije ponovnog slanja potvrde.',
    preostaloMs,
    preostaloSekundi: Math.ceil(preostaloMs / 1000),
  });
}

export async function registrirajOnboardingRegistracijeRute(
  app: FastifyInstance,
  opcijeRateLimita: OpcijeAuthRateLimita,
): Promise<void> {
  const limitPokusaja = {
    max: opcijeRateLimita.maxPokusaja ?? 10,
    timeWindow: opcijeRateLimita.vremenskiProzor ?? '15 minutes',
  };
  const ogranicenje = (postavke: typeof limitPokusaja & { keyGenerator?: (zahtjev: FastifyRequest) => string }) =>
    opcijeRateLimita.omogucen ? { config: { rateLimit: postavke } } : {};

  const zahtijevajFlag = async (
    _zahtjev: FastifyRequest,
    odgovor: import('fastify').FastifyReply,
  ) => {
    if (!onboardingOmogucen()) {
      return odgovor.code(404).send({ ok: false, greska: 'Nije pronađeno.' });
    }
  };

  app.post(
    '/racuni/registracija/pocetak',
    {
      ...ogranicenje({
        ...limitPokusaja,
        keyGenerator: (zahtjev) => {
          const tijelo = zahtjev.body as { email?: string } | undefined;
          const email = typeof tijelo?.email === 'string' ? normalizirajEmail(tijelo.email) : '';
          return `${zahtjev.ip}:${email || 'bez-emaila'}`;
        },
      }),
      preHandler: zahtijevajFlag,
    },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const parsed = ShemaPocetka.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: parsed.error.issues[0]?.message ?? 'Neispravni podaci.' });
      }

      const normaliziraniEmail = normalizirajEmail(parsed.data.email);
      const sesija = await dohvatiSesijuZahtjeva(zahtjev);
      const bearer = dohvatiSiroviSesijskiToken(zahtjev);
      if (!sesija || !bearer || !jeGostSesijskiToken(bearer)) {
        return odgovor.code(400).send({ ok: false, greska: 'Potrebna je gostujuća sesija za početak registracije.' });
      }

      const [gost] = await baza
        .select({ id: igraci.id, vrsta: igraci.vrsta, upravljac: igraci.upravljac, obrisanAt: igraci.obrisanAt })
        .from(igraci)
        .where(eq(igraci.id, sesija.igracId))
        .limit(1);
      if (!gost || gost.vrsta !== 'gost' || gost.upravljac !== 'covjek' || gost.obrisanAt) {
        return odgovor.code(409).send({ ok: false, greska: 'Gostujuća sesija više nije valjana.' });
      }

      const preglednikToken = osigurajPreglednikToken(zahtjev);
      const lozinkaHash = await argonHash(parsed.data.lozinka);

      let stvoreno: Awaited<ReturnType<typeof stvoriRegistracijuNaCekanju>>;
      try {
        // Provjera email/emailNaCekanju + cooldown/limit su unutar TX i advisory locka.
        stvoreno = await stvoriRegistracijuNaCekanju({
          preglednikToken,
          metoda: 'email',
          email: normaliziraniEmail,
          lozinkaHash,
          inicijalnaSesijaVrsta: 'gost',
          inicijalnaSesijaId: sesija.id,
          inicijalniIgracId: gost.id,
          emailPotvrdjen: false,
        });
      } catch (greska) {
        if (greska instanceof ResendCooldownError) {
          return odgovorResendCooldown(odgovor, greska.preostaloMs);
        }
        if (greska instanceof ResendLimitError) {
          return odgovor.code(429).send({ ok: false, kod: 'RESEND_LIMIT', greska: greska.message });
        }
        if (greska instanceof EmailZauzetError) {
          return odgovor.code(409).send({ ok: false, greska: greska.message });
        }
        if (jeKonfliktVerificiranogPendinga(greska) || greska instanceof KonfliktVerificiranogPendinga) {
          return odgovor.code(409).send({
            ok: false,
            kod: 'KONFLIKT_VERIFICIRANOG_PENDINGA',
            greska: 'Registracija nije moguća s ovim podacima.',
          });
        }
        throw greska;
      }

      if (!stvoreno.red) {
        return odgovor.code(500).send({ ok: false, greska: 'Registracija nije uspjela.' });
      }

      postaviPreglednikKolacic(odgovor, preglednikToken);
      postaviPendingKolacic(odgovor, stvoreno.token);

      if (stvoreno.potvrdaEmailToken) {
        await posaljiPotvrduPending(app, normaliziraniEmail, stvoreno.potvrdaEmailToken);
      }

      return {
        ok: true,
        status: 'potrebna_potvrda_emaila' as const,
        istice: stvoreno.red.istice.toISOString(),
        uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
      };
    },
  );

  app.get(
    '/racuni/registracija/status',
    { preHandler: zahtijevajFlag },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!pendingToken || !preglednikToken) {
        return { ok: true, aktivan: false };
      }
      const red = await dohvatiAktivnuRegistracijuPoTokenu(pendingToken, preglednikToken);
      if (!red) {
        return { ok: true, aktivan: false };
      }
      const cooldownMs = preostaliResendCooldownMs(red.ponovnoSlanjeAt);
      return {
        ok: true,
        aktivan: true,
        status: red.status,
        emailPotvrdjen: red.emailPotvrdjen,
        istice: red.istice.toISOString(),
        smijeResendati: !red.emailPotvrdjen && cooldownMs === 0 && red.ponovnoSlanjeBroj < MAKS_PENDING_RESEND_BROJ,
        resendCooldownMs: cooldownMs,
      };
    },
  );

  app.post(
    '/racuni/registracija/potvrda',
    { ...ogranicenje(limitPokusaja), preHandler: zahtijevajFlag },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const parsed = ShemaPotvrde.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravan token potvrde.' });
      }
      const pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!pendingToken || !preglednikToken) {
        return odgovor.code(400).send({
          ok: false,
          kod: 'DRUGI_PREGLEDNIK',
          greska: 'Potvrdi email u pregledniku u kojem si započeo/la registraciju ili pokreni postupak ponovno.',
        });
      }

      const ishod = await potvrdiEmailRegistracijeNaCekanju({
        pendingToken,
        preglednikToken,
        potvrdaEmailToken: parsed.data.token,
      });
      if (!ishod) {
        return odgovor.code(400).send({ ok: false, greska: 'Token potvrde nije valjan ili je istekao.' });
      }
      return {
        ok: true,
        emailPotvrdjen: true,
        status: 'potrebno_dovrsavanje_registracije' as const,
        istice: ishod.red.istice.toISOString(),
        novoPotvrden: ishod.novoPotvrden,
      };
    },
  );

  app.post(
    '/racuni/registracija/ponovno-poslati',
    { ...ogranicenje(limitPokusaja), preHandler: zahtijevajFlag },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!pendingToken || !preglednikToken) {
        return odgovor.code(400).send({ ok: false, greska: 'Nema aktivne registracije na čekanju.' });
      }
      const aktivna = await dohvatiAktivnuRegistracijuPoTokenu(pendingToken, preglednikToken);
      if (!aktivna || aktivna.emailPotvrdjen) {
        return odgovor.code(400).send({ ok: false, greska: 'Ponovno slanje nije moguće.' });
      }
      const cooldownMs = preostaliResendCooldownMs(aktivna.ponovnoSlanjeAt);
      if (cooldownMs > 0) return odgovorResendCooldown(odgovor, cooldownMs);
      if (aktivna.ponovnoSlanjeBroj >= MAKS_PENDING_RESEND_BROJ) {
        return odgovor.code(429).send({ ok: false, kod: 'RESEND_LIMIT', greska: 'Dosegnut je limit ponovnih slanja.' });
      }

      const rotirano = await rotirajPotvrduEmaila(aktivna.id, preglednikToken);
      if (!rotirano) {
        const ponovo = await dohvatiAktivnuRegistracijuPoTokenu(pendingToken, preglednikToken);
        const preostalo = preostaliResendCooldownMs(ponovo?.ponovnoSlanjeAt ?? null);
        if (preostalo > 0) return odgovorResendCooldown(odgovor, preostalo);
        return odgovor.code(400).send({ ok: false, greska: 'Ponovno slanje nije moguće.' });
      }

      if (aktivna.email) {
        await posaljiPotvrduPending(app, aktivna.email, rotirano.potvrdaEmailToken);
      }
      return {
        ok: true,
        istice: rotirano.red.istice.toISOString(),
        resendCooldownMs: COOLDOWN_PENDING_RESEND_MS,
      };
    },
  );

  app.post(
    '/racuni/registracija/dovrsi',
    { ...ogranicenje(limitPokusaja), preHandler: zahtijevajFlag },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const parsed = ShemaDovrsavanja.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: parsed.error.issues[0]?.message ?? 'Neispravni podaci.' });
      }
      const pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!pendingToken || !preglednikToken) {
        return odgovor.code(400).send({ ok: false, greska: 'Nema aktivne registracije na čekanju.' });
      }

      // Registrirani cookie ima prednost nad zaostalim gost Bearerom — ne prepisuj tuđu sesiju.
      if (imaRegistriranuSesijuUZahtjevu(zahtjev)) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'IDENTITET_NEODGOVARA',
          greska: 'Odjavi se s drugog računa prije dovršetka registracije.',
        });
      }
      const trenutniSesijskiToken = dohvatiSiroviSesijskiToken(zahtjev);

      try {
        const rezultat = await dovrsiEmailRegistraciju({
          pendingToken,
          preglednikToken,
          trenutniSesijskiToken,
          nadimak: parsed.data.nadimak,
          potvrdaDob16: true,
          prihvacamUvjete: true,
        });
        postaviSesijskiKolacic(odgovor, rezultat.sesija.token);
        obrisiPendingKolacic(odgovor);
        return {
          ok: true,
          igracId: rezultat.igracId,
          sesijskiToken: rezultat.sesija.token,
          emailPotvrdjen: true,
        };
      } catch (greska) {
        if (greska instanceof GreskaDovrsavanjaRegistracije) {
          return odgovor.code(greska.httpStatus).send({
            ok: false,
            kod: greska.kod,
            greska: greska.message,
          });
        }
        throw greska;
      }
    },
  );
}
