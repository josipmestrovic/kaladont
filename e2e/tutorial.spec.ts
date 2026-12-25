import { expect, test } from '@playwright/test';
import { jedinstveniNadimak } from './pomocnici/nadimak.js';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

test.use({ storageState: { cookies: [], origins: [] } });

async function tokenPosljednjePotvrde(
  page: import('@playwright/test').Page,
  email: string,
): Promise<string> {
  const odgovor = await page.request.get(`/api/__e2e/emaili?email=${encodeURIComponent(email)}`);
  expect(odgovor.ok()).toBe(true);
  const tijelo = (await odgovor.json()) as {
    emaili: Array<{ tekst: string }>;
  };
  const zadnji = tijelo.emaili.at(-1);
  expect(zadnji).toBeTruthy();
  const token = zadnji?.tekst.match(/[?&]token=([^\s&#]+)/)?.[1];
  expect(token).toBeTruthy();
  return decodeURIComponent(token!);
}

async function presretniGooglePovratak(
  page: import('@playwright/test').Page,
  claims: Record<string, unknown>,
): Promise<void> {
  await page.route('**/authorize**', async (ruta) => {
    const autorizacija = new URL(ruta.request().url());
    const callback = new URL('/api/racuni/google/callback', 'http://127.0.0.1:5174');
    callback.searchParams.set('state', autorizacija.searchParams.get('state') ?? '');
    const odgovor = await page.request.post('/api/__e2e/google-kod', {
      data: {
        autorizacijskiUrl: autorizacija.toString(),
        claims,
      },
    });
    expect(odgovor.ok()).toBe(true);
    const tijelo = (await odgovor.json()) as { code: string };
    callback.searchParams.set('code', tijelo.code);
    await ruta.fulfill({
      status: 302,
      headers: { location: callback.toString() },
      body: '',
    });
  });
}

test('novi gost vidi samo gumb za tutorial', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  const naslov = page.getByRole('heading', { name: 'KALADONT.HR' });
  await expect(naslov).toHaveCount(1);
  const okvirNaslova = await naslov.boundingBox();
  expect(okvirNaslova?.y ?? 999).toBeLessThan(80);
  await expect(page.locator('header')).toHaveCount(0);
  await expect(page.getByTestId('tutorial-nauci')).toContainText('Tutorial');
  await expect(page.getByTestId('tutorial-nauci')).toContainText(
    'Otključaj ostatak igre tako što odigraš ovaj kratki tutorial!',
  );
  await expect(page.getByTestId('tutorial-nauci')).toContainText('Nauči igrati');
  await expect(page.getByTestId('tutorial-gate-prijava')).toHaveAttribute('href', '/prijava');
  await expect(page.getByTestId('tutorial-gate-prijava')).toHaveText('Prijavi se ovdje');
  await expect(page.getByText('Već imaš račun?')).toBeVisible();
  await expect(page.getByTestId('tutorial-gate-registracija')).toHaveAttribute('href', '/registracija');
  await expect(page.getByTestId('tutorial-gate-registracija')).toHaveText('Napravi račun');
  await expect(page.getByTestId('naslovnica-brza-igra')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Trening' })).toHaveCount(0);
});

test('crawler na naslovnici dobiva punu naslovnicu bez tutorial gatea', async ({ request }) => {
  const gost = await request.get('/');
  expect(gost.ok()).toBe(true);
  const gostHtml = await gost.text();
  expect(gostHtml).toContain('data-testid="tutorial-gate"');
  expect(gostHtml).toContain('KALADONT.HR');

  for (const userAgent of [
    'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
    'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  ]) {
    const odgovor = await request.get('/', { headers: { 'user-agent': userAgent } });
    expect(odgovor.ok()).toBe(true);
    const html = await odgovor.text();
    expect(html).not.toContain('data-testid="tutorial-gate"');
    expect(html).toContain('Brza igra');
    expect(html).toContain('KALADONT');
  }
});

test('prijava i registracija s onboardinga ostaju dostupne', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tutorial-gate-prijava').click();
  await expect(page).toHaveURL('/prijava');
  await expect(page.getByRole('heading', { name: 'Prijava' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Prijavi se' })).toBeVisible();

  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tutorial-gate-registracija').click();
  await expect(page).toHaveURL('/registracija');
  await expect(page.getByRole('button', { name: 'Registriraj se' })).toBeVisible();
});

test('postojeći igrač nakon prijave vidi naslovnicu bez tutoriala', async ({ page }) => {
  const racun = await stvoriE2ERegistriraniRacun(page, {
    email: `e2e-login-tutorial-${Date.now()}@example.com`,
    lozinka: 'lozinka123',
  });
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tutorial-gate-prijava').click();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill(racun.email);
  await page.getByLabel('Lozinka').fill('lozinka123');
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(page).toHaveURL('/', { timeout: 20_000 });
  await expect(page.getByTestId('tutorial-gate')).toHaveCount(0);
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeVisible({ timeout: 20_000 });
});

test('nova email registracija i dalje nudi tutorial', async ({ page }) => {
  test.setTimeout(90_000);
  const email = `e2e-reg-tutorial-${Date.now()}@example.com`;
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tutorial-gate-registracija').click();
  await expect(page).toHaveURL('/registracija');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByRole('button', { name: 'Registriraj se' }).click();
  await expect(page).toHaveURL('/potvrdi-email');
  const token = await tokenPosljednjePotvrde(page, email);
  await page.goto(`/potvrda-registracije?token=${encodeURIComponent(token)}`);
  await page.getByRole('button', { name: 'Potvrdi email i nastavi' }).click();
  await expect(page).toHaveURL('/dovrsi-registraciju');
  await page.getByLabel('Tvoj nadimak').fill(jedinstveniNadimak('Tut'));
  await expect(page.getByText('Nadimak je dostupan.')).toBeVisible({ timeout: 10_000 });
  await page.getByLabel('Lozinka (min. 8 znakova)').fill('lozinka123');
  await page.getByRole('checkbox', { name: /najmanje 16 godina/i }).check();
  await page.getByRole('checkbox', { name: /Uvjete korištenja/i }).check();
  await page.getByRole('button', { name: 'Završi registraciju' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'KALADONT.HR' })).toBeVisible();
});

test('nova Google registracija i dalje nudi tutorial', async ({ page }) => {
  test.setTimeout(90_000);
  const email = `google-tutorial-${Date.now()}@gmail.com`;
  await presretniGooglePovratak(page, {
    sub: `google-tutorial-${Date.now()}`,
    email,
    email_verified: true,
    auth_time: Math.floor(Date.now() / 1000),
  });
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tutorial-gate-registracija').click();
  await page.getByRole('button', { name: 'Nastavi s Googleom' }).click();
  await expect(page).toHaveURL('/dovrsi-registraciju');
  await page.getByLabel('Tvoj nadimak').fill(jedinstveniNadimak('Gtu'));
  await expect(page.getByText('Nadimak je dostupan.')).toBeVisible({ timeout: 10_000 });
  await page.getByRole('checkbox', { name: /najmanje 16 godina/i }).check();
  await page.getByRole('checkbox', { name: /Uvjete korištenja/i }).check();
  await page.getByRole('button', { name: 'Završi registraciju' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
});

test('direktan link privatne sobe preskače tutorial gate', async ({ page }) => {
  await page.goto('/soba/kreiraj');
  await expect(page.getByTestId('tutorial-gate')).toHaveCount(0);
});

async function otvoriTutorialAvatar(page: import('@playwright/test').Page) {
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await page.getByTestId('tutorial-nauci').click();
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 30_000 });
  await expect(page.getByTestId('tutorial-spotlight')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('tutorial-rupa').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText('Ovo si ti. Uvijek sjediš prvi s lijeve strane.')).toBeVisible();
}

async function provjeriAvatarCutout(page: import('@playwright/test').Page) {
  const avatar = page.locator('[data-igrac-id]').filter({ has: page.locator('.oznaka-ti, .mobilno-sjedalo__ti') }).first();
  await expect(avatar).toBeVisible();
  const mjera = await page.evaluate(() => {
    const rupaEl = document.querySelector('[data-testid="tutorial-rupa"]');
    const zatamnjenje = document.querySelector('.tutorial-zatamnjenje');
    const kandidati = [...document.querySelectorAll<HTMLElement>('[data-igrac-id]')];
    const avatarEl = kandidati.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && Boolean(el.querySelector('.oznaka-ti, .mobilno-sjedalo__ti'));
    });
    if (!(rupaEl instanceof HTMLElement) || !(zatamnjenje instanceof HTMLElement) || !avatarEl) {
      return null;
    }
    const rupaRect = rupaEl.getBoundingClientRect();
    const avatarRect = avatarEl.getBoundingClientRect();
    const kartica = document.querySelector('.tutorial-kartica');
    const karticaRect = kartica instanceof HTMLElement ? kartica.getBoundingClientRect() : null;
    const stilRupe = getComputedStyle(rupaEl);
    const stilZatamnjenja = getComputedStyle(zatamnjenje);
    return {
      rupa: { top: rupaRect.top, left: rupaRect.left, right: rupaRect.right, bottom: rupaRect.bottom },
      avatar: {
        top: avatarRect.top,
        left: avatarRect.left,
        right: avatarRect.right,
        bottom: avatarRect.bottom,
      },
      kartica: karticaRect
        ? { top: karticaRect.top, left: karticaRect.left, right: karticaRect.right, bottom: karticaRect.bottom }
        : null,
      rupaPozadina: stilRupe.backgroundColor,
      zatamnjenjePozadina: stilZatamnjenja.backgroundColor,
      rupaSjena: stilRupe.boxShadow,
    };
  });
  expect(mjera).not.toBeNull();
  await expect
    .poll(async () => {
      return page.evaluate(() => {
        const rupaEl = document.querySelector('[data-testid="tutorial-rupa"]');
        const kandidati = [...document.querySelectorAll<HTMLElement>('[data-igrac-id]')];
        const avatarEl = kandidati.find((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0 && Boolean(el.querySelector('.oznaka-ti, .mobilno-sjedalo__ti'));
        });
        if (!(rupaEl instanceof HTMLElement) || !avatarEl) return false;
        const rupaRect = rupaEl.getBoundingClientRect();
        const avatarRect = avatarEl.getBoundingClientRect();
        return (
          avatarRect.left >= rupaRect.left - 1 &&
          avatarRect.top >= rupaRect.top - 1 &&
          avatarRect.right <= rupaRect.right + 1 &&
          avatarRect.bottom <= rupaRect.bottom + 1
        );
      });
    })
    .toBe(true);
  const mjeraNakon = await page.evaluate(() => {
    const rupaEl = document.querySelector('[data-testid="tutorial-rupa"]');
    const kandidati = [...document.querySelectorAll<HTMLElement>('[data-igrac-id]')];
    const avatarEl = kandidati.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && Boolean(el.querySelector('.oznaka-ti, .mobilno-sjedalo__ti'));
    });
    if (!(rupaEl instanceof HTMLElement) || !avatarEl) return null;
    const rupaRect = rupaEl.getBoundingClientRect();
    const avatarRect = avatarEl.getBoundingClientRect();
    return {
      rupa: { top: rupaRect.top, left: rupaRect.left, right: rupaRect.right, bottom: rupaRect.bottom },
      avatar: {
        top: avatarRect.top,
        left: avatarRect.left,
        right: avatarRect.right,
        bottom: avatarRect.bottom,
      },
    };
  });
  expect(mjeraNakon).not.toBeNull();
  expect(mjeraNakon!.avatar.left).toBeGreaterThanOrEqual(mjeraNakon!.rupa.left - 1);
  expect(mjeraNakon!.avatar.top).toBeGreaterThanOrEqual(mjeraNakon!.rupa.top - 1);
  expect(mjeraNakon!.avatar.right).toBeLessThanOrEqual(mjeraNakon!.rupa.right + 1);
  expect(mjeraNakon!.avatar.bottom).toBeLessThanOrEqual(mjeraNakon!.rupa.bottom + 1);
  expect(mjera!.rupaPozadina === 'rgba(0, 0, 0, 0)' || mjera!.rupaPozadina === 'transparent').toBe(true);
  expect(mjera!.zatamnjenjePozadina === 'rgba(0, 0, 0, 0)' || mjera!.zatamnjenjePozadina === 'transparent').toBe(
    true,
  );
  expect(await page.locator('.tutorial-maska').count()).toBeGreaterThan(0);
  if (mjera!.kartica) {
    const preklapa =
      mjera!.kartica.left < mjera!.rupa.right &&
      mjera!.kartica.right > mjera!.rupa.left &&
      mjera!.kartica.top < mjera!.rupa.bottom &&
      mjera!.kartica.bottom > mjera!.rupa.top;
    expect(preklapa).toBe(false);
  }
}

test('desktop tutorial avatar ima čisti spotlight cutout', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await otvoriTutorialAvatar(page);
  await provjeriAvatarCutout(page);
});

