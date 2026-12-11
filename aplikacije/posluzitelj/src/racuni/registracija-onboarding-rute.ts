/**
 * C03: feature-gated email onboarding (pending → potvrda → finish).
 * Legacy POST /racuni/registracija dostupan je samo dok je flag false. Zajedničke
 * pending rute i dalje dovršavaju već započet email/Google tok do isteka.
 */
import type { FastifyInstance, FastifyRequest } from 'fastify';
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
import { konfiguracija } from '../konfiguracija.js';
import { COOLDOWN_PENDING_RESEND_MS, MAKS_PENDING_RESEND_BROJ } from './auth-ishodi.js';
import {
  dohvatiSesijuZahtjeva,
  dohvatiSiroviSesijskiToken,
  razrijesiSveSesijeZahtjeva,
} from './autentikacija.js';
import { normalizirajEmail } from './email.js';
import { hashirajEmailZaAuthZastitu } from './auth-email-zastita.js';
import {
  dohvatiPendingToken,
  dohvatiPreglednikToken,
  obrisiHandoffKolacic,
  obrisiPendingKolacic,
  osigurajPreglednikToken,
  postaviPendingKolacic,
  postaviPreglednikKolacic,
  postaviSesijskiKolacic,
} from './kolacici.js';
import {
  GreskaDovrsavanjaRegistracije,
  dovrsiRegistracijuNaCekanju,
} from './registracija-dovrsi.js';
import {
  EmailZauzetError,
  InicijalnaSesijaNevaljanaError,
  KonfliktVerificiranogPendinga,
  ResendCooldownError,
  ResendLimitError,
  dohvatiAktivnuRegistracijuPoId,
  dohvatiAktivnuRegistracijuPoTokenu,
  jeKonfliktVerificiranogPendinga,
  obnoviTokenAktivneRegistracijePreglednika,
  ponistiNeuspjeliPocetakRegistracije,
  ponistiNeuspjeloPonovnoSlanjeEmailPotvrde,
  pripremiPonovnoSlanjeEmailPotvrde,
  potvrdiEmailRegistracijeNaCekanju,
  preostaliResendCooldownMs,
  stvoriRegistracijuNaCekanju,
} from './registracije-na-cekanju.js';
import { jeGostSesijskiToken } from './sesije.js';
import type { OpcijeAuthRateLimita } from './rute.js';
import { posaljiPotvrduRegistracijeNaCekanju } from './registracija-potvrda-emaila.js';
import { objaviOpozivSesije } from './sesija-opozivi.js';

const ShemaPocetka = z.object({
  email: z.string().email(),
  potvrdaDob16: z.literal(true, { message: 'Potvrdi da imaš najmanje 16 godina.' }).optional(),
  prihvacamUvjete: z.literal(true, { message: 'Prihvati Uvjete korištenja.' }).optional(),
});

const ShemaPotvrde = z.object({
  token: z.string().min(1),
});
const ShemaPonovnogSlanja = z.object({
  registracijaId: z.string().uuid(),
});

const ShemaDovrsavanja = z.object({
  nadimak: z
    .string()
    .min(MINIMALNA_DULJINA_NADIMKA, PORUKA_NEVALJANOG_NADIMKA)
    .max(MAKSIMALNA_DULJINA_NADIMKA, PORUKA_NEVALJANOG_NADIMKA)
    .regex(UZORAK_NADIMKA, PORUKA_NEVALJANOG_NADIMKA),
  lozinka: z.string().min(8).optional(),
  potvrdaDob16: z.literal(true, { message: 'Potvrdi da imaš najmanje 16 godina.' }).optional(),
  prihvacamUvjete: z.literal(true, { message: 'Prihvati Uvjete korištenja.' }).optional(),
});

const OVAJ_EMAIL_LIMIT = Symbol('ovaj-email-limit');

type ZahtjevSaEmailLimitom = FastifyRequest & {
  [OVAJ_EMAIL_LIMIT]?: string;
};

function onboardingOmogucen(): boolean {
  return (
    process.env.EMAIL_ONBOARDING_OMOGUCEN
    ?? konfiguracija.EMAIL_ONBOARDING_OMOGUCEN
  ) === 'true';
}

