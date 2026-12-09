import { expect, test, type Page } from '@playwright/test';

function odgovorLjestvice(metrika: string, oznaka: string) {
  const pozicija = { status: 'nema_rezultata', mjesto: null, odigraneIgre: 0, minimumIgara: 10, nedostajeIgara: 10 };
  return {
    ok: true,
    vrstaOdgovora: 'vremenska',
    mod: 'tri_igraca',
    metrika,
    prikaz: 'top',
    razdoblje: {
      vrsta: 'dnevno',
      od: '2026-10-01T22:00:00.000Z',
      do: '2026-10-02T22:00:00.000Z',
      podaciOd: '2026-01-01T00:00:00.000Z',
      stanje: 'aktivno',
      otkljucavaSe: null,
    },
    minimumIgara: 10,
    minimumPoteza: null,
    redci: [
      {
        mjesto: 1,
        igracId: 'test',
        nadimak: oznaka,
        jeJavanProfil: false,
        jeJa: false,
        odigraneIgre: 12,
        vrijednost: { vrsta: 'prosjek_bodova', prosjek: 1, bodoviUkupno: 12 },
        avatarId: 0,
        avatarConfig: null,
        avatarRevision: 0,
      },
    ],
    mojRedak: null,
    mojaPozicija: pozicija,
    pozicijePoRazdobljima: {
      dnevno: pozicija,
      tjedno: pozicija,
      mjesecno: pozicija,
      godisnje: pozicija,
      svih_vremena: pozicija,
    },
    svihVremenaOtkljucavaSe: '2027-01-01T00:00:00.000Z',
    izracunatoU: '2026-10-02T10:00:00.000Z',
  };
}

async function naslovJeMirnoGore(page: Page) {
  const naslov = page.locator('#naslov-panela-ljestvice');
  await expect(naslov).toBeVisible();
  let zadnjiY = Number.NaN;
  let isti = 0;
  await expect.poll(async () => {
    const okvir = await naslov.boundingBox();
    const y = okvir ? Math.round(okvir.y) : -1;
    if (y === zadnjiY && y >= 0 && y <= 32) isti += 1;
    else {
      zadnjiY = y;
      isti = 0;
    }
    return isti >= 2;
  }, { timeout: 5_000 }).toBe(true);
}

/** Naslov je na vrhu ili je stranica na dnu, bez umetnute praznine ispod panela. */
async function naslovJeDosegnutBezPraznine(page: Page) {
  const naslov = page.locator('#naslov-panela-ljestvice');
  await expect(naslov).toBeVisible();
  let bioDobro = false;
  let isti = 0;
  await expect.poll(async () => {
    const dobro = await page.evaluate(() => {
      const el = document.getElementById('naslov-panela-ljestvice');
      const y = el ? Math.round(el.getBoundingClientRect().top) : -1;
      const max = Math.max(0, Math.round(document.documentElement.scrollHeight - window.innerHeight));
      const scroll = Math.round(window.scrollY);
      const panel = document.querySelector('.poredak-stupac');
      const dno = panel ? panel.getBoundingClientRect().bottom + window.scrollY : 0;
      const visak = panel
        ? Math.round(document.documentElement.scrollHeight - Math.max(dno, window.innerHeight))
        : 9999;
      const dosegnut = (y >= 0 && y <= 32) || scroll >= max - 2;
      return dosegnut && visak <= 24;
    });
    if (dobro && bioDobro) isti += 1;
    else isti = 0;
    bioDobro = dobro;
    return isti >= 2;
  }, { timeout: 5_000 }).toBe(true);
}

