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
    eliminirajIndeksi?: number[];
    zadnjaRijec?: string;
    zadnjaRijecIgracId?: string | 'ja' | 'zadnji' | null;
    ponistenaPoruka?: string | null;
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
    const indeksi = cfg.eliminirajIndeksi ?? [];
    const eliminacije = indeksi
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
        turnToken: stanje.turnToken ?? 'e2e-sinteticki-potez',
        sjedala,
        naPotezuId: idZa(cfg.naPotezuId ?? 'ja'),
        jePrivatna: true,
        sustavBiraRijec: false,
        faza: 'obican_potez',
        fazaPocetka: null,
        runda: 1,
        zadnjaRijec: cfg.zadnjaRijec ?? 'slobodan',
        zadnjaRijecIgracId:
          cfg.zadnjaRijecIgracId === null
            ? null
            : idZa(cfg.zadnjaRijecIgracId ?? 'zadnji'),
        zadnjaRijecVrsta: 'rijec',
        trazenaSlova: 'an',
        trajanjePotezaSek: trajanje,
        istekPotezaIso: istek,
        timerAktivan: trajanje > 0 && istek !== '',
        eliminacije,
        ponistenaPoruka: cfg.ponistenaPoruka ?? null,
        statusSpremanja: 'nije_zavrsena',
        // Visoka verzija: živi server eventi ne smiju pregaziti sintetičku snimku.
        verzijaStanja: Math.max((stanje.verzijaStanja ?? 0) + 1, 90_000),
    });
  }, ulaz);
}

/**
 * C06: lazy fokus za privatne 5+.
 * Sintetički VV ≠ dokaz stvarne tipkovnice.
 */
