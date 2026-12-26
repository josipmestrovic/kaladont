import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { inArray } from 'drizzle-orm';
import type { OdgovorLjestvice } from 'zajednicko';
import { baza } from '../src/baza/klijent.js';
import { igraci, obracuniPartija, partije, sudioniciPartije } from '../src/baza/shema.js';
import { registrirajLjestviceRute } from '../src/ljestvice/rute.js';
import { izracunajPoredak, pozicijaIgraca } from '../src/ljestvice/servis.js';

// Izolirani obuhvat u prošlosti da postojeći razvojni podaci ne utječu na poredak.
const OD = new Date('2001-03-05T23:00:00Z');
const DO = new Date('2001-03-12T23:00:00Z');
const stvoreniIgraci: string[] = [];
const stvorenePartije: string[] = [];
let brojac = 0;

async function noviIgrac(nadimak: string, obrisan = false): Promise<string> {
  const id = randomUUID();
  stvoreniIgraci.push(id);
  await baza.insert(igraci).values({ id, vrsta: 'registriran', nadimak, obrisanAt: obrisan ? new Date() : null });
  return id;
}

type ModTesta = 'cetiri_igraca' | 'dva_igraca' | 'tri_igraca';

async function igra(
  igracId: string,
  rezultat: {
    plasman: number | null;
    bodovi?: number;
    mod?: ModTesta;
    /** PR11: pravilnik ne smije cijepati ljestvicu unutar istog formata. */
    pravila?: 'klasicni' | 'ka_zna' | 'dokazi_nastavak';
    status?: 'zavrsena' | 'u_tijeku' | 'ponistena';
    pocetak?: Date;
    kraj?: Date;
    metrike?: {
      prihvaceneRijeci: number;
      trajanjePrihvacenihMs: number;
      najduziNizRijeci: number;
    } | null;
  },
): Promise<void> {
  brojac += 1;
  const id = randomUUID();
  stvorenePartije.push(id);
  const pocetak = rezultat.pocetak ?? new Date(OD.getTime() + brojac * 60_000);
  await baza.insert(partije).values({
    id,
    mod: rezultat.mod ?? 'cetiri_igraca',
    pravila: rezultat.pravila ?? 'ka_zna',
    status: rezultat.status ?? 'zavrsena',
    pocetak,
    kraj: rezultat.kraj ?? new Date(pocetak.getTime() + 30_000),
  });
  const metrike = rezultat.metrike === null
    ? {}
    : rezultat.metrike
      ? {
        metrikeVerzija: 1 as const,
        prihvaceneRijeci: rezultat.metrike.prihvaceneRijeci,
        trajanjePrihvacenihMs: rezultat.metrike.trajanjePrihvacenihMs,
        najduziNizRijeci: rezultat.metrike.najduziNizRijeci,
        ...(rezultat.metrike.prihvaceneRijeci > 0
          ? { najduzaRijec: 'test', najduzaRijecGrafemi: 4 }
          : { najduzaRijec: null, najduzaRijecGrafemi: null }),
      }
      : {};
  await baza.insert(sudioniciPartije).values({
    partijaId: id,
    igracId,
    sjedalo: 0,
    plasman: rezultat.plasman,
    bodovi: rezultat.bodovi ?? (rezultat.plasman === 1 ? 4 : 0),
    ...metrike,
  });
}

async function niz(igracId: string, plasmani: number[], mod: ModTesta = 'cetiri_igraca') {
  for (const plasman of plasmani) await igra(igracId, { plasman, mod });
}

afterAll(async () => {
  if (stvorenePartije.length) {
    await baza.delete(obracuniPartija).where(inArray(obracuniPartija.partijaId, stvorenePartije));
    await baza.delete(sudioniciPartije).where(inArray(sudioniciPartije.partijaId, stvorenePartije));
    await baza.delete(partije).where(inArray(partije.id, stvorenePartije));
  }
  if (stvoreniIgraci.length) await baza.delete(igraci).where(inArray(igraci.id, stvoreniIgraci));
});

