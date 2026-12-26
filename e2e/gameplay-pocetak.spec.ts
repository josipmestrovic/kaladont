import { expect, test, type Page } from '@playwright/test';
import { stvoriIgrace, zatvoriIgrace } from './pomocnici/igraci.js';
import { otvoriZagrijavanjeKorak1 } from './pomocnici/naslovnica.js';

/**
 * Odgodi stvarni SvelteKit goto: isti idiNaPartiju lifecycle ostaje u_tijeku
 * dok test ne oslobodi gate, zatim se izvrši pravi goto (bez hanging resolve +
 * oslobodiNavigacijuPartije + novi idiNaPartiju).
 */
async function postaviOdgodeniGoto(page: Page) {
  await page.evaluate(async () => {
    const mod = await import('/src/lib/navigacija-partija.ts');
    // Zadani API iz app modula — bez `import('$app/navigation')` u evaluate.
    const navigacija = await mod.dohvatiZadaniNavigacijaApiZaTestove();
    let oslobodi!: () => void;
    const kapija = new Promise<void>((resolve) => {
      oslobodi = resolve;
    });
    (
      window as unknown as {
        __kaladontOslobodiGoto?: () => void;
      }
    ).__kaladontOslobodiGoto = () => oslobodi();

    mod.postaviNavigacijaOvisnostiZaTestove({
      goto: async (url, opcije) => {
        await kapija;
        return navigacija.goto(url, opcije);
      },
      preloadCode: (pathname) => navigacija.preloadCode(pathname),
    });
  });
}

async function oslobodiOdgodeniGoto(page: Page) {
  await page.evaluate(() => {
    (
      window as unknown as {
        __kaladontOslobodiGoto?: () => void;
      }
    ).__kaladontOslobodiGoto?.();
  });
}

test('Trening: setup ostaje do goto; bez pending teksta/Odustani', async ({ page }) => {
  const setup = await otvoriZagrijavanjeKorak1(page);
  await postaviOdgodeniGoto(page);

  await setup.getByTestId('trening-zapocni').click();
  // Isti vizualni setup dok traje interni pending — bez flash međustanja.
  await expect(page.getByTestId('trening-zapocni')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('trening-pending')).toHaveCount(0);
  await expect(page.getByTestId('trening-odustani')).toHaveCount(0);
  await expect(page.getByText(/Pripremamo trening/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/trening$/);
  await expect(page).not.toHaveURL(/\/zagrijavanje/);

  await oslobodiOdgodeniGoto(page);
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
  // CI ODGODA=0: odgođeni goto često stigne nakon fire → aktivna runda umjesto shella.
  await expect
    .poll(async () => {
      if (await page.getByTestId('pocetno-odbrojavanje').isVisible().catch(() => false)) return 'shell';
      if (await page.getByRole('textbox', { name: /Dovrši riječ/i }).isVisible().catch(() => false)) {
        return 'igra';
      }
      if (await page.getByText(/Na tebi je red/i).isVisible().catch(() => false)) return 'igra';
      return 'cekanje';
    }, { timeout: 15_000 })
    .toMatch(/^(shell|igra)$/);
});

test('Trening: injektirani 3s rok daje isto 3-2-1 kao Izazovi (CI ODGODA=0)', async ({ page }) => {
  const setup = await otvoriZagrijavanjeKorak1(page);
  await setup.getByTestId('trening-zapocni').click();
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });

  const partijaId = page.url().match(/\/partija\/([0-9a-f-]+)/)?.[1];
  expect(partijaId).toBeTruthy();

  // CI ODGODA=0 može već otvoriti rundu — vrati runda=0 + 3s rok prije asserta shella.
  await page.evaluate(async (id) => {
    const modul = await import('/src/lib/socket.ts');
    const socket = modul.dohvatiSocket();
    const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
    const igra = dohvatiStanjeIgre();
    const lokalna = igra.verzijaStanja ?? 0;
    const pocetakIso = new Date(Date.now() + 3_000).toISOString();
    // Injektirani klijentski rok: maxSek i dalje iz ODGODA_POCETKA_PARTIJE_MS=3000
    // (zajednicko), neovisno o serverskom CI overrideu 0.
    socket.emitEvent([
      'partija:stanje',
      {
        ...JSON.parse(JSON.stringify(igra)),
        partijaId: id,
        runda: 0,
        fazaPocetka: 'odbrojavanje',
        istekIzboraIso: pocetakIso,
        sustavBiraRijec: false,
        naPotezuId: null,
        verzijaStanja: lokalna + 1,
      },
    ]);
    socket.emitEvent([
      'partija:pocetak',
      {
        partijaId: id,
        mojIgracId: igra.mojIgracId,
        mod: igra.mod ?? 'dva_igraca',
        kontekst: 'trening',
        fazaPocetka: 'odbrojavanje',
        pocetakIso,
        sjedala: igra.sjedala,
      },
    ]);
  }, partijaId);

  const shell = page.getByTestId('pocetno-odbrojavanje');
  await expect(shell).toBeVisible({ timeout: 5_000 });
  await expect(shell.getByText(/Igra počinje za/)).toBeVisible({ timeout: 2_000 });
  await expect(shell.locator('.pocetno-odbrojavanje-broj')).toHaveText(/^[123]$/, { timeout: 2_000 });
});

