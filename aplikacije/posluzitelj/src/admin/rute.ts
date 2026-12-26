/**
 * Fastify admin rute - prijave grešaka i administracija rječnika (zamjenjuje privremeni
 * ADMIN_TAJNI_KLJUC iz Faze 4.5 pravom sesijskom provjerom, vidi racuni/autentikacija.ts).
 */
import type { FastifyInstance } from 'fastify';
import { desc, eq, and, isNotNull } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import {
  MAKSIMALNA_DULJINA_NAPOMENE_PRIJAVE,
  normalizirajNapomenuPrijave,
  SVE_VRSTE_RIJECI,
  type PregledNadzora,
  type StupanjRijeci,
  type VrstaRijeci,
} from 'zajednicko';
import type { RjecnikUMemoriji } from '../rjecnik/ucitaj.js';
import {
  dodajRijec,
  deaktivirajRijec,
  vratiRijec,
  NevaljanaRijecError,
  popisNstandardnihAktivnihRijeci,
  deaktivirajNstandardneRijeci,
  frekvencijaIzTieraRijetkosti,
  RAZLOG_RUCNOG_DODAVANJA,
  type TierRijetkostiRucno,
} from '../rjecnik/administracija.js';
import {
  pregledGrupneIzmjene,
  potvrdiGrupnoDodavanje,
  potvrdiGrupnoUklanjanje,
} from '../rjecnik/grupne-izmjene.js';
import {
  dodajUSigurniSkup,
  popisSigurnihPocetnihRijeci,
  ukloniIzSigurnogSkupa,
} from '../rjecnik/sigurni-skup.js';
import { igraci, prijave, prijaveIgraca, rijeci, izmjeneRjecnika } from '../baza/shema.js';
import { baza } from '../baza/klijent.js';
import { zahtijevajAdmina, type ZahtjevSIgracem } from '../racuni/autentikacija.js';
import { dovrsiTop10NakonBrisanja } from '../racuni/brisanje.js';
import {
  odbaciPrijavuIgraca,
  odbaciPrijavuRijeci,
  potvrdiIspravakRjecnika,
  potvrdiUklanjanjeRacuna,
} from '../dostignuca/potvrde-prijava.js';
import { emitirajNovostiDostignuca } from '../dostignuca/obavijesti.js';
import { izracunajStatistikuCekanja } from './statistika-cekanja.js';
import { ShemaKonfiguracijeBota, type KonfiguracijaBota } from '../bot/konfiguracija-bota.js';
import { SukobRevizijeBotova, type ZapisPostavkiBotova } from '../bot/trajne-postavke.js';
import {
  agregirajPocetneRijeci,
  danasZagrebIso,
  dohvatiIncidentPoId,
  listajRaneIncidente,
  rasponOdDoZagreb,
  type KontekstOtvaranjaAnalitike,
} from '../analitika/otvaranja.js';
import { agregirajDnevneIgre } from '../analitika/igre.js';
import { agregirajStatistikuTutoriala } from '../analitika/tutorial.js';
import { agregirajAktivnostIgraca } from '../analitika/igraci.js';
import { agregirajPartije } from '../analitika/partije.js';
import { agregirajCekanje } from '../analitika/cekanje.js';
import { agregirajBotove } from '../analitika/botovi.js';
import { agregirajGamifikaciju } from '../analitika/gamifikacija.js';
import { dohvatiGlobalnuOstvarenost, serijalizirajGlobalnuOstvarenost } from '../dostignuca/globalna-ostvarenost.js';
import { dohvatiStatusAnalitike } from '../analitika/status.js';
import {
  agregirajIzazove,
  izazoviAgregatUCsv,
  type VrstaRacunaIzazovAnalitike,
} from '../izazovi/analitika.js';
import { ID_OVI_IZAZOVA } from 'zajednicko';
import {
  NemaObjasnjenjaRijeciError,
  NepoznataRijecObjasnjenjaError,
  NevaljanaRijecObjasnjenjaError,
  obrisiAdminObjasnjenjeRijeci,
  popisAdminObjasnjenjaRijeci,
  spremiAdminObjasnjenjeRijeci,
} from '../ljestvice/objasnjenja-rijeci.js';

/** Živi brojači iz memorije procesa; nisu trajni i vrijede od zadnjeg pokretanja. */
export interface ZivoStanjeBotova {
  fond: { ukupno: number; slobodni: number; rezervirani: number; uPartiji: number; iscrpljenja: number };
  bot: { planirano: number; odigranihRijeci: number; namjernihPropusta: number; bezRijeci: number; zastarjelo: number; tehnickeGreske: number; dobrovoljniKa: number; prisilniKa: number; propustPrimljenogKa: number };
  trening: { aktivni: number; zapoceti: number; odbijeni: number; neuspjeli: number };
  zastavice: { trening: boolean; botoviDvoboj: boolean; botoviTroboj: boolean; botoviCetveroboj: boolean };
}

async function uskladiRjecnikNakonGrupnogDodavanja(
  rjecnik: RjecnikUMemoriji,
  rijeci: readonly string[],
): Promise<void> {
  for (const rijec of rijeci) {
    await uskladiRjecnikNakonUbaci(rjecnik, rijec);
  }
}

async function uskladiRjecnikNakonUbaci(rjecnik: RjecnikUMemoriji, rijecUlaz: string): Promise<void> {
  const rijec = rijecUlaz.normalize('NFC').trim().toLowerCase();
  const [redak] = await baza
    .select({
      rijec: rijeci.rijec,
      prvaDva: rijeci.prvaDva,
      vrste: rijeci.vrste,
      grupe: rijeci.grupe,
      frekvencija: rijeci.frekvencija,
      aktivna: rijeci.aktivna,
    })
    .from(rijeci)
    .where(eq(rijeci.rijec, rijec))
    .limit(1);
  if (!redak || !redak.aktivna) {
    rjecnik.primijeniUklanjanje(rijec);
    await rjecnik.obnoviPoolove();
    return;
  }
  rjecnik.primijeniUbaci({
    rijec: redak.rijec,
    prvaDva: redak.prvaDva,
    vrste: redak.vrste as typeof SVE_VRSTE_RIJECI[number][],
    grupe: redak.grupe,
    frekvencija: redak.frekvencija,
  });
  await rjecnik.obnoviPoolove();
}

