import type { FastifyInstance } from 'fastify';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  jeNapredakMetrika,
  kanonskiModLjestvice,
  kanonskoJavnoRazdobljeLjestvice,
  METRIKE_LJESTVICA,
  minimumIgaraZaMetriku,
  minimumPrihvacenihPotezaZaRazdoblje,
  PRIKAZI_LJESTVICA,
  prozorOkoMjesta,
  RAZDOBLJA_JAVNIH_LJESTVICA,
  RAZDOBLJA_LJESTVICA,
  VELICINA_PRIKAZA_LJESTVICE,
  type MetrikaLjestvice,
  type MetrikaNapretkaLjestvice,
  type MetrikaVremenskaLjestvice,
  type OdgovorLjestvice,
  type PozicijaNaLjestvici,
  type RazdobljeJavneLjestvice,
  type RedakLjestvice,
} from 'zajednicko';
import { baza } from '../baza/klijent.js';
import { igraci } from '../baza/shema.js';
import { konfiguracija } from '../konfiguracija.js';
import { hashSlikeAvatara } from '../avatar/hash.js';
import { pokusajIdentifikaciju, type ZahtjevSIgracem } from '../racuni/autentikacija.js';
import { odgovorNajopasnijihRijeci } from './najopasnije-rijeci.js';
import { dopuniObjasnjenjaNajopasnijih } from './objasnjenja-rijeci.js';
import { izgradiOdgovorSazetkaLjestvice } from './sazetak.js';
import { dohvatiPoredak, obuhvatiRazdoblja, pozicijaIgraca, type Poredak, type StavkaPoretka } from './servis.js';
import { dohvatiPoredakNapretka, pozicijaNapretka } from './servis-napredak.js';

const ShemaUpitaLjestvice = z.object({
  // Stari 4p i nepoznati mod padaju na Dvoboj; Troboj ostaje zaseban.
  mod: z.enum(['cetiri_igraca', 'dva_igraca', 'tri_igraca']).default('dva_igraca'),
  metrika: z.enum(METRIKE_LJESTVICA).default('prosjek_bodova'),
  razdoblje: z.enum(RAZDOBLJA_LJESTVICA).optional(),
  prikaz: z.enum(PRIKAZI_LJESTVICA).default('top'),
});

function uRedak(stavka: StavkaPoretka, mojId: string | null): RedakLjestvice {
  return {
    mjesto: stavka.mjesto!,
    igracId: stavka.igracId,
    nadimak: stavka.nadimak,
    jeJavanProfil: stavka.jeJavanProfil,
    jeJa: stavka.igracId === mojId,
    odigraneIgre: stavka.odigraneIgre,
    vrijednost: stavka.vrijednost,
    avatarId: stavka.avatarId,
    avatarConfig: stavka.avatarConfig,
    avatarSlikaHash: hashSlikeAvatara(stavka.avatarConfig),
    avatarRevision: stavka.avatarRevision,
  };
}

function izreziPrikaz(
  poredak: Poredak,
  prikaz: 'top' | 'oko_mene',
  mojaPozicija: PozicijaNaLjestvici,
  mojId: string | null,
): { redci: RedakLjestvice[]; mojRedak: RedakLjestvice | null } {
  const prozor = prikaz === 'oko_mene' && mojaPozicija.mjesto !== null
    ? prozorOkoMjesta(mojaPozicija.mjesto, poredak.rangirani.length)
    : { od: 1, do: VELICINA_PRIKAZA_LJESTVICE };
  const redci = poredak.rangirani.slice(prozor.od - 1, prozor.do).map((stavka) => uRedak(stavka, mojId));
  let mojRedak: RedakLjestvice | null = null;
  if (mojId && mojaPozicija.status === 'rangiran' && mojaPozicija.mjesto !== null) {
    const vlastita = poredak.poIgracu.get(mojId);
    if (vlastita?.mjesto !== null && vlastita?.mjesto !== undefined) {
      mojRedak = uRedak(vlastita, mojId);
    }
  }
  return { redci, mojRedak };
}

/** Obrisan račun i bot nemaju javni rang, čak i ako su ostali u starom poretku. */
export async function igracIzvanJavneLjestvice(igracId: string): Promise<boolean> {
  const redovi = await baza
    .select({ upravljac: igraci.upravljac, obrisanAt: igraci.obrisanAt })
    .from(igraci)
    .where(and(eq(igraci.id, igracId), isNull(igraci.obrisanAt)))
    .limit(1);
  const igrac = redovi[0];
  return !igrac || igrac.upravljac !== 'covjek';
}

