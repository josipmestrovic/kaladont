import { expect, test } from '@playwright/test';

test('mobilni: jedna razina u slideru i kartice bez horizontalnog scrolla', async ({ page }) => {
  await page.goto('/izazovi');
  await expect(page.getByRole('heading', { level: 1, name: 'Izazovi' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('izazov-level-tabovi')).toBeVisible();
  await expect(page.getByTestId('izazov-level-lijevo')).toBeDisabled();
  await expect(page.getByTestId('izazov-level-1')).toBeVisible();
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('izazov-kartica-IZ-L1-DV-01')).toBeVisible();
  await expect(page.getByTestId('izazov-kartica-IZ-L1-DV-05')).toHaveAttribute('data-status', 'zakljucan');

  const nemaHorizontalnog = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth + 1,
  );
  expect(nemaHorizontalnog).toBe(true);
});
