import { expect, test, type Page } from '@playwright/test';
import type { RazlogEliminacije, StanjePartije } from 'zajednicko';
import {
  cekajIstuPartiju,
  lokatorSjedalaPrikaza,
  stvoriIgrace,
  udjiUJavniRed,
  zatvoriIgrace,
} from './pomocnici/igraci.js';

async function neZnamJeOmogucen(stranica: Page): Promise<boolean> {
  const gumb = stranica.getByRole('button', { name: 'Ne znam' });
  return (await gumb.count()) > 0 && (await gumb.isEnabled());
}

for (const sirina of [320, 390, 1440]) {
  test(`zanimljivosti se listaju bez pomicanja čekaonice ${sirina}px`, async ({ page }, podaciTesta) => {
    await page.setViewportSize({ width: sirina, height: 900 });
    await page.goto('/red?mod=tri_igraca&pravila=klasicni');
    const zanimljivosti = page.getByRole('region', { name: 'Zanimljivosti o hrvatskom jeziku' });
    await expect(zanimljivosti.getByRole('heading', { name: 'Zanimljivosti', exact: true })).toBeVisible();
    await expect(zanimljivosti.locator('article')).toHaveCount(5);
    await page.evaluate(() => document.fonts.ready);
    const visina = (await zanimljivosti.boundingBox())!.height;
    const prviNaslov = await zanimljivosti.locator('article[aria-hidden="false"] h3').textContent();
    await zanimljivosti.getByRole('button', { name: 'Sljedeća zanimljivost' }).click();
    await expect(zanimljivosti.locator('.brojac')).toHaveText('2 / 5');
    await expect(zanimljivosti.locator('article[aria-hidden="false"] h3')).not.toHaveText(prviNaslov!);
    await zanimljivosti.getByRole('button', { name: 'Prethodna zanimljivost' }).click();
    await expect(zanimljivosti.locator('.brojac')).toHaveText('1 / 5');
    await zanimljivosti.getByRole('button', { name: 'Sljedeća zanimljivost' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(zanimljivosti.locator('.brojac')).toHaveText('2 / 5');
    const klizac = zanimljivosti.locator('.klizac');
    const skriveni = zanimljivosti.locator('article[aria-hidden="true"]');
    await expect(skriveni).toHaveCount(4);
    for (const clanak of await skriveni.all()) {
      await expect(clanak).toHaveAttribute('inert');
    }
    await expect(zanimljivosti.locator('article[aria-hidden="false"]')).not.toHaveAttribute('inert');
    const kutija = (await klizac.boundingBox())!;
    const sredinaY = kutija.y + kutija.height / 2;
    await page.mouse.move(kutija.x + kutija.width * 0.75, sredinaY);
    await page.mouse.down();
    await page.mouse.move(kutija.x + 12, sredinaY, { steps: 8 });
    await page.mouse.up();
    await klizac.hover();
    await page.mouse.wheel(180, 0);
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, 180);
    await page.keyboard.up('Shift');
    await expect(zanimljivosti.locator('.brojac')).toHaveText('2 / 5');
    const mozeDolje = await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 40);
    if (mozeDolje) {
      // Čekaonica je viša nakon online brojača; prethodni koraci mogu već biti na dnu.
      await page.evaluate(() => window.scrollTo(0, 0));
      const prije = await page.evaluate(() => window.scrollY);
      await klizac.hover();
      await page.mouse.wheel(0, 280);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(prije);
      await expect(zanimljivosti.locator('.brojac')).toHaveText('2 / 5');
    }
    expect((await zanimljivosti.boundingBox())!.height).toBe(visina);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const clanak of await zanimljivosti.locator('article').all()) {
      expect(await clanak.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    }
    await page.screenshot({ path: podaciTesta.outputPath('zanimljivosti.png'), fullPage: true });
  });
}