test('Legacy /zagrijavanje: tihi pending, bez međuekrana savjeta', async ({ page }) => {
  await page.goto('/zagrijavanje?pravila=klasicni&botovi=1&profil=iskusni');
  // CI ODGODA=0 često preskoči pending i odmah otvori partiju — oba su „tihi” prolaz.
  await expect
    .poll(async () => {
      const url = page.url();
      if (/\/partija\/[0-9a-f-]+$/.test(url)) return 'partija';
      if (/\/zagrijavanje\?/.test(url) && (await page.getByTestId('zagrijavanje-pending').isVisible().catch(() => false))) {
        return 'pending';
      }
      return 'cekanje';
    }, { timeout: 20_000 })
    .toMatch(/^(pending|partija)$/);
  if (/\/zagrijavanje\?/.test(page.url())) {
    await expect(page.getByText(/Pripremamo trening/)).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Odustani' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Korisne informacije' })).toHaveCount(0);
    await expect(page.getByText(/Ovo je trening\. XP/)).toHaveCount(0);
  }
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
});

test('Izazovi: kartice ostaju; bez Pokretanje bannera; odgođeni goto', async ({ page }) => {
  await page.goto('/izazovi');
  await expect(page.getByTestId('izazov-kartica-IZ-L1-DV-01')).toBeVisible({ timeout: 15_000 });
  await postaviOdgodeniGoto(page);

  await page.getByTestId('izazov-kartica-IZ-L1-DV-01').getByRole('button', { name: 'Prihvati izazov' }).click();
  await expect(page.getByTestId('izazov-pregled')).toBeVisible();
  await page.getByTestId('izazov-pregled-zapocni').click();
  await expect(page.getByTestId('izazov-pokretanje')).toHaveCount(0);
  await expect(page.getByText(/Pokretanje izazova/)).toHaveCount(0);
  await expect(page.getByTestId('izazov-kartica-IZ-L1-DV-01')).toBeVisible();
  await expect(page).toHaveURL(/\/izazovi/);

  await oslobodiOdgodeniGoto(page);
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
});