test('običan ulazak ne bira ljestvicu i ne šalje zahtjev', async ({ page }) => {
  let broj = 0;
  await page.route(/\/api\/ljestvice\?/, (ruta) => {
    broj += 1;
    return ruta.abort();
  });
  await page.route(/\/api\/rijeci\/najopasnije/, (ruta) => {
    broj += 1;
    return ruta.abort();
  });
  const zahtjev = page.waitForRequest(/\/api\/(ljestvice\?|rijeci\/najopasnije)/, { timeout: 1_500 })
    .then(() => true, () => false);
  await page.goto('/ljestvice');
  await expect(page.getByRole('heading', { name: 'Ljestvice', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Prosjek bodova' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#naslov-panela-ljestvice')).toHaveCount(0);
  expect(await zahtjev).toBe(false);
  expect(broj).toBe(0);
});

test('klik otvara panel i na mobitelu scrolla do smirenog naslova', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  const naslov = page.locator('#naslov-panela-ljestvice');
  await expect(naslov).toHaveText('Prosjek bodova');
  await expect(naslov).toBeFocused();
  await naslovJeMirnoGore(page);

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await naslovJeMirnoGore(page);
});

test('brzi uzastopni odabiri prikazuju samo zadnju ljestvicu', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  let pustiPrvi: () => void = () => {};
  const prviCeka = new Promise<void>((razrijesi) => {
    pustiPrvi = razrijesi;
  });
  await page.route(/\/api\/ljestvice\?/, async (ruta) => {
    const metrika = new URL(ruta.request().url()).searchParams.get('metrika') ?? '';
    if (metrika === 'prosjek_bodova') await prviCeka;
    await ruta.fulfill({ json: odgovorLjestvice(metrika, metrika === 'prosjek_bodova' ? 'STARI-PODATAK' : 'NOVI-PODATAK') });
  });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await page.getByRole('button', { name: 'Niz pobjeda' }).click();
  await expect(page.locator('#naslov-panela-ljestvice')).toHaveText('Niz pobjeda');
  pustiPrvi();
  await expect(page.getByText('NOVI-PODATAK')).toBeVisible();
  await expect(page.getByText('STARI-PODATAK')).toHaveCount(0);
});

test('deep link s profila otvara metriku i razdoblje i jednom scrolla', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice?kategorija=igraci&metrika=kolekcija');
  const naslov = page.locator('#naslov-panela-ljestvice');
  await expect(naslov).toHaveText('Kolekcionari');
  await expect(page.getByRole('button', { name: 'Kolekcionari' })).toHaveAttribute('aria-pressed', 'true');
  await naslovJeDosegnutBezPraznine(page);
  await expect(naslov).not.toBeFocused();

  await page.goto('/ljestvice?kategorija=igraci&metrika=prosjek_bodova&razdoblje=tjedno');
  await expect(page.locator('#naslov-panela-ljestvice')).toHaveText('Prosjek bodova');
  await expect(page.getByRole('tab', { name: 'Tjedna' })).toHaveAttribute('aria-selected', 'true');
  await naslovJeMirnoGore(page);
});

test('promjena razdoblja ne pomiče scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await naslovJeMirnoGore(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('tab', { name: 'Tjedna' }).click();
  await expect(page.getByRole('tab', { name: 'Tjedna' })).toHaveAttribute('aria-selected', 'true');
  const pocetak = Date.now();
  await expect.poll(async () => {
    const y = await page.evaluate(() => window.scrollY);
    return Date.now() - pocetak >= 600 && y === 0;
  }, { timeout: 3_000 }).toBe(true);
});

test('na desktopu odabir ne pomiče stranicu', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await expect(page.locator('#naslov-panela-ljestvice')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test('povratak natrag ne pomiče scroll odabrane ljestvice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await naslovJeMirnoGore(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.getByRole('link', { name: 'Početna' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/metrika=prosjek_bodova/);
  const pocetak = Date.now();
  await expect.poll(async () => {
    const y = await page.evaluate(() => window.scrollY);
    return Date.now() - pocetak >= 600 && y === 0;
  }, { timeout: 3_000 }).toBe(true);
});

test('povratak dokumenta ne pomiče scroll odabrane ljestvice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await naslovJeMirnoGore(page);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.goto('/');
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  await expect(page).toHaveURL(/metrika=prosjek_bodova/);
  const pocetak = Date.now();
  await expect.poll(async () => {
    const y = await page.evaluate(() => window.scrollY);
    return Date.now() - pocetak >= 600 && y === 0;
  }, { timeout: 3_000 }).toBe(true);
});

