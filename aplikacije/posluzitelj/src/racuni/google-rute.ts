import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AKTUALNA_VERZIJA_UVJETA } from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { konfiguracija } from '../konfiguracija.js';
import { jeDopustenOrigin, type Okruzenje } from '../sigurnost/origin.js';
import {
  dohvatiBearerSesijskiToken,
  razrijesiSveSesijeZahtjeva,
} from './autentikacija.js';
import {
  stvoriAuthHandoff,
} from './auth-handoff.js';
import { zakljucajAuthPreglednik } from './auth-tok-preglednika.js';
import {
  dovrsiGoogleHandoff,
  GreskaGoogleHandoffa,
  jeAktivanGoogleCallback,
  obradiGoogleCallback,
} from './google-auth.js';
import {
  dohvatiHandoffToken,
  dohvatiPreglednikToken,
  obrisiHandoffKolacic,
  obrisiPendingKolacic,
  obrisiSesijskiKolacic,
  osigurajPreglednikToken,
  postaviHandoffKolacic,
  postaviPendingKolacic,
  postaviPreglednikKolacic,
  postaviSesijskiKolacic,
} from './kolacici.js';
import {
  odrediPrimarnuSesiju,
  opisSesijaZaLog,
  trebaUklonitiDrugiSesijskiKolacic,
} from './primarna-sesija.js';
import {
  jeSiguranPovratniPut,
  OAuthInicijalnaSesijaNevaljanaError,
  preuzmiOAuthTransakciju,
  stvoriOAuthTransakciju,
  zakljucajPreuzetuOAuthTransakciju,
} from './oauth-transakcije.js';
import {
  zakljucajInicijalnuSesiju,
} from './inicijalna-sesija.js';
import {
  GoogleOidcGreska,
  izgradiGoogleCallbackUrl,
  type GoogleOidcKlijent,
  type GoogleNamjera,
} from './google-oidc.js';
import type { OpcijeAuthRateLimita } from './rute.js';
import { posaljiPotvrduRegistracijeNaCekanju } from './registracija-potvrda-emaila.js';
import { objaviOpozivSesije } from './sesija-opozivi.js';
import {
  dohvatiAktivnuRegistracijuPoId,
  obnoviTokenAktivneRegistracijePreglednika,
  ponistiNeuspjeliPocetakRegistracije,
} from './registracije-na-cekanju.js';

const ShemaPocetka = z.object({
  namjera: z.enum(['prijava', 'registracija', 'povezivanje']),
  povratniPut: z
    .string()
    .min(1)
    .max(300)
    .refine(jeSiguranPovratniPut, 'Neispravan povratni put.')
    .default('/'),
  potvrdaDob16: z.boolean().optional(),
  prihvacamUvjete: z.boolean().optional(),
});

function emailOnboardingUkljucen(): boolean {
  return (
    process.env.EMAIL_ONBOARDING_OMOGUCEN
    ?? konfiguracija.EMAIL_ONBOARDING_OMOGUCEN
  ) === 'true';
}

const ShemaCallbacka = z
  .object({
    state: z.string().min(1),
    code: z.string().min(1).optional(),
    error: z.string().min(1).optional(),
  })
  .refine((podaci) => Boolean(podaci.code) !== Boolean(podaci.error), {
    message: 'OAuth odgovor nije potpun.',
  });

const ShemaHandoffa = z.object({
  lozinka: z.string().min(1).max(1024).optional(),
});

export interface OpcijeGoogleRute {
  omogucen: boolean;
  novaRegistracijaOmogucena: boolean;
  javnaAdresa: URL;
  okruzenje: Okruzenje;
  authRateLimit: OpcijeAuthRateLimita;
  dohvatiOidcKlijent: () => Promise<GoogleOidcKlijent>;
  naSesijaOpozvana?: (sesijaId: string) => void | Promise<void>;
  kontrolneTocke?: {
    prijeStvaranjaOAutha?: () => void | Promise<void>;
  };
}

function jeIstiOrigin(zahtjev: FastifyRequest, opcije: OpcijeGoogleRute): boolean {
  const origin = zahtjev.headers.origin;
  if (origin && !jeDopustenOrigin(opcije.okruzenje, origin, opcije.javnaAdresa.origin)) {
    return false;
  }
  const fetchSite = zahtjev.headers['sec-fetch-site'];
  return typeof fetchSite !== 'string' || fetchSite === 'same-origin';
}