test('Brza igra: 3s countdown zamrznut do goto; bez Ulazak u igru', async ({ page }) => {
  const mod = 'tri_igraca' as const;
  await page.goto('/red?mod=tri_igraca&pravila=klasicni');
  await expect(page.locator('.mjesta li.moje-sjedalo')).toHaveCount(1);
  await postaviOdgodeniGoto(page);

  await page.evaluate(async (nacin) => {
    const modul = await import('/src/lib/socket.ts');
    const socket = modul.dohvatiSocket();
    const stanje = await new Promise<{ mojIgracId: string }>((resolve) => {
      socket.once('red:stanje', resolve);
      socket.emit('red:stanje', { mod: nacin });
    });
    const lobbyMjesta = Array.from({ length: 3 }, (_, indeks) => ({
      igracId: indeks === 0 ? stanje.mojIgracId : `lobby-bot-${indeks}`,
      nadimak: indeks === 0 ? 'Igrac' : `LobbyBot${indeks}`,
      jeGost: indeks === 0,
      avatarId: 0,
      avatarConfig: null,
      avatarRevision: 0,
      rang: null,
      razina: 1,
      odigrane: 0,
      prosjekBodova: 0,
      postotakPobjeda: 0,
      trenutniNiz: 0,
      razinaVatre: 0 as const,
    }));
    socket.emitEvent([
      'red:stanje',
      {
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        prosjekCekanjaSek: 12,
        mjesta: lobbyMjesta,
      },
    ]);
    // Usklađeno s red.spec.ts — injektirani 3s rok (CI serverski ODGODA=0 ostaje).
    socket.emitEvent([
      'partija:pocetak',
      {
        partijaId: 'test-prijelaz-red-odgoda',
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        kontekst: 'javna',
        pocetakIso: new Date(Date.now() + 3_000).toISOString(),
        sjedala: lobbyMjesta,
      },
    ]);
  }, mod);

  const naslov = page.getByTestId('red-odbrojavanje');
  await expect(naslov).toHaveText(/Igra kreće za 3/, { timeout: 2_000 });
  await expect(naslov).toHaveText(/Igra kreće za 1/, { timeout: 5_000 });
  // Nakon isteka: zamrznuti countdown. Odustani ostaje, samo je onemogućen.
  await expect(page.getByTestId('red-prijelaz-partija')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Ulazak u igru/ })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Čekamo \d+ igrača|Čeka se još 1 igrač/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Odustani' })).toBeDisabled();
  await expect(naslov).toBeVisible();

  await oslobodiOdgodeniGoto(page);
  await expect(page).toHaveURL(/\/partija\/test-prijelaz-red-odgoda$/, { timeout: 10_000 });
});

test('Privatna soba: host i gost vide stabilni pocetno-odbrojavanje shell', async ({
  browser,
}) => {
  const igraci = await stvoriIgrace(browser, 2);
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;

    await vlasnik.goto('/soba/kreiraj');
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    await expect(vlasnik).toHaveURL(/\/soba\/[A-Z0-9]+$/);

    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await gost.goto(`/soba/${kodSobe}`);
    await expect(gost.getByText(/Prijavljeni igrači \(2 \/ 8\)/)).toBeVisible();

    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();
    // Lobby ostaje bez Ulazak međustanja do goto.
    await expect(vlasnik.getByRole('heading', { name: /Ulazak u igru/ })).toHaveCount(0);

    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
    await expect(gost).toHaveURL(vlasnik.url(), { timeout: 20_000 });

    // CI ODGODA=0: shell ili već aktivna igra — oba su stabilan ulaz bez lobby međustanja.
    for (const stranica of [vlasnik, gost]) {
      await expect
        .poll(async () => {
          if (await stranica.getByTestId('pocetno-odbrojavanje').isVisible().catch(() => false)) {
            return 'shell';
          }
          if (
            await stranica
              .getByRole('textbox', { name: /Dovrši riječ/i })
              .isVisible()
              .catch(() => false)
          ) {
            return 'igra';
          }
          if (await stranica.locator('.igraci-red > li').count() >= 2) return 'igra';
          return 'cekanje';
        }, { timeout: 15_000 })
        .toMatch(/^(shell|igra)$/);
    }
  } finally {
    await zatvoriIgrace(igraci);
  }
});