test('PR02-12/19: puni završni DTO u ciljanom DOM redoslijedu; pohvale nepromijenjene', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await stranica.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      return dohvatiStanjeIgre().runda;
    })).toBeGreaterThanOrEqual(1);
    await stranica.evaluate(async (id) => {
      const stanje = (window as Window & {
        __KALADONT_E2E_STANJE__?: {
          partijaId: string | null;
          sjedala: Array<{ igracId: string; nadimak: string }>;
          mojIgracId: string | null;
          kraj: object | null;
          zavrsniPrijelaz: unknown;
          statusSpremanja: string;
          rezultatiPrikazaniPartijaId: string | null;
          partijaZavrsava: boolean;
        };
      }).__KALADONT_E2E_STANJE__;
      if (!stanje) throw new Error('Nema E2E stanja');
      stanje.kraj = {
        partijaId: id,
        prikazRezultataOdIso: new Date(Date.now() - 1_000).toISOString(),
        plasmani: stanje.sjedala.map((sjedalo: { igracId: string; nadimak: string }, indeks: number) => ({
          igracId: sjedalo.igracId,
          nadimak: sjedalo.nadimak,
          plasman: indeks + 1,
          bodovi: indeks === 0 ? 1 : 0,
          eliminacije: 0,
        })),
        mojNoviProsjek: 1,
        mojRang: null,
        mojaOcjenaIgre: 4,
        bonusOcjenaIgre: 0,
        novaDostignuca: [{ id: 'vladar_niza', novaRazina: 1, maksimalnaRazina: 5 }],
        pohvale: [
          { vrsta: 'najduzi_niz', vrijednost: 7, dijeljenoPrvoMjesto: false },
          { vrsta: 'najvise_xp', vrijednost: 190, dijeljenoPrvoMjesto: true },
        ],
        mojNiz: { prije: 0, poslije: 2, najbolji: 2 },
        mojaForma: {
          status: 'prikupljanje',
          naziv: null,
          razina: null,
          vrijednost: null,
          brojPobjeda: 0,
          brojPartija: 0,
          trend: null,
          rezultati: [],
        },
        mojDnk: {
          odigrano: 5,
          preostaloDoOtkljucavanja: 0,
          otkljucan: true,
          upravoOtkljucan: false,
          prije: [],
          poslije: [],
        },
        kolekcija: {
          dodaneKategorije: [{ vrsta: 'imenica', broj: 1, rijeci: ['kuća'] }],
          oznakeNovihRijeci: [{
            osnovnaRijec: 'kuća',
            odigraniOblik: 'kućamaaaaaaaaa',
            duljina: 'jako_duga',
            rijetkost: 'jako_rijetka',
          }],
          ukupnoOtkljucano: 10,
          ukupnoDostupno: 100,
          trenutnaRazina: 'Početnik',
          sljedecaRazina: 'Istraživač',
          doSljedece: 5,
        },
        mod: 'dva_igraca',
        kontekst: 'javna',
        mojeIskustvo: {
          prije: { razina: 2, ukupno: 150, uRazini: 50, doIduce: 150 },
          poslije: { razina: 3, ukupno: 340, uRazini: 40, doIduce: 200 },
          stavke: [{ vrsta: 'potezi', naziv: 'Prihvaćene riječi', kolicina: 7, poStavci: 5, iskustvo: 35 }],
          osvojenoIskustvo: 190,
          brutoIskustvo: 190,
          najboljiStreak: 7,
          mnoziteljStreaka: 1,
          bonusOcjenaIgre: 0,
        },
      };
      stanje.statusSpremanja = 'rezultati_spremljeni';
      stanje.rezultatiPrikazaniPartijaId = id;
      stanje.partijaZavrsava = true;
    }, partijaId);

    await expect(stranica.getByRole('heading', { name: 'Završni poredak' })).toBeVisible({ timeout: 5_000 });
    const y = async (locator: ReturnType<Page['getByRole']> | ReturnType<Page['getByText']> | ReturnType<Page['locator']>) =>
      (await locator.boundingBox())?.y ?? Number.POSITIVE_INFINITY;

    const yPoredak = await y(stranica.getByRole('heading', { name: 'Završni poredak' }));
    const yOcjena = await y(stranica.getByRole('region', { name: 'Ocjena igre' }));
    const yXp = await y(stranica.getByRole('region', { name: 'Osvojeno iskustvo' }));
    const yPohvala = await y(stranica.getByRole('region', { name: 'Pohvale ove igre' }));
    const yDostignuca = await y(stranica.getByRole('heading', { name: 'Dostignuća otključana u ovoj igri' }));
    const yForma = await y(stranica.getByRole('heading', { name: 'Forma' }));
    const yKolekcija = await y(stranica.getByRole('heading', { name: 'Kolekcija riječi' }));
    const yAkcije = await y(stranica.locator('.kraj-akcije').first());
    const yPrijavaRijeci = await y(stranica.getByText('Prijavi riječ').first());
    const yPrijavaIgraca = await y(stranica.getByText('Prijavi igrača').first());

    // #187/#200: primarne CTA odmah ispod poretka; ostatak sažetka ispod CTA.
    expect(yPoredak).toBeLessThan(yAkcije);
    expect(yAkcije).toBeLessThan(yOcjena);
    expect(yOcjena).toBeLessThan(yXp);
    expect(yXp).toBeLessThan(yPohvala);
    expect(yPohvala).toBeLessThan(yDostignuca);
    expect(yDostignuca).toBeLessThan(yForma);
    expect(yForma).toBeLessThan(yKolekcija);
    expect(yKolekcija).toBeLessThan(yPrijavaRijeci);
    expect(yPrijavaRijeci).toBeLessThan(yPrijavaIgraca);

    const pohvale = stranica.getByRole('region', { name: 'Pohvale ove igre' });
    await expect(pohvale.getByText(/Najdulji niz bez greške/)).toContainText('7');
    await expect(pohvale.getByText(/Najviše ostvarenog XP-a/)).toContainText('190');

    await stranica.locator('.zavrsna-kolekcija-kategorije button').first().click();
    await expect(stranica.getByText(/Odigrani oblik:/)).toBeVisible();
    await expect(stranica.getByText('Jako duga riječ')).toBeVisible();
    await expect(stranica.getByText('Jako rijetka riječ')).toBeVisible();
    await expect(stranica.getByRole('link', { name: 'Igraj opet' })).toHaveAttribute(
      'href',
      '/red?mod=dva_igraca&pravila=klasicni',
    );
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('PR02-13: minimalni završni DTO skriva opcionalne blokove; akcije i prijave ostaju', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await expect.poll(() => stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      return dohvatiStanjeIgre().runda;
    })).toBeGreaterThanOrEqual(1);
    await stranica.evaluate(async (id) => {
      const stanje = (window as Window & {
        __KALADONT_E2E_STANJE__?: {
          partijaId: string | null;
          sjedala: Array<{ igracId: string; nadimak: string }>;
          mojIgracId: string | null;
          kraj: object | null;
          zavrsniPrijelaz: unknown;
          statusSpremanja: string;
          rezultatiPrikazaniPartijaId: string | null;
          partijaZavrsava: boolean;
        };
      }).__KALADONT_E2E_STANJE__;
      if (!stanje) throw new Error('Nema E2E stanja');
      stanje.kraj = {
        partijaId: id,
        prikazRezultataOdIso: new Date(Date.now() - 1_000).toISOString(),
        plasmani: stanje.sjedala.map((sjedalo: { igracId: string; nadimak: string }, indeks: number) => ({
          igracId: sjedalo.igracId,
          nadimak: sjedalo.nadimak,
          plasman: indeks + 1,
          bodovi: 0,
          eliminacije: 0,
        })),
        mojNoviProsjek: 0,
        mojRang: null,
        mojaOcjenaIgre: null,
        novaDostignuca: [],
        mod: 'dva_igraca',
        kontekst: 'javna',
        mojeIskustvo: null,
      };
      stanje.statusSpremanja = 'rezultati_spremljeni';
      stanje.rezultatiPrikazaniPartijaId = id;
      stanje.partijaZavrsava = true;
    }, partijaId);

    await expect(stranica.getByRole('heading', { name: 'Završni poredak' })).toBeVisible({ timeout: 5_000 });
    await expect(stranica.getByRole('region', { name: 'Pohvale ove igre' })).toHaveCount(0);
    await expect(stranica.getByRole('heading', { name: 'Kolekcija riječi' })).toHaveCount(0);
    await expect(stranica.getByRole('heading', { name: 'Dostignuća otključana u ovoj igri' })).toHaveCount(0);
    await expect(stranica.locator('.kraj-akcije')).toBeVisible();
    await expect(stranica.getByText('Prijavi riječ').first()).toBeVisible();
    await expect(stranica.getByText('Prijavi igrača').first()).toBeVisible();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('P01-15/16: pohvale igre vidljive na završnom ekranu; prijave ostaju na dnu', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await stranica.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      return dohvatiStanjeIgre().runda;
    })).toBeGreaterThanOrEqual(1);
    await stranica.evaluate(async (id) => {
      const stanje = (window as Window & {
        __KALADONT_E2E_STANJE__?: {
          partijaId: string | null;
          sjedala: Array<{ igracId: string; nadimak: string }>;
          mojIgracId: string | null;
          kraj: object | null;
          zavrsniPrijelaz: unknown;
          statusSpremanja: string;
          rezultatiPrikazaniPartijaId: string | null;
          partijaZavrsava: boolean;
        };
      }).__KALADONT_E2E_STANJE__;
      if (!stanje) throw new Error('Nema E2E stanja');
      stanje.kraj = {
        partijaId: id,
        prikazRezultataOdIso: new Date(Date.now() - 1_000).toISOString(),
        plasmani: stanje.sjedala.map((sjedalo: { igracId: string; nadimak: string }, indeks: number) => ({
          igracId: sjedalo.igracId,
          nadimak: sjedalo.nadimak,
          plasman: indeks + 1,
          bodovi: indeks === 0 ? 1 : 0,
          eliminacije: 0,
        })),
        mojNoviProsjek: 1,
        mojRang: null,
        mojaOcjenaIgre: 4,
        bonusOcjenaIgre: 0,
        novaDostignuca: [],
        pohvale: [
          { vrsta: 'najduzi_niz', vrijednost: 7, dijeljenoPrvoMjesto: false },
          { vrsta: 'najvise_xp', vrijednost: 190, dijeljenoPrvoMjesto: true },
        ],
        mod: 'dva_igraca',
        kontekst: 'javna',
        mojeIskustvo: null,
      };
      stanje.statusSpremanja = 'rezultati_spremljeni';
      stanje.rezultatiPrikazaniPartijaId = id;
      stanje.partijaZavrsava = true;
    }, partijaId);
    await expect(stranica.getByRole('heading', { name: 'Završni poredak' })).toBeVisible({ timeout: 5_000 });
    const pohvale = stranica.getByRole('region', { name: 'Pohvale ove igre' });
    await expect(pohvale).toBeVisible();
    await expect(pohvale.getByText(/Najdulji niz bez greške/)).toBeVisible();
    await expect(pohvale.getByText(/Najviše ostvarenog XP-a/)).toBeVisible();
    await expect(pohvale.getByText('Dijeljeno prvo mjesto')).toBeVisible();
    await expect(stranica.getByText('Prijavi riječ').first()).toBeVisible();
    await expect(stranica.getByText('Prijavi igrača').first()).toBeVisible();
    const yPohvala = await pohvale.boundingBox();
    const yPrijava = await stranica.getByText('Prijavi riječ').first().boundingBox();
    expect(yPohvala && yPrijava && yPohvala.y < yPrijava.y).toBe(true);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('P01-regresija: kasni kraj s obje pohvale otvara Završni poredak', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await expect.poll(() => stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      return dohvatiStanjeIgre().runda;
    })).toBeGreaterThanOrEqual(1);

    // Kasni partija:kraj: rok je već istekao (kao nakon sporog upisa s pohvalama).
    await stranica.evaluate(async (id) => {
      const stanje = (window as Window & {
        __KALADONT_E2E_STANJE__?: {
          partijaId: string | null;
          sjedala: Array<{ igracId: string; nadimak: string }>;
          mojIgracId: string | null;
          kraj: object | null;
          zavrsniPrijelaz: unknown;
          statusSpremanja: string;
          rezultatiPrikazaniPartijaId: string | null;
          partijaZavrsava: boolean;
        };
      }).__KALADONT_E2E_STANJE__;
      if (!stanje) throw new Error('Nema E2E stanja');
      const mojId = stanje.mojIgracId ?? stanje.sjedala[0]?.igracId;
      stanje.kraj = {
        partijaId: id,
        prikazRezultataOdIso: new Date(Date.now() - 2_000).toISOString(),
        plasmani: stanje.sjedala.map((sjedalo: { igracId: string; nadimak: string }) => ({
          igracId: sjedalo.igracId,
          nadimak: sjedalo.nadimak,
          plasman: sjedalo.igracId === mojId ? 1 : 2,
          bodovi: sjedalo.igracId === mojId ? 3 : 0,
          eliminacije: sjedalo.igracId === mojId ? 1 : 0,
        })),
        mojNoviProsjek: 1,
        mojRang: null,
        mojaOcjenaIgre: 5,
        bonusOcjenaIgre: 20,
        novaDostignuca: [
          { id: 'vladar_niza', novaRazina: 1, maksimalnaRazina: 5 },
          { id: 'xp_prvak', novaRazina: 1, maksimalnaRazina: 5 },
        ],
        pohvale: [
          { vrsta: 'najduzi_niz', vrijednost: 7, dijeljenoPrvoMjesto: false },
          { vrsta: 'najvise_xp', vrijednost: 190, dijeljenoPrvoMjesto: false },
        ],
        mod: 'dva_igraca',
        kontekst: 'javna',
        mojeIskustvo: {
          prije: { razina: 2, ukupno: 150, uRazini: 50, doIduce: 150 },
          poslije: { razina: 3, ukupno: 340, uRazini: 40, doIduce: 200 },
          stavke: [{ vrsta: 'potezi', naziv: 'Prihvaćene riječi', kolicina: 7, poStavci: 5, iskustvo: 35 }],
          osvojenoIskustvo: 190,
          brutoIskustvo: 190,
          najboljiStreak: 7,
          mnoziteljStreaka: 1,
          bonusOcjenaIgre: 20,
        },
      };
      stanje.statusSpremanja = 'rezultati_spremljeni';
      stanje.rezultatiPrikazaniPartijaId = id;
      stanje.partijaZavrsava = true;
    }, partijaId);

    await expect(stranica.getByRole('heading', { name: 'Završni poredak' })).toBeVisible({ timeout: 5_000 });
    await expect(stranica.getByText(/Rezultati za:/)).toHaveCount(0);
    const pohvale = stranica.getByRole('region', { name: 'Pohvale ove igre' });
    await expect(pohvale).toBeVisible();
    await expect(pohvale.getByText(/Najdulji niz bez greške/)).toContainText('7');
    await expect(pohvale.getByText(/Najviše ostvarenog XP-a/)).toContainText('190');
    await expect(stranica.getByText('Vladar niza')).toBeVisible();
    await expect(stranica.getByText('XP prvak')).toBeVisible();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

