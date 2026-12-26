import { expect, test } from '@playwright/test';

test('admin objašnjenja: filter, spremanje i riječ izvan top 100', async ({ page }) => {
  let zadnjiPut: { rijec: string; objasnjenje: string } | null = null;
  await page.route('**/api/admin/**', async (ruta) => {
    const url = new URL(ruta.request().url());
    const metoda = ruta.request().method();
    if (metoda === 'GET' && url.pathname.endsWith('/admin/najopasnije-objasnjenja')) {
      await ruta.fulfill({
        json: {
          ok: true,
          rijeci: [
            {
              mjesto: 1,
              rijec: 'njegovatelj',
              brojEliminacija: 12,
              objasnjenje: 'LLM tekst.',
              izvor: 'llm_nacrt',
              azuriranoU: '2026-12-26T00:00:00.000Z',
              imaObjasnjenje: true,
            },
            {
              mjesto: null,
              rijec: 'izvanpopisa',
              brojEliminacija: null,
              objasnjenje: 'Riječ izvan top 100.',
              izvor: 'admin',
              azuriranoU: '2026-12-26T00:00:00.000Z',
              imaObjasnjenje: true,
            },
          ],
        },
      });
      return;
    }
    if (metoda === 'PUT' && url.pathname.includes('/admin/najopasnije-objasnjenja/')) {
      const rijec = decodeURIComponent(url.pathname.split('/').pop() ?? '');
      const tijelo = ruta.request().postDataJSON() as { objasnjenje: string };
      zadnjiPut = { rijec, objasnjenje: tijelo.objasnjenje };
      await ruta.fulfill({ json: { ok: true, stavka: { rijec, objasnjenje: tijelo.objasnjenje } } });
      return;
    }
    await ruta.fulfill({ json: { ok: true } });
  });

  await page.goto('/admin/najopasnije-rijeci');
  await expect(page.getByRole('heading', { name: 'Objašnjenja najopasnijih riječi' })).toBeVisible();
  await expect(page.getByText('izvanpopisa')).toBeVisible();
  await expect(page.getByRole('row', { name: /izvanpopisa/ }).locator('textarea')).toHaveValue('Riječ izvan top 100.');
  await page.getByRole('row', { name: /njegovatelj/ }).locator('textarea').fill('Admin izmjena.');
  await page.getByRole('row', { name: /njegovatelj/ }).getByRole('button', { name: 'Spremi' }).click();
  await expect.poll(() => zadnjiPut).toEqual({ rijec: 'njegovatelj', objasnjenje: 'Admin izmjena.' });
});
