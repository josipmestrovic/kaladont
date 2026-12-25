/**
 * #208 — browser history: red, Back, deep-link, Obavijesti, fokus.
 * Ne pokretati lokalno bez odobrenja; CI pokriva na kontrolnoj točki.
 */
import { expect, test } from '@playwright/test';
import {
  cekajIstuPartiju,
  stvoriIgrace,
  udjiUJavniRed,
  zatvoriIgrace,
} from './pomocnici/igraci.js';
import { idiUBrzuIgru } from './pomocnici/naslovnica.js';

async function injektirajKrajPartije(
  stranica: import('@playwright/test').Page,
  partijaId: string,
  igracId: string,
) {
  await stranica.evaluate(
    ({ id, igracId: mojId }) => {
      (
        window as unknown as {
          __KALADONT_E2E_EMIT__: (e: string, d: unknown) => void;
        }
      ).__KALADONT_E2E_EMIT__('partija:kraj', {
        partijaId: id,
        serverVrijemeIso: new Date().toISOString(),
        plasmani: [
          {
            igracId: mojId,
            nadimak: 'Ja',
            plasman: 1,
            bodovi: 3,
            eliminacije: 0,
            nacinIspadanja: 'pobjednik',
            javniProfil: false,
            jeBot: false,
          },
        ],
        mojNoviProsjek: 0,
        mojRang: null,
        mojeIskustvo: null,
        novaDostignuca: [],
        kontekst: 'javna',
        mod: 'tri_igraca',
        pravila: 'klasicni',
      });
    },
    { id: partijaId, igracId },
  );
}

test('#208: cold-open /red ulazi u lobby; Back s rezultata ide na naslovnicu', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    const mojId = await stranica.locator('.igraci-red > li:has(.oznaka-ti)').getAttribute('data-igrac-id');
    expect(mojId).toBeTruthy();

    await injektirajKrajPartije(stranica, partijaId, mojId!);

    await expect(stranica.getByRole('link', { name: 'Povratak na naslovnu' })).toBeVisible({
      timeout: 15_000,
    });

    await stranica.goBack();
    await expect(stranica).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });
    await expect(stranica.getByTestId('partija-zavrsena-info')).toHaveCount(0);

    // Direktni URL (≠ Back) smije pokazati informativni ekran.
    await stranica.goto(`/partija/${partijaId}`);
    await expect(stranica.getByTestId('partija-zavrsena-info')).toBeVisible({ timeout: 10_000 });
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('#208: refresh tijekom ulaska u red ostaje u lobbyju', async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto('/');
  await expect(page.getByRole('banner').locator('.avatar')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('naslovnica-brza-igra').click();
  await expect(page.getByTestId('popup-brza-igra')).toBeVisible();
  await page.getByTestId('popup-brza-igra-troboj').click();
  await expect(page).toHaveURL(/\/red\?/, { timeout: 15_000 });
  await page.reload();
  await expect(page).toHaveURL(/\/red\?/, { timeout: 15_000 });
  await expect(page.locator('ul.mjesta > li.moje-sjedalo .oznaka-ti')).toBeVisible({
    timeout: 20_000,
  });
  await expect(page).not.toHaveURL(/\/(?:$|\?)$/);
});

test('#208: odustajanje ostaje na naslovnici i nakon zakašnjelog match eventa', async ({
  page,
}) => {
  test.setTimeout(45_000);
  await idiUBrzuIgru(page);
  await expect(page.locator('ul.mjesta > li.moje-sjedalo .oznaka-ti')).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Odustani' }).click();
  await expect(page).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });

  // Simuliraj zakašnjeli match nakon odustajanja — ne smije otvoriti partiju.
  await page.evaluate(() => {
    const emit = (
      window as unknown as {
        __KALADONT_E2E_EMIT__?: (e: string, d: unknown) => void;
      }
    ).__KALADONT_E2E_EMIT__;
    emit?.('partija:stanje', {
      partijaId: 'e2e-kasni-match',
      runda: 1,
      zavrsena: false,
      sjedala: [],
      eliminacije: [],
      statusSpremanja: 'nije_zavrsena',
    });
    emit?.('partija:pocetak', {
      partijaId: 'e2e-kasni-match',
      pocetakIso: new Date(Date.now() + 3000).toISOString(),
      mod: 'tri_igraca',
    });
  });
  await expect.poll(async () => page.url(), { timeout: 3_000 }).toMatch(/\/(?:$|\?)/);
  await expect(page).not.toHaveURL(/\/partija\//);
});

test('#208: ?igraj=1 potroši deep-link; Back ne vraća matchmaking', async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto('/');
  await expect(page.getByRole('banner').locator('.avatar')).toBeVisible({ timeout: 20_000 });
  await page.goto('/?igraj=1');
  await expect(page.getByTestId('popup-brza-igra')).toBeVisible({ timeout: 20_000 });
  await expect(page).not.toHaveURL(/\?igraj=1/);
  await page.getByTestId('popup-brza-igra-troboj').click();
  await expect(page).toHaveURL(/\/red\?/, { timeout: 20_000 });
  await expect(page.locator('ul.mjesta > li.moje-sjedalo .oznaka-ti')).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Odustani' }).click();
  await expect(page).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });
  // History ne smije držati aktivni ?igraj=1 koji ponovno pali Brzu igru.
  await page.goBack();
  await expect.poll(async () => page.url(), { timeout: 5_000 }).not.toMatch(/\/red\?/);
  await expect(page).not.toHaveURL(/\?igraj=1/);
});