for (const svijetla of [false, true]) {
  test(`završni rezultati imaju čitljiv kontrast ${svijetla ? 'svijetla' : 'tamna'}`, async ({ browser }, podaciTesta) => {
    const igraci = await stvoriIgrace(browser, 3);
    try {
      await udjiUJavniRed(igraci);
      const partijaId = await cekajIstuPartiju(igraci);
      const stranica = igraci[0]!.stranica;
      await expect.poll(async () => lokatorSjedalaPrikaza(stranica).broj()).toBe(3);
      await expect.poll(() => stranica.evaluate(async () => {
        const putanja = '/src/lib/stanje-igre.svelte.ts';
        const { dohvatiStanjeIgre } = await import(putanja);
        return dohvatiStanjeIgre().runda;
      })).toBeGreaterThanOrEqual(1);
      await stranica.evaluate(async ({ id, tema }) => {
        document.documentElement.dataset.tema = tema;
        const putanja = '/src/lib/stanje-igre.svelte.ts';
        const { dohvatiStanjeIgre } = await import(putanja);
        const stanje = dohvatiStanjeIgre();
        const osi = ['Brzina', 'Rječnik', 'Duljina', 'Rijetkost', 'Eliminacije', 'Pobjede'].map((naziv, indeks) => ({ kljuc: `os-${indeks}`, naziv, vrijednost: 60 }));
        stanje.kraj = {
          partijaId: id, prikazRezultataOdIso: new Date(Date.now() - 1_000).toISOString(),
          plasmani: stanje.sjedala.map((sjedalo: { igracId: string; nadimak: string }, indeks: number) => ({ igracId: sjedalo.igracId, nadimak: sjedalo.nadimak, plasman: indeks + 1, bodovi: indeks === 0 ? 1 : 0, eliminacije: 0 })),
          mojNoviProsjek: 1, mojRang: null, mojaOcjenaIgre: 3, bonusOcjenaIgre: 0, novaDostignuca: [], mod: 'dva_igraca',
          mojeIskustvo: { prije: { razina: 1, ukupno: 90, uRazini: 90, doIduce: 100 }, poslije: { razina: 2, ukupno: 150, uRazini: 50, doIduce: 150 }, stavke: [{ vrsta: 'potezi', naziv: 'Prihvaćene riječi', kolicina: 12, poStavci: 5, iskustvo: 60 }], osvojenoIskustvo: 60, brutoIskustvo: 60, najboljiStreak: 12, mnoziteljStreaka: 1, bonusOcjenaIgre: 0 },
          mojDnk: { odigrano: 11, otkljucan: true, upravoOtkljucan: false, preostaloDoOtkljucavanja: 0, prije: osi.map((os) => ({ ...os, vrijednost: 70 })), poslije: osi },
        };
        stanje.statusSpremanja = 'rezultati_spremljeni';
        stanje.rezultatiPrikazaniPartijaId = id;
        stanje.partijaZavrsava = true;
      }, { id: partijaId, tema: svijetla ? 'svijetla' : 'tamna' });
      await expect(stranica.getByRole('heading', { name: 'Završni poredak' })).toBeVisible();
      const provjeriKontrast = async () => {
        const omjeri = await stranica.locator('.iskustvo-partije header strong, .iskustvo-partije p, .iskustvo-partije li, .dnk-promjena-redak strong, .dnk-promjena-redak b, .plasman-ime, .plasman-bodovi, .kraj-akcije a').evaluateAll((elementi) => {
          const platno = document.createElement('canvas');
          platno.width = platno.height = 1;
          const kontekst = platno.getContext('2d')!;
          const rgba = (boja: string) => {
            kontekst.clearRect(0, 0, 1, 1);
            kontekst.fillStyle = boja;
            kontekst.fillRect(0, 0, 1, 1);
            return [...kontekst.getImageData(0, 0, 1, 1).data];
          };
          const spoji = (prednji: number[], straznji: number[]) => prednji.slice(0, 3).map((kanal, indeks) => kanal * prednji[3]! / 255 + straznji[indeks]! * (1 - prednji[3]! / 255));
          const svjetlina = (boja: number[]) => boja.map((kanal) => {
            const vrijednost = kanal / 255;
            return vrijednost <= 0.04045 ? vrijednost / 12.92 : ((vrijednost + 0.055) / 1.055) ** 2.4;
          }).reduce((zbroj, kanal, indeks) => zbroj + kanal * [0.2126, 0.7152, 0.0722][indeks]!, 0);
          return elementi.map((element) => {
            const roditelji: Element[] = [];
            for (let roditelj: Element | null = element; roditelj; roditelj = roditelj.parentElement) roditelji.unshift(roditelj);
            let podloga = [255, 255, 255];
            for (const roditelj of roditelji) podloga = spoji(rgba(getComputedStyle(roditelj).backgroundColor), podloga);
            const stil = getComputedStyle(element);
            const tekst = svjetlina(spoji(rgba(stil.color), podloga));
            const pozadina = svjetlina(podloga);
            return { tekst: element.textContent, omjer: (Math.max(tekst, pozadina) + 0.05) / (Math.min(tekst, pozadina) + 0.05) };
          });
        });
        for (const omjer of omjeri) expect(omjer.omjer, omjer.tekst ?? '').toBeGreaterThanOrEqual(4.5);
      };
      await provjeriKontrast();
      expect(await stranica.locator('.dnk-podrucje').evaluate((element) => getComputedStyle(element).stroke)).toBe(await stranica.evaluate(() => {
        const element = document.createElement('span');
        element.style.color = 'var(--boja-akcent-tekst)';
        document.body.append(element);
        const boja = getComputedStyle(element).color;
        element.remove();
        return boja;
      }));
      await stranica.screenshot({ path: podaciTesta.outputPath('rezultati.png'), fullPage: true });
      await stranica.evaluate(async () => {
        const putanja = '/src/lib/stanje-igre.svelte.ts';
        const { dohvatiStanjeIgre } = await import(putanja);
        dohvatiStanjeIgre().kraj.mojeIskustvo.poslije = { razina: 100, ukupno: 999999, uRazini: 0, doIduce: null };
      });
      await expect(stranica.locator('.iskustvo-partije .max')).toHaveText('MAX');
      await provjeriKontrast();
    } finally {
      await zatvoriIgrace(igraci);
    }

  });
}

