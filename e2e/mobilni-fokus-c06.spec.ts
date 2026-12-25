import { expect, test, type Page } from '@playwright/test';
import {
  cekajIgracaNaPotezu,
  cekajIstuPartiju,
  dodajIgrace,
  pokreniPrivatnuPartiju,
  procitajPrefiksIPocetnu,
  zatvoriIgrace,
} from './pomocnici/igraci.js';
import { pronadjiIgrivuRijec } from './pomocnici/rjecnik.js';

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
    await expect(stranica.getByTestId('tipka-enter')).toBeVisible();
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(5);

    const sirina = await stranica.getByTestId('tipka-slovo').first().evaluate((el) => el.getBoundingClientRect().width);
    expect(sirina).toBeGreaterThanOrEqual(28);
    const visinaTipkovnice = await stranica
      .getByTestId('kaladont-tipkovnica')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(visinaTipkovnice).toBeLessThanOrEqual(240);
    expect(visinaTipkovnice).toBeGreaterThan(150);

    await stranica.getByTestId('tipka-slovo').filter({ hasText: 'K' }).click();
    await expect(unos).toHaveValue(/k$/i);

    await injektiraj(stranica, { broj: 5, naPotezuId: 'bot', turnToken: 'tok-bot' });
    await expect(unos).toHaveAttribute('data-stalni', 'isti');
    await expect(unosHost.getByText('Bot razmišlja…')).toBeVisible();
    await expect(unosHost.locator('.mobilni-unos-cekanje')).toHaveCSS('text-transform', 'none');
    await expect(unosHost.locator('.cekanje-reda__tocka')).toHaveCount(0);
    await expect(unos).toHaveValue('');
    await expect(stranica.getByTestId('tipka-enter')).toBeDisabled();
    await expect(unosHost.getByRole('button', { name: 'Pošalji', exact: true })).toBeDisabled();
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toBeVisible();

    await injektiraj(stranica, { broj: 5, naPotezuId: 'protivnik-2', turnToken: 'tok-covjek' });
    await expect(unosHost.getByText('Čekaš svoj red')).toBeVisible();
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
    await expect(stranica.getByTestId('tipka-enter')).toBeVisible();

    await injektiraj(stranica, { broj: 8, naPotezuId: 'ja', turnToken: 'tok-osam' });
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(8);
    await expect(stranica.getByTestId('mobilni-stol')).toHaveAttribute('data-stupci', '4');

    await injektiraj(stranica, {
      broj: 8,
      naPotezuId: 'bot',
      turnToken: 'tok-ispao',
      eliminirajIndeksi: [0],
    });
    await expect(stranica.getByText('Ispao si')).toBeVisible();
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);

    await stranica.setViewportSize({ width: 1280, height: 800 });
    await stranica.reload();
    await cekajIstuPartiju(igraci);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);
    await expect(stranica.getByTestId('kaladont-tipkovnica')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    const desktopUnos = stranica.locator('form.zona-poteza input');
    await expect(desktopUnos).toHaveAttribute('inputmode', 'text');
    await injektiraj(stranica, { broj: 5, naPotezuId: 'bot', turnToken: 'tok-desktop-bot' });
    await expect(stranica.locator('.desktop-cekanje-reda')).toContainText('Bot razmišlja…');
    await expect(stranica.locator('.desktop-cekanje-reda')).not.toContainText('Čekaš svoj red');
    await expect(stranica.locator('.desktop-cekanje-reda .cekanje-reda__tocka')).toHaveCount(0);
    await injektiraj(stranica, { broj: 5, naPotezuId: 'protivnik-2', turnToken: 'tok-desktop' });
    await expect(stranica.locator('.desktop-cekanje-reda')).toContainText('Čekaš red');
    await expect(stranica.locator('.desktop-cekanje-reda')).not.toContainText('Čekaš svoj red');
    await expect(stranica.locator('.desktop-cekanje-reda')).toHaveCSS('text-transform', 'none');
    await expect(desktopUnos).toHaveCSS('text-transform', 'none');
    const desktopRijec = stranica.locator('.stol-trazena__rijec');
    await expect(desktopRijec).toHaveCSS('text-transform', 'uppercase');
    await expect(desktopRijec).toHaveCSS('white-space', 'nowrap');
    await expect(desktopRijec).toHaveText('slobodan');
    const desktopNastavak = stranica.locator('.stol-trazena__zavrsetak');
    await expect(desktopNastavak).toHaveText('an');
    expect(
      await desktopNastavak.evaluate((el) => parseFloat(getComputedStyle(el).textUnderlineOffset)),
    ).toBeGreaterThanOrEqual(3);
    const oblak = stranica.locator('.rijec-oblak');
    await expect(oblak).toHaveCSS('text-transform', 'uppercase');
    await expect(oblak).toHaveText('slobodan');
    const oblakSlova = oblak.locator('.trenutna-rijec');
    const razmakOblaka = await oblakSlova.evaluate((el) => {
      const stil = getComputedStyle(el);
      const token = getComputedStyle(document.documentElement)
        .getPropertyValue('--razmak-slova-rijeci')
        .trim();
      const font = parseFloat(stil.fontSize);
      return {
        token,
        blizu: Math.abs(parseFloat(stil.letterSpacing) - parseFloat(token) * font) < 0.35,
      };
    });
    expect(razmakOblaka.token).toBe('0.09em');
    expect(razmakOblaka.blizu).toBe(true);
    await stranica.emulateMedia({ reducedMotion: 'reduce' });
    const desktopAnimacija = await stranica.locator('.desktop-cekanje-reda .cekanje-reda__tocka').first().evaluate(
      (el) => getComputedStyle(el).animationName,
    );
    expect(desktopAnimacija).toBe('none');
  } finally {
    await zatvoriIgrace(igraci);
  }
});