function zaglavljaBezSpremanja(odgovor: import('fastify').FastifyReply): void {
  odgovor.header('Cache-Control', 'no-store');
  odgovor.header('Referrer-Policy', 'no-referrer');
}

export function maskirajEmailZaPrikaz(email: string): string {
  const [lokalni, domena] = normalizirajEmail(email).split('@');
  if (!lokalni || !domena) return '***';
  const dijeloviDomene = domena.split('.');
  const vrh = dijeloviDomene.at(-1) ?? '';
  const nazivDomene = dijeloviDomene.slice(0, -1).join('.');
  const prikazanaDomena = nazivDomene
    ? `${nazivDomene.slice(0, 1)}***${vrh ? `.${vrh}` : ''}`
    : `${domena.slice(0, 1)}***`;
  return `${lokalni.slice(0, 1)}***@${prikazanaDomena}`;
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
  opcije: {
    naSesijaOpozvana?: (sesijaId: string) => void | Promise<void>;
  } = {},
): Promise<void> {
  const limitPokusaja = {
    max: opcijeRateLimita.maxPokusaja ?? 10,
    timeWindow: opcijeRateLimita.vremenskiProzor ?? '15 minutes',
  };
  const ogranicenje = (postavke: typeof limitPokusaja & { keyGenerator?: (zahtjev: FastifyRequest) => string }) =>
    opcijeRateLimita.omogucen ? { config: { rateLimit: postavke } } : {};

  const emailZaLimit = (zahtjev: ZahtjevSaEmailLimitom): string | undefined => {
    if (zahtjev[OVAJ_EMAIL_LIMIT]) return zahtjev[OVAJ_EMAIL_LIMIT];
    const tijelo = zahtjev.body as { email?: unknown } | undefined;
    return typeof tijelo?.email === 'string' && tijelo.email.trim()
      ? hashirajEmailZaAuthZastitu(tijelo.email)
      : undefined;
  };
  const ucitajEmailZaResendLimit = async (zahtjev: FastifyRequest) => {
    const pendingToken = dohvatiPendingToken(zahtjev);
    const preglednikToken = dohvatiPreglednikToken(zahtjev);
    if (!pendingToken || !preglednikToken) return;
    const pending = await dohvatiAktivnuRegistracijuPoTokenu(pendingToken, preglednikToken);
    if (pending?.email) {
      (zahtjev as ZahtjevSaEmailLimitom)[OVAJ_EMAIL_LIMIT] =
        hashirajEmailZaAuthZastitu(pending.email);
    }
  };
  const zahtijevajEmailOnboardingFlag = async (
    _zahtjev: FastifyRequest,
    odgovor: import('fastify').FastifyReply,
  ) => {
    if (!onboardingOmogucen()) {
      return odgovor.code(404).send({ ok: false, greska: 'Nije pronađeno.' });
    }
  };
  const prethandleriSlanja: import('fastify').preHandlerHookHandler[] = [zahtijevajEmailOnboardingFlag];
  const prethandleriResenda: import('fastify').preHandlerHookHandler[] = [ucitajEmailZaResendLimit];
  if (opcijeRateLimita.omogucen) {
    const provjeraLimitaIp = app.createRateLimit({
      max: limitPokusaja.max,
      timeWindow: limitPokusaja.timeWindow,
      keyGenerator: (zahtjev) => zahtjev.ip,
    });
    const provjeraLimitaEmaila = app.createRateLimit({
      max: limitPokusaja.max,
      timeWindow: limitPokusaja.timeWindow,
      keyGenerator: (zahtjev) => `email:${emailZaLimit(zahtjev as ZahtjevSaEmailLimitom) ?? 'nepoznato'}`,
      allowList: (zahtjev) => !emailZaLimit(zahtjev as ZahtjevSaEmailLimitom),
    });
    const provjeriLimite = async (
      zahtjev: FastifyRequest,
      odgovor: import('fastify').FastifyReply,
    ) => {
      for (const provjera of [provjeraLimitaIp, provjeraLimitaEmaila]) {
        const ishod = await provjera(zahtjev);
        if (ishod.isAllowed || !ishod.isExceeded) continue;
        odgovor.header('retry-after', ishod.ttlInSeconds);
        odgovor.header('x-ratelimit-limit', ishod.max);
        odgovor.header('x-ratelimit-remaining', 0);
        return odgovor.code(429).send({
          ok: false,
          kod: 'AUTH_RATE_LIMIT',
          greska: 'Previše pokušaja. Pričekaj prije nastavka.',
        });
      }
    };
    prethandleriSlanja.push(provjeriLimite);
    prethandleriResenda.push(provjeriLimite);
  }

  app.post(
    '/racuni/registracija/pocetak',
    {
      preHandler: prethandleriSlanja,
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
      const imaPrihvat = parsed.data.potvrdaDob16 === true && parsed.data.prihvacamUvjete === true;
      const prihvaceno = new Date();

      let stvoreno: Awaited<ReturnType<typeof stvoriRegistracijuNaCekanju>>;
      try {
        // Provjera email/emailNaCekanju + cooldown/limit su unutar TX i advisory locka.
        // Privola nije uvjet početka: skuplja se na zadnjem koraku ako ovdje nije poslana.
        stvoreno = await stvoriRegistracijuNaCekanju({
          preglednikToken,
          metoda: 'email',
          email: normaliziraniEmail,
          lozinkaHash: null,
          potvrdaDob16: imaPrihvat,
          uvjetiVerzija: imaPrihvat ? AKTUALNA_VERZIJA_UVJETA : null,
          uvjetiPrihvaceniAt: imaPrihvat ? prihvaceno : null,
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
        if (greska instanceof InicijalnaSesijaNevaljanaError) {
          return odgovor.code(409).send({ ok: false, kod: greska.kod, greska: greska.message });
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

      let slanjeEmaila: 'poslano' | 'nepotvrdeno' = 'poslano';
      if (stvoreno.potvrdaEmailToken) {
        const slanje = await posaljiPotvrduRegistracijeNaCekanju(
          app,
          normaliziraniEmail,
          stvoreno.potvrdaEmailToken,
        );
        if (slanje === 'odbijeno') {
          const ponisteno = await ponistiNeuspjeliPocetakRegistracije(
            stvoreno.red,
          );
          if (!ponisteno) {
            return odgovor.code(409).send({
              ok: false,
              kod: 'PENDING_PROMIJENJEN',
              greska: 'Aktivni postupak registracije se promijenio. Pokreni ga ponovno.',
            });
          }
          return odgovor.code(503).send({
            ok: false,
            kod: 'EMAIL_NIJE_POSLAN',
            greska: 'Potvrda nije poslana. Pokreni registraciju ponovno.',
          });
        }
        if (slanje === 'nepotvrdeno') {
          slanjeEmaila = 'nepotvrdeno';
          zahtjev.log.warn(
            { registracijaId: stvoreno.red.id },
            'Ishod slanja pending potvrde nije potvrđen',
          );
        }
      }

      const aktivna = await dohvatiAktivnuRegistracijuPoId(
        stvoreno.red.id,
        preglednikToken,
      );
      if (!aktivna) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'AUTH_TOK_OPPOZVAN',
          greska: 'Aktivni postupak registracije se promijenio. Pokreni ga ponovno.',
        });
      }
      const obnovljena = await obnoviTokenAktivneRegistracijePreglednika(
        preglednikToken,
        stvoreno.red.id,
      );
      if (!obnovljena || obnovljena.red.id !== stvoreno.red.id) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'AUTH_TOK_OPPOZVAN',
          greska: 'Aktivni postupak registracije se promijenio. Pokreni ga ponovno.',
        });
      }

      postaviPreglednikKolacic(odgovor, preglednikToken);
      obrisiHandoffKolacic(odgovor);
      postaviPendingKolacic(odgovor, obnovljena.token);

      return {
        ok: true,
        status: 'potrebna_potvrda_emaila' as const,
        slanjeEmaila,
        registracijaId: stvoreno.red.id,
        istice: stvoreno.red.istice.toISOString(),
        uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
      };
    },
  );

  app.get(
    '/racuni/registracija/status',
    {},
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!preglednikToken) {
        return { ok: true, aktivan: false };
      }
      let red = pendingToken
        ? await dohvatiAktivnuRegistracijuPoTokenu(pendingToken, preglednikToken)
        : null;
      if (!red) {
        const obnovljeno = await obnoviTokenAktivneRegistracijePreglednika(
          preglednikToken,
        );
        if (obnovljeno) {
          postaviPendingKolacic(odgovor, obnovljeno.token);
          red = obnovljeno.red;
        }
      }
      if (!red) {
        return { ok: true, aktivan: false };
      }
      const cooldownMs = preostaliResendCooldownMs(red.ponovnoSlanjeAt);
      let predlozeniNadimak: string | null = null;
      if (red.inicijalniIgracId) {
        const [kandidat] = await baza
          .select({ nadimak: igraci.nadimak, vrsta: igraci.vrsta })
          .from(igraci)
          .where(eq(igraci.id, red.inicijalniIgracId))
          .limit(1);
        if (kandidat?.vrsta === 'gost') predlozeniNadimak = kandidat.nadimak;
      }
      const trebaUvjete = !(
        red.potvrdaDob16
        && red.uvjetiVerzija
        && red.uvjetiPrihvaceniAt
      );
      return {
        ok: true,
        aktivan: true,
        registracijaId: red.id,
        status: red.status,
        metoda: red.metoda,
        emailPotvrdjen: red.emailPotvrdjen,
        maskiraniEmail: red.email ? maskirajEmailZaPrikaz(red.email) : null,
        istice: red.istice.toISOString(),
        smijeResendati: !red.emailPotvrdjen && cooldownMs === 0 && red.ponovnoSlanjeBroj < MAKS_PENDING_RESEND_BROJ,
        resendCooldownMs: cooldownMs,
        trebaLozinku: red.metoda === 'email' && !red.lozinkaHash,
        trebaUvjete,
        predlozeniNadimak,
      };
    },
  );

  app.post(
    '/racuni/registracija/potvrda',
    { ...ogranicenje(limitPokusaja) },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const parsed = ShemaPotvrde.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravan token potvrde.' });
      }
      let pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!preglednikToken) {
        return odgovor.code(400).send({
          ok: false,
          kod: 'DRUGI_PREGLEDNIK',
          greska: 'Potvrdi email u pregledniku u kojem si započeo/la registraciju ili pokreni postupak ponovno.',
        });
      }

      if (!pendingToken) {
        const obnovljeno = await obnoviTokenAktivneRegistracijePreglednika(
          preglednikToken,
        );
        if (!obnovljeno) {
          return odgovor.code(400).send({
            ok: false,
            kod: 'DRUGI_PREGLEDNIK',
            greska: 'Potvrdi email u pregledniku u kojem si započeo/la registraciju ili pokreni postupak ponovno.',
          });
        }
        pendingToken = obnovljeno.token;
        postaviPendingKolacic(odgovor, pendingToken);
      }

      let ishod = await potvrdiEmailRegistracijeNaCekanju({
        pendingToken,
        preglednikToken,
        potvrdaEmailToken: parsed.data.token,
      });
      if (!ishod) {
        const obnovljeno = await obnoviTokenAktivneRegistracijePreglednika(
          preglednikToken,
        );
        if (obnovljeno) {
          pendingToken = obnovljeno.token;
          postaviPendingKolacic(odgovor, pendingToken);
          ishod = await potvrdiEmailRegistracijeNaCekanju({
            pendingToken,
            preglednikToken,
            potvrdaEmailToken: parsed.data.token,
          });
        }
      }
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
    { preHandler: prethandleriResenda },
    async (zahtjev, odgovor) => {
      zaglavljaBezSpremanja(odgovor);
      const parsed = ShemaPonovnogSlanja.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({
          ok: false,
          greska: 'Očekivani identitet registracije nije valjan.',
        });
      }
      const pendingToken = dohvatiPendingToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!pendingToken || !preglednikToken) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'PENDING_PROMIJENJEN',
          greska: 'Aktivna registracija promijenila se. Osvježi stanje i pokušaj ponovno.',
        });
      }

      const pripremljeno = await pripremiPonovnoSlanjeEmailPotvrde({
        pendingToken,
        preglednikToken,
        ocekivanaRegistracijaId: parsed.data.registracijaId,
      });
      if (pripremljeno.stanje === 'promijenjena') {
        return odgovor.code(409).send({
          ok: false,
          kod: 'PENDING_PROMIJENJEN',
          greska: 'Aktivna registracija promijenila se. Osvježi stanje i pokušaj ponovno.',
        });
      }
      if (pripremljeno.stanje === 'cooldown') {
        return odgovorResendCooldown(odgovor, pripremljeno.preostaloMs);
      }
      if (pripremljeno.stanje === 'limit') {
        return odgovor.code(429).send({ ok: false, kod: 'RESEND_LIMIT', greska: 'Dosegnut je limit ponovnih slanja.' });
      }
      if (pripremljeno.stanje === 'sesija_nevaljana') {
        return odgovor.code(409).send({
          ok: false,
          kod: 'SESIJA_NEVALJANA',
          greska: 'Inicijalna gostujuća sesija više nije valjana. Pokreni registraciju ponovno.',
        });
      }
      if (pripremljeno.stanje !== 'spremno') {
        if (pripremljeno.stanje === 'nevaljano') {
          return odgovor.code(409).send({
            ok: false,
            kod: 'PENDING_PROMIJENJEN',
            greska: 'Aktivna registracija promijenila se. Osvježi stanje i pokušaj ponovno.',
          });
        }
        return odgovor.code(400).send({ ok: false, greska: 'Ponovno slanje nije moguće.' });
      }

      const slanje = await posaljiPotvrduRegistracijeNaCekanju(
        app,
        pripremljeno.email,
        pripremljeno.potvrdaEmailToken,
      );
      if (slanje === 'odbijeno') {
        const ponisteno = await ponistiNeuspjeloPonovnoSlanjeEmailPotvrde(
          pripremljeno,
        );
        if (!ponisteno) {
          return odgovor.code(409).send({
            ok: false,
            kod: 'PENDING_PROMIJENJEN',
            greska: 'Aktivna registracija promijenila se. Osvježi stanje i pokušaj ponovno.',
          });
        }
        return odgovor.code(503).send({
          ok: false,
          kod: 'EMAIL_NIJE_POSLAN',
          greska: 'Potvrda nije poslana. Pokušaj ponovno.',
        });
      }
      if (slanje === 'nepotvrdeno') {
        zahtjev.log.warn(
          { registracijaId: pripremljeno.red.id },
          'Ishod ponovnog slanja pending potvrde nije potvrđen',
        );
      }
      return {
        ok: true,
        slanjeEmaila: slanje,
        registracijaId: pripremljeno.red.id,
        istice: pripremljeno.red.istice.toISOString(),
        resendCooldownMs: COOLDOWN_PENDING_RESEND_MS,
      };
    },
  );

  app.post(
    '/racuni/registracija/dovrsi',
    { ...ogranicenje(limitPokusaja) },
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
      const aktivneSesije = await razrijesiSveSesijeZahtjeva(zahtjev);
      if (aktivneSesije.some(({ igrac }) => igrac.vrsta !== 'gost')) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'IDENTITET_NEODGOVARA',
          greska: 'Odjavi se s drugog računa prije dovršetka registracije.',
        });
      }
      const trenutniSesijskiToken = dohvatiSiroviSesijskiToken(zahtjev);

      try {
        const rezultat = await dovrsiRegistracijuNaCekanju({
          pendingToken,
          preglednikToken,
          trenutniSesijskiToken,
          trenutniSesijskiTokeni: aktivneSesije.map(({ token }) => token),
          nadimak: parsed.data.nadimak,
          lozinka: parsed.data.lozinka,
          potvrdaDob16: parsed.data.potvrdaDob16,
          prihvacamUvjete: parsed.data.prihvacamUvjete,
        });
        postaviSesijskiKolacic(odgovor, rezultat.sesija.token);
        obrisiPendingKolacic(odgovor);
        objaviOpozivSesije(rezultat.opozvanaSesijaId);
        try {
          await opcije.naSesijaOpozvana?.(rezultat.opozvanaSesijaId);
        } catch {
          zahtjev.log.error(
            {
              kod: 'ONBOARDING_SOCKET_SESIJA_OPPOZIV',
              sesijaId: rezultat.opozvanaSesijaId,
            },
            'Onboarding je uspješan, ali opoziv stare Socket.IO sesije nije uspio',
          );
        }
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