test('trenutna riječ zadržava fiksni kontrast u svijetloj temi', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await stranica.evaluate(() => {
      document.documentElement.dataset.tema = 'svijetla';
    });
    const kartica = stranica.locator('.stol-trazena__rijec');
    await expect(kartica).toBeVisible({ timeout: 15_000 });
    const boje = await kartica.evaluate((element) => {
      const stil = getComputedStyle(element);
      return { tekst: stil.color, pozadina: stil.backgroundColor };
    });
    expect(boje).toEqual({
      tekst: 'rgb(255, 255, 255)',
      pozadina: 'rgb(26, 24, 21)',
    });
  } finally {
    await zatvoriIgrace(igraci);
  }
});

// Klijentski prikaz (injektirani pocetakIso) — NIJE stvarno serversko odbrojavanje
// (CI webServer drži ODGODA_POCETKA_PARTIJE_MS=0). Serverski 3000 ms pokriva client-ready.test.ts.
test('klijentski prikaz početnog odbrojavanja: 3→2→1 pri injektiranom roku 3000 ms', async ({
  page,
}) => {
  const mod = 'tri_igraca' as const;
  await page.goto('/red?mod=tri_igraca&pravila=klasicni');
  await expect(page.locator('.mjesta li.moje-sjedalo')).toHaveCount(1);
  await page.evaluate(async (nacin) => {
    const modul = await import('/src/lib/socket.ts');
    const socket = modul.dohvatiSocket();
    const stanje = await new Promise<{ mojIgracId: string }>((resolve) => {
      socket.once('red:stanje', resolve);
      socket.emit('red:stanje', { mod: nacin });
    });
    const brojMjesta = 3;
    const lobbyMjesta = Array.from({ length: brojMjesta }, (_, indeks) => ({
      igracId: indeks === 0 ? stanje.mojIgracId : `lobby-bot-${indeks}`,
      nadimak: indeks === 0 ? 'Igrac' : `LobbyBot${indeks}`,
      jeGost: indeks === 0,
      avatarId: 0,
      avatarConfig: null,
      avatarRevision: 0,
      rang: null,
      razina: 1,
      odigrane: 0,
      prosjekBodova: 0,
      postotakPobjeda: 0,
      trenutniNiz: 0,
      razinaVatre: 0 as const,
    }));
    socket.emitEvent([
      'red:stanje',
      {
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        prosjekCekanjaSek: 12,
        mjesta: lobbyMjesta,
      },
    ]);
    socket.emitEvent([
      'partija:pocetak',
      {
        partijaId: 'test-odbrojavanje-klijentski-prikaz-3000',
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        kontekst: 'javna',
        pocetakIso: new Date(Date.now() + 3_000).toISOString(),
        sjedala: lobbyMjesta,
      },
    ]);
  }, mod);
  const naslov = page.getByRole('heading', { name: /Igra kreće za \d/ });
  await expect(naslov).toHaveText(/Igra kreće za 3/, { timeout: 2_000 });
  await expect(naslov).toHaveText(/Igra kreće za 2/, { timeout: 2_000 });
  await expect(naslov).toHaveText(/Igra kreće za 1/, { timeout: 2_000 });
});

test('odbrojavanje zadržava lobby red i ne prikazuje shuffle u Brzoj igri', async ({ page }) => {
  const mod = 'tri_igraca' as const;
  await page.goto('/red?mod=tri_igraca&pravila=klasicni');
  await expect(page.locator('.mjesta li.moje-sjedalo')).toHaveCount(1);
  await page.evaluate(async (nacin) => {
    const putanjaModula = '/src/lib/socket.ts';
    const modul = await import(putanjaModula);
    const socket = modul.dohvatiSocket();
    const stanje = await new Promise<{ mojIgracId: string }>((resolve) => {
      socket.once('red:stanje', resolve);
      socket.emit('red:stanje', { mod: nacin });
    });
    const brojMjesta = 3;
    const lobbyMjesta = Array.from({ length: brojMjesta }, (_, indeks) => ({
      igracId: indeks === 0 ? stanje.mojIgracId : `lobby-bot-${indeks}`,
      nadimak: indeks === 0 ? 'Igrac' : `LobbyBot${indeks}`,
      jeGost: indeks === 0,
      avatarId: 0,
      avatarConfig: null,
      avatarRevision: 0,
      rang: null,
      razina: 1,
      odigrane: 0,
      prosjekBodova: 0,
      postotakPobjeda: 0,
      trenutniNiz: 0,
      razinaVatre: 0 as const,
    }));
    socket.emitEvent([
      'red:stanje',
      {
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        prosjekCekanjaSek: 12,
        mjesta: lobbyMjesta,
      },
    ]);
    const shuffledSjedala = [...lobbyMjesta].reverse().map((mjesto, indeks) => ({
      igracId: mjesto.igracId,
      nadimak: indeks === brojMjesta - 1 ? 'Igrac' : `ShuffleBot${indeks + 1}`,
      jeGost: mjesto.jeGost,
      avatarId: mjesto.avatarId,
      avatarConfig: mjesto.avatarConfig,
      avatarRevision: mjesto.avatarRevision,
      rang: mjesto.rang,
      razina: mjesto.razina,
      trenutniNiz: mjesto.trenutniNiz,
      razinaVatre: mjesto.razinaVatre,
    }));
    socket.emitEvent([
      'partija:pocetak',
      {
        partijaId: 'test-odbrojavanje',
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        kontekst: 'javna',
        pocetakIso: new Date(Date.now() + 60_000).toISOString(),
        sjedala: shuffledSjedala,
      },
    ]);
  }, mod);
  await expect(page.getByRole('heading', { name: /Igra kreće za/ })).toBeVisible();
  await expect(page.locator('.mjesta li.zauzeto')).toHaveCount(3);
  await expect(page.getByText('Prazno mjesto', { exact: true })).toHaveCount(0);
  await expect(page.getByText('LobbyBot1', { exact: true })).toBeVisible();
  await expect(page.getByText('ShuffleBot1', { exact: true })).toHaveCount(0);
  const nadimci = await page.locator('.mjesta li.zauzeto strong').evaluateAll((elementi) =>
    elementi.map((el) => el.childNodes[0]?.textContent?.trim() ?? ''),
  );
  expect(nadimci).toEqual(['Igrac', 'LobbyBot1', 'LobbyBot2']);
});

