import { hash as argonHash } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { AKTUALNA_VERZIJA_UVJETA } from 'zajednicko';
import { baza } from '../src/baza/klijent.js';
import { igraci, sesije } from '../src/baza/shema.js';
import { dohvatiTestneEmaile, postaviTestniEmailUmasnik } from '../src/email.js';
import { poveziProviderIdentitet } from '../src/racuni/provider-identiteti.js';
import { izdajSesiju } from '../src/racuni/sesije.js';
import { stvoriGoogleOidcKlijent } from '../src/racuni/google-oidc.js';
import { izgradiPosluzitelj } from '../src/server.js';
import { stvoriMockGoogleOidc } from './pomocnici/mock-google-oidc.js';

if (process.env.NODE_ENV !== 'test') {
  throw new Error('E2E poslužitelj dopušten je samo u testnom okruženju.');
}

postaviTestniEmailUmasnik();
const mockGoogle = await stvoriMockGoogleOidc();
const googleKlijent = await stvoriGoogleOidcKlijent({
  issuerUrl: new URL(mockGoogle.issuer),
  javnaAdresa: new URL(process.env.JAVNA_ADRESA ?? 'http://127.0.0.1:5174'),
  clientId: mockGoogle.clientId,
  clientSecret: mockGoogle.clientSecret,
  dopustiHttpSamoZaTest: true,
  timeoutSekundi: 5,
});

function registrirajE2ERute(app: FastifyInstance): void {
  app.get<{ Querystring: { email?: string } }>('/api/__e2e/emaili', async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const email = zahtjev.query.email?.trim().toLowerCase() ?? '';
    return {
      ok: true,
      emaili: dohvatiTestneEmaile()
        .filter((poruka) => !email || poruka.prima === email)
        .map(({ prima, predmet, tekst, kontekst }) => ({
          prima,
          predmet,
          tekst,
          kontekst,
        })),
    };
  });

  app.post<{
    Body: {
      autorizacijskiUrl?: string;
      claims?: Record<string, unknown>;
    };
  }>('/api/__e2e/google-kod', async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!zahtjev.body?.autorizacijskiUrl) {
      return odgovor.code(400).send({
        ok: false,
        greska: 'Nedostaje autorizacijska adresa.',
      });
    }
    let autorizacijskiUrl: URL;
    try {
      autorizacijskiUrl = new URL(zahtjev.body.autorizacijskiUrl);
    } catch {
      return odgovor.code(400).send({
        ok: false,
        greska: 'Neispravna autorizacijska adresa.',
      });
    }
    if (autorizacijskiUrl.origin !== new URL(mockGoogle.issuer).origin) {
      return odgovor.code(400).send({
        ok: false,
        greska: 'Nevaljani mock OIDC origin.',
      });
    }
    const code = mockGoogle.dodajKod(autorizacijskiUrl, zahtjev.body.claims ?? {});
    return {
      ok: true,
      code,
      state: autorizacijskiUrl.searchParams.get('state'),
    };
  });

  app.post<{
    Body: {
      email?: string;
      lozinka?: string;
      nadimak?: string;
      googleSubject?: string;
      emailPotvrdjen?: boolean;
      googleOnly?: boolean;
      nedavnaGoogleProvjera?: boolean;
    };
  }>('/api/__e2e/registrirani-racun', async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const email = zahtjev.body?.email?.trim().toLowerCase();
    const lozinka = zahtjev.body?.lozinka;
    const nadimak = zahtjev.body?.nadimak?.trim();
    if (
      !email
      || !lozinka
      || !nadimak
      || (zahtjev.body.googleOnly && !zahtjev.body.googleSubject)
    ) {
      return odgovor.code(400).send({
        ok: false,
        greska: 'Nedostaju podaci testnog računa.',
      });
    }
    const [igrac] = await baza
      .insert(igraci)
      .values({
        id: randomUUID(),
        vrsta: 'registriran',
        upravljac: 'covjek',
        email,
        lozinkaHash: zahtjev.body.googleOnly ? null : await argonHash(lozinka),
        emailPotvrdjen: zahtjev.body.emailPotvrdjen !== false,
        potvrdaDob16: true,
        uvjetiVerzija: AKTUALNA_VERZIJA_UVJETA,
        uvjetiPrihvaceniAt: new Date(),
        nadimak,
      })
      .returning({ id: igraci.id });
    if (!igrac) throw new Error('E2E račun nije stvoren.');
    if (zahtjev.body.googleSubject) {
      await poveziProviderIdentitet(igrac.id, 'google', zahtjev.body.googleSubject);
    }
    const sesija = await izdajSesiju(igrac.id);
    if (zahtjev.body.nedavnaGoogleProvjera) {
      await baza
        .update(sesije)
        .set({ googleReauthAt: new Date() })
        .where(eq(sesije.id, sesija.sesijaId));
    }
    return {
      ok: true,
      igracId: igrac.id,
      email,
      sesijskiToken: sesija.token,
    };
  });
}

const { app, zaustavi } = await izgradiPosluzitelj({
  googleOidc: {
    omogucen: true,
    novaRegistracijaOmogucena: true,
    stvoriKlijent: async () => googleKlijent,
  },
  authRateLimit: { omogucen: false },
  prijeReady: registrirajE2ERute,
});

await app.listen({ port: 3001, host: '127.0.0.1' });

const zatvori = async (): Promise<void> => {
  await zaustavi();
  await mockGoogle.zatvori();
};

process.once('SIGTERM', () => {
  void zatvori().finally(() => process.exit(0));
});
process.once('SIGINT', () => {
  void zatvori().finally(() => process.exit(0));
});
