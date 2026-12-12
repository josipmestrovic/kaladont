import { expect, test, type Page } from '@playwright/test';
import {
  cekajIstuPartiju,
  dodajIgrace,
  pokreniPrivatnuPartiju,
  udjiUJavniRed,
  zatvoriIgrace,
} from './pomocnici/igraci.js';

async function injektirajKompaktniStol(
  stranica: Page,
  ulaz: {
    broj: 2 | 3 | 4 | 5;
    zadnjaRijec?: string;
    zadnjaRijecIgracId?: string | null;
    zadnjaRijecVrsta?: string;
    trazenaSlova?: string;
    naPotezuId?: string | 'ja' | 'bot' | 'zadnji';
    trajanjePotezaSek?: number;
    istekPotezaIso?: string;
    eliminirajIndeks?: number | null;
    fazaPocetka?: string | null;
    sustavBiraRijec?: boolean;
    faza?: string | null;
    runda?: number;
    jePrivatna?: boolean;
  },
) {
  await stranica.evaluate(async (cfg) => {
    const prozor = window as Window & {
      __KALADONT_E2E_STANJE__?: {
        partijaId: string | null;
        sjedala: Array<{ igracId: string }>;
        mojIgracId: string | null;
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
    // Visoka verzija: živi server eventi ne smiju pregaziti sintetičku snimku.
    const lokalna = stanje.verzijaStanja ?? 0;
    const sjedala = Array.from({ length: cfg.broj }, (_, i) => ({
      ...baza,
      igracId: i === 0 ? stanje.mojIgracId : `protivnik-${i}`,
      nadimak: `Igrac${i}`,
      jeBot: i === 1,
      jeGost: false,
    }));

    const idZa = (t?: string | null) => {
      if (!t || t === 'ja') return stanje.mojIgracId;
      if (t === 'bot') return sjedala[1]!.igracId;
      if (t === 'zadnji') return sjedala[cfg.broj - 1]!.igracId;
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

    const trajanje = cfg.trajanjePotezaSek ?? 30;
    const istek =
      cfg.istekPotezaIso ??
      (trajanje === 0 ? '' : new Date(Date.now() + 25_000).toISOString());
    emitiraj('partija:stanje', {
        ...JSON.parse(JSON.stringify(stanje)),
        partijaId: stanje.partijaId,
        mojIgracId: stanje.mojIgracId,
        sjedala,
        naPotezuId: idZa(cfg.naPotezuId),
        jePrivatna: cfg.jePrivatna ?? cfg.broj >= 5,
        sustavBiraRijec: cfg.sustavBiraRijec ?? false,
        faza: cfg.faza ?? 'obican_potez',
        fazaPocetka: cfg.fazaPocetka ?? null,
        runda: cfg.runda ?? 1,
        zadnjaRijec: cfg.zadnjaRijec ?? 'slobodan',
        zadnjaRijecIgracId:
          cfg.zadnjaRijecIgracId === null
            ? null
            : idZa(cfg.zadnjaRijecIgracId ?? 'zadnji'),
        zadnjaRijecVrsta: cfg.zadnjaRijecVrsta ?? 'rijec',
        trazenaSlova: cfg.trazenaSlova ?? 'an',
        trajanjePotezaSek: trajanje,
        istekPotezaIso: istek,
        timerAktivan: trajanje > 0 && istek !== '',
        eliminacije,
        statusSpremanja: 'nije_zavrsena',
        verzijaStanja: Math.max(lokalna + 1, 90_000),
    });
  }, ulaz);
}

async function ocekujJedanRed(stol: ReturnType<Page['getByTestId']>, stupci: number) {
  await expect(stol).toBeVisible();
  await expect(stol).toHaveAttribute('data-stupci', String(stupci));
  const jedanRed = await stol.evaluate((el, n) => {
    const mreza = el.querySelector('.mobilni-stol__mreza--avatari') as HTMLElement | null;
    if (!mreza) return false;
    const stil = getComputedStyle(mreza);
    return stil.display === 'grid' && stil.gridTemplateColumns.trim().split(/\s+/).length === n;
  }, stupci);
  expect(jedanRed).toBe(true);
}

/**
 * C05 FIX: stvarni prikaz kompaktnog stola (ne samo CSS klase).
 * Playwright ≠ dokaz sistemske tipkovnice.
 */
test('C05: kompaktni stol 3 — bez bubblea, timer, prijava, faze, širine', async ({ browser }) => {
  test.setTimeout(150_000);
  const igraci = await dodajIgrace(browser, 3);
  const stranica = igraci[0]!.stranica;

  await stranica.route('**/prijave-igraca', async (ruta) => {
    await ruta.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });

  try {
    await stranica.setViewportSize({ width: 390, height: 844 });
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    for (const sirina of [360, 390, 412] as const) {
      await stranica.setViewportSize({ width: sirina, height: 844 });
      await injektirajKompaktniStol(stranica, {
        broj: 3,
        naPotezuId: 'ja',
        zadnjaRijec: 'slobodan',
        zadnjaRijecIgracId: 'zadnji',
      });
      const stol = stranica.getByTestId('mobilni-stol');
      await ocekujJedanRed(stol, 3);
      await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(3);
    }

    await stranica.setViewportSize({ width: 390, height: 844 });
    const stol = stranica.getByTestId('mobilni-stol');

    // Nema mobilnih bubbleova iznad avatara; riječ ide isključivo u MobilnaTrenutnaRijec.
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'abcdefghijklmnopqrštuv',
      zadnjaRijecIgracId: 'zadnji',
      naPotezuId: 'ja',
    });
    await expect(stol.locator('.mobilni-stol__bubble-tekst')).toHaveCount(0);
    await expect(stranica.locator('.rijec-oblak')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilni-stol-bubble-pokazivac')).toHaveCount(0);
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toContainText(
      'abcdefghijklmnopqrštuv',
    );

    // Stabilnost: kratko→kratko ne skače avatare (samo statusni pojas)
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'mir',
      zadnjaRijecIgracId: 'ja',
      naPotezuId: 'ja',
    });
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toContainText('mir');
    const yPrije = await stol
      .locator('.mobilni-stol__mreza--avatari')
      .evaluate((el) => el.getBoundingClientRect().top);
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'more',
      zadnjaRijecIgracId: 'zadnji',
      naPotezuId: 'ja',
    });
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toContainText('more');
    const yPoslije = await stol
      .locator('.mobilni-stol__mreza--avatari')
      .evaluate((el) => el.getBoundingClientRect().top);
    expect(Math.abs(yPoslije - yPrije)).toBeLessThanOrEqual(2);
    await expect(stol.locator('.mobilni-stol__bubble-tekst')).toHaveCount(0);

    // Autor prvog / posljednjeg — i dalje bez bubblea; riječ iznad inputa
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'alpha',
      zadnjaRijecIgracId: 'ja',
      naPotezuId: 'bot',
    });
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toContainText('alpha');
    await expect(stol.locator('.mobilni-stol__bubble-tekst')).toHaveCount(0);
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'omega',
      zadnjaRijecIgracId: 'zadnji',
      naPotezuId: 'ja',
    });
    await expect(stranica.getByTestId('mobilna-trenutna-rijec')).toContainText('omega');
    await expect(stol.locator('.mobilni-stol__bubble-tekst')).toHaveCount(0);

    // Sustavska riječ prikazuje samo riječ; ističe samo tražena slova sa servera.
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'konj',
      zadnjaRijecIgracId: null,
      zadnjaRijecVrsta: 'sustav_rijec',
      trazenaSlova: 'xy',
      naPotezuId: 'ja',
    });
    await expect(stol.locator('.mobilni-stol__bubble-tekst')).toHaveCount(0);
    const mobilnaRijec = stranica.getByTestId('mobilna-trenutna-rijec');
    await expect(mobilnaRijec).toContainText('konj');
    await expect(mobilnaRijec.locator('.mobilna-trenutna-rijec__zavrsetak')).toHaveCount(0);
    await expect(stranica.getByText('Nastavi na')).toHaveCount(0);
    await stranica.evaluate(() => {
      document.documentElement.dataset.tema = 'svijetla';
    });
    const bojeKartice = await mobilnaRijec.locator('.mobilna-trenutna-rijec__rijec').evaluate(
      (element) => {
        const stil = getComputedStyle(element);
        return { tekst: stil.color, pozadina: stil.backgroundColor };
      },
    );
    expect(bojeKartice).toEqual({
      tekst: 'rgb(255, 255, 255)',
      pozadina: 'rgb(26, 24, 21)',
    });

    // Zadnja dva grafema ostaju istaknuta i kad su jednaka traženom nastavku.
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      zadnjaRijec: 'slobodan',
      zadnjaRijecIgracId: 'ja',
      trazenaSlova: 'an',
      naPotezuId: 'ja',
    });
    const rijecSaNastavkom = stranica.getByTestId('mobilna-trenutna-rijec');
    await expect(rijecSaNastavkom).toContainText('slobodan');
    await expect(
      rijecSaNastavkom.locator('.mobilna-trenutna-rijec__zavrsetak'),
    ).toHaveText('an');
    await expect(stranica.getByText('Nastavi na')).toHaveCount(0);

    // Eliminirani na stabilnoj poziciji (indeks 2) + potpun roster
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      eliminirajIndeks: 2,
      naPotezuId: 'ja',
      zadnjaRijec: 'mir',
      zadnjaRijecIgracId: 'ja',
    });
    // Statusne labele su uklonjene s mobilnog stola; ispaljenost pokazuje
    // prigušen avatarn omotač (uloga 'eliminiran'), ne tekst „Ispao”.
    await expect(stol.locator('[data-uloga="eliminiran"]')).toHaveCount(1);
    const mojId = await stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      return dohvatiStanjeIgre().mojIgracId;
    });
    const redIds = await stol.evaluate((el) =>
      [...el.querySelectorAll('[data-testid="mobilno-sjedalo"][data-igrac-id]')].map((n) =>
        n.getAttribute('data-igrac-id'),
      ),
    );
    expect(redIds).toEqual([mojId, 'protivnik-1', 'protivnik-2']);
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(3);

    // Aktivan čovjek s timerom — najviše jedna TimerPrsten
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      naPotezuId: 'ja',
      trajanjePotezaSek: 30,
    });
    await expect(stol.locator('.timer-prsten')).toHaveCount(1);
    // Bez tekstualne „Na redu” labele; aktivni igrač nosi timer prsten.
    await expect(stol.locator('[data-uloga="aktivan-timer"]')).toHaveCount(1);

    // Aktivan bot — bez TimerPrsten / brojčanog timera
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      naPotezuId: 'bot',
      trajanjePotezaSek: 30,
    });
    await expect(stol.locator('.timer-prsten')).toHaveCount(0);
    await expect(stol.locator('[data-uloga="aktivan-bot"]')).toHaveCount(1);

    // Čovjek bez timera
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      naPotezuId: 'ja',
      trajanjePotezaSek: 0,
      istekPotezaIso: '',
    });
    await expect(stol.locator('.timer-prsten')).toHaveCount(0);
    await expect(stol.locator('[data-uloga="aktivan-staticki"]')).toHaveCount(1);

    // Input + Enter unutar viewporta; stabilna DOM referenca
    const mobilniUnos = stranica.getByTestId('mobilni-unos');
    await expect(mobilniUnos).toBeVisible();
    const input = mobilniUnos.getByRole('textbox');
    await input.evaluate((el) => {
      (el as HTMLInputElement).dataset.c05ref = '1';
    });
    const unutar = await stranica.evaluate(() => {
      const host = document.querySelector(
        '.mobilni-gameplay-host--aktivan',
      ) as HTMLElement | null;
      const unos = document.querySelector(
        '[data-testid="mobilni-unos"]',
      ) as HTMLElement | null;
      const enter = document.querySelector(
        '[data-testid="mobilni-unos"] button[aria-label="Pošalji"]',
      ) as HTMLElement | null;
      if (!host || !unos || !enter) return false;
      const hb = host.getBoundingClientRect();
      const ok = (b: DOMRect) => b.top >= hb.top - 2 && b.bottom <= hb.bottom + 2;
      return ok(unos.getBoundingClientRect()) && ok(enter.getBoundingClientRect());
    });
    expect(unutar).toBe(true);
    await expect(input).toHaveAttribute('data-c05ref', '1');

    // Prijava: rub desno, otvori / zatvori / izvan / stvarna
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      naPotezuId: 'ja',
      trajanjePotezaSek: 0,
      istekPotezaIso: '',
      zadnjaRijec: 'mir',
      zadnjaRijecIgracId: 'ja',
    });
    const zadnjeSjedalo = stranica.locator(
      '[data-testid="mobilno-sjedalo"][data-igrac-id="protivnik-2"]',
    );
    await zadnjeSjedalo.getByRole('button', { name: /Opcije za/ }).click();
    const izbornik = stranica.getByRole('menu', { name: 'Prijava igrača' });
    await expect(izbornik).toBeVisible();
    await expect(izbornik).toHaveClass(/rub-desno/);
    expect(
      await izbornik.evaluate((el) => {
        const b = el.getBoundingClientRect();
        return b.left >= -1 && b.right <= window.innerWidth + 1;
      }),
    ).toBe(true);
    await stranica.getByTestId('mobilna-trenutna-rijec').click();
    await expect(izbornik).toHaveCount(0);

    await zadnjeSjedalo.getByRole('button', { name: /Opcije za/ }).click();
    await expect(izbornik).toBeVisible();
    await izbornik.getByRole('menuitem', { name: /Prijavi/ }).click();
    await expect(izbornik).toHaveCount(0);
    await zadnjeSjedalo.getByRole('button', { name: /Opcije za/ }).click();
    const izbornikNakon = stranica.getByRole('menu', { name: 'Prijava igrača' });
    await expect(izbornikNakon.getByRole('menuitem')).toContainText('Prijavljeno');
    await expect(izbornikNakon.getByRole('menuitem')).toBeDisabled();
    await stranica.getByTestId('mobilna-trenutna-rijec').click();

    // Završne faze: pobjednik + sažetak
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      naPotezuId: 'ja',
      zadnjaRijec: 'pobjeda',
      zadnjaRijecIgracId: 'ja',
      trajanjePotezaSek: 0,
      istekPotezaIso: '',
    });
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
    await expect(stranica.getByTestId('mobilni-stol')).toBeVisible();
    // Bez tekstualne „Pobjednik” labele na stolu; završni sažetak nosi ishod.
    await expect(stol).toBeVisible();
    await expect(stranica.getByTestId('zavrsni-sazetak')).toBeVisible();
    await expect(stranica.getByTestId('zavrsni-sazetak')).toContainText('Igra je završena.');
    await expect(stranica.getByTestId('zavrsni-sazetak')).not.toContainText(/pobjednik/i);

    await stranica.evaluate(async () => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      const stanje = dohvatiStanjeIgre();
      stanje.kraj = null;
      stanje.partijaZavrsava = false;
      stanje.zavrsniPrijelaz = null;
      stanje.statusSpremanja = 'nije_zavrsena';
    });

    // Početno odbrojavanje / nova runda
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      fazaPocetka: 'odbrojavanje',
      sustavBiraRijec: true,
      faza: 'sustav_bira',
      runda: 0,
      naPotezuId: 'ja',
      trajanjePotezaSek: 0,
      istekPotezaIso: '',
    });
    await expect(stranica.getByTestId('mobilni-stol')).toBeVisible();
    await expect(stol.locator('.timer-prsten')).toHaveCount(0);

    // Dokaži nastavak
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      faza: 'dokaz_nastavka',
      sustavBiraRijec: false,
      naPotezuId: 'ja',
      trajanjePotezaSek: 0,
      istekPotezaIso: '',
    });
    await expect(stranica.getByTestId('mobilni-stol')).toBeVisible();

    // Lokalna eliminacija
    await injektirajKompaktniStol(stranica, {
      broj: 3,
      eliminirajIndeks: 0,
      naPotezuId: 'bot',
      trajanjePotezaSek: 30,
    });
    await expect(
      stranica.locator('[data-testid="mobilno-sjedalo"][data-uloga="eliminiran"]'),
    ).toHaveCount(1);

    // Desktop regresija
    await stranica.setViewportSize({ width: 1280, height: 800 });
    await stranica.reload();
    await cekajIstuPartiju(igraci);
    await expect(stranica.getByTestId('mobilni-stol')).toHaveCount(0);
    await expect(stranica.locator('.igraci-red > li')).toHaveCount(3);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('C05: privatna 2 i 4 — jedan horizontalni red + rub prijave', async ({ browser }) => {
  test.setTimeout(120_000);

  for (const broj of [2, 4] as const) {
    const igraci = await dodajIgrace(browser, broj);
    const stranica = igraci[0]!.stranica;
    try {
      await stranica.setViewportSize({ width: 390, height: 844 });
      await pokreniPrivatnuPartiju(igraci, 'klasicni');
      const stol = stranica.getByTestId('mobilni-stol');
      await ocekujJedanRed(stol, broj);
      await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(broj);

      // Rub prijave: prvi tuđi čovjek (lijevo nakon TI) i zadnji.
      const tuda = stranica.locator(
        '[data-testid="mobilno-sjedalo"][data-igrac-id]:not(:has(.mobilno-sjedalo__ti))',
      );
      const rubni = broj === 2 ? tuda.first() : tuda.last();
      await rubni.getByRole('button', { name: /Opcije za/ }).click();
      const izbornik = stranica.getByRole('menu', { name: 'Prijava igrača' });
      await expect(izbornik).toBeVisible();
      expect(
        await izbornik.evaluate((el) => {
          const b = el.getBoundingClientRect();
          return b.left >= -1 && b.right <= window.innerWidth + 1;
        }),
      ).toBe(true);
      // Lokalni je uvijek prvi u prikazu → tuđi na rubu su desni (ili jedini desni u 2).
      await expect(izbornik).toHaveClass(/rub-desno/);
      await stranica.evaluate(() => document.documentElement.click());
      await expect(izbornik).toHaveCount(0);
    } finally {
      await zatvoriIgrace(igraci);
    }
  }
});

test('C05: privatna 5 — stol s četiri stupca i dva reda, bez fokusa', async ({ browser }) => {
  test.setTimeout(90_000);
  const igraci = await dodajIgrace(browser, 5);
  const stranica = igraci[0]!.stranica;
  try {
    await stranica.setViewportSize({ width: 390, height: 844 });
    await pokreniPrivatnuPartiju(igraci, 'klasicni');
    const stol = stranica.getByTestId('mobilni-stol');
    await expect(stol).toBeVisible();
    await expect(stol).toHaveAttribute('data-stupci', '4');
    await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(5);
    await expect(stranica.getByTestId('mobilni-fokus5plus')).toHaveCount(0);
    await expect(stranica.locator('.rijec-oblak')).toHaveCount(0);
    const redovi = await stol.locator('.mobilni-stol__mreza--avatari').evaluate((el) => {
      const stupci = getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length;
      const celije = el.querySelectorAll('[data-testid="mobilno-sjedalo"]').length;
      return { stupci, celije };
    });
    expect(redovi.stupci).toBe(4);
    expect(redovi.celije).toBe(5);
  } finally {
    await zatvoriIgrace(igraci);
  }
});
