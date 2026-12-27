import { expect, test } from '@playwright/test';
import { stvoriIgrace, zatvoriIgrace } from './pomocnici/igraci.js';

test('dva igrača stvaraju privatnu sobu i pokreću partiju', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 2);
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;

    await vlasnik.goto('/soba/kreiraj');
    await expect(vlasnik.getByRole('heading', { name: 'Nova privatna soba' })).toBeVisible();
    await expect(vlasnik.getByRole('button', { name: /Dodatne postavke/ })).toHaveAttribute('aria-expanded', 'false');
    await vlasnik.getByRole('button', { name: /Dodatne postavke/ }).click();
    await vlasnik.getByRole('button', { name: 'Prilagođeno' }).click();

    const imenice = vlasnik.getByRole('checkbox', { name: 'Imenice' });
    await expect(imenice).toBeChecked();
    await expect(imenice).toBeDisabled();
    await expect(vlasnik.getByText(/Imenice su uvijek uključene/)).toBeVisible();
    await expect(vlasnik.getByRole('heading', { name: 'Sažetak sobe' })).toBeVisible();

    await vlasnik.getByRole('checkbox', { name: 'Glagoli' }).uncheck();
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    await expect(vlasnik).toHaveURL(/\/soba\/[A-Z0-9]+$/);

    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await expect(vlasnik.getByTestId('soba-podijeli-pozivnicu')).toBeVisible();
    await expect(vlasnik.getByTestId('soba-kopiraj-pozivnicu')).toHaveText(/Kopiraj link za poziv/);
    await gost.goto(`/soba/${kodSobe}`);

    await expect(vlasnik.getByRole('heading', { name: /Privatna čekaonica/ })).toBeVisible();
    await expect(gost.getByText(/Prijavljeni igrači \(2 \/ 8\)/)).toBeVisible();
    await expect(gost.locator('.vrsta-tag', { hasText: 'Imenice' })).toBeVisible();
    await expect(gost.locator('.vrsta-tag', { hasText: 'Glagoli' })).toHaveCount(0);
    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();

    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/);
    await expect(gost).toHaveURL(vlasnik.url());

    for (const stranica of [vlasnik, gost]) {
      const sjedala = stranica.locator('.igraci-red > li');
      await expect(sjedala).toHaveCount(2);
      const mojeSjedalo = stranica.locator('.igraci-red > li:has(.oznaka-ti)');
      await expect(mojeSjedalo).toHaveAttribute(
        'data-igrac-id',
        (await sjedala.first().getAttribute('data-igrac-id')) ?? '',
      );
    }
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('pozovi=1 ističe pozivnicu i ne dijeli bez klika; prijatelj ulazi linkom', async ({ browser }) => {
  const igraci = await stvoriIgrace(browser, 2);
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;
    await igraci[0]!.kontekst.grantPermissions(['clipboard-read', 'clipboard-write']);
    await vlasnik.goto('/soba/kreiraj?pozovi=1');
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    await expect(vlasnik).toHaveURL(/\/soba\/[A-Z0-9]+\?pozovi=1$/);
    await expect(vlasnik.getByTestId('soba-pozivnica-hint')).toBeVisible();
    await expect(vlasnik.getByTestId('soba-kopiraj-pozivnicu')).toHaveText(/Kopiraj link za poziv/);
    await expect(vlasnik.getByTestId('soba-podijeli-pozivnicu')).toBeVisible();
    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await expect(vlasnik.getByTestId('soba-pozivnica-url')).toContainText(`/soba/${kodSobe}`);
    await vlasnik.getByTestId('soba-kopiraj-pozivnicu').click();
    await expect(vlasnik.getByTestId('soba-kopiraj-pozivnicu')).toHaveText(/Link je kopiran/);
    await gost.goto(`/soba/${kodSobe}`);
    await expect(gost.getByText(/Prijavljeni igrači \(2 \/ 8\)/)).toBeVisible();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('pojašnjenje mrtvih slova radi na mobilnom prikazu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/pravila-kaladonta');

  await page.getByRole('button', { name: 'Mrtva slova' }).click();
  const pojasnjenje = page.getByRole('tooltip');
  await expect(pojasnjenje).toBeVisible();
  await expect(pojasnjenje).toContainText(
    'Zadnja dva slova nemaju nijednu slobodnu riječ: ili je nema u rječniku, ili su svi oblici već odigrani u ovoj igri.',
  );

  await page.keyboard.press('Escape');
  await expect(pojasnjenje).toBeHidden();
});
