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
});

test('kill switch ne pregazi vlastiti transform i opacity elementa', async ({ page }) => {
  await otvoriPostavke(page);

  const mjerenje = await page.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'c02-vlastiti-stil';
    el.className = 'animacija-ulaz';
    el.style.cssText =
      'position:fixed;left:-9999px;top:0;opacity:0.42;transform:translateX(12px) scale(1.1)';
    el.textContent = 'probe';
    document.body.appendChild(el);

    document.documentElement.setAttribute('data-animacije-sucelja', 'iskljucene');
    const stil = getComputedStyle(el);
    const rezultat = {
      animacija: stil.animationName,
      opacity: stil.opacity,
      transform: stil.transform,
    };

    el.remove();
    document.documentElement.removeAttribute('data-animacije-sucelja');
    return rezultat;
  });

  expect(mjerenje.animacija === 'none' || mjerenje.animacija === '').toBe(true);
  expect(mjerenje.opacity).toBe('0.42');
  expect(mjerenje.transform).toContain('matrix');
  expect(mjerenje.transform).not.toBe('none');
});

test('press transition je na baznom selektoru; disabled nema scale', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await otvoriPostavke(page);

  const mjerenje = await page.evaluate(() => {
    document.documentElement.removeAttribute('data-animacije-sucelja');

    const gumb = document.createElement('button');
    gumb.type = 'button';
    gumb.className = 'animacija-pritisak';
    gumb.style.cssText = 'position:fixed;left:-9999px;top:0';
    gumb.textContent = 'press';
    document.body.appendChild(gumb);

    // getComputedStyle je live — snapshot prije remove, inače propertyji ostanu prazni.
    const bazni = getComputedStyle(gumb);
    const transition = `${bazni.transitionProperty}|${bazni.transitionDuration}`;

    const disabled = document.createElement('button');
    disabled.type = 'button';
    disabled.className = 'animacija-pritisak';
    disabled.disabled = true;
    disabled.style.cssText = 'position:fixed;left:-9999px;top:0';
    disabled.textContent = 'off';
    document.body.appendChild(disabled);
    const disabledStil = getComputedStyle(disabled);
    const disabledTransition = `${disabledStil.transitionProperty}|${disabledStil.transitionDuration}`;

    gumb.remove();
    disabled.remove();
    return { transition, disabledTransition };
  });

  expect(mjerenje.transition).toMatch(/opacity/i);
  expect(mjerenje.transition).toMatch(/transform/i);
  expect(mjerenje.transition).toMatch(/0\.1s|100ms/);
  expect(mjerenje.transition).toMatch(/0\.15s|150ms/);
  expect(mjerenje.disabledTransition).not.toMatch(/transform.*0\.1s|transform.*100ms/i);
});
