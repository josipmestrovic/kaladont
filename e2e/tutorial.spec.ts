import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('novi gost vidi samo gumb za tutorial', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'KALADONT' })).toHaveCount(1);
  await expect(page.locator('header')).toHaveCount(0);
  await expect(page.getByTestId('tutorial-nauci')).toContainText('Tutorial');
  await expect(page.getByTestId('tutorial-nauci')).toContainText(
    'Otključaj ostatak igre tako što odigraš ovaj kratki tutorial!',
  );
  await expect(page.getByTestId('tutorial-nauci')).toContainText('Nauči igrati');
  await expect(page.getByTestId('naslovnica-brza-igra')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Trening' })).toHaveCount(0);
});

test('direktan link privatne sobe preskače tutorial gate', async ({ page }) => {
  await page.goto('/soba/kreiraj');
  await expect(page.getByTestId('tutorial-gate')).toHaveCount(0);
});
