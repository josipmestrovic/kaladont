import { expect, test, type Page } from '@playwright/test';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

async function cekajGostSesiju(page: Page): Promise<string> {
  await page.goto('/');
  await expect(page.getByRole('banner').locator('.avatar')).toBeVisible({ timeout: 20_000 });
  const token = await page.evaluate(() => localStorage.getItem('kaladont_gost_token') ?? '');
  expect(token.length).toBeGreaterThan(10);
  return token;
}

async function seedPoruku(page: Page, token: string, tekst: string): Promise<string> {
  const odgovor = await page.request.post('http://127.0.0.1:3001/api/sanducic/test', {
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    data: { tekst },
  });
  expect(odgovor.ok()).toBe(true);
  const tijelo = (await odgovor.json()) as { ok: true; id: string };
  return tijelo.id;
}

test('feed zadržava nepročitano do izlaska, zatim briše', async ({ page }) => {
  const token = await cekajGostSesiju(page);
  const tekst = `Bravo! Otključano dostignuće test ${Date.now()}.`;
  await seedPoruku(page, token, tekst);

  await expect(page.getByRole('link', { name: /Obavijesti,/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.sanducic-toast')).toHaveCount(0);

  await page.getByRole('link', { name: /Obavijesti/ }).first().click();
  await expect(page).toHaveURL('/obavijesti');
  await expect(page.getByRole('heading', { name: 'Obavijesti' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sve', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nagrade', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sistem', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Igra', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Označi sve pročitano' })).toBeEnabled();
  await expect(page.getByText(tekst)).toBeVisible();
  // #183: sam ulazak ne briše oznake; tijekom prvog pregleda ostaje Nepročitano.
  await expect(page.getByText('Nepročitano', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Obriši sve obavijesti' })).toBeEnabled();

  await page.getByRole('button', { name: 'Nagrade', exact: true }).click();
  await expect(page).toHaveURL(/\/obavijesti\?vrsta=nagrade/);
  await expect(page.getByText('Nema obavijesti u ovoj skupini.')).toBeVisible();
  await page.getByRole('button', { name: 'Sistem', exact: true }).click();
  await expect(page).toHaveURL(/\/obavijesti\?vrsta=sistem/);
  await expect(page.getByText(tekst)).toBeVisible();
  await page.getByRole('button', { name: 'Sve', exact: true }).click();
  await expect(page).toHaveURL(/\/obavijesti\/?$/);
  // Filteri ne smiju označiti poruke; #183 i dalje čeka izlazak.
  await expect(page.getByText('Nepročitano', { exact: true }).first()).toBeVisible();

  // SPA povratak — beforeNavigate šalje procitano-sve + osvježi sažetak; čekaj ACK pa badge.
  const oznaka = page.waitForResponse(
    (odg) =>
      odg.url().includes('/sanducic/procitano-sve')
      && odg.request().method() === 'POST'
      && odg.ok(),
    { timeout: 15_000 },
  );
  await page.goBack();
  await expect(page).toHaveURL('/');
  await oznaka;
  await expect(page.getByRole('banner').locator('.avatar')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('link', { name: 'Obavijesti', exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole('link', { name: /Obavijesti,/ })).toHaveCount(0);

  await page.getByRole('link', { name: 'Obavijesti', exact: true }).click();
  await expect(page.getByText(tekst)).toBeVisible();
  await expect(page.getByText('Pročitano', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  page.once('dialog', (dijalog) => dijalog.accept());
  await page.getByRole('button', { name: 'Obriši sve obavijesti' }).click();
  await expect(page.getByText('Zasad nema obavijesti.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Obriši sve obavijesti' })).toBeDisabled();
});

test('Označi sve pročitano i deep-link ?id= rade uz filter vrsta', async ({ page }) => {
  const token = await cekajGostSesiju(page);
  const tekst = `Označi sve ${Date.now()}`;
  const idPoruke = await seedPoruku(page, token, tekst);

  await page.goto(`/obavijesti?id=${idPoruke}&vrsta=nagrade`);
  await expect(page.getByRole('heading', { name: 'Obavijesti' })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(tekst)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Nepročitano', { exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Sistem', exact: true }).click();
  await expect(page).toHaveURL(/vrsta=sistem/);
  await expect(page).not.toHaveURL(/[?&]id=/);
  await expect(page.getByText(tekst)).toBeVisible();

  await expect(page.getByRole('button', { name: 'Označi sve pročitano' })).toBeEnabled({ timeout: 10_000 });
  await page.getByRole('button', { name: 'Označi sve pročitano' }).click();
  await expect(page.getByText('Pročitano', { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Označi sve pročitano' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Obavijesti', exact: true })).toBeVisible({ timeout: 15_000 });
});

test('badge ostaje nakon posjeta redu', async ({ page }) => {
  const token = await cekajGostSesiju(page);
  await seedPoruku(page, token, `Potiskivanje ${Date.now()}`);

  await expect(page.getByRole('link', { name: /Obavijesti,/ })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.sanducic-toast')).toHaveCount(0);
  await page.goto('/red?mod=tri_igraca&pravila=klasicni');
  await expect(page.locator('.sanducic-toast')).toHaveCount(0);

  await page.goto('/');
  await expect(page.getByRole('banner').locator('.avatar')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('link', { name: /Obavijesti,/ })).toBeVisible({ timeout: 15_000 });
});

test('gost na desktopu nema pregled obavijesti u profilnoj kartici', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await cekajGostSesiju(page);
  await expect(page.getByTestId('naslovnica-napredak')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('naslovnica-obavijesti')).toHaveCount(0);
});

test('registrirani desktop: pager, čitanje miče poruku, prazno stanje', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const tijelo = await stvoriE2ERegistriraniRacun(page, {
    email: `obavijesti-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    nadimak: `Obv${Date.now().toString(36).slice(-7)}`.slice(0, 12),
  });

  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, tijelo.sesijskiToken);

  const a = await seedPoruku(page, tijelo.sesijskiToken, `Pager A ${Date.now()}`);
  const b = await seedPoruku(page, tijelo.sesijskiToken, `Pager B ${Date.now()}`);
  expect(a).toBeTruthy();
  expect(b).toBeTruthy();

  await page.goto('/');
  const pregled = page.getByTestId('naslovnica-obavijesti');
  await expect(pregled).toBeVisible({ timeout: 20_000 });
  await expect(pregled.locator('.naslov-poruke').first()).toBeVisible();
  await expect(pregled.getByRole('button', { name: 'Označi pročitanim' })).toBeVisible();

  // Dobrodošlica + seedane poruke: čitaj dok pager ne ostane prazan.
  for (let i = 0; i < 12; i += 1) {
    const prazno = page.getByTestId('naslovnica-obavijesti-prazno');
    if (await prazno.isVisible().catch(() => false)) break;
    const gumb = pregled.getByRole('button', { name: 'Označi pročitanim' });
    if (!(await gumb.isVisible().catch(() => false))) break;
    const prije = await pregled.locator('.naslov-poruke').textContent().catch(() => '');
    await gumb.click();
    await Promise.race([
      prazno.waitFor({ state: 'visible', timeout: 8_000 }).catch(() => null),
      pregled.locator('.naslov-poruke').filter({ hasNotText: prije ?? '' }).waitFor({ timeout: 8_000 }).catch(() => null),
      expect(gumb).toBeEnabled({ timeout: 8_000 }).catch(() => null),
    ]);
  }
  await expect(page.getByTestId('naslovnica-obavijesti-prazno')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('link', { name: 'Vidi starije obavijesti ›' })).toBeVisible();
});
