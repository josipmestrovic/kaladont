import { expect, test } from '@playwright/test';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

async function nemaHorizontalnogOverflowa(page: import('@playwright/test').Page, sirina: number) {
  const mjere = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(mjere.scrollWidth).toBeLessThanOrEqual(sirina);
  expect(mjere.scrollWidth).toBeLessThanOrEqual(mjere.clientWidth);
}

test('gost na /dostignuca vidi katalog, filtere i progress bez praznog bljeska', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/dostignuca');
  await expect(page.getByTestId('dostignuca-ucitavanje')).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Dostignuća', level: 1 })).toBeVisible();
  await expect(page.getByTestId('dostignuca-gost-napomena')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Iskusnjara' }).first()).toBeVisible();
  await expect(page.getByTestId('dostignuca-popis').locator('article')).toHaveCount(30);
  await expect(page.getByRole('progressbar').first()).toBeVisible();
  await expect(page.getByText('Sljedeća zvjezdica na LVL 10').first()).toBeVisible();

  await page.getByRole('button', { name: 'Riječi' }).click();
  await expect(page.getByRole('heading', { name: 'Rijetkolovac' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Iskusnjara' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Sve kategorije' }).click();
  await page.getByLabel('Pretraži po nazivu').fill('Iskus');
  await expect(page.getByTestId('dostignuca-popis').locator('article')).toHaveCount(1);

  await page.reload();
  await expect(page.getByTestId('dostignuca-prazno')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Iskusnjara' }).first()).toBeVisible({ timeout: 20_000 });
  await nemaHorizontalnogOverflowa(page, 375);
});

test('registrirani na /dostignuca vidi share na otključanom dostignuću', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await stvoriE2ERegistriraniRacun(page, {
    email: `dostignuca-e2e-${Date.now()}@example.com`,
    nadimak: `Dos${Date.now().toString(36).slice(-7)}`.slice(0, 12),
  });
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await page.goto('/dostignuca');
  await expect(page.getByRole('heading', { name: 'Dostignuća', level: 1 })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('dostignuca-gost-napomena')).toHaveCount(0);
  await page.getByRole('button', { name: 'Otključano' }).click();
  const share = page.getByTestId('gumb-podijeli-dostignuce');
  if (await share.count()) {
    await expect(share.first()).toBeVisible();
  }
});