function preusmjeriNaPovrat(
  odgovor: FastifyReply,
  povratniPut: string,
  greska = false,
  slanjeEmailaNepotvrdeno = false,
): FastifyReply {
  const put = new URL('/autentikacija/google', 'https://kaladont.local');
  put.searchParams.set('nastavak', povratniPut);
  if (greska) put.searchParams.set('greska', 'google-auth');
  if (slanjeEmailaNepotvrdeno) {
    put.searchParams.set('slanje', 'nepotvrdeno');
  }
  odgovor.header('Cache-Control', 'no-store');
  odgovor.header('Referrer-Policy', 'no-referrer');
  return odgovor.redirect(`${put.pathname}${put.search}`, 303);
}

async function stvoriFailureHandoff(
  oauth: NonNullable<Awaited<ReturnType<typeof preuzmiOAuthTransakciju>>>,
  preglednikToken: string,
): Promise<{ token: string; povratniPut: string } | null> {
  return baza.transaction(async (tx) => {
    await zakljucajAuthPreglednik(preglednikToken, tx);
    const binding = await zakljucajInicijalnuSesiju(oauth, tx);
    if (!binding) return null;

    if (!(await zakljucajPreuzetuOAuthTransakciju(oauth, preglednikToken, tx))) {
      return null;
    }
    const sada = new Date();

    const handoff = await stvoriAuthHandoff(
      {
        preglednikToken,
        tipIshoda: 'istekao_ili_neuspjesan',
        referencaVrsta: 'igrac',
        referencaId: binding.igracId,
        inicijalnaSesija: binding,
      },
      tx,
      sada,
    );
    return { token: handoff.token, povratniPut: oauth.povratniPut };
  });
}