describe('poredak vremenskih ljestvica (stvarni Postgres)', () => {
  it('kvalifikacija, izjednačenje, nizovi, kronologija i isključenja', async () => {
    // PR11 K01: 4 dnevne igre ne ulaze, 5 ulazi (stari prag 10 → 5).
    const cetiri = await noviIgrac('Cetiri');
    await niz(cetiri, Array(4).fill(1));
    const pet = await noviIgrac('Pet');
    await niz(pet, [1, 1, 1, 2, 2]);

    // M01: isti prosjek (2,0), više igara ima prednost.
    const prosjekMalo = await noviIgrac('Prosjek20');
    for (let i = 0; i < 20; i += 1) await igra(prosjekMalo, { plasman: 2, bodovi: 2 });
    const prosjekVise = await noviIgrac('Prosjek30');
    for (let i = 0; i < 30; i += 1) await igra(prosjekVise, { plasman: 2, bodovi: 2 });

    // P01: P,P,N,P,P,P -> najduži niz 3; dopuna porazima do tjednog minimuma 10.
    const nizovi = await noviIgrac('Nizovi');
    await niz(nizovi, [1, 1, 3, 1, 1, 1, ...Array(4).fill(4)]);

    // P06: A (poraz) počinje prvi ali završava zadnji; B i C su pobjede -> niz 2 po redoslijedu ulaska.
    const kronologija = await noviIgrac('Kronologija');
    const t = OD.getTime() + 5 * 86_400_000;
    await igra(kronologija, { plasman: 4, pocetak: new Date(t), kraj: new Date(t + 600_000) });
    await igra(kronologija, { plasman: 1, pocetak: new Date(t + 60_000), kraj: new Date(t + 120_000) });
    await igra(kronologija, { plasman: 1, pocetak: new Date(t + 900_000), kraj: new Date(t + 960_000) });
    await niz(kronologija, Array(7).fill(3));

    // K06/K07/K08: drugi mod, aktivna i poništena igra ne ulaze.
    const izolacija = await noviIgrac('Izolacija');
    await niz(izolacija, Array(10).fill(1), 'dva_igraca');
    await igra(izolacija, { plasman: 1, status: 'u_tijeku' });
    await igra(izolacija, { plasman: 1, status: 'ponistena' });

    // Obrisani igrač ne ulazi u žive poretke.
    const obrisan = await noviIgrac('Obrisan', true);
    await niz(obrisan, Array(10).fill(1));

    // K11: samo porazi -> niz pobjeda nema rezultata, prosjek 0 je rangiran.
    const porazi = await noviIgrac('Porazi');
    await niz(porazi, Array(10).fill(4));

    // Nepotpun plasman ne smije poboljšati rezultat.
    const nepotpun = await noviIgrac('Nepotpun');
    await niz(nepotpun, Array(9).fill(1));
    await igra(nepotpun, { plasman: null });

    const dnevniOd = new Date('2001-03-05T23:00:00Z');
    const dnevniDo = new Date('2001-03-06T23:00:00Z');
    const dnevni = await izracunajPoredak('cetiri_igraca', 'prosjek_bodova', 'dnevno', dnevniOd, dnevniDo);
    expect(dnevni.minimumIgara).toBe(5);
    expect(pozicijaIgraca(dnevni, cetiri)).toMatchObject({ status: 'nedovoljan_broj_igara', odigraneIgre: 4, nedostajeIgara: 1 });
    expect(pozicijaIgraca(dnevni, pet).status).toBe('rangiran');
    expect(pozicijaIgraca(dnevni, izolacija).status).toBe('nije_igrano');
    expect(pozicijaIgraca(dnevni, null).status).toBe('prijava_potrebna');

    const prosjek = await izracunajPoredak('cetiri_igraca', 'prosjek_bodova', 'tjedno', OD, DO);
    expect(prosjek.minimumIgara).toBe(10);
    const mjesto = (id: string) => pozicijaIgraca(prosjek, id).mjesto;
    expect(mjesto(prosjekVise)).toBeLessThan(mjesto(prosjekMalo)!);
    expect(pozicijaIgraca(prosjek, porazi)).toMatchObject({ status: 'rangiran' });
    expect(pozicijaIgraca(prosjek, izolacija).status).toBe('nije_igrano');
    expect(pozicijaIgraca(prosjek, obrisan).status).toBe('nije_igrano');
    expect(pozicijaIgraca(prosjek, nepotpun).status).toBe('podaci_nepotpuni');
    expect(prosjek.rangirani.map((s) => s.mjesto)).toEqual(prosjek.rangirani.map((_, i) => i + 1));

    const pobjede = await izracunajPoredak('cetiri_igraca', 'niz_pobjeda', 'tjedno', OD, DO);
    expect(pobjede.minimumIgara).toBe(1);
    const vrijednost = (id: string) => pobjede.poIgracu.get(id)?.vrijednost;
    expect(vrijednost(nizovi)).toEqual({ vrsta: 'niz_pobjeda', broj: 3 });
    expect(vrijednost(kronologija)).toEqual({ vrsta: 'niz_pobjeda', broj: 2 });
    expect(pozicijaIgraca(pobjede, porazi).status).toBe('nema_rezultata');

    const dvoboj = await izracunajPoredak('dva_igraca', 'niz_pobjeda', 'tjedno', OD, DO);
    expect(pozicijaIgraca(dvoboj, izolacija)).toMatchObject({ status: 'rangiran', mjesto: 1, odigraneIgre: 10 });
  });

  it('niz pobjeda: prva pobjeda ulazi s nizom 1, prvi poraz ne stvara niz', async () => {
    const pobjednik = await noviIgrac(`PrvaP${randomUUID().slice(0, 6)}`);
    const porazen = await noviIgrac(`PrviX${randomUUID().slice(0, 6)}`);
    const bezIgara = await noviIgrac(`BezIg${randomUUID().slice(0, 6)}`);
    await igra(pobjednik, { plasman: 1, mod: 'dva_igraca' });
    await igra(porazen, { plasman: 2, mod: 'dva_igraca' });

    const poredak = await izracunajPoredak('dva_igraca', 'niz_pobjeda', 'tjedno', OD, DO);
    expect(poredak.minimumIgara).toBe(1);
    expect(pozicijaIgraca(poredak, bezIgara)).toMatchObject({
      status: 'nije_igrano',
      odigraneIgre: 0,
      minimumIgara: 1,
      nedostajeIgara: 1,
    });
    expect(pozicijaIgraca(poredak, pobjednik)).toMatchObject({
      status: 'rangiran',
      odigraneIgre: 1,
      minimumIgara: 1,
    });
    expect(poredak.poIgracu.get(pobjednik)?.vrijednost).toEqual({ vrsta: 'niz_pobjeda', broj: 1 });
    expect(pozicijaIgraca(poredak, porazen)).toMatchObject({
      status: 'nema_rezultata',
      odigraneIgre: 1,
      minimumIgara: 1,
    });
  });

  it('PR11: Troboj je zasebna ljestvica; pravilnici iste veličine se spajaju; 9 tjednih ne ulazi', async () => {
    const troboj = await noviIgrac('TrobojMix');
    // Pet Troboja pod raznim pravilima → dnevni Troboj otvoren.
    await igra(troboj, { plasman: 1, bodovi: 3, mod: 'tri_igraca', pravila: 'klasicni' });
    await igra(troboj, { plasman: 1, bodovi: 3, mod: 'tri_igraca', pravila: 'ka_zna' });
    await igra(troboj, { plasman: 2, bodovi: 1, mod: 'tri_igraca', pravila: 'dokazi_nastavak' });
    await igra(troboj, { plasman: 1, bodovi: 3, mod: 'tri_igraca', pravila: 'klasicni' });
    await igra(troboj, { plasman: 3, bodovi: 0, mod: 'tri_igraca', pravila: 'ka_zna' });
    // Dvoboj i Četveroboj istog dana ne otvaraju Troboj (već otvoren) ni obrnuto.
    await niz(troboj, Array(2).fill(1), 'dva_igraca');
    await niz(troboj, Array(3).fill(1), 'cetiri_igraca');

    const dnevniOd = new Date('2001-03-05T23:00:00Z');
    const dnevniDo = new Date('2001-03-06T23:00:00Z');
    const trobojDnevni = await izracunajPoredak('tri_igraca', 'prosjek_bodova', 'dnevno', dnevniOd, dnevniDo);
    expect(pozicijaIgraca(trobojDnevni, troboj)).toMatchObject({ status: 'rangiran', odigraneIgre: 5 });

    const dvobojDnevni = await izracunajPoredak('dva_igraca', 'prosjek_bodova', 'dnevno', dnevniOd, dnevniDo);
    expect(pozicijaIgraca(dvobojDnevni, troboj)).toMatchObject({ status: 'nedovoljan_broj_igara', odigraneIgre: 2 });

    const cetiriDnevni = await izracunajPoredak('cetiri_igraca', 'prosjek_bodova', 'dnevno', dnevniOd, dnevniDo);
    expect(pozicijaIgraca(cetiriDnevni, troboj)).toMatchObject({ status: 'nedovoljan_broj_igara', odigraneIgre: 3 });

    // 9→10 tjedno: igrač s 9 Četveroboja još nije na tjednoj.
    const gotovoDevet = await noviIgrac('DevetTjedno');
    await niz(gotovoDevet, Array(9).fill(1), 'cetiri_igraca');
    const tjedni = await izracunajPoredak('cetiri_igraca', 'prosjek_bodova', 'tjedno', OD, DO);
    expect(pozicijaIgraca(tjedni, gotovoDevet)).toMatchObject({
      status: 'nedovoljan_broj_igara',
      odigraneIgre: 9,
      nedostajeIgara: 1,
      minimumIgara: 10,
    });
  });

  it('privatna igra ne mijenja broj javnih igara, prosjek, niz ni mjesto', async () => {
    const igracId = await noviIgrac(`Priv${randomUUID().slice(0, 6)}`);
    await niz(igracId, Array(10).fill(1));

    const prije = await izracunajPoredak('cetiri_igraca', 'prosjek_bodova', 'tjedno', OD, DO);
    const nizPrije = await izracunajPoredak('cetiri_igraca', 'niz_pobjeda', 'tjedno', OD, DO);
    const stavkaPrije = prije.poIgracu.get(igracId)!;
    const pozicijaPrije = pozicijaIgraca(prije, igracId);
    expect(pozicijaPrije.status).toBe('rangiran');
    expect(stavkaPrije.odigraneIgre).toBe(10);

    // Privatna soba: završena Četveroboj partija bez javnog plasmana + obračun privatna_gamifikacija.
    brojac += 1;
    const privatnaId = randomUUID();
    stvorenePartije.push(privatnaId);
    const pocetak = new Date(OD.getTime() + brojac * 60_000);
    await baza.insert(partije).values({
      id: privatnaId,
      mod: 'cetiri_igraca',
      status: 'zavrsena',
      pocetak,
      kraj: new Date(pocetak.getTime() + 30_000),
    });
    await baza.insert(sudioniciPartije).values({
      partijaId: privatnaId,
      igracId,
      sjedalo: 0,
      plasman: null,
      bodovi: 0,
    });
    await baza.insert(obracuniPartija).values({ partijaId: privatnaId, vrsta: 'privatna_gamifikacija' });

    const poslije = await izracunajPoredak('cetiri_igraca', 'prosjek_bodova', 'tjedno', OD, DO);
    const nizPoslije = await izracunajPoredak('cetiri_igraca', 'niz_pobjeda', 'tjedno', OD, DO);
    const stavkaPoslije = poslije.poIgracu.get(igracId)!;
    expect(pozicijaIgraca(poslije, igracId)).toEqual(pozicijaPrije);
    expect(stavkaPoslije.odigraneIgre).toBe(stavkaPrije.odigraneIgre);
    expect(stavkaPoslije.vrijednost).toEqual(stavkaPrije.vrijednost);
    expect(stavkaPoslije.mjesto).toBe(stavkaPrije.mjesto);
    expect(nizPoslije.poIgracu.get(igracId)?.vrijednost).toEqual(nizPrije.poIgracu.get(igracId)?.vrijednost);
    expect(pozicijaIgraca(poslije, igracId).status).not.toBe('podaci_nepotpuni');
  });
});

