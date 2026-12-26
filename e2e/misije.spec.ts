import { expect, test, type Page } from '@playwright/test';
import { jedinstveniNadimak } from './pomocnici/nadimak.js';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

async function registrirajSe(page: Page, nadimak = jedinstveniNadimak('Mis')): Promise<void> {
  const email = `e2e-misije-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  const racun = await stvoriE2ERegistriraniRacun(page, { email, nadimak });
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, racun.sesijskiToken);
}

test('navigacija vodi na Misije; gost vidi stvarne misije i CTA', async ({ page }) => {
  await page.goto('/');
  const precac = page.getByTestId('naslovnica-misije');
  await expect(precac).toHaveAttribute('href', '/misije');
  await precac.click();
  await expect(page).toHaveURL('/misije');
  await expect(page.getByRole('heading', { name: 'Misije', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dnevne misije' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tjedne misije' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Registriraj se da sačuvaš napredak i preuzmeš XP' })).toBeVisible();
  await expect(page.locator('.kartica-misije').first().getByRole('progressbar')).toBeVisible();
  await expect(page.locator('.kartica-misije').first().getByText(/%/)).toBeVisible();
  await expect(page.locator('.kartica-misije').getByRole('link', { name: /Igraj/i }).first()).toBeVisible();
  await expect(page.getByText(/Nova za /).first()).toBeVisible();
  await expect(page.getByText(/Reset u ponedjeljak/).first()).toBeVisible();
});

test('gost na 375 px nema horizontalni overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/misije');
  await expect(page.getByRole('heading', { name: 'Dnevne misije' })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  expect(overflow).toBe(false);
});

test('registrirani igrač vidi 1 dnevnu i 3 tjedne; zamjena s potvrdom', async ({ page }) => {
  await registrirajSe(page);
  await page.goto('/misije');

  await expect(page.getByRole('heading', { name: 'Dnevne misije' })).toBeVisible();
  await expect(page.getByText(/1 \/ 3 sačuvane/)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tjedne misije' })).toBeVisible();
  await expect(page.getByText(/0 \/ 3 završene/)).toBeVisible();
  await expect(page.getByText(/Danas završeno/)).toBeVisible();
  await expect(page.getByText(/Dostupno za osvojiti/)).toBeVisible();
  await expect(page.locator('.kartica-misije').getByRole('link', { name: /Igraj/i }).first()).toBeVisible();
  await expect(page.locator('.kartica-misije').first().getByRole('progressbar')).toBeVisible();
  await expect(page.getByText(/Nova za /).first()).toBeVisible();
  await expect(page.getByText(/Reset u ponedjeljak/).first()).toBeVisible();

  const dnevneKartice = page.locator('.sekcija').filter({ has: page.getByRole('heading', { name: 'Dnevne misije' }) }).locator('.kartica-misije');
  await expect(dnevneKartice).toHaveCount(1);
  await expect(dnevneKartice.first().getByText('DNEVNA', { exact: true })).toBeVisible();
  const tjedneKartice = page.locator('.sekcija').filter({ has: page.getByRole('heading', { name: 'Tjedne misije' }) }).locator('.kartica-misije');
  await expect(tjedneKartice).toHaveCount(3);
  await expect(tjedneKartice.first().getByText('TJEDNA', { exact: true })).toBeVisible();

  const nazivPrije = await dnevneKartice.first().locator('h3').innerText();
  await dnevneKartice.first().getByRole('button', { name: /Zamijeni misiju/ }).click();
  const dijalog = page.getByRole('dialog', { name: 'Zamijeniti ovu misiju?' });
  await expect(dijalog).toBeVisible();
  await dijalog.getByRole('button', { name: 'Odustani' }).click();
  await expect(dijalog).toBeHidden();
  await expect(dnevneKartice.first().locator('h3')).toHaveText(nazivPrije);

  await dnevneKartice.first().getByRole('button', { name: /Zamijeni misiju/ }).click();
  await page.getByRole('dialog', { name: 'Zamijeniti ovu misiju?' }).getByRole('button', { name: 'Zamijeni' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Misija zamijenjena.' })).toBeVisible();
  await expect(dnevneKartice.first().getByRole('button', { name: /Zamijeni misiju/ })).toBeDisabled();
});

test('druga zamjena iste vrste pokazuje grešku kvote', async ({ page }) => {
  await registrirajSe(page);
  await page.goto('/misije');
  const dnevna = page.locator('.sekcija').filter({ has: page.getByRole('heading', { name: 'Dnevne misije' }) }).locator('.kartica-misije').first();
  await dnevna.getByRole('button', { name: /Zamijeni misiju/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Zamijeni' }).click();
  await expect(page.getByText('Misija zamijenjena.')).toBeVisible();
  await expect(dnevna.getByRole('button', { name: /Zamijeni misiju/ })).toBeDisabled();
  await expect(page.getByText(/Nema dostupnih zamjena/)).toBeVisible();
});