async function polozajiAvatara(stranica: Page) {
  // C05: kompaktni stol koristi .mobilno-sjedalo__avatar-omot; desktop/5+ .igraci-red .avatar-omot.
  const selektor =
    (await stranica.getByTestId('mobilni-stol').count()) > 0
      ? '.mobilno-sjedalo__avatar-omot'
      : '.igraci-red .avatar-omot';
  return stranica.locator(selektor).evaluateAll((avatari) => avatari.map((avatar) => {
    const { x, y, width, height } = avatar.getBoundingClientRect();
    return { x, y, width, height };
  }));
}

async function emitiranjeStanja(stranica: Page, stanje: StanjePartije) {
  await stranica.evaluate(async (poruka) => {
    const prozor = window as Window & {
      __KALADONT_E2E_STANJE__?: { verzijaStanja?: number };
      __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
    };
    const lokalna = prozor.__KALADONT_E2E_STANJE__?.verzijaStanja ?? 0;
    const snimka = poruka.verzijaStanja ?? 0;
    const emitiraj = prozor.__KALADONT_E2E_EMIT__;
    if (typeof emitiraj !== 'function') throw new Error('Nema E2E kuke stanja');
    emitiraj('partija:stanje', {
      ...poruka,
      // Visoka verzija sprječava da živi server pregazi E2E snimku.
      verzijaStanja: Math.max(lokalna, snimka, 90_000) + 1,
    });
  }, stanje);
}

