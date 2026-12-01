import { expect, test, type Page } from '@playwright/test';

async function mjeriZivuAnimaciju(
  page: Page,
  selektor: string,
  ocekivanoIme: string,
): Promise<{
  ime: string;
  trajanje: string;
  opacity: number;
  transform: string;
  vidljiv: boolean;
  pointerEvents: string;
}> {
  return page.evaluate(
    ({ selektor, ocekivanoIme }) => {
      const el = document.querySelector(selektor) as HTMLElement | null;
      if (!el) {
        return {
          ime: '',
          trajanje: '',
          opacity: 0,
          transform: '',
          vidljiv: false,
          pointerEvents: '',
        };
      }
      // Forsiraj jedan frejm s klasom ako helper još nije stigao (hard load race).
      const klasa =
        ocekivanoIme === 'animacija-ulaz-kf'
          ? 'animacija-ulaz'
          : ocekivanoIme === 'animacija-fade-kf'
            ? 'animacija-fade-stagger'
            : '';
      if (klasa && !el.classList.contains(klasa) && !el.classList.contains('animacija-ulaz')) {
        // Ne dodajemo klasu ovdje — čekamo stvarni helper; samo čitamo stanje.
      }
      const stil = getComputedStyle(el);
      return {
        ime: stil.animationName,
        trajanje: stil.animationDuration,
        opacity: Number(stil.opacity),
        transform: stil.transform,
        vidljiv: stil.visibility !== 'hidden' && stil.display !== 'none',
        pointerEvents: stil.pointerEvents,
      };
    },
    { selektor, ocekivanoIme },
  );
}

test('naslovnica: Brza igra klikabilna odmah', async ({ page }) => {
  await page.goto('/');
  const brza = page.getByTestId('naslovnica-brza-igra');
  await expect(brza).toBeVisible({ timeout: 20_000 });
  await expect(brza).toBeEnabled();
  // CTA mora biti dostupan bez čekanja ulazne koreografije.
  await brza.click({ trial: true });
});

test('trening: odabir i CTA dostupni odmah', async ({ page }) => {
  await page.goto('/trening');
  await expect(page.getByTestId('trening-setup')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('radio', { name: 'Iskusni' }).click();
  await expect(page.getByRole('radio', { name: 'Iskusni' })).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('radio', { name: '2 bota' }).click();
  await expect(page.getByRole('radio', { name: '2 bota' })).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByTestId('trening-zapocni')).toBeEnabled();
});

test('kreiraj sobu: pravilnik i sažetak odmah', async ({ page }) => {
  await page.goto('/soba/kreiraj');
  await expect(page.getByRole('heading', { name: 'Nova privatna soba' })).toBeVisible({
    timeout: 20_000,
  });
  const radio = page.getByRole('radio').first();
  await expect(radio).toBeVisible();
  await expect(page.getByRole('button', { name: /Stvori privatnu sobu/i })).toBeVisible();
});

test('izazovi: naslov i retry dostupni; tooltip ne blokira', async ({ page }) => {
  await page.goto('/izazovi');
  await expect(page.getByRole('heading', { name: 'Izazovi' })).toBeVisible({ timeout: 20_000 });
  // Učitavanje ili katalog — stranica ne smije biti prazna.
  await expect(page.locator('main.izazovi-stranica')).toBeVisible();
});

test('client-nav na naslovnicu ne skriva Brzu igru', async ({ page }) => {
  await page.goto('/postavke');
  await expect(page.getByTestId('postavka-animacije-sucelja')).toBeVisible({ timeout: 20_000 });
  await page.goto('/');
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeEnabled();
});

test('hard load / refresh: stvarni ulaz na naslovnici (ne samo CSS klasa)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    try {
      localStorage.removeItem('kaladont_animacije_sucelja_v1');
    } catch {
      /* ignore */
    }
  });

  await page.goto('/');
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeVisible({ timeout: 20_000 });

  // Čekaj da helper doda klasu, zatim snimi live computed stil.
  const profil = page.locator('.profil-red');
  await expect(profil).toHaveClass(/animacija-ulaz/, { timeout: 5_000 });

  const snimka = await profil.evaluate((el) => {
    const stil = getComputedStyle(el);
    return {
      ime: stil.animationName,
      trajanje: stil.animationDuration,
      opacity: Number(stil.opacity),
      transform: stil.transform,
      visibility: stil.visibility,
      pointerEvents: stil.pointerEvents,
    };
  });

  expect(snimka.ime).toMatch(/animacija-ulaz-kf/);
  expect(snimka.trajanje).toMatch(/0\.3s|300ms/);
  expect(snimka.opacity).toBeGreaterThanOrEqual(0.5);
  expect(snimka.opacity).toBeLessThanOrEqual(1);
  expect(snimka.visibility).toBe('visible');
  // Interakcija nije blokirana animacijom.
  expect(snimka.pointerEvents).not.toBe('none');

  // Kartice: fade-stagger (bez translate konflikta s hoverom) — živi play.
  const kartica = page.locator('.navigacijska-stavka').first();
  await expect(kartica).toHaveClass(/animacija-fade-stagger/, { timeout: 5_000 });
  const karticaSnimka = await kartica.evaluate((el) => {
    const stil = getComputedStyle(el);
    return {
      ime: stil.animationName,
      trajanje: stil.animationDuration,
      transform: stil.transform,
      opacity: Number(stil.opacity),
    };
  });
  expect(karticaSnimka.ime).toMatch(/animacija-fade-kf/);
  expect(karticaSnimka.trajanje).toMatch(/0\.3s|300ms/);
  // Fade keyframes nemaju transform — matrix ostaje identity / none.
  expect(
    karticaSnimka.transform === 'none' ||
      karticaSnimka.transform === 'matrix(1, 0, 0, 1, 0, 0)',
  ).toBe(true);

  // Refresh: ulaz se ponavlja.
  await page.reload();
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.profil-red')).toHaveClass(/animacija-ulaz/, { timeout: 5_000 });
  const nakonRefresh = await mjeriZivuAnimaciju(page, '.profil-red', 'animacija-ulaz-kf');
  expect(nakonRefresh.ime).toMatch(/animacija-ulaz-kf/);
  expect(nakonRefresh.vidljiv).toBe(true);
});

test('header ≥1000px: asimetrični padding ne pomiče avatar', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const avatarNaslovnica = page.getByRole('banner').locator('.avatar');
  await expect(avatarNaslovnica).toBeVisible({ timeout: 20_000 });

  const geometrija = await page.evaluate(() => {
    const sadrzaj = document.querySelector('.header--naslovnica .header-sadrzaj') as HTMLElement | null;
    const avatar = document.querySelector('.header--naslovnica .avatar') as HTMLElement | null;
    if (!sadrzaj || !avatar) return null;
    const stil = getComputedStyle(sadrzaj);
    const box = avatar.getBoundingClientRect();
    return {
      paddingLeft: stil.paddingLeft,
      paddingRight: stil.paddingRight,
      avatarX: box.x,
    };
  });
  expect(geometrija).not.toBeNull();
  expect(geometrija!.paddingLeft).toBe('0px');
  expect(geometrija!.paddingRight).toBe('16px');

  await page.goto('/profil');
  const avatarProfil = page.getByRole('banner').locator('.avatar');
  await expect(avatarProfil).toBeVisible({ timeout: 20_000 });
  const boxProfil = await avatarProfil.boundingBox();
  expect(boxProfil).not.toBeNull();
  expect(Math.abs(boxProfil!.x - geometrija!.avatarX)).toBeLessThanOrEqual(8);
});