const ShemaRijec = z.object({ rijec: z.string().min(2), razlog: z.string().min(1) });
const ShemaDodajRijec = z.object({
  rijec: z.string().min(2),
  vrsta: z.enum(SVE_VRSTE_RIJECI as [string, ...string[]]),
  lema: z.string().min(2).optional(),
  razlog: z.string().min(1).optional(),
  tierRijetkosti: z.enum(['ucestala', 'rijetka', 'srednje_rijetka', 'jako_rijetka']).optional(),
  frekvencija: z.number().int().nonnegative().optional(),
});
const ShemaSigurnaRijec = z.object({ rijec: z.string().min(2) });
const ShemaRijesiPrijavu = z.object({
  status: z.enum(['pregledana', 'rijesena']),
  napomenaAdmina: z.string().optional(),
});
const ShemaNapomenaPrijave = z.object({
  napomena: z.string().max(MAKSIMALNA_DULJINA_NAPOMENE_PRIJAVE).optional(),
});
const ShemaDodajPrijavljenuRijec = ShemaNapomenaPrijave.extend({
  tierRijetkosti: z.enum(['ucestala', 'rijetka', 'srednje_rijetka', 'jako_rijetka']).optional(),
  frekvencija: z.number().int().nonnegative().optional(),
});
const ShemaGrupnoUklanjanje = ShemaNapomenaPrijave.extend({
  otisak: z.string().regex(/^[a-f0-9]{64}$/i),
  kljucOperacije: z.string().min(1).max(128),
  razlog: z.string().min(1).max(500).optional(),
});
const ShemaRucnoGrupnoUklanjanje = ShemaGrupnoUklanjanje.extend({
  rijec: z.string().min(2),
  razlog: z.string().min(1).max(500),
});

const ShemaTierRijetkosti = z.enum(['ucestala', 'rijetka', 'srednje_rijetka', 'jako_rijetka']);

const ShemaOblikGrupnogDodavanja = z.object({
  rijec: z.string().min(2),
  tierRijetkosti: ShemaTierRijetkosti.optional(),
});

const ShemaGrupnoDodavanjeTijelo = z.object({
  izvornaRijec: z.string().min(2).optional(),
  vrsta: z.enum(SVE_VRSTE_RIJECI as [string, ...string[]]),
  lema: z.string().min(2),
  stupanj: z.enum(['poz', 'komp', 'sup']).optional(),
  tierRijetkosti: ShemaTierRijetkosti.optional(),
  dodatniOblici: z.array(ShemaOblikGrupnogDodavanja).default([]),
});

const ShemaGrupnoDodavanjePotvrda = ShemaGrupnoDodavanjeTijelo.extend({
  otisak: z.string().regex(/^[a-f0-9]{64}$/i),
  kljucOperacije: z.string().min(1).max(128),
  potvrdiPreklapanja: z.boolean().optional(),
  razlog: z.string().min(1).max(500).optional(),
}).merge(ShemaNapomenaPrijave);

const ShemaRucnoGrupnoDodavanje = ShemaGrupnoDodavanjePotvrda.extend({
  razlog: z.string().min(1).max(500),
});

function napomenaIzTijela(tijelo: unknown): string | undefined {
  const parsirano = ShemaNapomenaPrijave.safeParse(tijelo ?? {});
  if (!parsirano.success) return undefined;
  return normalizirajNapomenuPrijave(parsirano.data.napomena);
}

function mapirajUlazGrupnogDodavanja(data: z.infer<typeof ShemaGrupnoDodavanjeTijelo>) {
  const izvorna = data.izvornaRijec ?? data.lema;
  return {
    izvornaRijec: izvorna,
    vrsta: data.vrsta as VrstaRijeci,
    lema: data.lema,
    stupanj: data.stupanj as StupanjRijeci | undefined,
    tierIzvora: data.tierRijetkosti as TierRijetkostiRucno | undefined,
    dodatniOblici: data.dodatniOblici.map((o) => ({
      rijec: o.rijec,
      tier: o.tierRijetkosti as TierRijetkostiRucno | undefined,
    })),
  };
}

async function poslijeGrupnogDodavanja(
  rjecnik: RjecnikUMemoriji,
  promijenjene: readonly string[],
  nadopuni: (() => number) | null,
): Promise<void> {
  if (promijenjene.length > 0) {
    await uskladiRjecnikNakonGrupnogDodavanja(rjecnik, promijenjene);
    nadopuni?.();
  }
}