function tipkaSlova(stranica: Page, slovo: string) {
  return stranica.locator(`[data-testid="tipka-slovo"][data-slovo="${slovo}"]`);
}

async function tapniSlovo(stranica: Page, slovo: string) {
  await tipkaSlova(stranica, slovo).click();
}

test('tipke slože riječ, a istek vremena ne upisuje staru gestu', async ({ browser }) => {
  test.setTimeout(150_000);
  const igraci = await dodajIgrace(browser, 2);
  try {
    for (const igrac of igraci) {
      await igrac.stranica.setViewportSize({ width: 390, height: 844 });
    }
    await pokreniPrivatnuPartiju(igraci, 'klasicni');
    const naPotezu = await cekajIgracaNaPotezu(igraci);
    const stranica = naPotezu.stranica;
    const { prefiks, pocetnaRijec } = await procitajPrefiksIPocetnu(stranica);
    const rijec = await pronadjiIgrivuRijec(prefiks, pocetnaRijec);
    const nastavak = rijec.slice(prefiks.length);
    expect(nastavak.length).toBeGreaterThan(0);

    const unos = stranica.getByTestId('mobilni-unos').getByRole('textbox');
    await tapniSlovo(stranica, nastavak[0]!);
    await tapniSlovo(stranica, 'e');
    await stranica.getByTestId('tipka-backspace').click();
    await expect(unos).toHaveValue(`${prefiks}${nastavak[0]}`);
    for (const slovo of [...nastavak].slice(1)) {
      await tapniSlovo(stranica, slovo);
    }
    await expect(unos).toHaveValue(rijec);
    await stranica.getByTestId('tipka-enter').click();
    await expect(stranica.getByTestId('mobilni-unos').getByText('Čekaš svoj red')).toBeVisible({
      timeout: 15_000,
    });

    // CI gasi serverski timer. Klijent i dalje mora očistiti draft kad snimka s timerom
    // zamijeni potez, a pointer koji je počeo na starom tokenu ne smije upisati u novi.
    await injektiraj(stranica, {
      broj: 2,
      naPotezuId: 'ja',
      turnToken: 'tok-timer-1',
      trajanjePotezaSek: 30,
    });
    const unosHost = stranica.getByTestId('mobilni-unos');
    await expect(unosHost.getByRole('button', { name: 'Ne znam' })).toHaveCount(0);
    await tapniSlovo(stranica, 'k');
    await expect(unos).toHaveValue(/k$/i);

    const tipkaM = tipkaSlova(stranica, 'm');
    await tipkaM.evaluate((el) => {
      el.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          cancelable: true,
          button: 0,
          pointerId: 7,
          pointerType: 'touch',
        }),
      );
    });
    await injektiraj(stranica, {
      broj: 2,
      naPotezuId: 'ja',
      turnToken: 'tok-timer-2',
      trajanjePotezaSek: 30,
      istekPotezaIso: new Date(Date.now() - 1_000).toISOString(),
    });
    await expect(unos).toHaveValue('an');
    await tipkaM.evaluate((el) => {
      el.dispatchEvent(
        new PointerEvent('pointerup', {
          bubbles: true,
          cancelable: true,
          button: 0,
          pointerId: 7,
          pointerType: 'touch',
        }),
      );
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await expect(unos).toHaveValue('an');
  } finally {
    await zatvoriIgrace(igraci);
  }
});

