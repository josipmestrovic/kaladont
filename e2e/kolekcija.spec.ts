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

test('gost na /kolekcija vidi prazan ekran, progress i mirnu napomenu bez praznog bljeska', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/kolekcija');
  await expect(page.getByTestId('kolekcija-ucitavanje')).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'Kolekcija riječi', level: 1 })).toBeVisible();
  await expect(page.getByTestId('kolekcija-gost-napomena')).toBeVisible();
  await expect(page.getByTestId('kolekcija-prazan')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Odigraj prvu igru' })).toHaveAttribute(
    'href',
    '/red?mod=tri_igraca&pravila=klasicni',
  );
  await expect(page.getByRole('link', { name: 'Probaj trening' })).toHaveAttribute('href', '/trening');
  await expect(page.getByRole('progressbar')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuemin', '0');
  await expect(page.getByText('Legenda rječnika')).toBeVisible();
  await expect(page.getByTestId('gumb-podijeli-kolekcija')).toHaveCount(0);

  await page.reload();
  await expect(page.getByTestId('kolekcija-prazan-filter')).toHaveCount(0);
  await expect(page.getByTestId('kolekcija-prazan')).toBeVisible({ timeout: 20_000 });
  await nemaHorizontalnogOverflowa(page, 375);
});

test('registrirani na /kolekcija vidi share kad ima riječi ili prazan ekran bez gosta', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await stvoriE2ERegistriraniRacun(page, {
    email: `kolekcija-e2e-${Date.now()}@example.com`,
    nadimak: `Kol${Date.now().toString(36).slice(-7)}`.slice(0, 12),
  });
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await page.goto('/kolekcija');
  await expect(page.getByRole('heading', { name: 'Kolekcija riječi', level: 1 })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('kolekcija-gost-napomena')).toHaveCount(0);
  await expect(page.getByTestId('kolekcija-prazan')).toBeVisible();
  await expect(page.getByTestId('gumb-podijeli-kolekcija')).toHaveCount(0);
});