test('mobilni tutorial avatar ima isti spotlight cutout', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await otvoriTutorialAvatar(page);
  await expect(page.getByTestId('mobilni-stol')).toBeVisible();
  await provjeriAvatarCutout(page);
});

async function otvoriTutorialUnos(page: import('@playwright/test').Page) {
  await otvoriTutorialAvatar(page);
  await page.getByTestId('tutorial-razumijem').click();
  await expect(page.getByText(/Upiši riječ koja počinje/)).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('tutorial-rupa').first()).toBeVisible();
}

async function provjeriUnosCutout(page: import('@playwright/test').Page, mobilni: boolean) {
  const mjera = await page.evaluate((jeMobilni) => {
    const rupaEl = document.querySelector('[data-testid="tutorial-rupa"]');
    const kartica = document.querySelector('.tutorial-kartica');
    const vidljiv = (sel: string) =>
      [...document.querySelectorAll<HTMLElement>(sel)].find((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0;
      }) ?? null;
    const rijec = vidljiv(jeMobilni ? '[data-testid="mobilna-trenutna-rijec"]' : '.stol-trazena__rijec');
    const unos = vidljiv(jeMobilni ? '.mobilni-unos-red' : '.unos-rijeci');
    const gumbi = vidljiv(jeMobilni ? '[data-testid="tipka-enter"]' : '.potez-gumbi');
    if (!(rupaEl instanceof HTMLElement) || !rijec || !unos || !gumbi) return null;
    const rupe = [...document.querySelectorAll<HTMLElement>('[data-testid="tutorial-rupa"]')].map((el) =>
      el.getBoundingClientRect(),
    );
    const pokriva = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      return rupe.some(
        (rupa) =>
          r.left >= rupa.left - 1 &&
          r.top >= rupa.top - 1 &&
          r.right <= rupa.right + 1 &&
          r.bottom <= rupa.bottom + 1,
      );
    };
    const karticaRect = kartica instanceof HTMLElement ? kartica.getBoundingClientRect() : null;
    const unosRect = unos.getBoundingClientRect();
    const unosRupa = rupe.find(
      (rupa) => unosRect.top >= rupa.top - 1 && unosRect.bottom <= rupa.bottom + 1,
    );
    const gornjaRupa = rupe.reduce((a, b) => (a.top < b.top ? a : b));
    return {
      rijecUnutra: pokriva(rijec),
      unosUnutra: pokriva(unos),
      gumbiUnutra: pokriva(gumbi),
      visakDolje: unosRupa
        ? unosRupa.bottom - Math.max(unosRect.bottom, gumbi.getBoundingClientRect().bottom)
        : 999,
      karticaIznad: karticaRect ? karticaRect.bottom <= gornjaRupa.top + 1 : false,
      rupaPozadina: getComputedStyle(rupaEl).backgroundColor,
    };
  }, mobilni);
  expect(mjera).not.toBeNull();
  expect(mjera!.rijecUnutra).toBe(true);
  expect(mjera!.unosUnutra).toBe(true);
  expect(mjera!.gumbiUnutra).toBe(true);
  expect(mjera!.visakDolje).toBeLessThan(24);
  expect(mjera!.rupaPozadina === 'rgba(0, 0, 0, 0)' || mjera!.rupaPozadina === 'transparent').toBe(true);
  if (mobilni) expect(mjera!.karticaIznad).toBe(true);
}