export async function registrirajAdminRute(
  app: FastifyInstance,
  rjecnik: RjecnikUMemoriji,
  dohvatiZivoStanje: () => ZivoStanjeBotova | null = () => null,
  nadzor?: { pregled: () => PregledNadzora; probnaObavijest: () => Promise<boolean> },
  postavke?: { pregled: () => ZapisPostavkiBotova; zadano: KonfiguracijaBota; brziRazvojDopusten: boolean; pregledBotova?: () => unknown; promijeniAktivacijuBota?: (igracId: string, aktivan: boolean, adminId: string) => Promise<{ aktivan: boolean; dovrsavaIgru: boolean } | null>; stvoriBotove?: (broj: number, tip: 'imenovani' | 'gost', adminId: string) => Promise<{ stvoreno: { igracId: string; kljucSeeda: string; nadimak: string; tip: 'imenovani' | 'gost' }[]; postojalo: number; aktivnoPrije: number; aktivnoPoslije: number }>; spremi: (konfiguracija: KonfiguracijaBota, revizija: number, adminId: string) => Promise<ZapisPostavkiBotova> },
  nadopuniPotroseneGrupe: (() => number) | null = null,
): Promise<void> {
  app.post('/admin/botovi', { preHandler: zahtijevajAdmina, config: { rateLimit: { max: 3, timeWindow: '1 minute' } } }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!postavke?.stvoriBotove) return odgovor.code(503).send({ ok: false, greska: 'Stvaranje botova nije dostupno.' });
    const ulaz = z.object({ broj: z.number().int().min(1).max(30), tip: z.literal('imenovani') }).strict().safeParse(zahtjev.body);
    if (!ulaz.success) return odgovor.code(400).send({ ok: false, greska: 'Odaberi 1–30 imenovanih botova. Gost-botovi više nisu dopušteni.' });
    try {
      const rezultat = await postavke.stvoriBotove(ulaz.data.broj, ulaz.data.tip, (zahtjev as ZahtjevSIgracem).igrac!.id);
      return { ok: true, ...rezultat };
    } catch (pogreska) {
      if (pogreska instanceof Error && /Fond može imati najviše|Nema slobodnog nadimka/.test(pogreska.message)) return odgovor.code(409).send({ ok: false, greska: pogreska.message });
      throw pogreska;
    }
  });
  app.put<{ Params: { igracId: string } }>('/admin/botovi/:igracId/aktivacija', { preHandler: zahtijevajAdmina, config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!postavke?.promijeniAktivacijuBota) return odgovor.code(503).send({ ok: false, greska: 'Upravljanje botovima nije dostupno.' });
    const ulaz = z.object({ aktivan: z.boolean() }).strict().safeParse(zahtjev.body);
    if (!z.string().uuid().safeParse(zahtjev.params.igracId).success || !ulaz.success) return odgovor.code(400).send({ ok: false, greska: 'Nevaljani podaci aktivacije bota.' });
    const admin = (zahtjev as ZahtjevSIgracem).igrac!;
    let rezultat: { aktivan: boolean; dovrsavaIgru: boolean } | null;
    try { rezultat = await postavke.promijeniAktivacijuBota(zahtjev.params.igracId, ulaz.data.aktivan, admin.id); }
    catch (pogreska) {
      if (pogreska instanceof Error && pogreska.message.startsWith('Fond je dosegnuo limit')) return odgovor.code(409).send({ ok: false, greska: pogreska.message });
      throw pogreska;
    }
    if (!rezultat) return odgovor.code(404).send({ ok: false, greska: 'Bot nije pronađen.' });
    return { ok: true, ...rezultat };
  });
  app.get('/admin/botovi/pregled', { preHandler: zahtijevajAdmina }, async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!postavke?.pregledBotova) return odgovor.code(503).send({ ok: false, greska: 'Pregled botova nije dostupan.' });
    return postavke.pregledBotova();
  });
  app.get('/admin/botovi/postavke', { preHandler: zahtijevajAdmina }, async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!postavke) return odgovor.code(503).send({ ok: false, greska: 'Postavke botova nisu dostupne.' });
    return { ok: true, ...postavke.pregled(), zadano: postavke.zadano, brziRazvojDopusten: postavke.brziRazvojDopusten };
  });
  app.put('/admin/botovi/postavke', { preHandler: zahtijevajAdmina, config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!postavke) return odgovor.code(503).send({ ok: false, greska: 'Postavke botova nisu dostupne.' });
    const podaci = z.object({ revizija: z.number().int().min(0).max(1_999_999_999), konfiguracija: ShemaKonfiguracijeBota }).strict().safeParse(zahtjev.body);
    if (!podaci.success) return odgovor.code(400).send({ ok: false, greska: 'Nevaljane postavke botova.', polja: podaci.error.issues.map((stavka) => ({ putanja: stavka.path.join('.'), poruka: stavka.message })) });
    if (podaci.data.konfiguracija.brziRazvoj && !postavke.brziRazvojDopusten) return odgovor.code(400).send({ ok: false, greska: 'Brzi razvoj dopušten je samo u razvojnom okruženju.' });
    try {
      const zapis = await postavke.spremi(podaci.data.konfiguracija, podaci.data.revizija, (zahtjev as ZahtjevSIgracem).igrac!.id);
      return { ok: true, ...zapis };
    } catch (greska) {
      if (greska instanceof SukobRevizijeBotova) return odgovor.code(409).send({ ok: false, greska: greska.message });
      if (greska instanceof Error && greska.message.startsWith('Aktivni fond')) return odgovor.code(400).send({ ok: false, greska: greska.message });
      throw greska;
    }
  });
  app.get('/admin/statistike/posluzitelj', { preHandler: zahtijevajAdmina }, async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!nadzor) return odgovor.code(503).send({ ok: false, greska: 'Nadzor nije dostupan.' });
    return nadzor.pregled();
  });
  app.post('/admin/nadzor/probna-obavijest', { preHandler: zahtijevajAdmina, config: { rateLimit: { max: 1, timeWindow: '1 minute' } } }, async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    if (!nadzor || !nadzor.pregled().emailOmogucen) return odgovor.code(409).send({ ok: false, greska: 'Email alarmi nisu uključeni.' });
    try {
      const prihvaceno = await nadzor.probnaObavijest();
      if (!prihvaceno) return odgovor.code(502).send({ ok: false, greska: 'Mail servis nije prihvatio obavijest.' });
      return { ok: true, poruka: 'Mail servis je prihvatio obavijest. Provjeri inbox.' };
    } catch {
      return odgovor.code(429).send({ ok: false, greska: 'Pričekaj minutu prije ponovnog slanja.' });
    }
  });
  app.get<{ Querystring: { dani?: string } }>(
    '/admin/statistike/cekanje',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const dani = Number(zahtjev.query.dani ?? 7);
      if (!Number.isInteger(dani) || dani < 1 || dani > 90) {
        return odgovor.code(400).send({ ok: false, greska: 'Razdoblje mora biti od 1 do 90 dana.' });
      }
      const statistika = await izracunajStatistikuCekanja(dani);
      return { ok: true, ...statistika, zivo: dohvatiZivoStanje() };
    },
  );

  app.get<{ Querystring: { status?: string; tip?: string } }>(
    '/admin/prijave',
    { preHandler: zahtijevajAdmina },
    async (zahtjev) => {
      const status = (zahtjev.query.status as 'nova' | 'pregledana' | 'rijesena' | undefined) ?? 'nova';
      const tip = zahtjev.query.tip as 'za_brisanje' | 'za_dodavanje' | undefined;
      const uvjeti = [eq(prijave.status, status)];
      if (tip === 'za_brisanje' || tip === 'za_dodavanje') uvjeti.push(eq(prijave.tip, tip));
      const retci = await baza
        .select({
          id: prijave.id,
          tip: prijave.tip,
          rijec: prijave.rijec,
          status: prijave.status,
          vrijeme: prijave.vrijeme,
          partijaId: prijave.partijaId,
        })
        .from(prijave)
        .where(and(...uvjeti))
        .orderBy(desc(prijave.vrijeme))
        .limit(200);
      return { ok: true, prijave: retci };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave/:id/rijesi',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const rezultat = ShemaRijesiPrijavu.safeParse(zahtjev.body);
      if (!rezultat.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravni podaci.' });
      }
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      await baza
        .update(prijave)
        .set({
          status: rezultat.data.status,
          napomenaAdmina: rezultat.data.napomenaAdmina ?? null,
          rijesioId: admin.id,
        })
        .where(eq(prijave.id, Number(zahtjev.params.id)));
      return { ok: true };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave/:id/dismiss',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      const rezultat = await odbaciPrijavuRijeci({
        prijavaId: Number(zahtjev.params.id),
        adminId: admin.id,
        napomena: napomenaIzTijela(zahtjev.body),
      });
      if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
      return { ok: true };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave/:id/pregled-dodavanja',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const tijelo = ShemaGrupnoDodavanjeTijelo.safeParse(zahtjev.body ?? {});
      if (!tijelo.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravno tijelo za pregled dodavanja.' });
      }
      const rezultat = await pregledGrupneIzmjene({
        smjer: 'dodaj',
        prijavaId: Number(zahtjev.params.id),
        ...mapirajUlazGrupnogDodavanja(tijelo.data),
      });
      if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
      return { ok: true, pregled: rezultat.pregled };
    },
  );

  app.get<{ Params: { id: string } }>(
    '/admin/prijave/:id/pregled-uklanjanja',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const rezultat = await pregledGrupneIzmjene({
        smjer: 'ukloni',
        prijavaId: Number(zahtjev.params.id),
      });
      if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
      return { ok: true, pregled: rezultat.pregled };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave/:id/obrisi-rijec',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      const grupno = ShemaGrupnoUklanjanje.safeParse(zahtjev.body ?? {});
      const rezultat = await potvrdiIspravakRjecnika({
        prijavaId: Number(zahtjev.params.id),
        adminId: admin.id,
        smjer: 'deaktiviraj',
        napomena: napomenaIzTijela(zahtjev.body),
        otisak: grupno.success ? grupno.data.otisak : undefined,
        kljucOperacije: grupno.success ? grupno.data.kljucOperacije : undefined,
      });
      if (!rezultat.ok) {
        return odgovor.code(rezultat.status).send({
          ok: false,
          greska: rezultat.greska,
          kod: rezultat.kod,
          pregled: rezultat.pregled,
        });
      }
      if (rezultat.promjena === 'deaktivirana' && rezultat.deaktivirane?.length) {
        rjecnik.primijeniUklanjanja(rezultat.deaktivirane);
        await rjecnik.obnoviPoolove();
      }
      for (const stavka of rezultat.obavijesti) emitirajNovostiDostignuca(stavka.igracId, stavka.obavijesti);
      return {
        ok: true,
        brojRijeci: rjecnik.brojRijeci(),
        brojPromjena: rezultat.brojPromjena ?? 0,
        deaktivirane: rezultat.deaktivirane ?? [],
      };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave/:id/dodaj-rijec',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const parsirano = ShemaDodajPrijavljenuRijec.safeParse(zahtjev.body ?? {});
      if (!parsirano.success) {
        return odgovor.code(400).send({
          ok: false,
          greska: 'Neispravno tijelo: opcionalni "tierRijetkosti", "frekvencija" ili "napomena".',
        });
      }
      const grupno = ShemaGrupnoDodavanjePotvrda.safeParse(zahtjev.body ?? {});
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      const rezultat = await potvrdiIspravakRjecnika({
        prijavaId: Number(zahtjev.params.id),
        adminId: admin.id,
        smjer: 'dodaj',
        napomena: normalizirajNapomenuPrijave(parsirano.data.napomena),
        frekvencija:
          parsirano.data.frekvencija ??
          frekvencijaIzTieraRijetkosti(parsirano.data.tierRijetkosti as TierRijetkostiRucno | undefined),
        grupno: grupno.success
          ? {
              ...mapirajUlazGrupnogDodavanja(grupno.data),
              otisak: grupno.data.otisak,
              kljucOperacije: grupno.data.kljucOperacije,
              potvrdiPreklapanja: grupno.data.potvrdiPreklapanja,
            }
          : undefined,
      });
      if (!rezultat.ok) {
        return odgovor.code(rezultat.status).send({
          ok: false,
          greska: rezultat.greska,
          kod: rezultat.kod,
          pregled: rezultat.pregled,
        });
      }
      if (rezultat.promijenjene?.length) {
        await poslijeGrupnogDodavanja(rjecnik, rezultat.promijenjene, nadopuniPotroseneGrupe);
      } else if (rezultat.promjena === 'dodana' || rezultat.promjena === 'reaktivirana') {
        await uskladiRjecnikNakonUbaci(rjecnik, rezultat.rijec);
        nadopuniPotroseneGrupe?.();
      }
      for (const stavka of rezultat.obavijesti) emitirajNovostiDostignuca(stavka.igracId, stavka.obavijesti);
      return {
        ok: true,
        brojRijeci: rjecnik.brojRijeci(),
        brojPromjena: rezultat.brojPromjena ?? 0,
        promijenjene: rezultat.promijenjene ?? [],
      };
    },
  );

  app.get<{ Querystring: { status?: string } }>('/admin/prijave-igraca', { preHandler: zahtijevajAdmina }, async (zahtjev) => {
    const status = (zahtjev.query.status as 'nova' | 'pregledana' | 'rijesena' | undefined) ?? 'nova';
    const prijavljeni = alias(igraci, 'prijavljeni_igrac');
    const retci = await baza
      .select({
        id: prijaveIgraca.id,
        partijaId: prijaveIgraca.partijaId,
        prijavljeniIgracId: prijaveIgraca.prijavljeniIgracId,
        nadimak: prijavljeni.nadimak,
        razlog: prijaveIgraca.razlog,
        status: prijaveIgraca.status,
        vrijeme: prijaveIgraca.vrijeme,
      })
      .from(prijaveIgraca)
      .innerJoin(prijavljeni, eq(prijaveIgraca.prijavljeniIgracId, prijavljeni.id))
      .where(eq(prijaveIgraca.status, status))
      .orderBy(desc(prijaveIgraca.vrijeme))
      .limit(200);
    return { ok: true, prijave: retci };
  });

  app.post<{ Params: { id: string } }>(
    '/admin/prijave-igraca/:id/rijesi',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const rezultat = ShemaRijesiPrijavu.safeParse(zahtjev.body);
      if (!rezultat.success) return odgovor.code(400).send({ ok: false, greska: 'Neispravni podaci.' });
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      await baza.update(prijaveIgraca).set({
        status: rezultat.data.status,
        napomenaAdmina: rezultat.data.napomenaAdmina ?? null,
        rijesioId: admin.id,
      }).where(eq(prijaveIgraca.id, Number(zahtjev.params.id)));
      return { ok: true };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave-igraca/:id/dismiss',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      const rezultat = await odbaciPrijavuIgraca({
        prijavaId: Number(zahtjev.params.id),
        adminId: admin.id,
        napomena: napomenaIzTijela(zahtjev.body),
      });
      if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
      return { ok: true };
    },
  );

  app.post<{ Params: { id: string } }>(
    '/admin/prijave-igraca/:id/obrisi-racun',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const admin = (zahtjev as ZahtjevSIgracem).igrac!;
      const rezultat = await potvrdiUklanjanjeRacuna({
        prijavaId: Number(zahtjev.params.id),
        adminId: admin.id,
        napomena: napomenaIzTijela(zahtjev.body),
      });
      if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
      if (rezultat.osvjeziLjestvicu && rezultat.top10OpazenoU) {
        await dovrsiTop10NakonBrisanja();
      }
      for (const stavka of rezultat.obavijesti) emitirajNovostiDostignuca(stavka.igracId, stavka.obavijesti);
      return { ok: true, ishod: rezultat.ishod };
    },
  );

  app.post('/admin/rjecnik/pregled-dodavanja', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    const tijelo = ShemaGrupnoDodavanjeTijelo.safeParse(zahtjev.body ?? {});
    if (!tijelo.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Neispravno tijelo za pregled dodavanja.' });
    }
    const rezultat = await pregledGrupneIzmjene({
      smjer: 'dodaj',
      ...mapirajUlazGrupnogDodavanja(tijelo.data),
    });
    if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
    return { ok: true, pregled: rezultat.pregled };
  });

  app.post('/admin/rjecnik/dodaj', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    const admin = (zahtjev as ZahtjevSIgracem).igrac!;
    const grupno = ShemaRucnoGrupnoDodavanje.safeParse(zahtjev.body);
    if (grupno.success) {
      const ulaz = mapirajUlazGrupnogDodavanja(grupno.data);
      const rezultat = await potvrdiGrupnoDodavanje({
        adminId: admin.id,
        otisak: grupno.data.otisak,
        kljucOperacije: grupno.data.kljucOperacije,
        potvrdiPreklapanja: grupno.data.potvrdiPreklapanja ?? false,
        razlog: grupno.data.razlog,
        napomena: normalizirajNapomenuPrijave(grupno.data.napomena),
        ...ulaz,
      });
      if (!rezultat.ok) {
        return odgovor.code(rezultat.status).send({
          ok: false,
          greska: rezultat.greska,
          kod: rezultat.kod,
          pregled: rezultat.pregled,
        });
      }
      await poslijeGrupnogDodavanja(rjecnik, rezultat.ishod.promijenjene, nadopuniPotroseneGrupe);
      return {
        ok: true,
        brojRijeci: rjecnik.brojRijeci(),
        brojPromjena: rezultat.ishod.brojPromjena,
        promijenjene: rezultat.ishod.promijenjene,
      };
    }

    const rezultat = ShemaDodajRijec.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor
        .code(400)
        .send({ ok: false, greska: 'Polja "rijec" i "vrsta" su obavezna, ili puni grupni payload s otiskom.' });
    }
    // Jednooblični klijent: bez otiska — `dodajRijec` (bez auto-preklapanja / bez operacija cachea).
    const razlog = rezultat.data.razlog?.trim() || RAZLOG_RUCNOG_DODAVANJA;
    const frekvencija =
      rezultat.data.frekvencija ??
      frekvencijaIzTieraRijetkosti(rezultat.data.tierRijetkosti as TierRijetkostiRucno | undefined);
    try {
      await dodajRijec(
        rezultat.data.rijec,
        razlog,
        admin.id,
        rezultat.data.vrsta as (typeof SVE_VRSTE_RIJECI)[number],
        rezultat.data.lema,
        undefined,
        undefined,
        frekvencija,
      );
      await uskladiRjecnikNakonUbaci(rjecnik, rezultat.data.rijec);
      nadopuniPotroseneGrupe?.();
      return { ok: true, brojRijeci: rjecnik.brojRijeci() };
    } catch (greska) {
      if (greska instanceof NevaljanaRijecError) {
        return odgovor.code(400).send({ ok: false, greska: greska.message });
      }
      throw greska;
    }
  });

  app.get('/admin/rjecnik/sigurni-skup', { preHandler: zahtijevajAdmina }, async () => {
    const popis = await popisSigurnihPocetnihRijeci();
    return { ok: true, ukupno: popis.length, rijeci: popis };
  });

  app.post('/admin/rjecnik/sigurni-skup', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    const rezultat = ShemaSigurnaRijec.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Polje "rijec" je obavezno.' });
    }
    const admin = (zahtjev as ZahtjevSIgracem).igrac!;
    try {
      const ishod = await dodajUSigurniSkup(rezultat.data.rijec, admin.id);
      if (ishod.promjena === 'dodana') rjecnik.dodajUSigurniSkupMemoriju(ishod.rijec);
      return { ok: true, promjena: ishod.promjena, rijec: ishod.rijec, ukupno: rjecnik.popisSigurnihPocetnih().length };
    } catch (greska) {
      if (greska instanceof NevaljanaRijecError) {
        return odgovor.code(400).send({ ok: false, greska: greska.message });
      }
      throw greska;
    }
  });

  app.delete<{ Params: { rijec: string } }>(
    '/admin/rjecnik/sigurni-skup/:rijec',
    { preHandler: zahtijevajAdmina },
    async (zahtjev) => {
      const ishod = await ukloniIzSigurnogSkupa(zahtjev.params.rijec);
      if (ishod.promjena === 'uklonjena') rjecnik.ukloniIzSigurnogSkupaMemoriju(ishod.rijec);
      return {
        ok: true,
        promjena: ishod.promjena,
        rijec: ishod.rijec,
        uSkupu: rjecnik.jeUSigurnomSkupu(ishod.rijec),
        ukupno: rjecnik.popisSigurnihPocetnih().length,
      };
    },
  );

  app.get<{ Querystring: { rijec?: string } }>(
    '/admin/rjecnik/pregled-uklanjanja',
    { preHandler: zahtijevajAdmina },
    async (zahtjev, odgovor) => {
      const rijec = zahtjev.query.rijec?.trim();
      if (!rijec || rijec.length < 2) {
        return odgovor.code(400).send({ ok: false, greska: 'Query "rijec" je obavezan.' });
      }
      const rezultat = await pregledGrupneIzmjene({ smjer: 'ukloni', rijec });
      if (!rezultat.ok) return odgovor.code(rezultat.status).send({ ok: false, greska: rezultat.greska });
      return { ok: true, pregled: rezultat.pregled };
    },
  );

  app.post('/admin/rjecnik/deaktiviraj', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    const admin = (zahtjev as ZahtjevSIgracem).igrac!;
    const grupno = ShemaRucnoGrupnoUklanjanje.safeParse(zahtjev.body);
    if (grupno.success) {
      const rezultat = await potvrdiGrupnoUklanjanje({
        adminId: admin.id,
        otisak: grupno.data.otisak,
        kljucOperacije: grupno.data.kljucOperacije,
        rijec: grupno.data.rijec,
        razlog: grupno.data.razlog,
        napomena: normalizirajNapomenuPrijave(grupno.data.napomena),
      });
      if (!rezultat.ok) {
        return odgovor.code(rezultat.status).send({
          ok: false,
          greska: rezultat.greska,
          kod: rezultat.kod,
          pregled: rezultat.pregled,
        });
      }
      if (rezultat.ishod.deaktivirane.length > 0) {
        rjecnik.primijeniUklanjanja(rezultat.ishod.deaktivirane);
        await rjecnik.obnoviPoolove();
      }
      for (const stavka of rezultat.obavijesti) emitirajNovostiDostignuca(stavka.igracId, stavka.obavijesti);
      return {
        ok: true,
        brojRijeci: rjecnik.brojRijeci(),
        brojPromjena: rezultat.ishod.brojPromjena,
        deaktivirane: rezultat.ishod.deaktivirane,
      };
    }

    // Stari jednooblični klijent: ako bi obuhvat bio >1, traži novi pregled.
    const jednostavno = ShemaRijec.safeParse(zahtjev.body);
    if (!jednostavno.success) {
      return odgovor.code(400).send({
        ok: false,
        greska: 'Polja "rijec" i "razlog" su obavezna (ili otisak + kljucOperacije za grupno uklanjanje).',
      });
    }
    const pregledRez = await pregledGrupneIzmjene({ smjer: 'ukloni', rijec: jednostavno.data.rijec });
    if (!pregledRez.ok) return odgovor.code(pregledRez.status).send({ ok: false, greska: pregledRez.greska });
    const pregledUklanjanja = pregledRez.pregled;
    if (pregledUklanjanja.smjer !== 'ukloni') {
      return odgovor.code(500).send({ ok: false, greska: 'Neočekivani tip pregleda.' });
    }
    if (pregledUklanjanja.brojAktivnih > 1) {
      return odgovor.code(409).send({
        ok: false,
        greska: 'Potreban je pregled grupnog uklanjanja.',
        kod: 'zastarjeli_pregled',
        pregled: pregledUklanjanja,
      });
    }
    try {
      const ishod = await deaktivirajRijec(
        jednostavno.data.rijec,
        jednostavno.data.razlog,
        admin.id,
      );
      if (ishod.promjena === 'deaktivirana') {
        rjecnik.primijeniUklanjanja([ishod.rijec]);
        await rjecnik.obnoviPoolove();
      }
      return {
        ok: true,
        brojRijeci: rjecnik.brojRijeci(),
        brojPromjena: ishod.promjena === 'deaktivirana' ? 1 : 0,
        deaktivirane: ishod.promjena === 'deaktivirana' ? [ishod.rijec] : [],
      };
    } catch (greska) {
      if (greska instanceof NevaljanaRijecError) {
        return odgovor.code(400).send({ ok: false, greska: greska.message });
      }
      throw greska;
    }
  });

  app.post('/admin/rjecnik/vrati', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    const rezultat = ShemaRijec.safeParse(zahtjev.body);
    if (!rezultat.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Polja "rijec" i "razlog" su obavezna.' });
    }
    const admin = (zahtjev as ZahtjevSIgracem).igrac!;
    try {
      await vratiRijec(rezultat.data.rijec, rezultat.data.razlog, admin.id);
      await uskladiRjecnikNakonUbaci(rjecnik, rezultat.data.rijec);
      return { ok: true, brojRijeci: rjecnik.brojRijeci() };
    } catch (greska) {
      if (greska instanceof NevaljanaRijecError) {
        return odgovor.code(400).send({ ok: false, greska: greska.message });
      }
      throw greska;
    }
  });

  app.get('/admin/rjecnik/ciscenje-nstandardnih', { preHandler: zahtijevajAdmina }, async () => {
    const popis = await popisNstandardnihAktivnihRijeci();
    return { ok: true, ukupno: popis.length, rijeci: popis };
  });

  app.post('/admin/rjecnik/ciscenje-nstandardnih', { preHandler: zahtijevajAdmina }, async (zahtjev) => {
    const admin = (zahtjev as ZahtjevSIgracem).igrac!;
    const { deaktivirano } = await deaktivirajNstandardneRijeci(admin.id);
    if (deaktivirano > 0) await rjecnik.ponovoUcitaj();
    return { ok: true, deaktivirano, brojRijeci: rjecnik.brojRijeci() };
  });

  app.get('/admin/rjecnik/rucno-dodano', { preHandler: zahtijevajAdmina }, async () => {
    const retci = await baza
      .select()
      .from(izmjeneRjecnika)
      .where(isNotNull(izmjeneRjecnika.adminId))
      .orderBy(desc(izmjeneRjecnika.vrijeme))
      .limit(500);
    return { ok: true, izmjene: retci };
  });

  app.get<{ Params: { rijec: string } }>(
    '/admin/rjecnik/rijec/:rijec',
    { preHandler: zahtijevajAdmina },
    async (zahtjev) => {
      const trazena = zahtjev.params.rijec.toLowerCase();
      const [word] = await baza.select().from(rijeci).where(eq(rijeci.rijec, trazena)).limit(1);
      if (!word) {
        return { ok: true, rijec: null, nastavci: [], prethodnici: [], izmjene: [] };
      }

      const [nastavci, prethodnici, izmjene] = await Promise.all([
        baza
          .select()
          .from(rijeci)
          .where(and(eq(rijeci.prvaDva, word.zadnjaDva), eq(rijeci.aktivna, true)))
          .limit(20),
        baza
          .select()
          .from(rijeci)
          .where(and(eq(rijeci.zadnjaDva, word.prvaDva), eq(rijeci.aktivna, true)))
          .limit(20),
        baza
          .select()
          .from(izmjeneRjecnika)
          .where(eq(izmjeneRjecnika.rijec, trazena))
          .orderBy(desc(izmjeneRjecnika.vrijeme))
          .limit(50),
      ]);

      return { ok: true, rijec: word, nastavci, prethodnici, izmjene };
    },
  );

  const ShemaFilteraAnalitike = z.object({
    od: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    do: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    kontekst: z.enum(['javna', 'privatna', 'trening', 'izazov']).optional(),
    stranica: z.coerce.number().int().min(1).max(1000).optional(),
  });

  function parsirajFilterAnalitike(query: unknown):
    | { ok: true; od: string; do: string; kontekst?: KontekstOtvaranjaAnalitike; stranica: number; raspon: { od: Date; do: Date } }
    | { ok: false; greska: string } {
    const parsed = ShemaFilteraAnalitike.safeParse(query);
    if (!parsed.success) return { ok: false, greska: 'Neispravni filteri analitike.' };
    const danas = danasZagrebIso();
    const doDan = parsed.data.do ?? danas;
    const odDan = parsed.data.od ?? (() => {
      const bazaDatuma = new Date(`${doDan}T12:00:00.000Z`);
      bazaDatuma.setUTCDate(bazaDatuma.getUTCDate() - 6);
      return bazaDatuma.toISOString().slice(0, 10);
    })();
    if (odDan > doDan) return { ok: false, greska: 'Datum od ne smije biti nakon datuma do.' };
    const raspon = rasponOdDoZagreb(odDan, doDan);
    const rasponDana = Math.round((raspon.do.getTime() - raspon.od.getTime()) / 86_400_000);
    if (rasponDana > 90) return { ok: false, greska: 'Raspon smije biti najviše 90 dana.' };
    return {
      ok: true,
      od: odDan,
      do: doDan,
      kontekst: parsed.data.kontekst,
      stranica: parsed.data.stranica ?? 1,
      raspon,
    };
  }

  app.get('/admin/analitika/pocetne-rijeci', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const agregat = await agregirajPocetneRijeci({
      od: filter.raspon.od,
      do: filter.raspon.do,
      kontekst: filter.kontekst,
    });
    return {
      ok: true,
      od: filter.od,
      do: filter.do,
      kontekst: filter.kontekst ?? null,
      posjecenost: 'Posjećenost još nije uključena',
      ...agregat,
    };
  });

  app.get('/admin/analitika/incidenti', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const lista = await listajRaneIncidente({
      od: filter.raspon.od,
      do: filter.raspon.do,
      kontekst: filter.kontekst,
      stranica: filter.stranica,
      poStranici: 50,
    });
    return { ok: true, od: filter.od, do: filter.do, kontekst: filter.kontekst ?? null, ...lista };
  });

  app.get<{ Params: { id: string } }>('/admin/analitika/incidenti/:id', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const id = z.string().uuid().safeParse(zahtjev.params.id);
    if (!id.success) return odgovor.code(400).send({ ok: false, greska: 'Neispravan ID incidenta.' });
    const incident = await dohvatiIncidentPoId(id.data);
    if (!incident) return odgovor.code(404).send({ ok: false, greska: 'Incident nije pronađen.' });
    return { ok: true, incident };
  });

  app.get('/admin/analitika/dnevno', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const dnevno = await agregirajDnevneIgre({
      odDan: filter.od,
      doDan: filter.do,
      kontekst: filter.kontekst,
    });
    return {
      ok: true,
      od: filter.od,
      do: filter.do,
      kontekst: filter.kontekst ?? null,
      ...dnevno,
    };
  });

  app.get('/admin/analitika/igraci', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const agregat = await agregirajAktivnostIgraca({
      odDan: filter.od,
      doDan: filter.do,
      kontekst: filter.kontekst,
    });
    return {
      ok: true,
      ...agregat,
    };
  });

  app.get('/admin/analitika/partije', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const agregat = await agregirajPartije({
      odDan: filter.od,
      doDan: filter.do,
      kontekst: filter.kontekst,
    });
    return {
      ok: true,
      ...agregat,
    };
  });

  app.get('/admin/analitika/cekanje', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    // Čekaonica postoji samo za javni red; drugi konteksti su N/A na UI.
    if (filter.kontekst && filter.kontekst !== 'javna') {
      return {
        ok: true,
        dostupno: false,
        razlog: 'Čekaonica vrijedi samo za javnu Brzu igru.',
        od: filter.od,
        do: filter.do,
        kontekst: filter.kontekst,
      };
    }
    const agregat = await agregirajCekanje({
      odDan: filter.od,
      doDan: filter.do,
    });
    return {
      ok: true,
      dostupno: true,
      kontekst: filter.kontekst ?? null,
      ...agregat,
    };
  });

  app.get('/admin/analitika/botovi', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const agregat = await agregirajBotove({
      odDan: filter.od,
      doDan: filter.do,
      kontekst: filter.kontekst,
    });
    return { ok: true, ...agregat };
  });

  app.get('/admin/analitika/gamifikacija', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const [agregat, snimka] = await Promise.all([
      agregirajGamifikaciju({
        odDan: filter.od,
        doDan: filter.do,
        kontekst: filter.kontekst,
      }),
      dohvatiGlobalnuOstvarenost(),
    ]);
    return {
      ok: true,
      ...agregat,
      globalnaOstvarenost: snimka
        ? {
          nazivnik: snimka.nazivnik,
          izracunatoU: new Date(snimka.izracunatoU).toISOString(),
          redovi: serijalizirajGlobalnuOstvarenost(snimka),
        }
        : null,
    };
  });

  app.get('/admin/analitika/tutorial', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterAnalitike(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const sazetak = await agregirajStatistikuTutoriala({ odDan: filter.od, doDan: filter.do });
    return { ok: true, od: filter.od, do: filter.do, ...sazetak };
  });

  app.get('/admin/analitika/status', { preHandler: zahtijevajAdmina }, async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const status = await dohvatiStatusAnalitike();
    return { ok: true, ...status };
  });

  const ShemaFilteraIzazova = z.object({
    od: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    do: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    challengeId: z.enum(ID_OVI_IZAZOVA).optional(),
    definitionVersion: z.coerce.number().int().min(1).max(10_000).optional(),
    accountTypeAtStart: z.enum(['gost', 'registriran']).optional(),
    botProfileVersion: z.coerce.number().int().min(0).max(10_000).optional(),
    turnDurationMs: z.coerce.number().int().positive().optional(),
  });

  function parsirajFilterIzazova(query: unknown):
    | {
      ok: true;
      od: string;
      do: string;
      challengeId?: string;
      definitionVersion?: number;
      accountTypeAtStart?: VrstaRacunaIzazovAnalitike;
      botProfileVersion?: number;
      turnDurationMs?: number;
    }
    | { ok: false; greska: string } {
    const parsed = ShemaFilteraIzazova.safeParse(query);
    if (!parsed.success) return { ok: false, greska: 'Neispravni filteri Izazova.' };
    const bazni = parsirajFilterAnalitike({
      od: parsed.data.od,
      do: parsed.data.do,
    });
    if (!bazni.ok) return bazni;
    return {
      ok: true,
      od: bazni.od,
      do: bazni.do,
      challengeId: parsed.data.challengeId,
      definitionVersion: parsed.data.definitionVersion,
      accountTypeAtStart: parsed.data.accountTypeAtStart,
      botProfileVersion: parsed.data.botProfileVersion,
      turnDurationMs: parsed.data.turnDurationMs,
    };
  }

  app.get('/admin/analitika/izazovi', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterIzazova(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const agregat = await agregirajIzazove({
      odDan: filter.od,
      doDan: filter.do,
      challengeId: filter.challengeId,
      definitionVersion: filter.definitionVersion,
      accountTypeAtStart: filter.accountTypeAtStart,
      botProfileVersion: filter.botProfileVersion,
      turnDurationMs: filter.turnDurationMs,
    });
    return { ok: true, ...agregat };
  });

  app.get('/admin/analitika/izazovi.csv', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const filter = parsirajFilterIzazova(zahtjev.query);
    if (!filter.ok) return odgovor.code(400).send({ ok: false, greska: filter.greska });
    const agregat = await agregirajIzazove({
      odDan: filter.od,
      doDan: filter.do,
      challengeId: filter.challengeId,
      definitionVersion: filter.definitionVersion,
      accountTypeAtStart: filter.accountTypeAtStart,
      botProfileVersion: filter.botProfileVersion,
      turnDurationMs: filter.turnDurationMs,
    });
    const csv = izazoviAgregatUCsv(agregat);
    odgovor.header('Content-Type', 'text/csv; charset=utf-8');
    odgovor.header(
      'Content-Disposition',
      `attachment; filename="izazovi-${filter.od}_${filter.do}.csv"`,
    );
    return odgovor.send(csv);
  });

  app.get('/admin/najopasnije-objasnjenja', { preHandler: zahtijevajAdmina }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const upit = zahtjev.query as { filter?: string; q?: string };
    const rijeci = await popisAdminObjasnjenjaRijeci({ filter: upit.filter, q: upit.q });
    return { ok: true, rijeci };
  });

  app.put<{ Params: { rijec: string } }>(
    '/admin/najopasnije-objasnjenja/:rijec',
    { preHandler: zahtijevajAdmina, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (zahtjev, odgovor) => {
      odgovor.header('Cache-Control', 'no-store');
      const tijelo = z.object({ objasnjenje: z.string() }).strict().safeParse(zahtjev.body);
      if (!tijelo.success) {
        return odgovor.code(400).send({ ok: false, greska: 'Pošalji tekst objašnjenja.' });
      }
      try {
        const stavka = await spremiAdminObjasnjenjeRijeci({
          rijecSirova: decodeURIComponent(zahtjev.params.rijec),
          objasnjenjeSirovo: tijelo.data.objasnjenje,
          adminId: (zahtjev as ZahtjevSIgracem).igrac!.id,
        });
        return { ok: true, stavka };
      } catch (greska) {
        if (greska instanceof NevaljanaRijecObjasnjenjaError || greska instanceof NepoznataRijecObjasnjenjaError) {
          return odgovor.code(400).send({ ok: false, greska: greska.message });
        }
        throw greska;
      }
    },
  );

  app.delete<{ Params: { rijec: string } }>(
    '/admin/najopasnije-objasnjenja/:rijec',
    { preHandler: zahtijevajAdmina, config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (zahtjev, odgovor) => {
      odgovor.header('Cache-Control', 'no-store');
      try {
        await obrisiAdminObjasnjenjeRijeci(decodeURIComponent(zahtjev.params.rijec));
        return { ok: true };
      } catch (greska) {
        if (greska instanceof NevaljanaRijecObjasnjenjaError) {
          return odgovor.code(400).send({ ok: false, greska: greska.message });
        }
        if (greska instanceof NemaObjasnjenjaRijeciError) {
          return odgovor.code(404).send({ ok: false, greska: greska.message });
        }
        throw greska;
      }
    },
  );
}
