import { expect, test } from '@playwright/test';
import {
  cekajIgracaNaPotezu,
  dodajIgrace,
  zatvoriIgrace,
  type E2EIgrac,
} from './pomocnici/igraci.js';

test('privatni rezultati ne blokiraju /izazovi; start izazova prolazi nakon izlaska iz sobe', async ({
  browser,
  context,
  page,
}) => {
  test.setTimeout(90_000);
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 1)),
  ];
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;
    await vlasnik.goto('/soba/kreiraj');
    await vlasnik.getByRole('radio', { name: 'Bez tajmera' }).click();
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    await expect(vlasnik).toHaveURL(/\/soba\/[A-Z0-9]+$/);
    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await gost.goto(`/soba/${kodSobe}`);
    await expect(vlasnik.getByRole('button', { name: 'Započni igru' })).toBeEnabled({ timeout: 15_000 });
    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();
    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
    await expect(gost).toHaveURL(vlasnik.url());

    const naPotezu = await cekajIgracaNaPotezu(igraci);
    await naPotezu.stranica.getByRole('button', { name: 'Ne znam' }).click();
    const dijalog = naPotezu.stranica.getByRole('dialog', { name: 'Predati potez?' });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole('button', { name: 'Da' }).click();

    await expect(vlasnik.getByRole('heading', { name: 'Završni poredak' })).toBeVisible({
      timeout: 25_000,
    });

    await vlasnik.getByRole('button', { name: 'Izbornik profila' }).click();
    await vlasnik.getByRole('menuitem', { name: 'Moj profil' }).click();
    await expect(vlasnik).toHaveURL(/\/profil/);
    await vlasnik.goto('/izazovi');
    await expect(vlasnik.getByRole('heading', { level: 1, name: 'Izazovi' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(vlasnik.getByRole('dialog', { name: 'Još si u privatnoj sobi' })).toHaveCount(0);
    await expect(vlasnik.getByTestId('izazov-kartica-IZ-L1-DV-01')).toBeVisible();

    await vlasnik.getByTestId('izazov-kartica-IZ-L1-DV-01').getByRole('button', { name: 'Prihvati izazov' }).click();
    await expect(vlasnik.getByTestId('izazov-pregled')).toBeVisible();
    await vlasnik.getByTestId('izazov-pregled-zapocni').click();
    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 25_000 });
  } finally {
    await zatvoriIgrace(igraci);
  }
});