test('desktop tutorial unos uokviruje riječ i polje bez praznog dna', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await otvoriTutorialUnos(page);
  await provjeriUnosCutout(page, false);
});

test('mobilni tutorial unos drži karticu iznad riječi i polja', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await otvoriTutorialUnos(page);
  await provjeriUnosCutout(page, true);
});

async function provjeriStrelicuDoTipke(
  page: import('@playwright/test').Page,
  selektorTipke: string,
) {
  await expect(page.getByTestId('tutorial-strelica')).toBeVisible();
  const mjera = await page.evaluate((selektor) => {
    const linija = document.querySelector('[data-testid="tutorial-strelica"] line');
    const tipka = [...document.querySelectorAll<HTMLElement>(selektor)].find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (!(linija instanceof SVGLineElement) || !tipka) return null;
    const tipkaRect = tipka.getBoundingClientRect();
    return {
      x2: Number(linija.getAttribute('x2')),
      y2: Number(linija.getAttribute('y2')),
      cx: tipkaRect.left + tipkaRect.width / 2,
      cy: tipkaRect.top + tipkaRect.height / 2,
    };
  }, selektorTipke);
  expect(mjera).not.toBeNull();
  expect(Math.hypot(mjera!.x2 - mjera!.cx, mjera!.y2 - mjera!.cy)).toBeLessThan(28);
}