describe('brzina i niz riječi', () => {
  it('koristi ponderirani prosjek brzine i MAX niza riječi', async () => {
    const dnevniOd = new Date('2001-04-01T22:00:00Z');
    const dnevniDo = new Date('2001-04-02T22:00:00Z');
    let lokalni = 0;
    const uDanu = () => {
      lokalni += 1;
      const pocetak = new Date(dnevniOd.getTime() + lokalni * 60_000);
      return { pocetak, kraj: new Date(pocetak.getTime() + 30_000) };
    };

    const brzi = await noviIgrac(`Brz${randomUUID().slice(0, 6)}`);
    const sporiji = await noviIgrac(`Spo${randomUUID().slice(0, 6)}`);
    // 2 poteza / 4 s + 8 poteza / 40 s (+ 3×10/44 s) = 4,4 s ponderirano
    const brziMetrike = [
      { prihvaceneRijeci: 2, trajanjePrihvacenihMs: 4_000, najduziNizRijeci: 2 },
      { prihvaceneRijeci: 8, trajanjePrihvacenihMs: 40_000, najduziNizRijeci: 3 },
      { prihvaceneRijeci: 10, trajanjePrihvacenihMs: 44_000, najduziNizRijeci: 4 },
      { prihvaceneRijeci: 10, trajanjePrihvacenihMs: 44_000, najduziNizRijeci: 4 },
      { prihvaceneRijeci: 10, trajanjePrihvacenihMs: 44_000, najduziNizRijeci: 4 },
    ];
    for (const metrike of brziMetrike) {
      await igra(brzi, { plasman: 2, mod: 'tri_igraca', ...uDanu(), metrike });
    }
    for (let i = 0; i < 5; i += 1) {
      await igra(sporiji, {
        plasman: 2,
        mod: 'tri_igraca',
        ...uDanu(),
        metrike: { prihvaceneRijeci: 10, trajanjePrihvacenihMs: 50_000, najduziNizRijeci: 4 },
      });
    }

    const brzina = await izracunajPoredak('tri_igraca', 'najbrzi_igraci', 'dnevno', dnevniOd, dnevniDo);
    expect(brzina.minimumPoteza).toBe(10);
    const brziStavka = brzina.poIgracu.get(brzi);
    expect(brziStavka?.vrijednost).toMatchObject({ vrsta: 'prosjek_brzine' });
    if (brziStavka?.vrijednost.vrsta === 'prosjek_brzine') {
      expect(brziStavka.vrijednost.prosjekMs).toBeCloseTo(4_400, 5);
      expect(brziStavka.vrijednost.prihvaceniPotezi).toBe(40);
    }
    expect(pozicijaIgraca(brzina, brzi).mjesto).toBeLessThan(pozicijaIgraca(brzina, sporiji).mjesto!);

    const nizovi = await noviIgrac(`NzR${randomUUID().slice(0, 6)}`);
    await igra(nizovi, {
      plasman: 2,
      mod: 'tri_igraca',
      ...uDanu(),
      metrike: { prihvaceneRijeci: 12, trajanjePrihvacenihMs: 20_000, najduziNizRijeci: 12 },
    });
    await igra(nizovi, {
      plasman: 2,
      mod: 'tri_igraca',
      ...uDanu(),
      metrike: { prihvaceneRijeci: 18, trajanjePrihvacenihMs: 30_000, najduziNizRijeci: 18 },
    });
    for (let i = 0; i < 3; i += 1) {
      await igra(nizovi, {
        plasman: 3,
        mod: 'tri_igraca',
        ...uDanu(),
        metrike: { prihvaceneRijeci: 1, trajanjePrihvacenihMs: 1_000, najduziNizRijeci: 1 },
      });
    }
    const privatniRekord = await noviIgrac(`PrivNz${randomUUID().slice(0, 6)}`);
    await igra(privatniRekord, {
      plasman: 1,
      mod: 'tri_igraca',
      ...uDanu(),
      metrike: { prihvaceneRijeci: 50, trajanjePrihvacenihMs: 10_000, najduziNizRijeci: 50 },
    });
    const zadnja = stvorenePartije.at(-1)!;
    await baza.insert(obracuniPartija).values({ partijaId: zadnja, vrsta: 'privatna_gamifikacija' });

    const nizRijeci = await izracunajPoredak('tri_igraca', 'niz_rijeci', 'dnevno', dnevniOd, dnevniDo);
    expect(nizRijeci.poIgracu.get(nizovi)?.vrijednost).toEqual({ vrsta: 'niz_rijeci', broj: 18 });
    expect(pozicijaIgraca(nizRijeci, privatniRekord).status).toBe('nije_igrano');

    const bezMetrika = await noviIgrac(`NullM${randomUUID().slice(0, 6)}`);
    for (let i = 0; i < 5; i += 1) {
      await igra(bezMetrika, { plasman: 2, mod: 'tri_igraca', ...uDanu(), metrike: null });
    }
    const brzinaNull = await izracunajPoredak('tri_igraca', 'najbrzi_igraci', 'dnevno', dnevniOd, dnevniDo);
    expect(pozicijaIgraca(brzinaNull, bezMetrika).status).toBe('nije_igrano');
  });
});

