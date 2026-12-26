import { expect, test, type Page } from '@playwright/test';

async function otvoriMapu(page: Page) {
  await page.goto('/izazovi');
  await expect(page.getByRole('heading', { level: 1, name: 'Izazovi' })).toBeVisible({ timeout: 20_000 });
}

test('naslovnica vodi na mapu; level tabovi i zaključani finale', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('naslovnica-izazovi').click();
  await expect(page).toHaveURL(/\/izazovi/);
  await expect(page.getByRole('heading', { level: 1, name: 'Izazovi' })).toBeVisible();

  await expect(page.getByTestId('izazov-level-tabovi')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('izazov-level-lijevo')).toBeDisabled();
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('izazov-level-1')).toContainText(/\d+\s*\/\s*\d+/);
  await expect(page.getByTestId('izazov-level-4')).toContainText('Zaključano');
  await expect(page.getByTestId('izazov-level-4')).not.toContainText(/\d+\/\d+/);
  await expect(page.getByRole('heading', { name: 'Početnik' })).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 3, name: /^Dvoboj/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: /^Troboj/ })).toBeVisible();
  await expect(page.getByRole('heading', { level: 3, name: /^Četveroboj/ })).toBeVisible();
  await expect(
    page.getByTestId('izazov-kartica-IZ-L1-DV-01').getByRole('heading', { level: 4, name: 'Zagrijavanje' }),
  ).toBeVisible();

  const dv01 = page.getByTestId('izazov-kartica-IZ-L1-DV-01');
  const dv05 = page.getByTestId('izazov-kartica-IZ-L1-DV-05');
  await expect(dv01).toBeVisible();
  await expect(dv01).toHaveAttribute('data-status', 'dostupan');
  await expect(dv05).toHaveAttribute('data-status', 'zakljucan');

  // Klik na zaključanu karticu ne otvara popup i ne pokreće izazov.
  await dv05.click();
  await expect(page.getByTestId('izazov-detalj')).toHaveCount(0);
  await expect(page.getByTestId('izazov-zakljucan-popup')).toHaveCount(0);
  await expect(dv05.getByText('Za otključavanje pobjedi sva 4 prethodna izazova.')).toBeVisible();
  await expect(page).toHaveURL(/\/izazovi/);
});

test('zaključani ?level= fallback + obavijest', async ({ page }) => {
  await page.goto('/izazovi?level=4');
  await expect(page.getByTestId('izazov-level-obavijest')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('aria-current', 'true');
  await expect(page).toHaveURL(/level=1/);
});

test('razine se mijenjaju samo strelicama', async ({ page }) => {
  await otvoriMapu(page);
  const lijevo = page.getByTestId('izazov-level-lijevo');
  const desno = page.getByTestId('izazov-level-desno');
  await expect(lijevo).toBeDisabled();
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('izazov-level-2')).toHaveAttribute('inert');

  await desno.click();
  await expect(page.getByTestId('izazov-level-2')).toHaveAttribute('aria-current', 'true');
  await expect(page.getByTestId('izazov-level-2')).not.toHaveAttribute('inert');
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('inert');

  const klizac = page.locator('[data-testid="izazov-level-tabovi"] .klizac');
  const kutija = (await klizac.boundingBox())!;
  const sredinaY = kutija.y + kutija.height / 2;
  await page.mouse.move(kutija.x + kutija.width * 0.75, sredinaY);
  await page.mouse.down();
  await page.mouse.move(kutija.x + 12, sredinaY, { steps: 10 });
  await page.mouse.up();
  await klizac.hover();
  await page.mouse.wheel(200, 0);
  await page.keyboard.down('Shift');
  await page.mouse.wheel(0, 200);
  await page.keyboard.up('Shift');
  await expect(page.getByTestId('izazov-level-2')).toHaveAttribute('aria-current', 'true');

  await lijevo.click();
  await expect(page.getByTestId('izazov-level-1')).toHaveAttribute('aria-current', 'true');
  await expect(lijevo).toBeDisabled();
  await expect(page.getByTestId('izazov-kartica-IZ-L1-DV-01').getByRole('button', { name: 'Prihvati izazov' })).toBeVisible();
});

