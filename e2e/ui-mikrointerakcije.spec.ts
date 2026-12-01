import { expect, test, type Page } from '@playwright/test';

async function otvoriNaslovnicu(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Izbornik profila/i })).toBeVisible({
    timeout: 20_000,
  });
}

async function otvoriProfilniIzbornik(page: Page) {
  await page.getByRole('button', { name: /Izbornik profila/i }).click();
  await expect(page.getByTestId('profil-izbornik')).toBeVisible();
}

test('prekidači: motion-off trenutna ručica; sučelje ne dira pozadinu', async ({ page }) => {
  await page.goto('/postavke');
  await expect(page.getByTestId('postavka-animacije-sucelja')).toBeVisible({ timeout: 20_000 });

  const sucelje = page.getByTestId('postavka-animacije-sucelja');
  const pozadina = page.getByTestId('postavka-animirana-pozadina');

  await sucelje.click();
  await expect(sucelje.getByRole('switch')).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-animacije-sucelja', 'iskljucene');
  await expect(pozadina.getByRole('switch')).toBeChecked();

  const polozaj = await page.evaluate(() => {
    const label = document.querySelector('[data-testid="postavka-animacije-sucelja"]');
    const span = label?.querySelector('.prekidac span') as HTMLElement | null;
    if (!span) return null;
    const stil = getComputedStyle(span);
    return { transform: stil.transform, transition: stil.transitionDuration };
  });
  expect(polozaj).not.toBeNull();
  expect(polozaj!.transition === '0s' || polozaj!.transition.includes('0s')).toBe(true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await expect(page.getByTestId('napomena-reduced-motion')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('postavka-animacije-sucelja').getByRole('switch')).not.toBeChecked();
});

test('brze postavke ne aktiviraju susjedni prekidač', async ({ page }) => {
  await otvoriNaslovnicu(page);
  const tema = page.getByTestId('brza-postavka-tema');
  const font = page.getByTestId('brza-postavka-font');
  await expect(tema).toBeVisible({ timeout: 20_000 });

  const fontPrije = await font.getByRole('switch').isChecked();
  await tema.click();
  await expect(font.getByRole('switch')).toHaveJSProperty('checked', fontPrije);
});

test('profilni izbornik: one-shot open, trenutno zatvaranje, Escape', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await otvoriNaslovnicu(page);

  await otvoriProfilniIzbornik(page);
  const panel = page.getByTestId('profil-izbornik');
  await expect(panel).toBeVisible();
  // Interaktivan odmah — stavka klikabilna bez čekanja animacije.
  await expect(panel.getByRole('menuitem', { name: 'Postavke' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);

  await otvoriProfilniIzbornik(page);
  await page.mouse.click(5, 5);
  await expect(page.getByTestId('profil-izbornik')).toHaveCount(0);
});

test('profilni izbornik: open/close/open; motion-off bez ulazne klase', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await otvoriNaslovnicu(page);

  await otvoriProfilniIzbornik(page);
  await expect(page.getByTestId('profil-izbornik')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('profil-izbornik')).toHaveCount(0);

  await otvoriProfilniIzbornik(page);
  await expect(page.getByTestId('profil-izbornik')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.goto('/postavke');
  await expect(page.getByTestId('postavka-animacije-sucelja')).toBeVisible({ timeout: 20_000 });
  const prekidac = page.getByTestId('postavka-animacije-sucelja').getByRole('switch');
  if (await prekidac.isChecked()) {
    await page.getByTestId('postavka-animacije-sucelja').click();
  }
  await expect(page.locator('html')).toHaveAttribute('data-animacije-sucelja', 'iskljucene');

  await page.goto('/');
  await expect(page.getByRole('button', { name: /Izbornik profila/i })).toBeVisible({
    timeout: 20_000,
  });
  await otvoriProfilniIzbornik(page);
  await expect(page.getByTestId('profil-izbornik')).toBeVisible();
  await expect(page.getByTestId('profil-izbornik')).not.toHaveClass(/animacija-slide/);
});

test('profile tabovi mijenjaju sadržaj trenutno', async ({ page }) => {
  await page.goto('/profil');
  const tabovi = page.getByRole('navigation', { name: 'Sadržaj profila' });
  await expect(tabovi).toBeVisible({ timeout: 20_000 });
  await tabovi.getByRole('button', { name: 'Dostignuća' }).click();
  await expect(tabovi.getByRole('button', { name: 'Dostignuća' })).toHaveClass(/aktivan/);
  await tabovi.getByRole('button', { name: 'Pregled' }).click();
  await expect(tabovi.getByRole('button', { name: 'Pregled' })).toHaveClass(/aktivan/);
});