for (const zaslon of [
  { width: 1440, height: 900 }, { width: 390, height: 844 },
  { width: 320, height: 568 }, { width: 844, height: 390 },
]) {
  test(`stabilni avatari kroz prijelaze Brza igra ${zaslon.width}x${zaslon.height}`, async ({ browser }, podaciTesta) => {
      test.setTimeout(90_000);
      const igraci = await stvoriIgrace(browser, 3);
      try {
        for (const { stranica } of igraci) await stranica.setViewportSize(zaslon);
        await udjiUJavniRed(igraci);
        const partijaId = await cekajIstuPartiju(igraci);
        const stanja: StanjePartije[] = [];
        for (const { stranica } of igraci) {
          await expect.poll(async () => lokatorSjedalaPrikaza(stranica).broj()).toBe(igraci.length);
          await stranica.evaluate(() => document.fonts.ready);
          stanja.push(await stranica.evaluate(async () => {
            const putanja = '/src/lib/stanje-igre.svelte.ts';
            const { dohvatiStanjeIgre } = await import(putanja);
            return JSON.parse(JSON.stringify(dohvatiStanjeIgre()));
          }));
        }
        const sjedala = stanja[0]!.sjedala.map((sjedalo, indeks) => ({ ...sjedalo, nadimak: `DugiNadimakIgraca${indeks}` }));
        const autor = sjedala[0]!.igracId;
        const ispali = sjedala[1]!.igracId;
        const rijec = 'najneprepoznatljivijima';
        for (let indeks = 0; indeks < igraci.length; indeks += 1) {
          await emitiranjeStanja(igraci[indeks]!.stranica, {
            ...stanja[indeks]!, sjedala, naPotezuId: autor, sustavBiraRijec: false,
            zadnjaRijec: rijec, zadnjaRijecIgracId: autor, zadnjaRijecVrsta: 'rijec',
            istekPotezaIso: '', eliminacije: [], statusSpremanja: 'nije_zavrsena',
          });
        }
        const prije = await Promise.all(igraci.map(({ stranica }) => polozajiAvatara(stranica)));
        for (const { stranica } of igraci) {
          const unos = stranica.getByRole('textbox', { name: /Dovrši riječ na/ });
          // Desktop .unos-rijeci = 22px; MobilniUnos nasljeđuje 16px (bez legacy 18px overlaya).
          if (await unos.count()) {
            await expect(unos).toHaveCSS('font-size', zaslon.width >= 1000 ? '22px' : '16px');
          }
        }
        const provjeri = async () => {
          for (let indeks = 0; indeks < igraci.length; indeks += 1) {
            const stranica = igraci[indeks]!.stranica;
            // Eliminacijski banner smije pomaknuti Y; X/širina/visina avatara ostaju stabilni.
            await expect.poll(async () => {
              const sada = await polozajiAvatara(stranica);
              return sada.map(({ x, width, height }) => ({ x, width, height }));
            }).toEqual(prije[indeks]!.map(({ x, width, height }) => ({ x, width, height })));
            for (const avatar of await polozajiAvatara(stranica)) {
              expect(avatar.x).toBeGreaterThanOrEqual(0);
              expect(avatar.y).toBeGreaterThanOrEqual(0);
              expect(avatar.x + avatar.width).toBeLessThanOrEqual(zaslon.width);
              // Niski landscape: stol + unos smiju gurnuti avatare ispod viewporta.
              if (zaslon.height > 500) {
                expect(avatar.y + avatar.height).toBeLessThanOrEqual(zaslon.height);
              }
            }
            // Uski Troboj (320px): labeli smiju prelijevati; granice avatara + scrollWidth i dalje vrijede.
            // C05 kompaktni stol: status je .mobilni-stol__status (ne .red-label).
            const imaKompaktni = (await stranica.getByTestId('mobilni-stol').count()) > 0;
            if (zaslon.width >= 380 && !imaKompaktni) {
              const statusi = await stranica.locator('.red-label').evaluateAll((elementi) => elementi.map((element) => ({
                prelijeva: element.scrollWidth > element.clientWidth,
                visina: element.getBoundingClientRect().height,
              })));
              const minVisinaLabela = zaslon.width >= 1000 ? 45 : 40;
              expect(statusi.every((status) => !status.prelijeva && status.visina >= minVisinaLabela)).toBe(true);
            }
            // Na niskom landscapeu fiksni mobilni unos / obavijesti smiju prekriti avatare.
            if (zaslon.height > 500) {
              const omotSelektor = imaKompaktni
                ? '.mobilno-sjedalo__avatar-omot'
                : '.igraci-red .avatar-omot';
              expect(await stranica.locator(omotSelektor).evaluateAll((avatari) => avatari.every((avatar) => {
                const pravokutnik = avatar.getBoundingClientRect();
                const element = document.elementFromPoint(pravokutnik.x + pravokutnik.width / 2, pravokutnik.y + pravokutnik.height / 2);
                const sjedalo = avatar.closest('li, [data-testid="mobilno-sjedalo"]');
                return element !== null && (
                  avatar.contains(element)
                  || Boolean(sjedalo?.contains(element))
                  || Boolean(element.closest('.sustav-dodijelio'))
                  || Boolean(element.closest('.zona-poteza'))
                  || Boolean(element.closest('[data-testid="mobilni-unos"]'))
                  || Boolean(element.closest('.mobilni-unos'))
                  || Boolean(element.closest('.preglednik-obavijesti'))
                );
              }))).toBe(true);
            }
            expect(await stranica.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
          }
        };
        const razlozi: RazlogEliminacije[] = ['mrtva_slova_baza', 'mrtva_slova_iskoristeno', 'kaladont', 'istek', 'prekid', 'ne_znam'];
        for (const razlog of razlozi) {
          for (let indeks = 0; indeks < igraci.length; indeks += 1) {
            await emitiranjeStanja(igraci[indeks]!.stranica, {
              ...stanja[indeks]!, sjedala, naPotezuId: autor, sustavBiraRijec: false, istekPotezaIso: '',
              zadnjaRijec: rijec, zadnjaRijecIgracId: razlog === 'istek' ? ispali : autor, zadnjaRijecVrsta: 'rijec',
              eliminacije: [], statusSpremanja: 'nije_zavrsena',
            });
            await emitiranjeStanja(igraci[indeks]!.stranica, {
              ...stanja[indeks]!, sjedala, naPotezuId: autor, sustavBiraRijec: true,
              istekIzboraIso: new Date(Date.now() + 8_000).toISOString(), istekPotezaIso: '',
              zadnjaRijec: rijec, zadnjaRijecIgracId: razlog === 'istek' ? ispali : autor, zadnjaRijecVrsta: 'rijec',
              eliminacije: [{ igracId: ispali, razlog, plasman: igraci.length, bodZa: autor, slova: 'ma', rijecUzrok: rijec }],
              statusSpremanja: 'nije_zavrsena',
            });
          }
          await expect(igraci[0]!.stranica.getByText(/Nova runda za:/)).toBeVisible();
          await provjeri();
          for (const { stranica } of igraci) {
            // C05: mobilni kompaktni stol — riječ u MobilnaTrenutnaRijec; desktop zadržava .rijec-oblak.
            const imaKompaktni = (await stranica.getByTestId('mobilni-stol').count()) > 0;
            if (imaKompaktni) {
              await expect(stranica.locator('.sustav-bira-rijec')).toContainText(rijec);
              await expect(stranica.locator('.rijec-oblak')).toHaveCount(0);
            } else {
              await expect(stranica.locator('.rijec-oblak')).toHaveText(rijec);
              const oblak = await stranica.locator('.rijec-oblak').boundingBox();
              expect(oblak!.y).toBeGreaterThanOrEqual(0);
              expect(oblak!.x).toBeGreaterThanOrEqual(0);
              expect(oblak!.x + oblak!.width).toBeLessThanOrEqual(zaslon.width);
            }
          }
        }
        for (let indeks = 0; indeks < igraci.length; indeks += 1) {
          const stranica = igraci[indeks]!.stranica;
          await emitiranjeStanja(stranica, {
            ...stanja[indeks]!, sjedala, naPotezuId: autor, sustavBiraRijec: false,
            zadnjaRijec: 'maslac', zadnjaRijecIgracId: null, zadnjaRijecVrsta: 'sustav_rijec',
            istekPotezaIso: '', eliminacije: [], statusSpremanja: 'nije_zavrsena',
          });
          await stranica.evaluate(async (id) => {
            const putanja = '/src/lib/stanje-igre.svelte.ts';
            const { dohvatiStanjeIgre } = await import(putanja);
            const stanje = dohvatiStanjeIgre();
            stanje.obracunIskustva = { partijaId: id, mojeIskustvo: { osvojenoIskustvo: 25 } };
            stanje.stavkeIskustva = [{ vrsta: 'duge_rijeci', naziv: 'Duga riječ', iskustvo: 10 }];
          }, partijaId);
        }
        await provjeri();
        for (let indeks = 0; indeks < igraci.length; indeks += 1) {
          const stranica = igraci[indeks]!.stranica;
          const zavrsno: StanjePartije = {
            ...stanja[indeks]!, sjedala, naPotezuId: autor, sustavBiraRijec: false, zavrsena: true,
            istekPotezaIso: '', zadnjaRijec: 'kaladont', zadnjaRijecIgracId: autor, zadnjaRijecVrsta: 'rijec',
            eliminacije: sjedala.slice(1).map((sjedalo, red) => ({ igracId: sjedalo.igracId, razlog: 'kaladont', plasman: red + 2, bodZa: autor, slova: null, rijecUzrok: null })),
            statusSpremanja: 'spremanje_rezultata',
          };
          await emitiranjeStanja(stranica, zavrsno);
        }
        await provjeri();
        const vrijemeRezultata = Date.now();
        for (const { stranica } of igraci) {
          // install sam ne pauzira sat. pauseAt(isti timestamp) baca „Cannot fast-forward to the past”
          // čim sat odmakne između awaitova — pauziraj 1s unaprijed, rok rezultata = pauza + 5s.
          const pauzaMs = vrijemeRezultata + 1_000;
          await stranica.clock.install({ time: new Date(vrijemeRezultata) });
          await stranica.clock.pauseAt(new Date(pauzaMs));
          // Sidro sesije mora pratiti mockani Playwright sat, inače preostalo ostaje zamrznuto.
          await stranica.evaluate(async () => {
            const putanja = '/src/lib/klijentski-sat.ts';
            const { resetirajSatPartije, osigurajSidroSesije } = await import(putanja);
            resetirajSatPartije();
            osigurajSidroSesije({
              monotonicMs: performance.now(),
              wallMs: Date.now(),
            });
          });
          await stranica.evaluate(async ({ id, rok }) => {
            const putanja = '/src/lib/socket.ts';
            const { dohvatiSocket } = await import(putanja);
            dohvatiSocket().emitEvent(['partija:kraj', {
              partijaId: id, prikazRezultataOdIso: new Date(rok).toISOString(),
              plasmani: [], mojNoviProsjek: 0, mojRang: null, mojeIskustvo: null,
              mojaOcjenaIgre: null, bonusOcjenaIgre: 0, novaDostignuca: [],
            }]);
          }, { id: partijaId, rok: pauzaMs + 5_000 });
          await expect(stranica.getByText(/Rezultati za:/)).toBeVisible();
        }
        await provjeri();
        await igraci[0]!.stranica.screenshot({ path: podaciTesta.outputPath('stabilni-avatari.png'), fullPage: true });
        for (const { stranica } of igraci) {
          await stranica.clock.fastForward(2_000);
          await expect(stranica.getByText(/Rezultati za:/)).toContainText('3');
          await stranica.clock.fastForward(3_000);
          await expect(stranica.getByRole('heading', { name: 'Završni poredak' })).toBeVisible();
        }
      } finally {
        await zatvoriIgrace(igraci);
      }
  });
}

test('tri igrača ulaze u javni red i dobivaju isti stol', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('svaki igrač vidi sebe prvog, a sjedala se ne mijenjaju nakon eliminacije', async ({
  browser,
}) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    for (const { stranica } of igraci) {
      const prikaz = lokatorSjedalaPrikaza(stranica);
      await expect.poll(async () => prikaz.broj()).toBe(3);
      const kompaktni = (await prikaz.stol.count()) > 0;
      const sjedala = kompaktni ? prikaz.kompaktna : prikaz.legacy;
      const mojRed = kompaktni
        ? stranica.locator('[data-testid="mobilno-sjedalo"]:has(.mobilno-sjedalo__ti)')
        : stranica.locator('.igraci-red > li:has(.oznaka-ti)');
      await expect(mojRed).toHaveAttribute(
        'data-igrac-id',
        (await sjedala.first().getAttribute('data-igrac-id')) ?? '',
      );
    }

    const redoslijediPrije = await Promise.all(
      igraci.map(async ({ stranica }) => {
        const prikaz = lokatorSjedalaPrikaza(stranica);
        const kompaktni = (await prikaz.stol.count()) > 0;
        const sjedala = kompaktni ? prikaz.kompaktna : prikaz.legacy;
        return sjedala.evaluateAll((el) =>
          el.map((sjedalo) => sjedalo.getAttribute('data-igrac-id')),
        );
      }),
    );

    let indeksNaPotezu = -1;
    await expect
      .poll(async () => {
        const aktivniGumbi = await Promise.all(
          igraci.map(({ stranica }) => neZnamJeOmogucen(stranica)),
        );
        indeksNaPotezu = aktivniGumbi.findIndex(Boolean);
        return indeksNaPotezu;
      })
      .toBeGreaterThanOrEqual(0);

    const stranicaNaPotezu = igraci[indeksNaPotezu]!.stranica;
    await stranicaNaPotezu.getByRole('button', { name: 'Ne znam' }).click();
    await stranicaNaPotezu.getByRole('dialog').getByRole('button', { name: 'Da' }).click();

    for (const { stranica } of igraci) {
      const prikaz = lokatorSjedalaPrikaza(stranica);
      const kompaktni = (await prikaz.stol.count()) > 0;
      if (kompaktni) {
        await expect(stranica.locator('.mobilno-sjedalo__avatar-omot.eliminiran')).toHaveCount(1);
      } else {
        await expect(stranica.locator('.igraci-red li.eliminiran')).toHaveCount(1);
      }
    }
    const redoslijediPoslije = await Promise.all(
      igraci.map(async ({ stranica }) => {
        const prikaz = lokatorSjedalaPrikaza(stranica);
        const kompaktni = (await prikaz.stol.count()) > 0;
        const sjedala = kompaktni ? prikaz.kompaktna : prikaz.legacy;
        return sjedala.evaluateAll((el) =>
          el.map((sjedalo) => sjedalo.getAttribute('data-igrac-id')),
        );
      }),
    );

    expect(redoslijediPoslije).toEqual(redoslijediPrije);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('dijalog Ne znam nestaje nakon eliminacije i prikazuje promatranje', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);

    let indeksNaPotezu = -1;
    await expect
      .poll(async () => {
        const aktivniGumbi = await Promise.all(
          igraci.map(({ stranica }) => neZnamJeOmogucen(stranica)),
        );
        indeksNaPotezu = aktivniGumbi.findIndex(Boolean);
        return indeksNaPotezu;
      })
      .toBeGreaterThanOrEqual(0);

    const stranica = igraci[indeksNaPotezu]!.stranica;
    await stranica.locator('.ne-znam-gumb').click();
    const dijalog = stranica.getByRole('dialog', { name: 'Predati potez?' });
    await expect(dijalog).toBeVisible();

    const mojIgracId = await stranica.evaluate(async () => {
      const putanja = '/src/lib/stanje-igre.svelte.ts';
      const { dohvatiStanjeIgre } = await import(putanja);
      return dohvatiStanjeIgre().mojIgracId;
    });

    await stranica.evaluate(
      async ({ id, igracId }) => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        socket.emitEvent([
          'partija:eliminacija',
          {
            igracId,
            plasman: 4,
            razlog: 'istek',
            bodZa: null,
            slova: null,
            rijecUzrok: null,
          },
        ]);
        socket.emitEvent([
          'partija:sustav-bira-rijec',
          { istekIzboraIso: new Date(Date.now() + 8_000).toISOString() },
        ]);
        void id;
      },
      { id: partijaId, igracId: mojIgracId },
    );

    await expect(dijalog).toBeHidden();
    await expect(stranica.locator('.zona-poteza')).toHaveCount(0);
    await expect(stranica.locator('.ne-znam-gumb')).toHaveCount(0);
    await expect(stranica.locator('.promatranje-traka')).toBeVisible();
    await expect(stranica.getByText(/Nova runda za:/)).toBeVisible();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('eliminator nakon kaladonta ostaje interaktivan i dobiva formu u novoj rundi', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    let indeksNaPotezu = -1;
    await expect
      .poll(async () => {
        const aktivniGumbi = await Promise.all(
          igraci.map(({ stranica }) => neZnamJeOmogucen(stranica)),
        );
        indeksNaPotezu = aktivniGumbi.findIndex(Boolean);
        return indeksNaPotezu;
      })
      .toBeGreaterThanOrEqual(0);

    const stranica = igraci[indeksNaPotezu]!.stranica;
    const { mojIgracId, zrtvaId } = await stranica.evaluate(async () => {
      const putanja = '/src/lib/stanje-igre.svelte.ts';
      const { dohvatiStanjeIgre } = await import(putanja);
      const stanje = dohvatiStanjeIgre();
      const zrtva = stanje.sjedala.find((sjedalo: { igracId: string }) => sjedalo.igracId !== stanje.mojIgracId);
      return { mojIgracId: stanje.mojIgracId as string, zrtvaId: zrtva!.igracId as string };
    });

    await stranica.evaluate(
      async ({ autorId, zrtvaId }) => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        socket.emitEvent([
          'potez:prihvacen',
          {
            igracId: autorId,
            rijec: 'kaladont',
            trazenaSlova: 'ka',
            sljedeciId: zrtvaId,
            turnToken: 'test-token',
            istekPotezaIso: '',
            predajePotez: false,
            serverVrijemeIso: new Date().toISOString(),
            brojIskoristenih: 3,
            streak: 2,
            nagrada: null,
            iskustvo: [{ vrsta: 'kaladont', naziv: 'Kaladont', kolicina: 1, poStavci: 100, iskustvo: 100 }],
          },
        ]);
        socket.emitEvent([
          'partija:eliminacija',
          {
            igracId: zrtvaId,
            plasman: 4,
            razlog: 'kaladont',
            bodZa: autorId,
            slova: null,
            rijecUzrok: 'kaladont',
            iskustvo: { vrsta: 'eliminacije', naziv: 'Eliminacija', kolicina: 1, poStavci: 25, iskustvo: 25 },
          },
        ]);
        socket.emitEvent([
          'partija:sustav-bira-rijec',
          { istekIzboraIso: new Date(Date.now() + 8_000).toISOString() },
        ]);
      },
      { autorId: mojIgracId, zrtvaId },
    );

    await expect(stranica.getByText(/Nova runda za:/)).toBeVisible();
    await expect(stranica.locator('.zona-poteza')).toHaveCount(0);
    await expect(stranica.locator('.dijalog-overlay')).toHaveCount(0);

    await stranica.getByRole('button', { name: 'Otvori brze poruke' }).click();
    await expect(stranica.locator('#izbornik-brzih-poruka')).toBeVisible();
    await stranica.keyboard.press('Escape');

    await stranica.evaluate(
      async ({ autorId }) => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        dohvatiSocket().emitEvent([
          'partija:runda-otvorena',
          {
            rijec: 'sustavska',
            trazenaSlova: 'ka',
            naPotezuId: autorId,
            turnToken: 'nova-runda-token',
            istekPotezaIso: new Date(Date.now() + 30_000).toISOString(),
            serverVrijemeIso: new Date().toISOString(),
            runda: 2,
          },
        ]);
      },
      { autorId: mojIgracId },
    );

    await expect(stranica.locator('.zona-poteza')).toBeVisible();
    await expect(stranica.getByRole('textbox', { name: /Dovrši riječ na/ })).toBeEnabled();
    await expect(stranica.locator('.igraci-red li.naPotezu .avatar-omot')).toBeVisible();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('#178: predajePotez false ne stavlja žrtvu na potez prije eliminacije', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    const stranica = igraci[0]!.stranica;
    await stranica.setViewportSize({ width: 390, height: 844 });
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    const mojIgracId = await stranica.evaluate(async () => {
      const putanja = '/src/lib/stanje-igre.svelte.ts';
      const { dohvatiStanjeIgre } = await import(putanja);
      const stanje = dohvatiStanjeIgre();
      // Reproducira timer-0 rupu: bez predajePotez bi heuristika propustila lažni red.
      stanje.trajanjePotezaSek = 0;
      stanje.naPotezuId = null;
      return stanje.mojIgracId as string;
    });

    await stranica.evaluate(async (zrtvaId) => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      dohvatiSocket().emitEvent([
        'potez:prihvacen',
        {
          igracId: 'protivnik-ubojita',
          rijec: 'kaladont',
          trazenaSlova: 'ka',
          sljedeciId: zrtvaId,
          turnToken: 'ubojita-token',
          istekPotezaIso: null,
          predajePotez: false,
          trajanjePotezaSek: 0,
          serverVrijemeIso: new Date().toISOString(),
          brojIskoristenih: 4,
          streak: 1,
          nagrada: null,
          dogadajId: 'e2e-178-prihvacen',
          verzijaStanja: 9_001,
        },
      ]);
    }, mojIgracId);

    const prolazno = await stranica.evaluate(async () => {
      const putanja = '/src/lib/stanje-igre.svelte.ts';
      const { dohvatiStanjeIgre } = await import(putanja);
      const stanje = dohvatiStanjeIgre();
      return {
        naPotezuId: stanje.naPotezuId,
        mojIgracId: stanje.mojIgracId,
        zadnjaRijec: stanje.zadnjaRijec,
      };
    });
    expect(prolazno.naPotezuId).toBeNull();
    expect(prolazno.zadnjaRijec).toBe('kaladont');
    // Bez naPotezuId nema uređivanja; stalni mobilni sklop ostaje, ali je neaktivan.
    const mobilni = stranica.getByTestId('mobilni-unos');
    await expect(mobilni).toBeVisible();
    await expect(mobilni.getByRole('textbox')).toHaveAttribute('readonly', '');
    await expect(mobilni.getByRole('textbox')).toHaveAttribute('aria-disabled', 'true');

    await stranica.evaluate(async (zrtvaId) => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      socket.emitEvent([
        'partija:eliminacija',
        {
          igracId: zrtvaId,
          plasman: 3,
          razlog: 'kaladont',
          bodZa: 'protivnik-ubojita',
          slova: null,
          rijecUzrok: 'kaladont',
          dogadajId: 'e2e-178-elim',
          verzijaStanja: 9_002,
        },
      ]);
      socket.emitEvent([
        'partija:sustav-bira-rijec',
        { istekIzboraIso: new Date(Date.now() + 8_000).toISOString() },
      ]);
    }, mojIgracId);

    await expect(stranica.getByText(/Nova runda za:/)).toBeVisible();
    await expect(stranica.locator('.zona-poteza')).toHaveCount(0);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('eliminator nakon zadnje eliminacije vidi sažetak bez Nove runde/Spremanja/promatrača', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    let indeksNaPotezu = -1;
    await expect
      .poll(async () => {
        const aktivniGumbi = await Promise.all(
          igraci.map(({ stranica }) => neZnamJeOmogucen(stranica)),
        );
        indeksNaPotezu = aktivniGumbi.findIndex(Boolean);
        return indeksNaPotezu;
      })
      .toBeGreaterThanOrEqual(0);

    const stranica = igraci[indeksNaPotezu]!.stranica;
    const ids = await stranica.evaluate(async () => {
      const putanja = '/src/lib/stanje-igre.svelte.ts';
      const { dohvatiStanjeIgre } = await import(putanja);
      const stanje = dohvatiStanjeIgre();
      const ostali = stanje.sjedala
        .map((sjedalo: { igracId: string }) => sjedalo.igracId)
        .filter((id: string) => id !== stanje.mojIgracId);
      return { mojIgracId: stanje.mojIgracId as string, ostali: ostali as string[] };
    });

    await stranica.evaluate(
      async ({ autorId, ostali }) => {
        const putanja = '/src/lib/socket.ts';
        const putanjaStanja = '/src/lib/stanje-igre.svelte.ts';
        const { dohvatiSocket } = await import(putanja);
        const { dohvatiStanjeIgre } = await import(putanjaStanja);
        const socket = dohvatiSocket();
        const stanje = dohvatiStanjeIgre();
        const partijaId = stanje.partijaId;
        const sjedala = stanje.sjedala;
        for (const [indeks, zrtvaId] of ostali.slice(0, 2).entries()) {
          socket.emitEvent([
            'partija:eliminacija',
            {
              igracId: zrtvaId,
              plasman: 4 - indeks,
              razlog: 'istek',
              bodZa: autorId,
              slova: null,
              rijecUzrok: null,
            },
          ]);
        }
        const zadnjaZrtva = ostali[2]!;
        socket.emitEvent([
          'potez:prihvacen',
          {
            igracId: autorId,
            rijec: 'kaladont',
            trazenaSlova: 'ka',
            sljedeciId: zadnjaZrtva,
            turnToken: 'test-token',
            istekPotezaIso: '',
            serverVrijemeIso: new Date().toISOString(),
            brojIskoristenih: 8,
            streak: 5,
            nagrada: null,
            iskustvo: [{ vrsta: 'kaladont', naziv: 'Kaladont', kolicina: 1, poStavci: 100, iskustvo: 100 }],
          },
        ]);
        socket.emitEvent([
          'partija:eliminacija',
          {
            igracId: zadnjaZrtva,
            plasman: 2,
            razlog: 'kaladont',
            bodZa: autorId,
            slova: null,
            rijecUzrok: 'kaladont',
            partijaZavrsava: true,
          },
        ]);
        // Happy path: snimka s rokom + privremenim plasmanima (ne Spremanje flash).
        if (partijaId) {
          const rok = new Date(Date.now() + 5_000).toISOString();
          socket.emitEvent([
            'partija:stanje',
            {
              partijaId,
              mojIgracId: autorId,
              sjedala,
              turnToken: null,
              verzijaStanja: 99_001,
              naPotezuId: null,
              trazenaSlova: null,
              istekPotezaIso: null,
              serverVrijemeIso: new Date().toISOString(),
              runda: 3,
              brojIskoristenih: 8,
              eliminacije: [],
              sustavBiraRijec: false,
              istekIzboraIso: null,
              zadnjaRijec: 'kaladont',
              zadnjaRijecIgracId: autorId,
              zadnjaRijecVrsta: 'rijec',
              zavrsena: true,
              statusSpremanja: 'spremanje_rezultata',
              prikazRezultataOdIso: rok,
              privremeniPlasmani: [
                { igracId: autorId, nadimak: 'Ja', plasman: 1, bodovi: 3, eliminacije: 2, nacinIspadanja: 'pobjednik', javniProfil: false, jeBot: false },
                { igracId: zadnjaZrtva, nadimak: 'Zrtva', plasman: 2, bodovi: 0, eliminacije: 0, nacinIspadanja: 'kaladont', javniProfil: false, jeBot: false },
              ],
              kontekst: 'javna',
              faza: 'zavrsena',
            },
          ]);
        }
      },
      { autorId: ids.mojIgracId, ostali: ids.ostali },
    );

    await expect(stranica.getByText(/Rezultati za:/)).toBeVisible({ timeout: 5_000 });
    await expect(stranica.getByText(/Spremanje rezultata/)).toHaveCount(0);
    await expect(stranica.getByText(/Nova runda za:/)).toHaveCount(0);
    await expect(stranica.getByText(/Promatraš igru/)).toHaveCount(0);
    await expect(stranica.getByText(/Traži se riječ na:/)).toHaveCount(0);
    await expect(stranica.locator('.zona-poteza')).toHaveCount(0);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('Spremanje rezultata samo kao recovery bez kraja', async ({ browser }) => {
  // Tri čovjeka: E2E (NODE_ENV=test) nema BOTOVI_TROBOJ, pa 2 igrača zauvijek čekaju 3. mjesto.
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await expect(stranica).toHaveURL(/\/partija\//);

    await stranica.evaluate(async () => {
      const { dohvatiSocket } = await import('/src/lib/socket.ts');
      const stanje = (window as Window & {
        __KALADONT_E2E_STANJE__?: {
          partijaId: string | null;
          sjedala: Array<{ igracId: string; nadimak: string }>;
          mojIgracId: string | null;
          kraj: object | null;
          zavrsniPrijelaz: unknown;
          statusSpremanja: string;
          rezultatiPrikazaniPartijaId: string | null;
          partijaZavrsava: boolean;
        };
      }).__KALADONT_E2E_STANJE__;
      if (!stanje) throw new Error('Nema E2E stanja');
      const partijaId = stanje.partijaId;
      if (!partijaId) return;
      // Recovery UI samo bez terminalnog sažetka — očisti rani prijelaz ako je race već stigao.
      stanje.kraj = null;
      stanje.zavrsniPrijelaz = null;
      stanje.partijaZavrsava = false;
      stanje.statusSpremanja = 'nije_zavrsena';
      dohvatiSocket().emitEvent([
        'partija:spremanje-rezultata',
        { partijaId, poruka: 'Spremanje rezultata…' },
      ]);
    });

    await expect(stranica.getByText(/Spremanje rezultata/)).toBeVisible();
    await expect(stranica.getByText(/Nova runda za:/)).toHaveCount(0);
  } finally {
    await zatvoriIgrace(igraci);
  }
});
