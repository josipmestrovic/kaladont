import { expect, test } from '@playwright/test';

test('mobilni: jedna razina u slideru i kartice bez horizontalnog scrolla', async ({ page, browserName }) => {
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

  await page.getByTestId('izazov-level-desno').click();
  await expect(page.getByTestId('izazov-level-2')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('inert');
  const klizac = page.locator('[data-testid="izazov-level-tabovi"] .klizac');
  const kutija = (await klizac.boundingBox())!;
  await page.mouse.move(kutija.x + kutija.width * 0.8, kutija.y + kutija.height / 2);
  await page.mouse.down();
  await page.mouse.move(kutija.x + 8, kutija.y + kutija.height / 2, { steps: 8 });
  await page.mouse.up();
  // Playwright na mobilnom WebKitu ne podržava mouse.wheel. Kotačić je pokriven u izazovi.spec.ts.
  if (browserName !== 'webkit') {
    await klizac.hover();
    await page.mouse.wheel(160, 0);
  }
  await expect(page.getByTestId('izazov-level-2')).toHaveAttribute('aria-current', 'true');
  await page.getByTestId('izazov-level-lijevo').click();
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('aria-current', 'true');
});
