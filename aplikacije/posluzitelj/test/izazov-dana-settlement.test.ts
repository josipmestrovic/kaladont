/**
 * Wave 2 PR 12: Izazov dana — 200 XP, idempotencija, gost, replay, zaključani bypass.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import {
  izazovDanaZaDatum,
  lokalniDatumIso,
  XP_IZAZOV_DANA,
} from 'zajednicko';
import { baza } from '../src/baza/klijent.js';
import {
  dostignucaIgraca,
  igraci,
  napredakDostignucaIgraca,
  pokusajiIzazova,
  zavrseciDnevnogIzazova,
  zavrseciIzazova,
} from '../src/baza/shema.js';
import { umetniRezerviraniPokusaj } from '../src/izazovi/pohrana.js';
import { zavrsiPokusajIzazova } from '../src/izazovi/zavrsetak.js';
import { migrirajGostIzazovDana } from '../src/izazovi/dnevni.js';
import { rezervirajPokusajIzazova } from '../src/izazovi/servis.js';
import { evaluirajNapredak, prazneCinjenice } from '../src/izazovi/evaluacija.js';
import { PRIHVAT_UVJETA_ZA_TEST } from './pomocnici/uvjeti.js';

const zaBrisanje: string[] = [];

afterAll(async () => {
  for (const id of zaBrisanje) {
    await baza.delete(zavrseciDnevnogIzazova).where(eq(zavrseciDnevnogIzazova.igracId, id));
    await baza.delete(zavrseciIzazova).where(eq(zavrseciIzazova.igracId, id));
    await baza.delete(pokusajiIzazova).where(eq(pokusajiIzazova.igracId, id));
    await baza.delete(dostignucaIgraca).where(eq(dostignucaIgraca.igracId, id));
    await baza.delete(napredakDostignucaIgraca).where(eq(napredakDostignucaIgraca.igracId, id));
    await baza.delete(igraci).where(eq(igraci.id, id));
  }
});

async function noviIgrac(vrsta: 'gost' | 'registriran' = 'registriran'): Promise<string> {
  const id = randomUUID();
  zaBrisanje.push(id);
  await baza.insert(igraci).values({
    id,
    vrsta,
    nadimak: `Dn${id.slice(0, 6)}`,
    ...(vrsta === 'registriran'
      ? {
        email: `dnevni-${id.slice(0, 8)}@example.com`,
        emailPotvrdjen: true,
        ...PRIHVAT_UVJETA_ZA_TEST,
      }
      : {}),
  });
  return id;
}

function metrikeUspjeh() {
  return {
    dugeRijeci: 0,
    rijetkeRijeci: 0,
    uspjesniDokazi: 0,
    imaPravuPogresku: false,
    prihvaceneRijeci: 1,
    goalProgress: evaluirajNapredak({}, prazneCinjenice()),
  };
}

async function odigrajDnevni(igracId: string, zaobilazak = false) {
  const danas = lokalniDatumIso(new Date());
  const definicija = izazovDanaZaDatum(danas);
  const pokusaj = await umetniRezerviraniPokusaj({
    igracId,
    requestId: randomUUID(),
    definicija,
    accountTypeAtStart: 'registriran',
    seed: 'dnevni',
    dnevniDatum: danas,
    dnevniZaobilazakZakljucavanja: zaobilazak,
  });
  await baza.update(pokusajiIzazova).set({ status: 'u_tijeku' }).where(eq(pokusajiIzazova.id, pokusaj.id));
  return zavrsiPokusajIzazova({
    attemptId: pokusaj.id,
    status: 'uspjeh',
    metrics: metrikeUspjeh(),
    gameWon: true,
  });
}

describe('Izazov dana settlement', () => {
  it('registrirani dobiva 200 XP jednom; retry ne duplira', async () => {
    const igracId = await noviIgrac('registriran');
    const prvi = await odigrajDnevni(igracId);
    expect(prvi?.settlement.dnevniXp.awarded).toBe(XP_IZAZOV_DANA);
    const [poslije] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    const xpNakonPrvog = poslije?.xp ?? 0;
    expect(xpNakonPrvog).toBeGreaterThanOrEqual(XP_IZAZOV_DANA);

    const retry = await obracunajPonovo(prvi!.redak.id);
    expect(retry.dnevniXp.awarded).toBe(XP_IZAZOV_DANA);
    const [opet] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    expect(opet?.xp).toBe(xpNakonPrvog);

    const drugi = await odigrajDnevni(igracId);
    expect(drugi?.settlement.dnevniXp.awarded).toBe(0);
    const [kraj] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    expect(kraj?.xp).toBe(xpNakonPrvog);

    const [brojac] = await baza
      .select({ n: napredakDostignucaIgraca.dnevniIzazoviZavrseni })
      .from(napredakDostignucaIgraca)
      .where(eq(napredakDostignucaIgraca.igracId, igracId));
    expect(brojac?.n).toBe(1);
  });

  it('gost dobiva kvačicu bez 200 XP; replay nakon registracije isplaćuje XP bez drugog brojača', async () => {
    const igracId = await noviIgrac('gost');
    const ishod = await odigrajDnevni(igracId);
    expect(ishod?.settlement.dnevniXp).toMatchObject({ nominal: 0, awarded: 0, upravoDodijeljen: true });
    const [gost] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    const xpGosta = gost?.xp ?? 0;

    await baza.update(igraci).set({
      vrsta: 'registriran',
      email: `dnevni-reg-${igracId.slice(0, 8)}@example.com`,
      emailPotvrdjen: true,
      ...PRIHVAT_UVJETA_ZA_TEST,
    }).where(eq(igraci.id, igracId));

    const migracija = await migrirajGostIzazovDana(igracId);
    expect(migracija.vecMigrirano).toBe(false);
    expect(migracija.xpStvarnoDodijeljeno).toBe(XP_IZAZOV_DANA);
    const ponovo = await migrirajGostIzazovDana(igracId);
    expect(ponovo.vecMigrirano).toBe(true);
    expect(ponovo.xpStvarnoDodijeljeno).toBe(0);

    const [nakon] = await baza.select({ xp: igraci.iskustvoUkupno }).from(igraci).where(eq(igraci.id, igracId));
    expect(nakon?.xp).toBe(xpGosta + XP_IZAZOV_DANA);
    const [brojac] = await baza
      .select({ n: napredakDostignucaIgraca.dnevniIzazoviZavrseni })
      .from(napredakDostignucaIgraca)
      .where(eq(napredakDostignucaIgraca.igracId, igracId));
    expect(brojac?.n).toBe(1);
  });

  it('zaobilazak zaključavanja ne upisuje kampanjski završetak', async () => {
    const igracId = await noviIgrac('registriran');
    const danas = lokalniDatumIso(new Date());
    const definicija = izazovDanaZaDatum(danas);
    const ishod = await odigrajDnevni(igracId, true);
    expect(ishod?.settlement.dnevniXp.upravoDodijeljen).toBe(true);
    expect(ishod?.settlement.firstCompletion).toBe(false);
    expect(ishod?.settlement.challengeXp.awarded).toBe(0);
    const zavrseci = await baza.select().from(zavrseciIzazova).where(and(
      eq(zavrseciIzazova.igracId, igracId),
      eq(zavrseciIzazova.challengeId, definicija.id),
    ));
    expect(zavrseci).toHaveLength(0);
  });

  it('dnevni start zaključanog featured izazova prolazi; mapa i dalje odbija', async () => {
    const igracId = await noviIgrac('registriran');
    const danas = lokalniDatumIso(new Date());
    const definicija = izazovDanaZaDatum(danas);
    const mapa = await rezervirajPokusajIzazova({
      igracId,
      vrsta: 'registriran',
      challengeId: definicija.id,
      requestId: randomUUID(),
      omogucen: true,
    });
    if (!mapa.ok) {
      expect(mapa.kod).toBe('IZAZOV_ZAKLJUCAN');
      const dnevni = await rezervirajPokusajIzazova({
        igracId,
        vrsta: 'registriran',
        challengeId: definicija.id,
        requestId: randomUUID(),
        omogucen: true,
        dnevni: true,
        pokreniPartiju: async () => ({ ok: true, partijaId: randomUUID() }),
      });
      expect(dnevni.ok).toBe(true);
      if (dnevni.ok) {
        expect(dnevni.pokusaj.dnevniZaobilazakZakljucavanja).toBe(true);
      }
    } else {
      expect(mapa.pokusaj.dnevniDatum).toBe(danas);
    }
  });
});

async function obracunajPonovo(attemptId: string) {
  const { obracunajSettlementIzazova } = await import('../src/izazovi/obracun.js');
  const [redak] = await baza.select().from(pokusajiIzazova).where(eq(pokusajiIzazova.id, attemptId));
  return obracunajSettlementIzazova(redak!);
}
