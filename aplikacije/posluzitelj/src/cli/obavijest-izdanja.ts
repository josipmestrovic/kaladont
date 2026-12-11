import { readFileSync } from 'node:fs';
import pino from 'pino';
import { and, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import { zatvoriBazu, baza } from '../baza/klijent.js';
import { igraci, obavijestiIzdanjaPoslane } from '../baza/shema.js';
import { konfiguracija } from '../konfiguracija.js';
import { pokusajPoslatiEmail, porukaNovogIzdanja } from '../email.js';
import { izdajTokenOdjaveIzdanja } from '../racuni/tokeni.js';
import {
  izdanjeZaOznaku,
  posaljiObavijestIzdanja,
  type KandidatObavijesti,
  type ZapisIzdanja,
} from '../racuni/obavijest-izdanja.js';

interface Opcije {
  oznaka: string;
  datoteka: string | null;
  stdin: boolean;
  suho: boolean;
  primatelj: string | null;
}

export function procitajOpcije(argumenti: readonly string[]): Opcije {
  const vrijednost = (ime: string) => argumenti.find((a) => a.startsWith(`${ime}=`))?.slice(ime.length + 1) ?? '';
  return {
    oznaka: vrijednost('--oznaka'),
    datoteka: vrijednost('--datoteka') || null,
    stdin: argumenti.includes('--stdin'),
    suho: argumenti.includes('--suho'),
    primatelj: vrijednost('--primatelj').trim().toLowerCase() || null,
  };
}

async function kandidati(oznaka: string): Promise<KandidatObavijesti[]> {
  const poslani = await baza
    .select({ igracId: obavijestiIzdanjaPoslane.igracId })
    .from(obavijestiIzdanjaPoslane)
    .where(eq(obavijestiIzdanjaPoslane.oznaka, oznaka));
  const poslaniId = new Set(poslani.map((red) => red.igracId));
  const redovi = await baza
    .select({
      id: igraci.id,
      email: igraci.email,
      vrsta: igraci.vrsta,
      upravljac: igraci.upravljac,
      emailPotvrdjen: igraci.emailPotvrdjen,
      obrisanAt: igraci.obrisanAt,
      obavijestiIzdanja: igraci.obavijestiIzdanja,
    })
    .from(igraci)
    .where(and(
      inArray(igraci.vrsta, ['registriran', 'admin']),
      eq(igraci.upravljac, 'covjek'),
      eq(igraci.emailPotvrdjen, true),
      isNotNull(igraci.email),
      isNull(igraci.obrisanAt),
    ));
  return redovi.map((red) => ({
    id: red.id,
    email: red.email,
    vrsta: red.vrsta,
    upravljac: red.upravljac,
    emailPotvrdjen: red.emailPotvrdjen,
    obrisan: red.obrisanAt != null,
    primaObavijesti: red.obavijestiIzdanja,
    vecPoslano: poslaniId.has(red.id),
  }));
}

async function glavno(): Promise<void> {
  const opcije = procitajOpcije(process.argv.slice(2));
  if (!opcije.oznaka || (!opcije.datoteka && !opcije.stdin)) {
    throw new Error('Potrebni su --oznaka=vYYYY.MM.DD i --datoteka=izdanja.json ili --stdin.');
  }
  const sirovo = opcije.stdin ? readFileSync(0, 'utf8') : readFileSync(opcije.datoteka!, 'utf8');
  const zapisi = JSON.parse(sirovo) as ZapisIzdanja[];
  const izdanje = izdanjeZaOznaku(zapisi, opcije.oznaka);
  if (!izdanje) throw new Error(`Oznaka ${opcije.oznaka} nije u datoteci izdanja.`);

  const smijeSve = konfiguracija.EMAIL_OBAVIJEST_IZDANJA_OMOGUCENA === 'true';
  if (!opcije.suho && !opcije.primatelj && !smijeSve) {
    console.log('Slanje obavijesti o izdanju je ugašeno (EMAIL_OBAVIJEST_IZDANJA_OMOGUCENA=false).');
    return;
  }

  const log = pino({ level: 'info' });
  const svi = await kandidati(opcije.oznaka);
  const odabrani = opcije.primatelj
    ? svi.filter((kandidat) => kandidat.email === opcije.primatelj)
    : svi;
  const javna = konfiguracija.JAVNA_ADRESA.replace(/\/+$/, '');
  const izvjestaj = await posaljiObavijestIzdanja({
    kandidati: odabrani,
    suho: opcije.suho,
    pauzaMs: 1_000,
    cekaj: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    poslji: async (email) => {
      const kandidat = odabrani.find((red) => red.email === email);
      const tokenOdjave = kandidat ? izdajTokenOdjaveIzdanja(kandidat.id) : '';
      const poveznicaOdjave = tokenOdjave
        ? `${javna}/odjava-izdanja?token=${encodeURIComponent(tokenOdjave)}`
        : `${javna}/postavke`;
      const poruka = porukaNovogIzdanja({
        naslov: izdanje.naslov,
        datumHr: izdanje.datumHr,
        stavke: izdanje.stavke,
        poveznicaNovosti: `${javna}/novosti#${izdanje.sidro}`,
        poveznicaOdjave,
      });
      if (tokenOdjave) {
        const jedanKlik = `${javna}/api/racuni/odjava-izdanja?token=${encodeURIComponent(tokenOdjave)}`;
        poruka.zaglavlja = {
          'List-Unsubscribe': `<${jedanKlik}>`,
          'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
        };
      }
      const poslano = await pokusajPoslatiEmail(log, email, poruka, 'izdanje');
      return poslano ? 'poslano' : 'odbijeno';
    },
    oznaciPoslano: async (igracId) => {
      await baza.insert(obavijestiIzdanjaPoslane).values({
        oznaka: opcije.oznaka,
        igracId,
      }).onConflictDoNothing();
    },
  });
  console.log(JSON.stringify({
    oznaka: opcije.oznaka,
    poslano: izvjestaj.poslano,
    odbijeno: izvjestaj.odbijeno,
    preskoceno: izvjestaj.preskoceno,
    suho: izvjestaj.suho,
  }));
}

const pokrenutIzravno = process.argv[1]?.includes('obavijest-izdanja');
if (pokrenutIzravno) {
  glavno()
    .catch((greska: unknown) => {
      console.error(greska instanceof Error ? greska.message : 'Obavijest o izdanju nije uspjela.');
      process.exitCode = 1;
    })
    .finally(() => zatvoriBazu());
}