export async function registrirajLjestviceRute(app: FastifyInstance): Promise<void> {
  app.get('/ljestvice', { preHandler: pokusajIdentifikaciju }, async (zahtjev, odgovor) => {
    const upit = ShemaUpitaLjestvice.safeParse(zahtjev.query);
    if (!upit.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Neispravni parametri ljestvice.' });
    }
    const metrika = upit.data.metrika as MetrikaLjestvice;
    const prikaz = upit.data.prikaz;
    const mojId = (zahtjev as ZahtjevSIgracem).igrac?.id ?? null;
    const sada = new Date();

    if (jeNapredakMetrika(metrika)) {
      if (upit.data.razdoblje !== undefined) {
        // Kumulativne metrike ne primaju vremenski filter — zanemari ili odbij?
        // Dokument: ne forsirati razdoblje; zanemarujemo radi kompatibilnosti deep linkova.
      }
      const poredak = await dohvatiPoredakNapretka(metrika as MetrikaNapretkaLjestvice, sada);
      const mojaPozicija = pozicijaNapretka(poredak, mojId);
      const { redci, mojRedak } = izreziPrikaz(poredak, prikaz, mojaPozicija, mojId);
      const tijelo: OdgovorLjestvice = {
        ok: true,
        vrstaOdgovora: 'napredak',
        metrika: metrika as MetrikaNapretkaLjestvice,
        prikaz,
        opisObuhvata: 'Ukupni napredak · Svi podržani modovi',
        redci,
        mojRedak,
        mojaPozicija,
        izracunatoU: sada.toISOString(),
      };
      void odgovor.header('cache-control', 'private, no-store');
      return tijelo;
    }

    const razdoblje = kanonskoJavnoRazdobljeLjestvice(upit.data.razdoblje);
    const vremenska = metrika as MetrikaVremenskaLjestvice;
    const mod = kanonskiModLjestvice(upit.data.mod);
    const obuhvati = obuhvatiRazdoblja(sada, new Date(konfiguracija.LJESTVICE_POCETAK));

    const poretci = new Map<RazdobljeJavneLjestvice, Poredak>();
    await Promise.all(RAZDOBLJA_JAVNIH_LJESTVICA.map(async (vrsta) => {
      const obuhvat = obuhvati[vrsta];
      if (obuhvat.zakljucano) return;
      poretci.set(vrsta, await dohvatiPoredak(mod, vremenska, vrsta, obuhvat.od, obuhvat.doUpita, sada));
    }));

    const pozicijePoRazdobljima = Object.fromEntries(RAZDOBLJA_JAVNIH_LJESTVICA.map((vrsta) => {
      const poredak = poretci.get(vrsta);
      const pozicija: PozicijaNaLjestvici = poredak
        ? pozicijaIgraca(poredak, mojId)
        : {
          status: 'zakljucano',
          mjesto: null,
          odigraneIgre: null,
          minimumIgara: minimumIgaraZaMetriku(vremenska, vrsta),
          nedostajeIgara: null,
          minimumPoteza: vremenska === 'najbrzi_igraci' ? minimumPrihvacenihPotezaZaRazdoblje(vrsta) : null,
          nedostajePoteza: null,
        };
      return [vrsta, pozicija];
    })) as Record<RazdobljeJavneLjestvice, PozicijaNaLjestvici>;

    const odabrani = obuhvati[razdoblje];
    const poredak = poretci.get(razdoblje);
    const mojaPozicija = pozicijePoRazdobljima[razdoblje];
    let redci: RedakLjestvice[] = [];
    let mojRedak: RedakLjestvice | null = null;
    if (poredak) {
      ({ redci, mojRedak } = izreziPrikaz(poredak, prikaz, mojaPozicija, mojId));
    }

    const tijelo: OdgovorLjestvice = {
      ok: true,
      vrstaOdgovora: 'vremenska',
      mod,
      metrika: vremenska,
      prikaz,
      razdoblje: {
        vrsta: razdoblje,
        od: odabrani.od.toISOString(),
        do: odabrani.do?.toISOString() ?? null,
        podaciOd: new Date(konfiguracija.LJESTVICE_POCETAK).toISOString(),
        stanje: odabrani.zakljucano ? 'zakljucano' : 'aktivno',
        otkljucavaSe: odabrani.otkljucavaSe?.toISOString() ?? null,
      },
      minimumIgara: minimumIgaraZaMetriku(vremenska, razdoblje),
      minimumPoteza: vremenska === 'najbrzi_igraci' ? minimumPrihvacenihPotezaZaRazdoblje(razdoblje) : null,
      redci,
      mojRedak,
      mojaPozicija,
      pozicijePoRazdobljima,
      svihVremenaOtkljucavaSe: new Date(konfiguracija.LJESTVICE_POCETAK).toISOString(),
      izracunatoU: sada.toISOString(),
    };
    void odgovor.header('cache-control', 'private, no-store');
    return tijelo;
  });

  app.get('/ljestvice/sazetak', {
    preHandler: pokusajIdentifikaciju,
    config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
  }, async (zahtjev, odgovor) => {
    const trazeni = (zahtjev.query as { igracId?: string }).igracId;
    let igracId = (zahtjev as ZahtjevSIgracem).igrac?.id ?? null;
    if (typeof trazeni === 'string' && trazeni.length > 0) {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trazeni)) {
        return odgovor.code(400).send({ ok: false, greska: 'Neispravan igrač.' });
      }
      igracId = trazeni;
    }
    const iskljucen = igracId ? await igracIzvanJavneLjestvice(igracId) : false;
    const tijelo = await izgradiOdgovorSazetkaLjestvice(igracId, new Date(), { iskljucen });
    void odgovor.header('cache-control', 'private, no-store');
    return tijelo;
  });

  app.get('/rijeci/najopasnije', async (zahtjev, odgovor) => {
    const limitSirovi = Number((zahtjev.query as { limit?: string }).limit ?? 10);
    const limit = limitSirovi === 100 ? 100 : 10;
    const tijelo = await odgovorNajopasnijihRijeci(limit);
    tijelo.rijeci = await dopuniObjasnjenjaNajopasnijih(tijelo.rijeci);
    void odgovor.header('cache-control', 'public, max-age=0, must-revalidate');
    return tijelo;
  });
}