test('#208: rezultati → Obavijesti → Back vodi na naslovnicu', async ({ browser }) => {
  test.setTimeout(60_000);
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    const mojId = await stranica.locator('.igraci-red > li:has(.oznaka-ti)').getAttribute('data-igrac-id');
    expect(mojId).toBeTruthy();

    await injektirajKrajPartije(stranica, partijaId, mojId!);

    await expect(stranica.getByRole('link', { name: 'Povratak na naslovnu' })).toBeVisible({
      timeout: 15_000,
    });
    // Klijentski klik (ne page.goto) — inače full reload zaobiđe layout popstate politiku.
    await stranica.getByRole('banner').getByRole('link', { name: 'Obavijesti' }).click();
    await expect(stranica).toHaveURL(/\/obavijesti/, { timeout: 10_000 });
    await stranica.goBack();
    await expect(stranica).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });
    await expect(stranica.getByTestId('partija-zavrsena-info')).toHaveCount(0);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('#208: eksplicitni ponovni ulazak u Brzu igru nakon odustajanja', async ({ page }) => {
  test.setTimeout(45_000);
  await idiUBrzuIgru(page);
  await expect(page.locator('ul.mjesta > li.moje-sjedalo .oznaka-ti')).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole('button', { name: 'Odustani' }).click();
  await expect(page).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });
  await idiUBrzuIgru(page);
  await expect(page.locator('ul.mjesta > li.moje-sjedalo .oznaka-ti')).toBeVisible({
    timeout: 15_000,
  });
});

test('#208: višestruki mobilni focus/blur ne gomilaju history', async ({ browser }, testInfo) => {
  test.setTimeout(90_000);
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    await stranica.setViewportSize({ width: 390, height: 844 });

    await expect
      .poll(
        () =>
          stranica.evaluate(async () => {
            const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
            return dohvatiStanjeIgre().runda;
          }),
        { timeout: 20_000 },
      )
      .toBeGreaterThanOrEqual(1);

    // Forsiraj lokalni potez — jeNaPotezu gleda naPotezuId (ne sljedeciNaPotezuId).
    await stranica.evaluate(async () => {
      const stanje = (window as Window & {
        __KALADONT_E2E_STANJE__?: {
          mojIgracId: string | null;
          naPotezuId: string | null;
          sljedeciNaPotezuId: string | null;
          sustavBiraRijec: boolean;
          kraj: unknown;
          statusSpremanja: string;
          runda: number;
          pocetakPartijeIso: string | null;
          verzijaStanja: number;
          partijaZavrsava: boolean;
          zavrsniPrijelaz: unknown;
        };
      }).__KALADONT_E2E_STANJE__;
      if (!stanje?.mojIgracId) throw new Error('Nema E2E stanja ili lokalnog igrača');
      stanje.naPotezuId = stanje.mojIgracId;
      stanje.sljedeciNaPotezuId = stanje.mojIgracId;
      stanje.sustavBiraRijec = false;
      stanje.kraj = null;
      stanje.partijaZavrsava = false;
      stanje.zavrsniPrijelaz = null;
      stanje.statusSpremanja = 'nije_zavrsena';
      stanje.runda = Math.max(1, stanje.runda);
      stanje.pocetakPartijeIso = null;
      stanje.verzijaStanja = Math.max(stanje.verzijaStanja ?? 0, 90_000) + 1;
    });

    // #222: MobilniUnos — blur ne radi history.back(); zaštita je zaseban pushState.
    const unos = stranica.getByTestId('mobilni-unos').getByRole('textbox');
    await expect(unos).toBeVisible({ timeout: 15_000 });
    await expect
      .poll(async () => unos.getAttribute('aria-label'), { timeout: 10_000 })
      .toMatch(/^(Dovrši|Dokaži)/);

    const duljinaPrije = await stranica.evaluate(() => history.length);
    const mobilniProjekt =
      testInfo.project.name === 'android-chrome' || testInfo.project.name === 'iphone-webkit';
    const imaMobilniDock = (await stranica.getByTestId('mobilni-unos').count()) > 0;
    // Mobilni projekt i mobilni dock (ovaj test forsira 390 px) vraćaju fokus nakon blura.
    // desktop-chrome bez mobilnog docka ostavlja input nefokusiran.
    const blurVracaFokus = mobilniProjekt || imaMobilniDock;
    for (let i = 0; i < 4; i += 1) {
      await unos.focus();
      await expect(unos).toBeFocused();
      await unos.blur();
      if (blurVracaFokus) await expect(unos).toBeFocused();
      else await expect(unos).not.toBeFocused();
    }
    const duljinaPoslije = await stranica.evaluate(() => history.length);
    // Fokus/blur ciklusi ne smiju rasti history više od jednog zaštitnog entryja.
    expect(duljinaPoslije - duljinaPrije).toBeLessThanOrEqual(1);

    // Back ostaje na partiji (leave dijalog smije biti otvoren).
    await unos.focus();
    await stranica.goBack();
    await expect(stranica).toHaveURL(new RegExp(`/partija/${partijaId}`), { timeout: 5_000 });
  } finally {
    await zatvoriIgrace(igraci);
  }
});