test('C06: fokus 5+ — histereza, isti input, timer XOR, 5→3, lifecycle', async ({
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
    const posalji = mobilniUnos.getByRole('button', { name: 'Pošalji' });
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
    await expect(stranica.getByTestId('mobilni-fokus5plus').locator('.timer-crta')).toHaveCount(
      1,
    );
    await expect(stranica.locator('.timer-prsten')).toHaveCount(0);
    await expect(stranica.getByText('TVOJ RED')).toBeVisible();
    await expect(unos).toHaveAttribute('data-c06ref', 'isti');

    // Mala visina: input, riječ i Enter ostaju dostupni (host smije scrollati)
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();
    await expect(unos).toBeVisible();
    await expect(posalji).toBeVisible();
    await unos.fill('ab');
    await expect(unos).toHaveValue('anab');
    await expect(posalji).toBeEnabled();
    const hostOverflow = await stranica.evaluate(() => {
      const el = document.querySelector(
        '.mobilni-gameplay-host--aktivan.mg-fokus5plus',
      ) as HTMLElement | null;
      return el ? getComputedStyle(el).overflowY : null;
    });
    expect(hostOverflow).not.toBe('hidden');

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
    await expect(posalji).toHaveCount(0);
    await expect(unos).toHaveAttribute('aria-label', 'Čekaš red');

    // Izlaz iz fokusa (usable ≥ 520) — isti DOM input; ne očekujemo auto-blur
    await postaviVv(stranica, 640);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.mobilni-gameplay-host--aktivan')).not.toHaveClass(
      /mg-fokus5plus/,
    );
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.locator('.timer-prsten')).toHaveCount(1);
    await expect(stranica.locator('.timer-crta')).toHaveCount(0);
    await expect(unos).toHaveAttribute('data-c06ref', 'isti');

    // 5→3: pet sjedala ostaje, dva eliminirana
    await injektiraj5Plus(stranica, {
      broj: 5,
      eliminirajIndeksi: [3, 4],
      naPotezuId: 'ja',
      trajanjePotezaSek: 30,
    });
    await expect(stranica.getByTestId('mobilni-stol')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.locator('.igraci-red > li.eliminiran')).toHaveCount(2);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();
    await expect(unos).toHaveValue('anab');

    // Ponovno fokus, zatim lokalna eliminacija → fokus se gasi odmah
    await postaviVv(stranica, 320);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toBeVisible();
    await injektiraj5Plus(stranica, {
      broj: 5,
      eliminirajIndeksi: [0, 4],
      naPotezuId: 'bot',
      trajanjePotezaSek: 30,
    });
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.mobilni-gameplay-host--aktivan')).not.toHaveClass(
      /mg-fokus5plus/,
    );
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);

    // Vrati aktivnog igrača, fokus, zatim terminal / završni sažetak
    await injektiraj5Plus(stranica, {
      broj: 5,
      naPotezuId: 'ja',
      trajanjePotezaSek: 30,
    });
    await postaviVv(stranica, 320);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toBeVisible();
    await stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      const stanje = dohvatiStanjeIgre();
      const lokalniId = stanje.mojIgracId;
      stanje.partijaZavrsava = true;
      stanje.kraj = {
        partijaId: stanje.partijaId,
        prikazRezultataOdIso: new Date(Date.now() + 60_000).toISOString(),
        plasmani: stanje.sjedala.map(
          (sjedalo: { igracId: string; nadimak: string }, indeks: number) => ({
            igracId: sjedalo.igracId,
            nadimak: sjedalo.nadimak,
            plasman: sjedalo.igracId === lokalniId ? 1 : indeks + 2,
            bodovi: sjedalo.igracId === lokalniId ? 3 : 0,
            eliminacije: 0,
          }),
        ),
        mojNoviProsjek: 1,
        mojRang: null,
        mojaOcjenaIgre: null,
        bonusOcjenaIgre: 0,
        novaDostignuca: [],
        pohvale: [],
        mojNiz: null,
        mojaForma: null,
        mojDnk: null,
      };
    });
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.getByTestId('zavrsni-sazetak')).toBeVisible();
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);

    // Očisti kraj pa prihvaćena riječ — bez mobilnih bubbleova
    await stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      const stanje = dohvatiStanjeIgre();
      stanje.kraj = null;
      stanje.partijaZavrsava = false;
      stanje.zavrsniPrijelaz = null;
      stanje.statusSpremanja = 'nije_zavrsena';
    });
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

    // Desktop regresija: bubble path očuvan
    await stranica.setViewportSize({ width: 1280, height: 800 });
    await stranica.reload();
    await cekajIstuPartiju(igraci);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await stranica.evaluate(async () => {
      const prozor = window as Window & {
        __KALADONT_E2E_STANJE__?: {
          mojIgracId: string | null;
          verzijaStanja?: number;
        };
        __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
      };
      const stanje = prozor.__KALADONT_E2E_STANJE__;
      if (!stanje || typeof prozor.__KALADONT_E2E_EMIT__ !== 'function') {
        throw new Error('Nema E2E kuke stanja');
      }
      prozor.__KALADONT_E2E_EMIT__('partija:stanje', {
        ...JSON.parse(JSON.stringify(stanje)),
        zadnjaRijec: 'desktopriječ',
        zadnjaRijecIgracId: stanje.mojIgracId,
        zadnjaRijecVrsta: 'rijec',
        trazenaSlova: 'eč',
        verzijaStanja: Math.max((stanje.verzijaStanja ?? 0) + 1, 90_000),
      });
    });
    await expect(stranica.locator('.rijec-oblak')).toHaveCount(1);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('C06: pad importa — igriv fallback uz vlastiti potez', async ({ browser }) => {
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
    await injektiraj5Plus(stranica, { naPotezuId: 'ja', trajanjePotezaSek: 0, istekPotezaIso: '' });
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(1);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toBeVisible();

    await postaviVv(stranica, 300);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-unos')).toHaveCount(1);
    const unos = stranica.getByTestId('mobilni-unos').getByRole('textbox');
    const posalji = stranica.getByTestId('mobilni-unos').getByRole('button', { name: 'Pošalji' });
    await expect(unos).toBeVisible();
    await expect(unos).toBeEnabled();
    await unos.fill('test');
    await expect(unos).toHaveValue('antest');
    await expect(posalji).toBeEnabled();
  } finally {
    await zatvoriIgrace(igraci);
  }
});
