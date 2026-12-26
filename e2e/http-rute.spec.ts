import { expect, test } from '@playwright/test';

const STATICKI_ASET =
  /\.(png|jpe?g|webp|gif|svg|mp3|wav|ogg|woff2?|ttf|otf|ico|pdf)$/i;

async function poslovniZahtjeviImajuApiPrefiks(page: import('@playwright/test').Page): Promise<void> {
  const propusti: string[] = [];
  page.on('request', (zahtjev) => {
    const url = new URL(zahtjev.url());
    if (url.origin !== new URL(page.url()).origin) return;
    if (url.pathname.startsWith('/socket.io/') || url.pathname === '/zdravlje') return;
    if (zahtjev.resourceType() === 'document' || url.pathname.startsWith('/_app/')) return;
    // Boot/preload smije fetchati ikone i zvukove — to nisu poslovne rute.
    if (STATICKI_ASET.test(url.pathname)) return;
    if (['xhr', 'fetch'].includes(zahtjev.resourceType()) && !url.pathname.startsWith('/api/')) {
      propusti.push(`${zahtjev.method()} ${url.pathname}`);
    }
  });
  await page.goto('/profil');
  await expect(page.locator('body')).toContainText('Gost');
  expect(propusti).toEqual([]);
}

test('direktan ulazak i refresh privatnog profila rade iz buildanog servera', async ({ page }) => {
  await poslovniZahtjeviImajuApiPrefiks(page);
  await page.reload();
  await expect(page).toHaveURL(/\/profil(?:#pregled)?$/);
  await expect(page.locator('body')).toContainText('Gost');
});

test('stranice s queryjem, hashom, ljestvicom i javnim profilom rade nakon refresha', async ({ page, request }) => {
  await page.goto('/profil?tab=postavke#avatar');
  await expect(page).toHaveURL(/\/profil\?tab=postavke#avatar$/);
  await page.reload();
  await expect(page).toHaveURL(/\/profil\?tab=postavke#avatar$/);

  await page.goto('/ljestvica?tab=rijeci');
  await expect(page).toHaveURL(/\/ljestvice\?kategorija=najopasnije$/);
  await expect(page.getByRole('heading', { name: 'Ljestvice' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Ljestvice' })).toBeVisible();
  const stariApi = await request.get('/api/ljestvica');
  expect(stariApi.headers()['content-type']).toContain('application/json');
  const noviApi = await request.get('/api/ljestvice?razdoblje=tjedno');
  expect(noviApi.ok()).toBe(true);
  expect((await noviApi.json()) as { razdoblje: { vrsta: string } }).toMatchObject({ razdoblje: { vrsta: 'mjesecno' } });

  const email = `http-e2e-${Date.now()}@example.com`;
  const nadimak = `Http${Date.now().toString(36).slice(-6)}`.slice(0, 12);
  const registracija = await request.post('/api/racuni/registracija', {
    data: { email, lozinka: 'lozinka123', potvrdaDob16: true, prihvacamUvjete: true, nadimak },
  });
  expect(registracija.ok()).toBe(true);
  const podaci = (await registracija.json()) as { igracId: string };

  const javniProfil = `/profil/javni/${podaci.igracId}`;
  const prviOdgovor = await request.get(javniProfil);
  expect(prviOdgovor.status()).toBe(200);
  expect(prviOdgovor.headers()['content-type']).toContain('text/html');

  await page.goto(javniProfil);
  await expect(page).toHaveURL(new RegExp(`/profil/javni/${podaci.igracId}(?:#pregled)?$`));
  await expect(page.getByText(nadimak)).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(new RegExp(`/profil/javni/${podaci.igracId}(?:#pregled)?$`));
  await expect(page.getByText(nadimak)).toBeVisible();

  const drugiOdgovor = await request.get(javniProfil);
  expect(drugiOdgovor.status()).toBe(200);
  expect(drugiOdgovor.headers()['content-type']).toContain('text/html');
});

test('stranica /kolekcija ostaje HTML nakon refresha', async ({ page }) => {
  await page.goto('/kolekcija');
  await expect(page).toHaveURL(/\/kolekcija$/);
  await expect(page.getByRole('heading', { name: 'Kolekcija riječi', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/kolekcija$/);
  await expect(page.getByRole('heading', { name: 'Kolekcija riječi', level: 1 })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('API ruta ne postoji.');
});

test('stranica /dostignuca ostaje HTML nakon refresha', async ({ page }) => {
  await page.goto('/dostignuca');
  await expect(page).toHaveURL(/\/dostignuca$/);
  await expect(page.getByRole('heading', { name: 'Dostignuća', level: 1 })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(/\/dostignuca$/);
  await expect(page.getByRole('heading', { name: 'Dostignuća', level: 1 })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('API ruta ne postoji.');
});

test('nepoznata API ruta vraća JSON 404, a reset stranica ostaje HTML', async ({ page }) => {
  const apiOdgovor = await page.request.get('/api/ne-postoji', { headers: { accept: 'text/html' } });
  expect(apiOdgovor.status()).toBe(404);
  expect(apiOdgovor.headers()['content-type']).toContain('application/json');
  await expect(apiOdgovor.json()).resolves.toEqual({ ok: false, greska: 'API ruta ne postoji.' });

  await page.goto('/racuni/resetiraj-lozinku?token=test');
  await expect(page.locator('form')).toBeVisible();
});

test('same-origin Socket.IO handshake radi u buildanom serveru', async ({ page }) => {
  await page.goto('/red?mod=tri_igraca&pravila=klasicni');
  await expect(page).toHaveURL(/\/red\?mod=tri_igraca&pravila=klasicni$/);
  await expect(page.locator('ul.mjesta > li.moje-sjedalo .oznaka-ti')).toBeVisible();
  await expect(page.locator('ul.mjesta > li.zauzeto')).toHaveCount(1);
  await expect(page.getByRole('heading', { name: /Čekamo 2 igrača/ })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});
