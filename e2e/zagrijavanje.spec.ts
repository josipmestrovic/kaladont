import { expect, test } from '@playwright/test';
import { otvoriZagrijavanjeKorak1 } from './pomocnici/naslovnica.js';

test('gost pokreće Zagrijavanje, odustaje i vidi kraj treninga bez napretka', async ({ page }) => {
  const setup = await otvoriZagrijavanjeKorak1(page);

  // ADR-019: nema odabira pravilnika. Novi gost bez lokalnih postavki vidi Početnika.
  await expect(setup.getByRole('heading', { name: 'Pravila igre' })).toHaveCount(0);
  await expect(setup.getByTestId('trening-hint-prvog')).toContainText('nema timera poteza');
  await expect(setup.getByTestId('trening-preporuka-pocetnik')).toHaveText('Preporučeno: Početnik');
  await expect(setup.getByRole('radio', { name: 'Početnik' })).toHaveAttribute('aria-checked', 'true');
  await expect(setup.getByRole('radio', { name: '1 bot' })).toHaveAttribute('aria-checked', 'true');
  await expect(setup.getByText('Čuva te: ostavlja riječi s više nastavaka i češće kaže da ne zna.')).toBeVisible();

  await setup.getByRole('radio', { name: 'Iskusni' }).click();
  await expect(setup.getByRole('radio', { name: 'Iskusni' })).toHaveAttribute('aria-checked', 'true');
  await setup.getByRole('radio', { name: '1 bot' }).click();
  await setup.getByTestId('trening-zapocni').click();

  // Setup ostaje vizualno isti (bez pending flasha); nema punog /zagrijavanje međuekrana.
  await expect(page.getByTestId('trening-zapocni')).toBeVisible();
  await expect(page.getByTestId('trening-pending')).toHaveCount(0);
  await expect(page).not.toHaveURL(/\/zagrijavanje/);

  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
  const sjedala = page.locator('.igraci-red > li');
  await expect(sjedala).toHaveCount(2);
  await expect(page.locator('.igraci-red').getByText(/^BOT$/)).toBeVisible();
  await expect(page.locator('.timer-prsten')).toHaveCount(0);

  // Čovjek odustaje čim dođe na potez; bot igra samo.
  await expect(page.getByRole('button', { name: 'Ne znam' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Ne znam' }).click();
  const potvrda = page.getByRole('dialog', { name: 'Predati potez?' });
  await expect(potvrda).toBeVisible();
  await potvrda.getByRole('button', { name: 'Da' }).click();

  await expect(page.getByRole('heading', { name: 'Kraj treninga' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('trening-ishod')).toHaveText('Poraz');
  await expect(page.getByTestId('trening-bonus-xp')).toContainText('nije dodijeljen');
  // Panel je već otvoren; klik na zaglavlje bi ga zatvorio.
  await expect(page.getByRole('button', { name: 'Prijavi riječ' })).toHaveAttribute('aria-expanded', 'true');
  const prijava = page.getByRole('button', { name: 'Prijavi', exact: true }).first();
  await expect(prijava).toBeVisible({ timeout: 15_000 });
  await prijava.click();
  await expect(page.getByRole('button', { name: 'Prijavljeno' }).first()).toBeVisible();
  await expect(page.locator('.uspjeh-obavijest')).toContainText('Hvala');
  await expect(page.getByTestId('trening-obavijest')).toContainText('nije natjecateljska igra');
  await expect(page.getByRole('heading', { name: 'Forma' })).toHaveCount(0);
  // Gost je odmah odustao — bez novih riječi nema sekcije kolekcije ni XP obračuna.
  await expect(page.getByRole('heading', { name: 'Kolekcija riječi' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Registriraj se' })).toHaveCount(0);
  await expect(page.getByTestId('gumb-podijeli')).toBeVisible();
  await expect(page.getByTestId('trening-brza-igra')).toHaveAttribute(
    'href',
    '/red?mod=tri_igraca&pravila=klasicni',
  );
  await expect(page.getByTestId('trening-teza-tezina')).toHaveCount(0);
  await expect(page.getByTestId('onboarding-sto-dalje')).toBeVisible();
  await expect(page.getByTestId('onboarding-dnevni-hook')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('onboarding-poziv-prijatelja')).toHaveAttribute(
    'href',
    '/soba/kreiraj?pozovi=1',
  );

  const zavrsenaPartijaId = new URL(page.url()).pathname.split('/').at(-1)!;
  await page.getByRole('link', { name: 'Odigraj još jedan trening' }).click();
  // Replay ide preko legacy /zagrijavanje; CI ODGODA=0 često odmah skoči na novu /partija.
  // Ne prihvaćaj URL završene partije — click preventDefault + async goto ostavlja stari URL kratko.
  await expect
    .poll(async () => {
      const url = page.url();
      const partijaId = url.match(/\/partija\/([0-9a-f-]+)$/)?.[1];
      if (partijaId && partijaId !== zavrsenaPartijaId) return 'partija';
      if (/\/zagrijavanje\?/.test(url) && (await page.getByTestId('zagrijavanje-pending').isVisible().catch(() => false))) {
        return 'pending';
      }
      return 'cekanje';
    }, { timeout: 20_000 })
    .toMatch(/^(pending|partija)$/);
  if (/\/zagrijavanje\?/.test(page.url())) {
    await expect(page.getByText(/Pripremamo trening/)).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Korisne informacije' })).toHaveCount(0);
  }
  await expect(page).toHaveURL(new RegExp(`/partija/(?!${zavrsenaPartijaId}$)[0-9a-f-]+$`), {
    timeout: 20_000,
  });
});
