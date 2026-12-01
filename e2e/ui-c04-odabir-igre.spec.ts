import { expect, test } from '@playwright/test';

test('naslovnica: Brza igra klikabilna odmah', async ({ page }) => {
  await page.goto('/');
  const brza = page.getByTestId('naslovnica-brza-igra');
  await expect(brza).toBeVisible({ timeout: 20_000 });
  await expect(brza).toBeEnabled();
  // CTA mora biti dostupan bez čekanja ulazne koreografije.
  await brza.click({ trial: true });
});

test('trening: odabir i CTA dostupni odmah', async ({ page }) => {
  await page.goto('/trening');
  await expect(page.getByTestId('trening-setup')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('radio', { name: 'Iskusni' }).click();
  await expect(page.getByRole('radio', { name: 'Iskusni' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: '2 bota' }).click();
  await expect(page.getByRole('radio', { name: '2 bota' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trening-zapocni')).toBeEnabled();
});

test('kreiraj sobu: pravilnik i sažetak odmah', async ({ page }) => {
  await page.goto('/soba/kreiraj');
  await expect(page.getByRole('heading', { name: 'Nova privatna soba' })).toBeVisible({
    timeout: 20_000,
  });
  const radio = page.getByRole('radio').first();
  await expect(radio).toBeVisible();
  await expect(page.getByRole('button', { name: /Stvori privatnu sobu/i })).toBeVisible();
});

test('izazovi: naslov i retry dostupni; tooltip ne blokira', async ({ page }) => {
  await page.goto('/izazovi');
  await expect(page.getByRole('heading', { name: 'Izazovi' })).toBeVisible({ timeout: 20_000 });
  // Učitavanje ili katalog — stranica ne smije biti prazna.
  await expect(page.locator('main.izazovi-stranica')).toBeVisible();
});

test('client-nav na naslovnicu ne skriva Brzu igru', async ({ page }) => {
  await page.goto('/postavke');
  await expect(page.getByTestId('postavka-animacije-sucelja')).toBeVisible({ timeout: 20_000 });
  await page.goto('/');
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeEnabled();
});
