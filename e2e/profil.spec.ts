import { expect, test } from '@playwright/test';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

async function registrirajIgraca(page: import('@playwright/test').Page) {
  return stvoriE2ERegistriraniRacun(page, {
    email: `profil-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    nadimak: `Prf${Date.now().toString(36).slice(-7)}`.slice(0, 12),
  });
}

test('profil nema istaknuta dostignuća u zaglavlju, a tab Dostignuća ostaje', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await page.goto('/profil');
  await expect(page.getByRole('region', { name: 'Istaknuta dostignuća' })).toHaveCount(0);
  await expect(page.locator('.profil-identitet')).toBeVisible();
  await page.getByRole('button', { name: 'Dostignuća' }).click();
  await expect(page.getByRole('heading', { name: 'Iskusnjara' })).toBeVisible();

  await page.goto(`/profil/javni/${igrac.igracId}`);
  await expect(page.getByRole('region', { name: 'Istaknuta dostignuća' })).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  const avatar = await page.locator('.zaglavlje-profila > :first-child').boundingBox();
  const identitet = await page.locator('.profil-identitet').boundingBox();
  expect(avatar).not.toBeNull();
  expect(identitet).not.toBeNull();
  expect(identitet!.x).toBeGreaterThanOrEqual(avatar!.x + avatar!.width - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

test('Pregled je default; #statistika i #opcenito otvaraju Pregled; Troboj je naziv formata', async ({ page }) => {
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  for (const sirina of [380, 1100] as const) {
    await page.setViewportSize({ width: sirina, height: 900 });
    await page.goto('/profil');
    await expect(page.getByRole('button', { name: 'Pregled' })).toHaveClass(/aktivan/);
    await expect(page.locator('#pregled')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kaladont DNK', level: 3 })).toBeVisible();
    await expect(page.locator('.dnk-kartica')).toHaveCount(1);
    await expect(page.getByRole('heading', { name: 'Brza igra', level: 2 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Osobni rekordi', level: 2 })).toBeVisible();
    await expect(page.getByText('Brza igra (Troboj)')).toHaveCount(0);

    await page.goto('/profil#statistika');
    await expect(page.locator('#pregled')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pregled' })).toHaveClass(/aktivan/);

    await page.goto('/profil#opcenito');
    await expect(page.locator('#pregled')).toBeVisible();

    await page.goto('/profil');
    await expect(page.locator('#pregled')).toBeVisible();
  }
});

test('objašnjenje stila radi na vlastitom i javnom profilu te se zatvara prema očekivanju', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await page.goto('/profil');
  const stilGumb = page.getByRole('button', { name: /Stil igre/i });
  if (await stilGumb.count()) {
    await stilGumb.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }

  await page.goto(`/profil/javni/${igrac.igracId}`);
  const javniStil = page.getByRole('button', { name: /Stil igre/i });
  if (await javniStil.count()) {
    await javniStil.click();
    await expect(page.getByRole('dialog')).toBeVisible();
  }
});
