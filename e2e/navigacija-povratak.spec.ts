/**
 * #208 — browser history: red, Back, deep-link, Obavijesti.
 * Ne pokretati lokalno bez odobrenja; CI pokriva na kontrolnoj točki.
 */
import { expect, test } from '@playwright/test';
import {
  cekajIstuPartiju,
  stvoriIgrace,
  udjiUJavniRed,
  zatvoriIgrace,
} from './pomocnici/igraci.js';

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

    await stranica.evaluate(
      ({ id, igracId }) => {
        (
          window as unknown as {
            __KALADONT_E2E_EMIT__: (e: string, d: unknown) => void;
          }
        ).__KALADONT_E2E_EMIT__('partija:kraj', {
          partijaId: id,
          serverVrijemeIso: new Date().toISOString(),
          plasmani: [
            {
              igracId,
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
      { id: partijaId, igracId: mojId! },
    );

    await expect(stranica.getByRole('link', { name: 'Povratak na naslovnu' })).toBeVisible({
      timeout: 15_000,
    });

    await stranica.goBack();
    await expect(stranica).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });
    await expect(stranica.getByTestId('partija-zavrsena-info')).toHaveCount(0);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('#208: ?igraj=1 potroši deep-link; Back ne vraća matchmaking', async ({ page }) => {
  test.setTimeout(45_000);
  await page.goto('/?igraj=1');
  await expect(page).toHaveURL(/\/red\?/, { timeout: 15_000 });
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

    await stranica.evaluate(
      ({ id, igracId }) => {
        (
          window as unknown as {
            __KALADONT_E2E_EMIT__: (e: string, d: unknown) => void;
          }
        ).__KALADONT_E2E_EMIT__('partija:kraj', {
          partijaId: id,
          serverVrijemeIso: new Date().toISOString(),
          plasmani: [
            {
              igracId,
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
      { id: partijaId, igracId: mojId! },
    );

    await expect(stranica.getByRole('link', { name: 'Povratak na naslovnu' })).toBeVisible({
      timeout: 15_000,
    });
    const obavijesti = stranica.getByRole('link', { name: /Obavijesti|Sandučic|sandučic/i }).first();
    if (await obavijesti.isVisible().catch(() => false)) {
      await obavijesti.click();
    } else {
      await stranica.goto('/obavijesti');
    }
    await expect(stranica).toHaveURL(/\/obavijesti/, { timeout: 10_000 });
    await stranica.goBack();
    await expect(stranica).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });
    await expect(stranica.getByTestId('partija-zavrsena-info')).toHaveCount(0);
  } finally {
    await zatvoriIgrace(igraci);
  }
});
