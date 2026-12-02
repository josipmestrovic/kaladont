import { expect, test, type Page } from '@playwright/test';
import {
  cekajIstuPartiju,
  dodajIgrace,
  pokreniPrivatnuPartiju,
  zatvoriIgrace,
} from './pomocnici/igraci.js';

async function postaviVv(stranica: Page, height: number, offsetTop = 0) {
  await stranica.evaluate(
    (g) => {
      Object.assign(window.visualViewport!, {
        height: g.height,
        width: innerWidth,
        offsetTop: g.offsetTop,
        offsetLeft: 0,
        scale: 1,
      });
      window.visualViewport!.dispatchEvent(new Event('resize'));
      window.visualViewport!.dispatchEvent(new Event('scroll'));
    },
    { height, offsetTop },
  );
  await expect
    .poll(async () =>
      stranica.evaluate((g) => {
        const el = document.querySelector(
          '.mobilni-gameplay-host--aktivan',
        ) as HTMLElement | null;
        if (!el) return false;
        const usable = parseFloat(el.style.getPropertyValue('--mg-usable-height'));
        if (!Number.isFinite(usable)) return false;
        const hostTop = el.getBoundingClientRect().top;
        const ocekivano = Math.max(0, g.offsetTop + g.height - hostTop);
        return Math.abs(usable - ocekivano) <= 2;
      }, { height, offsetTop }),
    )
    .toBe(true);
}

async function injektiraj5Plus(
  stranica: Page,
  ulaz: {
    broj?: number;
    naPotezuId?: string | 'ja' | 'bot';
    trajanjePotezaSek?: number;
    istekPotezaIso?: string;
    eliminirajIndeks?: number | null;
    zadnjaRijec?: string;
    zadnjaRijecIgracId?: string | 'ja' | 'zadnji' | null;
  } = {},
) {
  await stranica.evaluate(async (cfg) => {
    const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
    const { dohvatiSocket } = await import('/src/lib/socket.ts');
    const stanje = dohvatiStanjeIgre();
    const baza = stanje.sjedala.find(
      (s: { igracId: string }) => s.igracId === stanje.mojIgracId,
    );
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
      if (t === 'zadnji') return sjedala[broj - 1]!.igracId;
      return t;
    };
    const eliminacije =
      cfg.eliminirajIndeks != null && sjedala[cfg.eliminirajIndeks]
        ? [
            {
              igracId: sjedala[cfg.eliminirajIndeks]!.igracId,
              razlog: 'ne_znam',
              bodZa: null,
              partijaZavrsava: false,
            },
          ]
        : [];
    dohvatiSocket().emitEvent([
      'partija:stanje',
      {
        ...JSON.parse(JSON.stringify(stanje)),
        sjedala,
        naPotezuId: idZa(cfg.naPotezuId ?? 'ja'),
        jePrivatna: true,
        sustavBiraRijec: false,
        faza: 'potez',
        fazaPocetka: null,
        runda: 1,
        zadnjaRijec: cfg.zadnjaRijec ?? 'slobodan',
        zadnjaRijecIgracId:
          cfg.zadnjaRijecIgracId === null
            ? null
            : idZa(cfg.zadnjaRijecIgracId ?? 'zadnji'),
        zadnjaRijecVrsta: 'rijec',
        trazenaSlova: 'an',
        trajanjePotezaSek: cfg.trajanjePotezaSek ?? 30,
        istekPotezaIso:
          cfg.istekPotezaIso ??
          (cfg.trajanjePotezaSek === 0
            ? ''
            : new Date(Date.now() + 25_000).toISOString()),
        eliminacije,
        statusSpremanja: 'nije_zavrsena',
        verzijaStanja: (stanje.verzijaStanja ?? 0) + 1,
      },
    ]);
  }, ulaz);
}

/**
 * C06: lazy fokus za privatne 5+.
 * Sintetički VV ≠ dokaz stvarne tipkovnice.
 */
