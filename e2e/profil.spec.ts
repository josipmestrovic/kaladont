import { expect, test } from '@playwright/test';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

async function registrirajIgraca(page: import('@playwright/test').Page) {
  return stvoriE2ERegistriraniRacun(page, {
    email: `profil-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
    nadimak: `Prf${Date.now().toString(36).slice(-7)}`.slice(0, 12),
  });
}

async function nemaHorizontalnogOverflowa(page: import('@playwright/test').Page, sirina: number) {
  const mjere = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(mjere.scrollWidth).toBeLessThanOrEqual(sirina);
  expect(mjere.scrollWidth).toBeLessThanOrEqual(mjere.clientWidth);
}

test('profil nema istaknuta dostignuća u zaglavlju, a Zbirka otvara dostignuća', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await page.goto('/profil');
  await expect(page.getByRole('region', { name: 'Istaknuta dostignuća' })).toHaveCount(0);
  await expect(page.locator('.profil-identitet')).toBeVisible();
  await expect(page.getByTestId('gumb-podijeli')).toBeVisible();
  await page.getByRole('tab', { name: 'Zbirka' }).click();
  await page.locator('#zbirka-vidi-dostignuca').click();
  await expect(page.getByRole('heading', { name: 'Iskusnjara' })).toBeVisible();
  await expect(page.getByTestId('profil-otvori-sva-dostignuca')).toBeVisible();

  await page.goto(`/profil/javni/${igrac.igracId}`);
  await expect(page.getByRole('region', { name: 'Istaknuta dostignuća' })).toHaveCount(0);
  await expect(page.getByTestId('gumb-podijeli')).toBeVisible();
  await expect(page.getByTestId('profil-otvori-sva-dostignuca')).toHaveCount(0);

  await page.setViewportSize({ width: 375, height: 812 });
  await page.reload();
  const avatar = await page.locator('.zaglavlje-profila > :first-child').boundingBox();
  const identitet = await page.locator('.profil-identitet').boundingBox();
  expect(avatar).not.toBeNull();
  expect(identitet).not.toBeNull();
  expect(identitet!.x).toBeGreaterThanOrEqual(avatar!.x + avatar!.width - 1);
  await nemaHorizontalnogOverflowa(page, 375);
});

test('Pregled je default; #statistika i #opcenito otvaraju Pregled; prazan profil umjesto nula', async ({ page }) => {
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  for (const sirina of [375, 1100] as const) {
    await page.setViewportSize({ width: sirina, height: 900 });
    await page.goto('/profil');
    await expect(page.getByRole('tab', { name: 'Pregled' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#pregled')).toBeVisible();
    await expect(page.getByTestId('profil-prazan-pregled')).toBeVisible();
    await expect(page.getByTestId('profil-prazan-cta')).toHaveText('Odigraj prvu igru');
    await expect(page.getByRole('heading', { name: 'Kaladont DNK', level: 3 })).toBeVisible();
    await expect(page.locator('.dnk-kartica')).toHaveCount(1);
    await expect(page.getByText('Odigraj 10 javnih igara da otključaš Kaladont DNK')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Brza igra', level: 2 })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Osobni rekordi', level: 2 })).toHaveCount(0);
    await expect(page.getByTestId('profil-sto-dalje')).toBeVisible();
    await expect(page.getByText('Brza igra (Troboj)')).toHaveCount(0);
    await expect(page.getByTestId('profil-gost-cta')).toHaveCount(0);
    await nemaHorizontalnogOverflowa(page, sirina);

    await page.goto('/profil#statistika');
    await expect(page.locator('#pregled')).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Pregled' })).toHaveAttribute('aria-selected', 'true');

    await page.goto('/profil#opcenito');
    await expect(page.locator('#pregled')).toBeVisible();

    await page.goto('/profil');
    await expect(page.locator('#pregled')).toBeVisible();
  }
});

test('gost s 0 igara nema registracijski banner ni share gumb', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/profil');
  await expect(page.getByTestId('profil-prazan-pregled')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('profil-prazan-cta')).toBeVisible();
  await expect(page.getByTestId('profil-gost-cta')).toHaveCount(0);
  await expect(page.getByText('Sačuvaj statistiku')).toHaveCount(0);
  await expect(page.getByTestId('gumb-podijeli')).toHaveCount(0);
  await expect(page.getByTestId('profil-sto-dalje')).toBeVisible();
  await nemaHorizontalnogOverflowa(page, 375);
});

test('objašnjenje stila radi na vlastitom i javnom profilu te se zatvara prema očekivanju', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await page.goto('/profil');
  const stilGumb = page.getByRole('button', { name: /Stil igre/i });
  if (await stilGumb.count()) {
    await stilGumb.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }

  await page.goto(`/profil/javni/${igrac.igracId}`);
  const javniStil = page.getByRole('button', { name: /Stil igre/i });
  if (await javniStil.count()) {
    await javniStil.click();
    await expect(page.getByRole('dialog')).toBeVisible();
  }
});

async function provjeriZbirku(page: import('@playwright/test').Page, putanja: string) {
  const baza = putanja.split('#')[0]!;
  await page.goto(baza);
  const tablist = page.getByRole('tablist', { name: 'Sadržaj profila' });
  const pregled = tablist.getByRole('tab', { name: 'Pregled' });
  const zbirka = tablist.getByRole('tab', { name: 'Zbirka' });
  await expect(pregled).toHaveAttribute('aria-selected', 'true');
  await expect(pregled).toHaveAttribute('aria-controls', 'panel-profil-pregled');
  await expect(zbirka).toHaveAttribute('aria-controls', 'panel-profil-zbirka');

  await pregled.focus();
  await page.keyboard.press('ArrowRight');
  await expect(zbirka).toHaveAttribute('aria-selected', 'true');
  await expect(zbirka).toBeFocused();
  await page.keyboard.press('Home');
  await expect(pregled).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('End');
  await expect(zbirka).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/#zbirka$/);
  await expect(page.locator('#zbirka-vidi-dostignuca')).toBeVisible();
  await expect(page.locator('#zbirka-vidi-kolekcija')).toBeVisible();
  if (putanja.startsWith('/profil/javni/')) {
    await expect(page.getByTestId('zbirka-otvori-kolekcija')).toHaveCount(0);
  } else {
    await expect(page.getByTestId('zbirka-otvori-kolekcija')).toHaveAttribute('href', '/kolekcija');
  }

  const prijeSkrola = await page.evaluate(() => window.scrollY);
  await page.locator('#zbirka-vidi-dostignuca').click();
  await expect(page).toHaveURL(/#zbirka-dostignuca$/);
  await expect(zbirka).toHaveAttribute('aria-selected', 'true');
  await expect(page.locator('#naslov-zbirka-detalj')).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Iskusnjara' })).toBeVisible();
  await expect(page.getByRole('progressbar').first()).toBeVisible();
  expect(await page.evaluate(() => window.scrollY)).toBe(prijeSkrola);

  await page.getByRole('button', { name: '← Zbirka' }).click();
  await expect(page).toHaveURL(/#zbirka$/);
  await expect(page.locator('#zbirka-vidi-dostignuca')).toBeFocused();

  await page.locator('#zbirka-vidi-kolekcija').click();
  await expect(page).toHaveURL(/#zbirka-kolekcija$/);
  await expect(page.locator('#naslov-zbirka-detalj')).toHaveText('Kolekcija riječi');
  await expect(zbirka).toHaveAttribute('aria-selected', 'true');
  await zbirka.click();
  await expect(page).toHaveURL(/#zbirka$/);
  await expect(page.locator('#zbirka-vidi-kolekcija')).toBeFocused();

  await page.locator('#zbirka-vidi-dostignuca').click();
  await page.goBack();
  await expect(page).toHaveURL(/#zbirka$/);
  await expect(page.locator('#zbirka-vidi-dostignuca')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Iskusnjara' })).toHaveCount(0);

  for (const [hash, naslov] of [
    ['#zbirka', null],
    ['#zbirka-dostignuca', 'Dostignuća'],
    ['#zbirka-kolekcija', 'Kolekcija riječi'],
    ['#dostignuca', 'Dostignuća'],
    ['#rijeci', 'Kolekcija riječi'],
  ] as const) {
    await page.goto(`${baza}${hash}`);
    await expect(page).toHaveURL(new RegExp(`${hash}$`));
    await expect(zbirka).toHaveAttribute('aria-selected', 'true');
    if (naslov) await expect(page.locator('#naslov-zbirka-detalj')).toHaveText(naslov);
    else await expect(page.locator('#zbirka-vidi-dostignuca')).toBeVisible();
  }
}

test('Zbirka na vlastitom i javnom profilu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const igrac = await registrirajIgraca(page);
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, igrac.sesijskiToken);

  await provjeriZbirku(page, '/profil');
  await provjeriZbirku(page, `/profil/javni/${igrac.igracId}`);
});