test('desktop tutorial unos pokazuje strelicu na tipku za slanje', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await otvoriTutorialUnos(page);
  await provjeriStrelicuDoTipke(page, '.posalji-gumb');
});

test('mobilni tutorial unos pokazuje strelicu na tipku za slanje', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await otvoriTutorialUnos(page);
  await provjeriStrelicuDoTipke(page, '[data-testid="tipka-enter"]');
});

async function otvoriTutorialPredaju(page: import('@playwright/test').Page) {
  await otvoriTutorialUnos(page);
  await page.getByTestId('tutorial-razumijem').click();
  await expect(page.getByText('Ako ne znaš riječ, pritisni crvenu tipku X i predaj potez.')).toBeVisible();
}

test('mobilni tutorial crvena tipka ostaje vidljiva uz karticu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await otvoriTutorialPredaju(page);
  await provjeriStrelicuDoTipke(page, '.napusti-igru');
  const mjera = await page.evaluate(() => {
    const kartica = document.querySelector('.tutorial-kartica');
    const gumb = document.querySelector('.napusti-igru');
    const razumijem = document.querySelector('[data-testid="tutorial-razumijem"]');
    if (!(kartica instanceof HTMLElement) || !(gumb instanceof HTMLElement) || !(razumijem instanceof HTMLElement)) {
      return null;
    }
    const k = kartica.getBoundingClientRect();
    const g = gumb.getBoundingClientRect();
    const r = razumijem.getBoundingClientRect();
    return {
      karticaGore: k.top,
      gumbDolje: g.bottom,
      razumijemVidljiv: r.top >= k.top - 1 && r.bottom <= k.bottom + 1 && r.height > 0,
    };
  });
  expect(mjera).not.toBeNull();
  expect(mjera!.karticaGore).toBeGreaterThanOrEqual(mjera!.gumbDolje - 1);
  expect(mjera!.razumijemVidljiv).toBe(true);
});