export async function registrirajGoogleRute(
  app: FastifyInstance,
  opcije: OpcijeGoogleRute,
): Promise<void> {
  const ogranicenje = {
    max: opcije.authRateLimit.maxPokusaja ?? 10,
    timeWindow: opcije.authRateLimit.vremenskiProzor ?? '15 minutes',
  };

  const zahtijevajGoogleFlag = async (_zahtjev: FastifyRequest, odgovor: FastifyReply) => {
    if (!opcije.omogucen) {
      return odgovor.code(404).send({ ok: false, greska: 'Nije pronađeno.' });
    }
  };

  const zahtijevajIstiOrigin = async (zahtjev: FastifyRequest, odgovor: FastifyReply) => {
    if (!jeIstiOrigin(zahtjev, opcije)) {
      return odgovor.code(403).send({ ok: false, kod: 'NEVALJAN_ORIGIN', greska: 'Zahtjev nije dopušten.' });
    }
    if (!String(zahtjev.headers['content-type'] ?? '').startsWith('application/json')) {
      return odgovor.code(415).send({
        ok: false,
        kod: 'NEVALJAN_CONTENT_TYPE',
        greska: 'Zahtjev mora koristiti application/json.',
      });
    }
  };

  app.post(
    '/racuni/google/pocetak',
    {
      preHandler: [zahtijevajGoogleFlag, zahtijevajIstiOrigin],
      ...(opcije.authRateLimit.omogucen ? { config: { rateLimit: ogranicenje } } : {}),
    },
    async (zahtjev, odgovor) => {
      const parsed = ShemaPocetka.safeParse(zahtjev.body);
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravni Google auth podaci.' });
      }

      const bearer = dohvatiBearerSesijskiToken(zahtjev);
      const kolacic = zahtjev.cookies?.kaladont_sesija ?? null;
      const sesijeZahtjeva = await razrijesiSveSesijeZahtjeva(zahtjev);
      const identitet = odrediPrimarnuSesiju(sesijeZahtjeva, bearer);
      if (!identitet) {
        zahtjev.log.warn(
          {
            kod: 'SESIJA_ISTEKLA',
            ...opisSesijaZaLog(
              sesijeZahtjeva.map((zapis) => ({
                token: zapis.token,
                vrsta: zapis.igrac.vrsta,
              })),
              bearer,
              kolacic,
            ),
          },
          'Google start nema primarnu sesiju',
        );
        return odgovor.code(409).send({
          ok: false,
          kod: 'SESIJA_ISTEKLA',
          greska: 'Sesija više nije valjana. Osvježi stranicu i pokušaj ponovno.',
        });
      }

      const namjera = parsed.data.namjera as GoogleNamjera;
      const gostStart = identitet.igrac.vrsta === 'gost';
      if (
        (namjera === 'prijava' || namjera === 'registracija')
        && !gostStart
      ) {
        return odgovor.code(409).send({
          ok: false,
          kod: 'AKTIVAN_DRUGI_RACUN',
          greska: 'Za prijavu ili registraciju prvo se odjavi s trenutnog računa.',
        });
      }
      if (namjera === 'povezivanje' && gostStart) {
        return odgovor.code(401).send({
          ok: false,
          kod: 'POTREBNA_PRIJAVA',
          greska: 'Za povezivanje Google računa potrebna je prijava.',
        });
      }

      const traziPrihvat = namjera === 'registracija' && emailOnboardingUkljucen();
      if (
        traziPrihvat
        && (parsed.data.potvrdaDob16 !== true || parsed.data.prihvacamUvjete !== true)
      ) {
        return odgovor.code(400).send({
          ok: false,
          greska: 'Prihvati uvjete prije nastavka s Googleom.',
        });
      }

      const preglednikToken = osigurajPreglednikToken(zahtjev);
      const inicijalnaVrsta = gostStart ? 'gost' as const : 'registriran' as const;
      await opcije.kontrolneTocke?.prijeStvaranjaOAutha?.();
      let klijent: Awaited<ReturnType<NonNullable<typeof opcije.dohvatiOidcKlijent>>>;
      try {
        klijent = await opcije.dohvatiOidcKlijent();
      } catch (greska) {
        zahtjev.log.error(
          { kod: greska instanceof GoogleOidcGreska ? greska.kod : 'GOOGLE_NEPOZNATO' },
          'Google OIDC discovery nije uspio',
        );
        return odgovor.code(503).send({
          ok: false,
          kod: 'GOOGLE_NEDOSTUPAN',
          greska: 'Google prijava trenutačno nije dostupna.',
        });
      }
      let preusmjeriNa: URL | undefined;
      try {
        await stvoriOAuthTransakciju({
          preglednikToken,
          namjera,
          inicijalnaSesijaVrsta: inicijalnaVrsta,
          inicijalnaSesijaId: identitet.sesija.id,
          inicijalniIgracId: identitet.igrac.id,
          povratniPut: parsed.data.povratniPut,
          ...(traziPrihvat
            ? {
                potvrdaDob16: true,
                uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
                uvjetiPrihvaceniAt: new Date(),
              }
            : {}),
          prijeOpoziva: async (nacrt) => {
            preusmjeriNa = await klijent.izgradiAutorizacijskiUrl({
              stateToken: nacrt.stateToken,
              nonce: nacrt.nonce,
              pkceVerifier: nacrt.pkceVerifier,
              namjera,
            });
          },
        });
      } catch (greska) {
        if (greska instanceof OAuthInicijalnaSesijaNevaljanaError) {
          return odgovor.code(409).send({
            ok: false,
            kod: greska.kod,
            greska: greska.message,
          });
        }
        if (greska instanceof GoogleOidcGreska) {
          zahtjev.log.error(
            { kod: greska.kod },
            'Google OIDC autorizacijski URL nije uspio',
          );
          return odgovor.code(503).send({
            ok: false,
            kod: 'GOOGLE_NEDOSTUPAN',
            greska: 'Google prijava trenutačno nije dostupna.',
          });
        }
        throw greska;
      }
      if (!preusmjeriNa) {
        throw new Error('Google OIDC nije izradio autorizacijski URL.');
      }
      obrisiHandoffKolacic(odgovor);
      obrisiPendingKolacic(odgovor);
      postaviPreglednikKolacic(odgovor, preglednikToken);
      if (trebaUklonitiDrugiSesijskiKolacic(kolacic, identitet.token)) {
        obrisiSesijskiKolacic(odgovor);
        zahtjev.log.info(
          {
            kod: 'GOOGLE_POCETAK_KOLACIC_ODVOJEN',
            ...opisSesijaZaLog(
              sesijeZahtjeva.map((zapis) => ({
                token: zapis.token,
                vrsta: zapis.igrac.vrsta,
              })),
              bearer,
              kolacic,
            ),
          },
          'Google start nastavlja s Bearerom i uklanja drugi sesijski kolačić',
        );
      }
      odgovor.header('Cache-Control', 'no-store');
      return { ok: true, preusmjeriNa: preusmjeriNa.toString() };
    },
  );

  app.get<{ Querystring: { state?: string; code?: string; error?: string } }>(
    '/racuni/google/callback',
    { config: { rateLimit: opcije.authRateLimit.omogucen ? ogranicenje : false } },
    async (zahtjev, odgovor) => {
      const parsed = ShemaCallbacka.safeParse(zahtjev.query);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      odgovor.header('Cache-Control', 'no-store');
      odgovor.header('Referrer-Policy', 'no-referrer');
      if (!opcije.omogucen) {
        return odgovor.code(404).send({ ok: false, greska: 'Nije pronađeno.' });
      }
      if (!parsed.success || !preglednikToken) {
        return preusmjeriNaPovrat(odgovor, '/', true);
      }

      const { state, code } = parsed.data;
      const oauth = await preuzmiOAuthTransakciju({
        stateToken: state,
        preglednikToken,
      });
      if (!oauth) return preusmjeriNaPovrat(odgovor, '/', true);

      if (!code) {
        const neuspjeh = await stvoriFailureHandoff(oauth, preglednikToken);
        if (neuspjeh) postaviHandoffKolacic(odgovor, neuspjeh.token);
        if (neuspjeh) obrisiPendingKolacic(odgovor);
        return preusmjeriNaPovrat(odgovor, neuspjeh?.povratniPut ?? oauth.povratniPut, true);
      }

      let claims: Awaited<ReturnType<GoogleOidcKlijent['potvrdiPovratak']>>;
      try {
        const klijent = await opcije.dohvatiOidcKlijent();
        const callbackUrl = izgradiGoogleCallbackUrl(
          new URL(zahtjev.url, opcije.javnaAdresa),
          opcije.javnaAdresa,
        );
        claims = await klijent.potvrdiPovratak({
          stateToken: state,
          nonce: oauth.nonce,
          pkceVerifier: oauth.pkceVerifier,
          namjera: oauth.namjera as GoogleNamjera,
          callbackUrl,
        });
      } catch (greska) {
        const neuspjeh = await stvoriFailureHandoff(oauth, preglednikToken);
        if (neuspjeh) postaviHandoffKolacic(odgovor, neuspjeh.token);
        if (neuspjeh) obrisiPendingKolacic(odgovor);
        zahtjev.log.warn(
          { kod: greska instanceof GoogleOidcGreska ? greska.kod : 'GOOGLE_NEPOZNATO' },
          'Google OIDC callback nije potvrđen',
        );
        return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
      }

      const ishod = await obradiGoogleCallback({
        oauth,
        preglednikToken,
        claims,
        novaRegistracijaOmogucena: opcije.novaRegistracijaOmogucena,
      });
      if (!ishod) return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);

      if (!(await jeAktivanGoogleCallback({
        preglednikToken,
        handoffToken: ishod.handoffToken,
        tip: ishod.tip,
        pendingId: ishod.pendingId,
      }))) {
        return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
      }
      let slanjeEmailaNepotvrdeno = false;
      if (ishod.emailZaPotvrdu && ishod.potvrdaEmailToken) {
        const slanje = await posaljiPotvrduRegistracijeNaCekanju(
          app,
          ishod.emailZaPotvrdu,
          ishod.potvrdaEmailToken,
        );
        if (slanje === 'odbijeno') {
          if (ishod.pendingId) {
            const pending = await dohvatiAktivnuRegistracijuPoId(
              ishod.pendingId,
              preglednikToken,
            );
            if (pending) {
              const ponisteno = await ponistiNeuspjeliPocetakRegistracije(
                pending,
              );
              if (!ponisteno) {
                return preusmjeriNaPovrat(
                  odgovor,
                  oauth.povratniPut,
                  true,
                );
              }
            }
          }
          const neuspjeh = await stvoriFailureHandoff(oauth, preglednikToken);
          if (neuspjeh) {
            postaviHandoffKolacic(odgovor, neuspjeh.token);
            obrisiPendingKolacic(odgovor);
          }
          return preusmjeriNaPovrat(
            odgovor,
            neuspjeh?.povratniPut ?? oauth.povratniPut,
            true,
          );
        }
        if (slanje === 'nepotvrdeno') {
          slanjeEmailaNepotvrdeno = true;
          zahtjev.log.warn(
            { registracijaId: ishod.pendingId },
            'Ishod slanja Google pending potvrde nije potvrđen',
          );
        }
      }
      if (!(await jeAktivanGoogleCallback({
        preglednikToken,
        handoffToken: ishod.handoffToken,
        tip: ishod.tip,
        pendingId: ishod.pendingId,
      }))) {
        return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
      }
      let svjeziPendingToken: string | null = null;
      if (ishod.pendingId) {
        const obnovljen = await obnoviTokenAktivneRegistracijePreglednika(
          preglednikToken,
          ishod.pendingId,
        );
        if (!obnovljen || obnovljen.red.id !== ishod.pendingId) {
          return preusmjeriNaPovrat(odgovor, oauth.povratniPut, true);
        }
        svjeziPendingToken = obnovljen.token;
      }
      postaviHandoffKolacic(odgovor, ishod.handoffToken);
      if (svjeziPendingToken) {
        postaviPendingKolacic(odgovor, svjeziPendingToken);
      } else {
        obrisiPendingKolacic(odgovor);
      }
      return preusmjeriNaPovrat(
        odgovor,
        oauth.povratniPut,
        ishod.tip === 'istekao_ili_neuspjesan',
        slanjeEmailaNepotvrdeno,
      );
    },
  );

  app.post(
    '/racuni/auth/handoff',
    {
      preHandler: [zahtijevajGoogleFlag, zahtijevajIstiOrigin],
      ...(opcije.authRateLimit.omogucen ? { config: { rateLimit: ogranicenje } } : {}),
    },
    async (zahtjev, odgovor) => {
      odgovor.header('Cache-Control', 'no-store');
      odgovor.header('Referrer-Policy', 'no-referrer');
      const parsed = ShemaHandoffa.safeParse(zahtjev.body ?? {});
      if (!parsed.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravni handoff zahtjev.' });
      }
      const handoffToken = dohvatiHandoffToken(zahtjev);
      const preglednikToken = dohvatiPreglednikToken(zahtjev);
      if (!handoffToken || !preglednikToken) {
        return odgovor.code(400).send({ ok: false, greska: 'Handoff više nije valjan.' });
      }

      const aktivneSesije = await razrijesiSveSesijeZahtjeva(zahtjev);
      let rezultat: Awaited<ReturnType<typeof dovrsiGoogleHandoff>>;
      try {
        rezultat = await dovrsiGoogleHandoff({
          handoffToken,
          preglednikToken,
          trenutniSesijskiTokeni: aktivneSesije.map(({ token }) => token),
          lozinka: parsed.data.lozinka,
        });
      } catch (greska) {
        if (greska instanceof GreskaGoogleHandoffa) {
          if (
            greska.kod !== 'LOZINKA_POTREBNA'
            && greska.kod !== 'LOZINKA_NEISPRAVNA'
          ) {
            obrisiHandoffKolacic(odgovor);
          }
          return odgovor.code(greska.httpStatus).send({
            ok: false,
            kod: greska.kod,
            greska: greska.message,
          });
        }
        throw greska;
      }

      obrisiHandoffKolacic(odgovor);
      if (rezultat.opozvanaSesijaId) {
        objaviOpozivSesije(rezultat.opozvanaSesijaId);
        try {
          await opcije.naSesijaOpozvana?.(rezultat.opozvanaSesijaId);
        } catch {
          zahtjev.log.error(
            {
              kod: 'GOOGLE_SESSION_SOCKET_OPPOZIV',
              sesijaId: rezultat.opozvanaSesijaId,
            },
            'Google auth je uspješan, ali opoziv stare Socket.IO sesije nije uspio',
          );
        }
      }
      if (rezultat.sesija) {
        postaviSesijskiKolacic(odgovor, rezultat.sesija.token);
        return {
          ok: true,
          tip: rezultat.tip,
          sesijskiToken: rezultat.sesija.token,
        };
      }
      return { ok: true, tip: rezultat.tip };
    },
  );
}
