import { expect, test } from '@playwright/test';

test.use({ storageState: { cookies: [], origins: [] } });

test('novi gost vidi samo gumb za tutorial', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('tutorial-gate')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('heading', { name: 'KALADONT' })).toHaveCount(1);
  await expect(page.locator('header')).toHaveCount(0);
  await expect(page.getByTestId('tutorial-nauci')).toContainText('Tutorial');
  await expect(page.getByTestId('tutorial-nauci')).toContainText(
    'Otključaj ostatak igre tako što odigraš ovaj kratki tutorial!',
  );
  await expect(page.getByTestId('tutorial-nauci')).toContainText('Nauči igrati');
  await expect(page.getByTestId('naslovnica-brza-igra')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Trening' })).toHaveCount(0);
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
  await expect(page.getByText('Ovo je tvoj avatar. Uvijek sjediš prvi s lijeve strane.')).toBeVisible();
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
  expect(mjera!.avatar.left).toBeGreaterThanOrEqual(mjera!.rupa.left - 1);
  expect(mjera!.avatar.top).toBeGreaterThanOrEqual(mjera!.rupa.top - 1);
  expect(mjera!.avatar.right).toBeLessThanOrEqual(mjera!.rupa.right + 1);
  expect(mjera!.avatar.bottom).toBeLessThanOrEqual(mjera!.rupa.bottom + 1);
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