/**
 * Najmanja visina viewporta pri širini 360 px na kojoj dva reda sjedala,
 * tražena riječ i dock stanu bez preklapanja i bez scrolla.
 * Zbroj: rezerva obavijesti 50, stol 4×2 ~229, riječ ~44, dock (12+56+190) ~258, plus zaglavlje.
 * Donji red je 56 px da stane desktop Enter ikona. Na 667 px dva reda više ne stanu.
 */
const NAJMANJA_VISINA_DVA_REDA = 740;

async function izmjeriRaspored(stranica: Page) {
  return stranica.evaluate(() => {
    const host = document.querySelector('.mobilni-gameplay-host');
    const skrol = document.querySelector('.mobilni-scroll');
    const html = document.documentElement;
    const stol = document.querySelector('[data-testid="mobilni-stol"]');
    const rijec = document.querySelector('[data-testid="mobilna-trenutna-rijec"]');
    const dock = document.querySelector('[data-testid="mobilni-unos"]');
    if (!(host instanceof HTMLElement) || !(skrol instanceof HTMLElement) || !stol || !rijec || !dock) {
      throw new Error('Nedostaje mobilni raspored');
    }
    const uklapa = (el: HTMLElement) => el.scrollHeight <= el.clientHeight + 1;
    const a = stol.getBoundingClientRect();
    const b = rijec.getBoundingClientRect();
    const c = dock.getBoundingClientRect();
    const vrhovi = [...document.querySelectorAll('[data-testid="mobilno-sjedalo"]')].map((el) =>
      Math.round(el.getBoundingClientRect().top),
    );
    return {
      bezScrolla: uklapa(host) && uklapa(skrol) && uklapa(html),
      iznad: b.top - a.bottom,
      ispod: c.top - b.bottom,
      redovi: new Set(vrhovi).size,
    };
  });
}

test('mobilni stol i riječ stanu bez scrolla za 2, 5 i 8 sjedala', async ({ browser }) => {
  test.setTimeout(180_000);
  const visine = [568, 667, 740, 844];

  const par = await dodajIgrace(browser, 2);
  try {
    const stranica = par[0]!.stranica;
    await stranica.setViewportSize({ width: 360, height: 844 });
    await pokreniPrivatnuPartiju(par, 'klasicni');
    await injektiraj(stranica, { broj: 2, naPotezuId: 'ja', turnToken: 'tok-dva' });
    await expect(stranica.getByTestId('mobilni-stol')).toHaveAttribute('data-stupci', '2');
    for (const visina of visine) {
      await stranica.setViewportSize({ width: 360, height: visina });
      const mjera = await izmjeriRaspored(stranica);
      expect(mjera.redovi).toBe(1);
      expect(mjera.bezScrolla).toBe(true);
      expect(mjera.iznad).toBeGreaterThanOrEqual(-1);
      expect(mjera.ispod).toBeGreaterThanOrEqual(-1);
      expect(Math.abs(mjera.iznad - mjera.ispod)).toBeLessThanOrEqual(16);
    }
  } finally {
    await zatvoriIgrace(par);
  }

  const osmorka = await dodajIgrace(browser, 8);
  try {
    const stranica = osmorka[0]!.stranica;
    await stranica.setViewportSize({ width: 360, height: 844 });
    await pokreniPrivatnuPartiju(osmorka, 'klasicni');
    for (const broj of [5, 8]) {
      await injektiraj(stranica, { broj, naPotezuId: 'ja', turnToken: `tok-${broj}` });
      await expect(stranica.getByTestId('mobilni-stol')).toHaveAttribute('data-stupci', '4');
      for (const visina of visine) {
        await stranica.setViewportSize({ width: 360, height: visina });
        const mjera = await izmjeriRaspored(stranica);
        expect(mjera.redovi).toBe(2);
        expect(mjera.redovi).toBeLessThanOrEqual(2);
        if (visina >= NAJMANJA_VISINA_DVA_REDA) {
          expect(mjera.bezScrolla).toBe(true);
          expect(mjera.iznad).toBeGreaterThanOrEqual(-1);
          expect(mjera.ispod).toBeGreaterThanOrEqual(-1);
          expect(Math.abs(mjera.iznad - mjera.ispod)).toBeLessThanOrEqual(16);
        }
      }
    }
  } finally {
    await zatvoriIgrace(osmorka);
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