test('klik izvan gumba Igraj ne pokreće izazov', async ({ page }) => {
  await otvoriMapu(page);
  await page.getByRole('heading', { level: 3, name: /^Dvoboj/ }).click();
  await expect(page).toHaveURL(/\/izazovi/);
  await expect(page.getByTestId('rezultat-izazova')).toHaveCount(0);
});

test('gost pokreće IZ-L1-DV-01, odustaje i vidi rezultat bez rang/DNK', async ({ page }) => {
  await otvoriMapu(page);
  await page.getByTestId('izazov-kartica-IZ-L1-DV-01').getByRole('button', { name: 'Prihvati izazov' }).click();
  await expect(page.getByTestId('izazov-pregled')).toBeVisible();
  await page.getByTestId('izazov-pregled-zapocni').click();

  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 25_000 });

  await expect(page.getByRole('button', { name: 'Ne znam' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Ne znam' }).click();
  const potvrda = page.getByRole('dialog', { name: 'Predati potez?' });
  await expect(potvrda).toBeVisible();
  await potvrda.getByRole('button', { name: 'Da' }).click();

  await expect(page.getByTestId('rezultat-izazova')).toBeVisible({ timeout: 25_000 });
  const prijava = page.getByRole('button', { name: 'Prijavi riječ' });
  await expect(prijava).toHaveAttribute('aria-expanded', 'true');
  await expect(prijava).not.toContainText('+');
  await expect(prijava).not.toContainText('−');
  await expect(page.locator('#rezultat-izazova-naslov')).toHaveText(/Izazov nije završen|Izazov je prekinut/);
  await expect(page.getByTestId('izazov-rezultat-partije').getByRole('heading', { name: 'Rezultat izazova' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Završni poredak' })).toHaveCount(0);
  await expect(page.getByTestId('izazov-rezultat-partije')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Forma' })).toHaveCount(0);
  await expect(page.getByTestId('izazov-gost-cta')).toContainText('postojeći');
  await expect(page.getByTestId('izazov-xp-igre')).toBeVisible();
  await expect(page.getByTestId('izazov-challenge-xp')).toHaveCount(0);
  await expect(page.getByTestId('izazov-ponovo')).toHaveText('Pokušaj ponovno');
  await expect(page.getByTestId('izazov-odaberi')).toHaveText('Svi izazovi');
  await expect(page.getByTestId('izazov-odaberi')).toHaveAttribute('href', /\/izazovi\?level=1/);
  await expect(page.getByTestId('izazov-ponovo')).toHaveAttribute('href', /zapocni=IZ-L1-DV-01/);
});

test('injicirani uspjeh prikazuje nagrade, poredak i CTA', async ({ page }) => {
  const partijaId = '00000000-0000-4000-8000-000000000501';
  const mojId = 'igrac-e2e-izazov';

  await page.goto('/');
  await expect(page.getByTestId('naslovnica-izazovi')).toBeVisible({ timeout: 20_000 });
  await page.evaluate(() => {
    sessionStorage.setItem('kaladont:izazov:zadnjiChallengeId', 'IZ-L1-DV-01');
  });
  await page.goto(`/partija/${partijaId}`);

  await page.evaluate(
    async ({ partijaId, mojId }) => {
      const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
      const stanje = dohvatiStanjeIgre();
      stanje.partijaId = partijaId;
      stanje.mojIgracId = mojId;
      stanje.kontekst = 'izazov';
      stanje.izazovChallengeId = 'IZ-L1-DV-01';
      stanje.izazovMeta = {
        challengeId: 'IZ-L1-DV-01',
        level: 1,
        format: 'DV',
        varijanta: 'obicni',
        naziv: 'Obični',
        profileId: 'pocetnik',
        humanTurnDurationMs: 30_000,
        botTurnDurationMs: 0,
      };
      stanje.sjedala = [
        {
          igracId: mojId,
          nadimak: 'Ti',
          jeGost: true,
          jeBot: false,
          avatarId: 1,
          avatarConfig: null,
          avatarRevision: 0,
          rang: null,
          razina: 1,
          trenutniNiz: 0,
          razinaVatre: 0,
        },
        {
          igracId: 'racunalo-1',
          nadimak: 'Početnik',
          jeGost: false,
          jeBot: true,
          avatarId: 1,
          avatarConfig: null,
          avatarRevision: 0,
          rang: null,
          razina: 1,
          trenutniNiz: 0,
          razinaVatre: 0,
        },
      ];
      stanje.goalProgress = {
        bezPogreske: { required: false, met: true },
        bezZavrsavanjaNaKa: { required: false, met: true },
        dugeRijeci: { required: 0, current: 0, met: true },
        rijetkeRijeci: { required: 0, current: 0, met: true },
        uspjesanDokaz: { required: 0, current: 0, met: true },
        sviCiljeviIspunjeni: true,
      };
      stanje.izazovTerminal = {
        status: 'uspjeh',
        reason: null,
        resultsVisibleAtIso: new Date(Date.now() - 1_000).toISOString(),
        gameWon: true,
      };
      stanje.statusSpremanja = 'rezultati_spremljeni';
      stanje.kraj = {
        partijaId,
        prikazRezultataOdIso: new Date(Date.now() - 1_000).toISOString(),
        plasmani: [
          {
            igracId: mojId,
            nadimak: 'Ti',
            plasman: 1,
            bodovi: 0,
            eliminacije: 0,
            jeBot: false,
            javniProfil: false,
          },
          {
            igracId: 'racunalo-1',
            nadimak: 'Početnik',
            plasman: 2,
            bodovi: 0,
            eliminacije: 0,
            jeBot: true,
            javniProfil: false,
          },
        ],
        mojNoviProsjek: 0,
        mojRang: null,
        mojeIskustvo: {
          prije: { razina: 1, ukupno: 0, uRazini: 0, doIduce: 100 },
          poslije: { razina: 2, ukupno: 150, uRazini: 50, doIduce: 150 },
          stavke: [],
          najboljiStreak: 3,
          mnoziteljStreaka: 1.1,
          brutoIskustvo: 150,
          osvojenoIskustvo: 150,
          bonusOcjenaIgre: 0,
        },
        mojaOcjenaIgre: null,
        bonusOcjenaIgre: 0,
        novaDostignuca: [],
        kontekst: 'izazov',
        izazovSettlement: {
          firstCompletion: true,
          challengeXp: { nominal: 100, awarded: 100 },
          missionXp: { nominal: 0, awarded: 0 },
          izazivac: { zvjezdice: 1, novaRazina: 1 },
          settlementState: 'spremljeno',
          novaDostignuca: [],
          novoOtkljucaniIds: ['IZ-L1-DV-02'],
          milestone: [],
        },
      };
      stanje.rezultatiPrikazaniPartijaId = partijaId;
    },
    { partijaId, mojId },
  );

  await expect(page.getByTestId('rezultat-izazova')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('heading', { name: 'Izazov uspješno odrađen!' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Uvjeti za prelazak izazova' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Završni poredak' })).toBeVisible();
  await expect(page.getByTestId('izazov-zavrsni-poredak')).toContainText('Pobjeda');
  await expect(page.getByTestId('izazov-xp-igre')).toContainText('+150 XP');
  await expect(page.getByTestId('izazov-challenge-xp')).toContainText('100');
  await expect(page.getByTestId('izazov-sljedeci')).toContainText('Igraj sljedeći izazov');
  await expect(page.getByTestId('izazov-sljedeci')).toHaveAttribute(
    'href',
    /\/izazovi\?zapocni=IZ-L1-DV-02&level=1/,
  );
  await expect(page.getByTestId('izazov-odaberi')).toHaveText('Svi izazovi');
  await expect(page.getByTestId('izazov-odaberi')).toHaveAttribute('href', '/izazovi?level=1');
  await expect(page.getByTestId('izazov-ponovo')).toHaveText('Igraj ponovno');
  await expect(page.getByTestId('izazov-gost-cta')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Forma' })).toHaveCount(0);
});

test('mapa na 380px bez horizontalnog scrolla', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 700 });
  await otvoriMapu(page);
  await expect(page.getByTestId('izazov-kartica-IZ-L1-DV-01')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('izazov-level-4')).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
});

test('desktop 1100px prikazuje tri formata L1', async ({ page }) => {
  await page.setViewportSize({ width: 1100, height: 800 });
  await otvoriMapu(page);
  await expect(page.getByTestId('izazov-format-DV')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByTestId('izazov-format-TR')).toBeVisible();
  await expect(page.getByTestId('izazov-format-CE')).toBeVisible();
  await expect(page.getByTestId('izazov-kartica-IZ-L1-CE-04')).toBeVisible();
});
