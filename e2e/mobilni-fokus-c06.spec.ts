import { expect, test, type Page } from '@playwright/test';
import {
  cekajIstuPartiju,
  dodajIgrace,
  pokreniPrivatnuPartiju,
  zatvoriIgrace,
} from './pomocnici/igraci.js';

async function injektiraj(
  stranica: Page,
  ulaz: {
    broj?: number;
    naPotezuId?: string | 'ja' | 'bot';
    trajanjePotezaSek?: number;
    istekPotezaIso?: string;
    turnToken?: string;
    eliminirajIndeksi?: number[];
  } = {},
) {
  await stranica.evaluate(async (cfg) => {
    const prozor = window as Window & {
      __KALADONT_E2E_STANJE__?: {
        partijaId: string | null;
        sjedala: Array<{ igracId: string }>;
        mojIgracId: string | null;
        turnToken: string | null;
        verzijaStanja?: number;
      };
      __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
    };
    const stanje = prozor.__KALADONT_E2E_STANJE__;
    const emitiraj = prozor.__KALADONT_E2E_EMIT__;
    if (!stanje || typeof emitiraj !== 'function') throw new Error('Nema E2E kuke stanja');
    const baza = stanje.sjedala.find((s) => s.igracId === stanje.mojIgracId);
    if (!baza) throw new Error('Nema baznog sjedala');
    const broj = cfg.broj ?? 5;
    const sjedala = Array.from({ length: broj }, (_, i) => ({
      ...baza,
      igracId: i === 0 ? stanje.mojIgracId : `protivnik-${i}`,
      nadimak: `Igrac${i}`,
      jeBot: i === 1,
      jeGost: false,
    }));
    const idZa = (t?: string | null) => {
      if (!t || t === 'ja') return stanje.mojIgracId;
      if (t === 'bot') return sjedala[1]!.igracId;
      return t;
    };
    const eliminacije = (cfg.eliminirajIndeksi ?? [])
      .filter((i) => sjedala[i])
      .map((i) => ({
        igracId: sjedala[i]!.igracId,
        razlog: 'ne_znam',
        bodZa: null,
        partijaZavrsava: false,
      }));
    const trajanje = cfg.trajanjePotezaSek ?? 30;
    const istek =
      cfg.istekPotezaIso ??
      (trajanje === 0 ? '' : new Date(Date.now() + 25_000).toISOString());
    emitiraj('partija:stanje', {
      ...JSON.parse(JSON.stringify(stanje)),
      partijaId: stanje.partijaId,
      mojIgracId: stanje.mojIgracId,
      turnToken: cfg.turnToken ?? stanje.turnToken ?? 'e2e-sinteticki-potez',
      sjedala,
      naPotezuId: idZa(cfg.naPotezuId ?? 'ja'),
      jePrivatna: true,
      sustavBiraRijec: false,
      faza: 'obican_potez',
      fazaPocetka: null,
      runda: 1,
      zadnjaRijec: 'slobodan',
      zadnjaRijecIgracId: sjedala[broj - 1]!.igracId,
      zadnjaRijecVrsta: 'rijec',
      trazenaSlova: 'an',
      trajanjePotezaSek: trajanje,
      istekPotezaIso: istek,
      timerAktivan: trajanje > 0 && istek !== '',
      eliminacije,
      ponistenaPoruka: null,
      statusSpremanja: 'nije_zavrsena',
      verzijaStanja: Math.max((stanje.verzijaStanja ?? 0) + 1, 90_000),
    });
  }, ulaz);
}