test('desktop tutorial objašnjava crvenu tipku i blokira predaju prije prve riječi', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await otvoriTutorialPredaju(page);
  await provjeriStrelicuDoTipke(page, '.ne-znam-gumb');
  await page.getByTestId('tutorial-razumijem').click();
  await expect(page.getByTestId('tutorial-spotlight')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ne znam' }).click();
  const blokada = page.getByTestId('tutorial-predaja-blokada');
  await expect(blokada).toBeVisible();
  await expect(blokada).toContainText('U ovom tutorialu moraš upisati barem jednu riječ.');
  await expect(blokada).toContainText('uho');
  await expect(blokada).toContainText('uha');
  await blokada.getByRole('button', { name: 'Razumijem' }).click();
  await expect(page.getByRole('button', { name: 'Ne znam' })).toBeVisible();
});

test('nakon prve riječi predaja u tutorialu radi normalno', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 800 });
  await otvoriTutorialPredaju(page);
  await page.getByTestId('tutorial-razumijem').click();
  await expect(page.getByTestId('tutorial-spotlight')).toHaveCount(0);
  const unos = page.locator('.unos-rijeci input');
  await unos.click();
  await unos.pressSequentially('o');
  await page.locator('.posalji-gumb').click();
  await expect(page.getByText(/Čestitamo, naučio si sve što treba/)).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('tutorial-razumijem').click();
  await expect(page.getByRole('button', { name: 'Ne znam' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Ne znam' }).click();
  await expect(page.getByTestId('tutorial-predaja-blokada')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Predati potez?' })).toBeVisible();
});

test('pomoćni popup navodi prethodnu i predloženu riječ', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await otvoriTutorialPredaju(page);
  await page.getByTestId('tutorial-razumijem').click();
  await expect(page.getByTestId('tutorial-spotlight')).toHaveCount(0);
  await page.evaluate(() => {
    const prozor = window as unknown as {
      __KALADONT_E2E_STANJE__?: Record<string, unknown>;
      __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
    };
    const stanje = JSON.parse(JSON.stringify(prozor.__KALADONT_E2E_STANJE__ ?? {})) as Record<string, unknown>;
    stanje.verzijaStanja = Number(stanje.verzijaStanja ?? 0) + 1;
    stanje.tutorialPauza = 'prilika';
    stanje.tutorialPrilikaRijec = 'uho';
    stanje.zadnjaRijec = 'suh';
    prozor.__KALADONT_E2E_EMIT__?.('partija:stanje', stanje);
  });
  await expect(page.getByTestId('tutorial-prethodna-rijec')).toHaveText('suh');
  await expect(page.getByTestId('tutorial-predlozena-rijec')).toHaveText('uho');
  await expect(page.getByText('Igrač prije tebe je rekao suh.')).toBeVisible();
  await expect(page.getByText('ako napišeš uho, izbacit ćeš ga!')).toBeVisible();
});