test('deep link s hashom ne pomiče scroll', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice?kategorija=igraci&metrika=prosjek_bodova#biljeska');
  await expect(page.locator('#naslov-panela-ljestvice')).toHaveText('Prosjek bodova');
  const pocetak = Date.now();
  await expect.poll(async () => {
    const y = await page.evaluate(() => window.scrollY);
    return Date.now() - pocetak >= 600 && y === 0;
  }, { timeout: 3_000 }).toBe(true);
});

test('nakon podataka nema praznog prostora ispod panela', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.route(/\/api\/ljestvice\?/, (ruta) => (
    ruta.fulfill({ json: odgovorLjestvice('prosjek_bodova', 'BEZ-PRAZNINE') })
  ));
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await expect(page.getByText('BEZ-PRAZNINE')).toBeVisible();
  const razmak = await page.evaluate(() => {
    const panel = document.querySelector('.poredak-stupac');
    if (!panel) return 10_000;
    const dno = panel.getBoundingClientRect().bottom + window.scrollY;
    return Math.round(document.documentElement.scrollHeight - Math.max(dno, window.innerHeight));
  });
  expect(razmak).toBeLessThanOrEqual(24);
});

test('objašnjenje je vidljivo dok podaci kasne', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  let pusti: () => void = () => {};
  const ceka = new Promise<void>((razrijesi) => {
    pusti = razrijesi;
  });
  await page.route(/\/api\/ljestvice\?/, async (ruta) => {
    await ceka;
    await ruta.fulfill({ json: odgovorLjestvice('prosjek_bodova', 'KASNI') });
  });
  await page.goto('/ljestvice');
  await page.getByRole('button', { name: 'Prosjek bodova' }).click();
  await expect(page.locator('.opis-ljestvice')).toContainText('prosjek bodova');
  await expect(page.getByText('Učitavanje…')).toBeVisible();
  pusti();
  await expect(page.getByText('KASNI')).toBeVisible();
});

test('objašnjenje prati metriku i razdoblje i stane uz naslov', async ({ page }) => {
  for (const velicina of [
    { width: 390, height: 700 },
    { width: 360, height: 640 },
  ]) {
    await page.setViewportSize(velicina);
    await page.goto('/ljestvice');
    await page.getByRole('button', { name: 'Prosjek bodova' }).click();
    const opis = page.locator('.opis-ljestvice');
    const naslov = page.locator('#naslov-panela-ljestvice');
    await naslovJeMirnoGore(page);
    const tekstProsjeka = await opis.innerText();
    await page.getByRole('tab', { name: 'Tjedna' }).click();
    await expect(opis).not.toHaveText(tekstProsjeka);
    const naslovKutija = await naslov.boundingBox();
    const opisKutija = await opis.boundingBox();
    expect(naslovKutija).not.toBeNull();
    expect(opisKutija).not.toBeNull();
    expect(naslovKutija!.y).toBeGreaterThanOrEqual(0);
    expect(naslovKutija!.y + naslovKutija!.height).toBeLessThanOrEqual(velicina.height);
    expect(opisKutija!.y).toBeGreaterThanOrEqual(naslovKutija!.y);
    expect(opisKutija!.y + opisKutija!.height).toBeLessThanOrEqual(velicina.height);

    await page.getByRole('button', { name: 'Niz pobjeda' }).click();
    await expect(opis).toContainText('uzastopnih pobjeda');
    await expect(opis).not.toHaveText(/\b5\b|\b10\b/);
  }
});

test('najopasnije riječi imaju vlastito objašnjenje', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto('/ljestvice');
  await page.getByRole('tab', { name: 'Najopasnije riječi' }).click();
  const opis = page.locator('.opis-ljestvice');
  await expect(opis).toContainText('eliminacija');
  await expect(opis).toContainText('Prikaži sve');
  await expect(page.getByText('prosjek bodova')).toHaveCount(0);
});