test('C06: fokus 5+ — histereza, isti input, timer XOR, 5→3, bubblei', async ({
  browser,
}) => {
  test.setTimeout(150_000);
  const igraci = await dodajIgrace(browser, 5);
  const stranica = igraci[0]!.stranica;

  try {
    await stranica.setViewportSize({ width: 390, height: 844 });
    await stranica.addInitScript(() => {
      const viewport = Object.assign(new EventTarget(), {
        width: innerWidth,
        height: innerHeight,
        offsetTop: 0,
        offsetLeft: 0,
        scale: 1,
      });
      Object.defineProperty(window, 'visualViewport', {
        value: viewport,
        configurable: true,
      });
    });

    await pokreniPrivatnuPartiju(igraci, 'klasicni');
    await injektiraj5Plus(stranica, { naPotezuId: 'ja', trajanjePotezaSek: 30 });
    await expect(stranica.getByTestId('mobilni-stol')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();

    const mobilniUnos = stranica.getByTestId('mobilni-unos');
    const unos = mobilniUnos.getByRole('textbox');
    await expect(unos).toBeVisible();
    await unos.evaluate((el) => {
      (el as HTMLInputElement).dataset.c06ref = 'isti';
    });

    // Veliki usable → normalni 5+ (bez fokusa)
    await postaviVv(stranica, 700);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.locator('.timer-prsten')).toHaveCount(1);
    await expect(stranica.locator('.timer-crta')).toHaveCount(0);

    // Ulaz u fokus (usable ≤ 440)
    await postaviVv(stranica, 360);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toBeVisible();
    await expect(stranica.locator('.mobilni-gameplay-host--aktivan')).toHaveClass(
      /mg-fokus5plus/,
    );
    await expect(unos).toHaveAttribute('data-c06ref', 'isti');
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(1);
    // Timer XOR: Crta u fokusu, bez Prstena
    await expect(stranica.getByTestId('mobilni-fokus5plus').locator('.timer-crta')).toHaveCount(
      1,
    );
    await expect(stranica.locator('.timer-prsten')).toHaveCount(0);
    await expect(stranica.getByText('TVOJ RED')).toBeVisible();
    // Bez prisilnog refokusa tipkovnice pri aktivaciji
    const focusNakonAktivacije = await unos.evaluate(
      (el) => document.activeElement === el,
    );
    // Ne tvrdimo da mora biti fokusiran; tvrdimo da nije novi čvor.
    void focusNakonAktivacije;
    await expect(unos).toHaveAttribute('data-c06ref', 'isti');

    // Untimed u fokusu — bez timer instance
    await injektiraj5Plus(stranica, {
      trajanjePotezaSek: 0,
      istekPotezaIso: '',
      naPotezuId: 'ja',
    });
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toBeVisible();
    await expect(stranica.locator('.timer-crta')).toHaveCount(0);
    await expect(stranica.locator('.timer-prsten')).toHaveCount(0);
    await expect(unos).toHaveAttribute('data-c06ref', 'isti');

    // Vrati timed + tuđi red — TVOJ RED nestaje, unos ostaje
    await injektiraj5Plus(stranica, {
      trajanjePotezaSek: 30,
      naPotezuId: 'bot',
    });
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toBeVisible();
    await expect(stranica.getByText('TVOJ RED')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilni-fokus5plus').locator('.timer-crta')).toHaveCount(
      1,
    );
    await expect(mobilniUnos.getByRole('button', { name: 'Pošalji' })).toBeDisabled();

    // Izlaz iz fokusa (usable ≥ 520) — bez ponovnog programskog focus()
    await postaviVv(stranica, 640);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.mobilni-gameplay-host--aktivan')).not.toHaveClass(
      /mg-fokus5plus/,
    );
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.locator('.timer-prsten')).toHaveCount(1);
    await expect(stranica.locator('.timer-crta')).toHaveCount(0);
    await expect(unos).toHaveAttribute('data-c06ref', 'isti');
    await expect(unos).not.toBeFocused();

    // 5→3 eliminacije: zaključani 5+ layout (bez MobilniStol)
    await injektiraj5Plus(stranica, {
      broj: 3,
      eliminirajIndeks: 2,
      naPotezuId: 'ja',
      trajanjePotezaSek: 30,
    });
    await expect(stranica.getByTestId('mobilni-stol')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(3);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();

    // Prihvaćena riječ — bez mobilnih bubbleova
    await injektiraj5Plus(stranica, {
      broj: 5,
      zadnjaRijec: 'kaladont',
      zadnjaRijecIgracId: 'ja',
      naPotezuId: 'bot',
      trajanjePotezaSek: 30,
    });
    await expect(stranica.locator('.rijec-oblak')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toContainText('kaladont');

    // Refresh / reconnect snimka — roster i 5+ path
    await stranica.reload();
    await cekajIstuPartiju(igraci);
    await expect(stranica.getByTestId('mobilni-stol')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(1);

    // Desktop regresija: bubble path očuvan (nema mobilnog unosa)
    await stranica.setViewportSize({ width: 1280, height: 800 });
    await stranica.reload();
    await cekajIstuPartiju(igraci);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      const { dohvatiSocket } = await import('/src/lib/socket.ts');
      const stanje = dohvatiStanjeIgre();
      dohvatiSocket().emitEvent([
        'partija:stanje',
        {
          ...JSON.parse(JSON.stringify(stanje)),
          zadnjaRijec: 'desktopriječ',
          zadnjaRijecIgracId: stanje.mojIgracId,
          zadnjaRijecVrsta: 'rijec',
          trazenaSlova: 'eč',
          verzijaStanja: (stanje.verzijaStanja ?? 0) + 1,
        },
      ]);
    });
    await expect(stranica.locator('.rijec-oblak')).toHaveCount(1);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('C06: pad importa — igriv fallback bez dupliciranog unosa', async ({ browser }) => {
  test.setTimeout(90_000);
  const igraci = await dodajIgrace(browser, 5);
  const stranica = igraci[0]!.stranica;

  try {
    await stranica.route('**/MobilniFokus5Plus*', async (ruta) => {
      await ruta.abort();
    });
    await stranica.setViewportSize({ width: 390, height: 844 });
    await stranica.addInitScript(() => {
      const viewport = Object.assign(new EventTarget(), {
        width: innerWidth,
        height: innerHeight,
        offsetTop: 0,
        offsetLeft: 0,
        scale: 1,
      });
      Object.defineProperty(window, 'visualViewport', {
        value: viewport,
        configurable: true,
      });
    });

    await pokreniPrivatnuPartiju(igraci, 'klasicni');
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(1);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();

    await postaviVv(stranica, 300);
    // Pad lazy modula → nema fokusa, stol+input igrivi
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(1);
    const unos = stranica.getByTestId('mobilni-unos').getByRole('textbox');
    await expect(unos).toBeVisible();
    await unos.fill('test');
    await expect(unos).toHaveValue('test');
  } finally {
    await zatvoriIgrace(igraci);
  }
});