describe('GET /api/ljestvice', () => {
  it('validira parametre, ne kešira osobni odgovor i otključava svih vremena', async () => {
    const app = Fastify();
    await app.register(registrirajLjestviceRute, { prefix: '/api' });

    const los = await app.inject({ method: 'GET', url: '/api/ljestvice?metrika=nepostojeca' });
    expect(los.statusCode).toBe(400);

    const dnevna = await app.inject({ method: 'GET', url: '/api/ljestvice?mod=dva_igraca&metrika=niz_pobjeda&razdoblje=dnevno' });
    const tijelo = dnevna.json<OdgovorLjestvice>();
    expect(dnevna.statusCode).toBe(200);
    expect(dnevna.headers['cache-control']).toBe('private, no-store');
    expect(tijelo.vrstaOdgovora).toBe('vremenska');
    expect(tijelo.redci.length).toBeLessThanOrEqual(10);
    if (tijelo.vrstaOdgovora !== 'vremenska') throw new Error('očekivan vremenski odgovor');
    expect(tijelo.mod).toBe('dva_igraca');
    expect(tijelo.razdoblje.vrsta).toBe('mjesecno');
    expect(tijelo.minimumIgara).toBe(1);
    expect(tijelo.mojaPozicija.status).toBe('prijava_potrebna');
    expect(tijelo.mojRedak).toBeNull();
    expect(tijelo.razdoblje.do).not.toBeNull();
    expect(Object.keys(tijelo.pozicijePoRazdobljima)).toEqual(['mjesecno', 'svih_vremena']);

    const troboj = await app.inject({ method: 'GET', url: '/api/ljestvice?mod=tri_igraca&razdoblje=tjedno' });
    expect(troboj.statusCode).toBe(200);
    const trobojTijelo = troboj.json<OdgovorLjestvice>();
    expect(trobojTijelo.vrstaOdgovora).toBe('vremenska');
    if (trobojTijelo.vrstaOdgovora !== 'vremenska') throw new Error('očekivan vremenski odgovor');
    expect(trobojTijelo.mod).toBe('tri_igraca');
    expect(trobojTijelo.razdoblje.vrsta).toBe('mjesecno');
    expect(trobojTijelo.minimumIgara).toBe(10);

    const svih = (await app.inject({ method: 'GET', url: '/api/ljestvice?razdoblje=svih_vremena' })).json<OdgovorLjestvice>();
    expect(svih.vrstaOdgovora).toBe('vremenska');
    if (svih.vrstaOdgovora !== 'vremenska') throw new Error('očekivan vremenski odgovor');
    expect(svih.mod).toBe('dva_igraca');
    expect(svih.razdoblje.stanje).toBe('aktivno');
    expect(svih.razdoblje.otkljucavaSe).toBeNull();
    expect(svih.mojaPozicija.status).not.toBe('zakljucano');

    const napredak = await app.inject({ method: 'GET', url: '/api/ljestvice?metrika=kolekcija' });
    expect(napredak.statusCode).toBe(200);
    const napredakTijelo = napredak.json<OdgovorLjestvice>();
    expect(napredakTijelo.vrstaOdgovora).toBe('napredak');
    if (napredakTijelo.vrstaOdgovora !== 'napredak') throw new Error('očekivan napredak');
    expect(napredakTijelo.metrika).toBe('kolekcija');
    expect(napredakTijelo.opisObuhvata).toContain('Ukupni napredak');

    const sazetak = await app.inject({ method: 'GET', url: '/api/ljestvice/sazetak' });
    expect(sazetak.statusCode).toBe(200);
    expect(sazetak.headers['cache-control']).toBe('private, no-store');
    expect(sazetak.json()).toMatchObject({ ok: true, status: { vrsta: 'neutralan' } });

    const neispravan = await app.inject({ method: 'GET', url: '/api/ljestvice/sazetak?igracId=nije-uuid' });
    expect(neispravan.statusCode).toBe(400);

    const obrisan = await noviIgrac(`Obrisan${randomUUID().slice(0, 6)}`, true);
    const sazetakObrisanog = await app.inject({ method: 'GET', url: `/api/ljestvice/sazetak?igracId=${obrisan}` });
    expect(sazetakObrisanog.statusCode).toBe(200);
    expect(sazetakObrisanog.json()).toMatchObject({ ok: true, rangirani: [], status: { vrsta: 'neutralan' } });

    const botId = randomUUID();
    stvoreniIgraci.push(botId);
    await baza.insert(igraci).values({ id: botId, vrsta: 'registriran', nadimak: `Bot${botId.slice(0, 6)}`, upravljac: 'bot' });
    const sazetakBota = await app.inject({ method: 'GET', url: `/api/ljestvice/sazetak?igracId=${botId}` });
    expect(sazetakBota.statusCode).toBe(200);
    expect(sazetakBota.json()).toMatchObject({ ok: true, rangirani: [], status: { vrsta: 'neutralan' } });

    const lazniPoredak = {
      rangirani: [],
      poIgracu: new Map([[obrisan, {
        igracId: obrisan,
        nadimak: 'Obrisan',
        jeJavanProfil: true,
        odigraneIgre: 12,
        prihvaceniPotezi: 20,
        nepotpuno: false,
        vrijednost: { vrsta: 'prosjek_bodova' as const, prosjek: 3, bodoviUkupno: 36 },
        imaRezultat: true,
        mjesto: 1,
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
      }]]),
      minimumIgara: 10,
      minimumPoteza: null,
    };
    expect(pozicijaIgraca(lazniPoredak, obrisan, { iskljucen: true }).mjesto).toBeNull();
    expect(pozicijaIgraca(lazniPoredak, obrisan, { iskljucen: true }).status).not.toBe('rangiran');

    const najopasnije = await app.inject({ method: 'GET', url: '/api/rijeci/najopasnije?limit=10' });
    expect(najopasnije.statusCode).toBe(200);
    const tijeloNajopasnije = najopasnije.json<{ ok: boolean; rijeci: unknown[]; imaJos: boolean }>();
    expect(tijeloNajopasnije.ok).toBe(true);
    expect(Array.isArray(tijeloNajopasnije.rijeci)).toBe(true);
    expect(tijeloNajopasnije.rijeci.length).toBeLessThanOrEqual(10);
    expect(typeof tijeloNajopasnije.imaJos).toBe('boolean');
    for (const stavka of tijeloNajopasnije.rijeci as Array<{ objasnjenje?: unknown }>) {
      expect(stavka.objasnjenje === null || typeof stavka.objasnjenje === 'string').toBe(true);
    }
    await app.close();
  });
});
