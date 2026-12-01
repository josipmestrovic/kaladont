import { expect, test, type Page } from '@playwright/test';

async function otvoriPostavke(page: Page) {
  await page.goto('/postavke');
  await expect(page.getByTestId('postavka-animacije-sucelja')).toBeVisible({ timeout: 20_000 });
}

test('gost mijenja animacije sučelja; preferencija preživi reload i navigaciju', async ({ page }) => {
  await otvoriPostavke(page);
  const prekidac = page.getByTestId('postavka-animacije-sucelja').getByRole('switch');
  await expect(prekidac).toBeChecked();
  await expect(page.locator('html')).not.toHaveAttribute('data-animacije-sucelja', 'iskljucene');

  await page.getByTestId('postavka-animacije-sucelja').click();
  await expect(prekidac).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-animacije-sucelja', 'iskljucene');
  expect(await page.evaluate(() => localStorage.getItem('kaladont_animacije_sucelja_v1'))).toBe(
    'false',
  );

  await page.reload();
  await expect(page.getByTestId('postavka-animacije-sucelja')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('postavka-animacije-sucelja').getByRole('switch')).not.toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-animacije-sucelja', 'iskljucene');

  await page.goto('/');
  await expect(page.getByTestId('naslovnica-brza-igra')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('html')).toHaveAttribute('data-animacije-sucelja', 'iskljucene');

  await page.goto('/postavke');
  await expect(page.getByTestId('postavka-animacije-sucelja').getByRole('switch')).not.toBeChecked({
    timeout: 20_000,
  });
});

test('promjena jednog prekidača ne mijenja drugi; tipkovnica radi', async ({ page }) => {
  await otvoriPostavke(page);
  const sucelje = page.getByTestId('postavka-animacije-sucelja');
  const pozadina = page.getByTestId('postavka-animirana-pozadina');

  await expect(sucelje.getByRole('switch')).toBeChecked();
  await expect(pozadina.getByRole('switch')).toBeChecked();

  await sucelje.click();
  await expect(sucelje.getByRole('switch')).not.toBeChecked();
  await expect(pozadina.getByRole('switch')).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('kaladont_animirana_pozadina_v1'))).not.toBe(
    'false',
  );

  // Native switch + label hitbox; Space na opacity-0 input nije pouzdan u headless CI.
  await pozadina.click();
  await expect(pozadina.getByRole('switch')).not.toBeChecked();
  await expect(sucelje.getByRole('switch')).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('kaladont_animirana_pozadina_v1'))).toBe(
    'false',
  );

  await page.getByTestId('postavka-animacije-sucelja').getByRole('switch').focus();
  await page.keyboard.press('Space');
  await expect(sucelje.getByRole('switch')).toBeChecked();
});

test('emulirani reduced motion ima prednost; prekidač ostaje spremljiv', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await otvoriPostavke(page);

  await expect(page.getByTestId('napomena-reduced-motion')).toBeVisible();
  const prekidac = page.getByTestId('postavka-animacije-sucelja').getByRole('switch');
  await expect(prekidac).toBeEnabled();
  await expect(prekidac).toBeChecked();

  await page.getByTestId('postavka-animacije-sucelja').click();
  await expect(prekidac).not.toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('kaladont_animacije_sucelja_v1'))).toBe(
    'false',
  );
  await expect(page.locator('html')).toHaveAttribute('data-animacije-sucelja', 'iskljucene');
});

test('opt-in klase poštuju tokene i kill switch bez demo rute', async ({ page }) => {
  await otvoriPostavke(page);

  const mjerenje = await page.evaluate(() => {
    const stil = document.createElement('style');
    stil.textContent = `
      #c02-probe { position: fixed; left: -9999px; top: 0; }
    `;
    document.head.appendChild(stil);

    const el = document.createElement('div');
    el.id = 'c02-probe';
    el.className = 'animacija-stagger';
    el.style.setProperty('--anim-indeks', '10');
    el.textContent = 'probe';
    document.body.appendChild(el);

    const computed = getComputedStyle(el);
    const root = getComputedStyle(document.documentElement);
    const rezultat = {
      trajanje: computed.animationDuration,
      odgoda: computed.animationDelay,
      opacity: computed.opacity,
      tokenStandard: root.getPropertyValue('--anim-trajanje-standard').trim(),
      tokenMax: root.getPropertyValue('--anim-stagger-max').trim(),
    };

    document.documentElement.setAttribute('data-animacije-sucelja', 'iskljucene');
    const ugašeno = getComputedStyle(el);
    const nakon = {
      animacija: ugašeno.animationName,
      transform: ugašeno.transform,
      opacity: ugašeno.opacity,
    };

    el.remove();
    stil.remove();
    document.documentElement.removeAttribute('data-animacije-sucelja');
    return { rezultat, nakon };
  });

  expect(mjerenje.rezultat.tokenStandard).toBe('200ms');
  expect(mjerenje.rezultat.tokenMax).toBe('160ms');
  expect(mjerenje.rezultat.trajanje).toMatch(/0\.2s|200ms/);
  expect(mjerenje.rezultat.odgoda).toMatch(/0\.16s|160ms/);
  expect(Number(mjerenje.rezultat.opacity)).toBeGreaterThan(0);
  expect(mjerenje.nakon.animacija === 'none' || mjerenje.nakon.animacija === '').toBe(true);
  expect(mjerenje.nakon.opacity).toBe('1');
});