test('mobilna tipkovnica: stalni sklop, 5–8, čekanje i desktop regresija', async ({ browser }) => {
  test.setTimeout(150_000);
  const igraci = await dodajIgrace(browser, 5);
  const stranica = igraci[0]!.stranica;

  try {
    await stranica.setViewportSize({ width: 360, height: 640 });
    await pokreniPrivatnuPartiju(igraci, 'klasicni');
    await injektiraj(stranica, { broj: 5, naPotezuId: 'ja', turnToken: 'tok-ja-1' });

    const unosHost = stranica.getByTestId('mobilni-unos');
    const unos = unosHost.getByRole('textbox');
    await unos.evaluate((el) => {
      (el as HTMLInputElement).dataset.stalni = 'isti';
    });
    await expect(unos).toHaveAttribute('inputmode', 'none');
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toBeVisible();
    await expect(stranica.getByTestId('tipka-slovo')).toHaveCount(27);
    await expect(stranica.getByTestId('tipka-backspace')).toBeVisible();
    await expect(stranica.getByTestId('tipka-posalji')).toBeVisible();
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(5);

    const sirina = await stranica.getByTestId('tipka-slovo').first().evaluate((el) => el.getBoundingClientRect().width);
    expect(sirina).toBeGreaterThanOrEqual(30);
    const visinaTipkovnice = await stranica
      .getByTestId('kaladont-tipkovnica')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(visinaTipkovnice).toBeLessThanOrEqual(200);
    expect(visinaTipkovnice).toBeGreaterThan(150);

    await stranica.getByTestId('tipka-slovo').filter({ hasText: 'K' }).click();
    await expect(unos).toHaveValue(/k$/i);

    await injektiraj(stranica, { broj: 5, naPotezuId: 'bot', turnToken: 'tok-bot' });
    await expect(unos).toHaveAttribute('data-stalni', 'isti');
    await expect(unosHost.getByText('Čekaš svoj red')).toBeVisible();
    await expect(unos).toHaveValue('');
    await expect(stranica.getByTestId('tipka-posalji')).toBeDisabled();
    await expect(unosHost.getByRole('button', { name: 'Pošalji', exact: true })).toBeDisabled();
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toBeVisible();

    await stranica.emulateMedia({ reducedMotion: 'reduce' });
    const animacijaCekanja = await unosHost.locator('.cekanje-reda__tocka').first().evaluate((el) => {
      return getComputedStyle(el).animationName;
    });
    expect(animacijaCekanja).not.toBe('none');

    await injektiraj(stranica, {
      broj: 5,
      naPotezuId: 'ja',
      turnToken: 'tok-ja-2',
      eliminirajIndeksi: [3],
    });
    await expect(unos).toHaveAttribute('data-stalni', 'isti');
    await expect(unos).toHaveValue('an');
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-stol')).toHaveAttribute('data-stupci', '4');

    await stranica.setViewportSize({ width: 640, height: 360 });
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toBeVisible();
    await expect(stranica.getByTestId('tipka-posalji')).toBeVisible();

    await injektiraj(stranica, { broj: 8, naPotezuId: 'ja', turnToken: 'tok-osam' });
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(8);
    await expect(stranica.getByTestId('mobilni-stol')).toHaveAttribute('data-stupci', '4');

    await stranica.setViewportSize({ width: 1280, height: 800 });
    await stranica.reload();
    await cekajIstuPartiju(igraci);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    const desktopUnos = stranica.locator('form.zona-poteza input');
    await expect(desktopUnos).toHaveAttribute('inputmode', 'text');
    await injektiraj(stranica, { broj: 5, naPotezuId: 'bot', turnToken: 'tok-desktop' });
    await expect(stranica.locator('.desktop-cekanje-reda')).toContainText('Čekaš red');
    await expect(stranica.locator('.desktop-cekanje-reda')).not.toContainText('Čekaš svoj red');
    await stranica.emulateMedia({ reducedMotion: 'reduce' });
    const desktopAnimacija = await stranica.locator('.desktop-cekanje-reda .cekanje-reda__tocka').first().evaluate(
      (el) => getComputedStyle(el).animationName,
    );
    expect(desktopAnimacija).toBe('none');
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('breakpoint 999 ostaje mobilni, 1000 je desktop', async ({ browser }) => {
  test.setTimeout(90_000);
  const igraci = await dodajIgrace(browser, 2);
  const stranica = igraci[0]!.stranica;
  try {
    await stranica.setViewportSize({ width: 999, height: 700 });
    await pokreniPrivatnuPartiju(igraci, 'klasicni');
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toBeVisible();
    await stranica.setViewportSize({ width: 1000, height: 700 });
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);
    await expect(stranica.locator('form.zona-poteza input')).toHaveAttribute('inputmode', 'text');
  } finally {
    await zatvoriIgrace(igraci);
  }
});
