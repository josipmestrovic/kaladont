import { expect, test } from '@playwright/test';
import { jedinstveniNadimak } from './pomocnici/nadimak.js';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

async function tokenPosljednjePotvrde(
  page: import('@playwright/test').Page,
  email: string,
): Promise<string> {
  const odgovor = await page.request.get(`/api/__e2e/emaili?email=${encodeURIComponent(email)}`);
  expect(odgovor.ok()).toBe(true);
  const tijelo = (await odgovor.json()) as {
    emaili: Array<{ tekst: string }>;
  };
  const zadnji = tijelo.emaili.at(-1);
  expect(zadnji).toBeTruthy();
  const token = zadnji?.tekst.match(/[?&]token=([^\s&#]+)/)?.[1];
  expect(token).toBeTruthy();
  return decodeURIComponent(token!);
}

async function presretniGooglePovratak(
  page: import('@playwright/test').Page,
  opcije: {
    otkazan?: boolean;
    claims?: Record<string, unknown>;
  } = {},
): Promise<void> {
  await page.route('**/authorize**', async (ruta) => {
    const autorizacija = new URL(ruta.request().url());
    const callback = new URL('/api/racuni/google/callback', 'http://127.0.0.1:5174');
    callback.searchParams.set('state', autorizacija.searchParams.get('state') ?? '');
    if (opcije.otkazan) {
      callback.searchParams.set('error', 'access_denied');
    } else {
      const odgovor = await page.request.post('/api/__e2e/google-kod', {
        data: {
          autorizacijskiUrl: autorizacija.toString(),
          claims: opcije.claims ?? {},
        },
      });
      expect(odgovor.ok()).toBe(true);
      const tijelo = (await odgovor.json()) as { code: string };
      callback.searchParams.set('code', tijelo.code);
    }
    await ruta.fulfill({
      status: 302,
      headers: { location: callback.toString() },
      body: '',
    });
  });
}

test('email registracija potvrđuje eksplicitnim POST-om, dovršava gost ID i zadržava sesiju', async ({
  page,
}) => {
  const email = `e2e-${Date.now()}@example.com`;
  const nadimakVrijednost = jedinstveniNadimak('E2E');

  await page.goto('/registracija');
  await expect(page.getByRole('button', { name: 'Nastavi s Googleom' })).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_gost_token')))
    .toMatch(/^gost\./);
  const gostToken = await page.evaluate(() => localStorage.getItem('kaladont_gost_token'));
  expect(gostToken).toMatch(/^gost\./);
  const gostId = await page.evaluate(async (token) => {
    const odgovor = await fetch('/api/profil', {
      headers: { authorization: `Bearer ${token}` },
    });
    return ((await odgovor.json()) as { igracId: string }).igracId;
  }, gostToken);

  await page.getByLabel('Email', { exact: true }).fill(email);
  const registriraj = page.getByRole('button', { name: 'Registriraj se' });
  await expect(registriraj).toBeEnabled();
  await registriraj.click();

  await expect(page).toHaveURL('/potvrdi-email');
  await expect(page.getByText(/e\*\*\*@e\*\*\*\.com/)).toBeVisible();
  await expect(page.getByText(/Neželjena pošta/)).toBeVisible();
  await expect(page.getByRole('button', { name: /Ponovno pošalji za/ })).toBeDisabled();
  await page.reload();
  await expect(page).toHaveURL('/potvrdi-email');

  const token = await tokenPosljednjePotvrde(page, email);
  let brojPotvrda = 0;
  page.on('request', (zahtjev) => {
    if (
      zahtjev.method() === 'POST' &&
      new URL(zahtjev.url()).pathname === '/api/racuni/registracija/potvrda'
    ) {
      brojPotvrda += 1;
    }
  });
  await page.goto(`/potvrda-registracije?token=${encodeURIComponent(token)}`);
  const potvrdi = page.getByRole('button', {
    name: 'Potvrdi email i nastavi',
  });
  await expect(potvrdi).toBeVisible();
  expect(brojPotvrda).toBe(0);
  await potvrdi.click();

  await expect(page).toHaveURL('/dovrsi-registraciju');
  const nadimak = page.getByLabel('Tvoj nadimak');
  await nadimak.fill(nadimakVrijednost);
  await expect(page.getByText('Nadimak je dostupan.')).toBeVisible({
    timeout: 10_000,
  });
  const zavrsiRegistraciju = page.getByRole('button', {
    name: 'Završi registraciju',
  });
  await expect(zavrsiRegistraciju).toBeDisabled();
  await page.getByLabel('Lozinka (min. 8 znakova)').fill('lozinka123');
  await expect(zavrsiRegistraciju).toBeDisabled();
  await page.getByRole('checkbox', { name: /najmanje 16 godina/i }).check();
  await page.getByRole('checkbox', { name: /Uvjete korištenja/i }).check();
  await expect(zavrsiRegistraciju).toBeEnabled();
  await zavrsiRegistraciju.click();
  await expect(page).toHaveURL('/');
  expect(brojPotvrda).toBe(1);

  const registriraniId = await page.evaluate(async () => {
    const tokenZahtjeva = localStorage.getItem('kaladont_sesijski_token');
    const odgovor = await fetch('/api/profil', {
      headers: { authorization: `Bearer ${tokenZahtjeva}` },
    });
    return ((await odgovor.json()) as { igracId: string }).igracId;
  });
  expect(registriraniId).toBe(gostId);
  await page.reload();
  await expect(page).toHaveURL('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_sesijski_token')))
    .toMatch(/^sesija\./);
});

test('logout poništava sesiju nakon ponovnog učitavanja', async ({ page }) => {
  const email = `e2e-logout-${Date.now()}@example.com`;
  const racun = await stvoriE2ERegistriraniRacun(page, {
    email,
    nadimak: jedinstveniNadimak('Out'),
  });
  await page.addInitScript((token) => {
    const marker = 'kaladont_e2e_registrirani_seed';
    if (!sessionStorage.getItem(marker)) {
      localStorage.setItem('kaladont_sesijski_token', token);
      sessionStorage.setItem(marker, '1');
    }
  }, racun.sesijskiToken);

  // waitForResponse mora biti registriran prije navigacije, inače GET /api/misije može proći neuhvaćen.
  const misijeOdgovor = page.waitForResponse(
    (odgovor) => odgovor.url().includes('/api/misije') && odgovor.request().method() === 'GET',
    { timeout: 10_000 },
  );
  await page.goto('/');
  await misijeOdgovor.catch(() => {});
  // Nove misije: toast umjesto popupa — zatvori da ne blokira profil izbornik.
  const toastMisija = page.getByRole('status').filter({ hasText: /Imaš nove (dnevne|tjedne)/ });
  await toastMisija.waitFor({ state: 'visible', timeout: 5_000 }).catch(() => {});
  if ((await toastMisija.count()) > 0) {
    const zatvori = toastMisija.getByRole('button', { name: 'Zatvori obavijest' });
    const pregled = page.waitForResponse(
      (odgovor) =>
        odgovor.url().includes('/misije/pregled') && odgovor.request().method() === 'POST',
      { timeout: 15_000 },
    );
    await zatvori.click();
    await pregled.catch(() => {});
    await expect(toastMisija).toHaveCount(0, { timeout: 15_000 });
  }
  await expect(page.getByRole('dialog', { name: /Nove (dnevne|tjedne) misije/ })).toHaveCount(0);
  const profilGumb = page.getByRole('banner').getByRole('button', { name: /Izbornik profila/ });
  await expect(profilGumb).toBeVisible({ timeout: 20_000 });
  await profilGumb.click();
  const izbornik = page.getByRole('menu', { name: 'Profil i račun' });
  const odjava = izbornik.getByRole('menuitem', { name: 'Odjavi se' });
  await expect(odjava).toBeVisible();

  // Registriraj čekanje odjave prije klika; potvrdi stvarni API + opoziv tokena.
  const odjavaOdgovor = page.waitForResponse(
    (odgovor) => odgovor.url().includes('/racuni/odjava') && odgovor.request().method() === 'POST',
    { timeout: 15_000 },
  );
  page.once('dialog', (dijalog) => dijalog.accept());
  await odjava.click();
  await odjavaOdgovor;
  // Odjava može navigirati i uništiti execution context — tretiraj to kao opozvan token.
  await expect
    .poll(
      async () => {
        try {
          return await page.evaluate(() => localStorage.getItem('kaladont_sesijski_token'));
        } catch {
          return null;
        }
      },
      {
        timeout: 15_000,
      },
    )
    .toBeNull();

  await expect(profilGumb).toBeVisible({ timeout: 15_000 });
  await profilGumb.click();
  await expect(
    page
      .getByRole('menu', { name: 'Profil i račun' })
      .getByRole('menuitem', { name: 'Prijavi se' }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole('menu', { name: 'Profil i račun' }).getByRole('menuitem', { name: 'Odjavi se' }),
  ).toHaveCount(0);

  await page.reload();
  await expect(profilGumb).toBeVisible({ timeout: 20_000 });
  await expect
    .poll(async () => page.evaluate(() => localStorage.getItem('kaladont_sesijski_token')), {
      timeout: 10_000,
    })
    .toBeNull();
  await profilGumb.click();
  await expect(
    page
      .getByRole('menu', { name: 'Profil i račun' })
      .getByRole('menuitem', { name: 'Prijavi se' }),
  ).toBeVisible();
  await expect(
    page.getByRole('menu', { name: 'Profil i račun' }).getByRole('menuitem', { name: 'Odjavi se' }),
  ).toHaveCount(0);
});

test('neuspjela odjava zadržava valjanu sesiju i traži ponavljanje', async ({ page }) => {
  const racun = await stvoriE2ERegistriraniRacun(page, {
    nadimak: jedinstveniNadimak('Odf'),
  });
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
    localStorage.removeItem('kaladont_gost_token');
  }, racun.sesijskiToken);
  await page.route('**/api/racuni/odjava', async (ruta) => {
    await ruta.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, greska: 'Odjava trenutačno nije dostupna.' }),
    });
  });

  await page.goto('/');
  const profilGumb = page
    .getByRole('banner')
    .getByRole('button', { name: /Izbornik profila/ });
  await expect(profilGumb).toBeVisible({ timeout: 20_000 });
  await profilGumb.click();
  page.once('dialog', (dijalog) => dijalog.accept());
  await page
    .getByRole('menu', { name: 'Profil i račun' })
    .getByRole('menuitem', { name: 'Odjavi se' })
    .click();

  await expect(
    page.getByText(/^Odjava nije završena:/),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem('kaladont_sesijski_token')),
  ).toBe(racun.sesijskiToken);
  await expect(
    page
      .getByRole('menu', { name: 'Profil i račun' })
      .getByRole('menuitem', { name: 'Odjavi se' }),
  ).toBeVisible();
});

test('zakašnjela odjava ne prepisuje noviju prijavu druge kartice', async ({
  context,
  page,
}) => {
  const prvi = await stvoriE2ERegistriraniRacun(page, {
    email: `logout-race-a-${Date.now()}@example.com`,
  });
  const drugi = await stvoriE2ERegistriraniRacun(page, {
    email: `logout-race-b-${Date.now()}@example.com`,
  });
  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
    localStorage.removeItem('kaladont_gost_token');
  }, prvi.sesijskiToken);
  let otpusti!: () => void;
  const vrata = new Promise<void>((resolve) => {
    otpusti = resolve;
  });
  let odjavaStigla!: () => void;
  const stigla = new Promise<void>((resolve) => {
    odjavaStigla = resolve;
  });
  await page.route('**/api/racuni/odjava', async (ruta) => {
    const odgovor = await ruta.fetch();
    odjavaStigla();
    await vrata;
    await ruta.fulfill({ response: odgovor });
  });

  await page.goto('/');
  const profilGumb = page
    .getByRole('banner')
    .getByRole('button', { name: /Izbornik profila/ });
  await expect(profilGumb).toBeVisible({ timeout: 20_000 });
  await profilGumb.click();
  page.once('dialog', (dijalog) => dijalog.accept());
  const odjavaKlik = page
    .getByRole('menu', { name: 'Profil i račun' })
    .getByRole('menuitem', { name: 'Odjavi se' })
    .click();
  await stigla;
  await odjavaKlik;

  const druga = await context.newPage();
  await druga.goto('/prijava');
  await druga.getByLabel('Email').fill(drugi.email);
  await druga.getByLabel('Lozinka').fill('lozinka123');
  await druga.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(druga).toHaveURL('/');
  const novijiToken = await druga.evaluate(() =>
    localStorage.getItem('kaladont_sesijski_token'),
  );
  expect(novijiToken).toMatch(/^sesija\./);

  otpusti();
  await expect
    .poll(() =>
      page.evaluate(() => localStorage.getItem('kaladont_sesijski_token')),
    )
    .toBe(novijiToken);
  const profil = await page.request.get('/api/profil', {
    headers: { authorization: `Bearer ${novijiToken}` },
  });
  expect(await profil.json()).toMatchObject({ igracId: drugi.igracId });
  await druga.close();
});

test('stranica privatnosti prikazuje GDPR kontakt i postupak brisanja', async ({ page }) => {
  await page.goto('/privatnost');
  await expect(page.getByRole('heading', { name: 'Pravila privatnosti' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'info@kaladont.hr' }).first()).toBeVisible();
  await expect(page.getByText(/račun obrisati u Postavkama/)).toBeVisible();
  await expect(page.getByText(/STACK/)).toBeVisible();
});

test('stranica uvjeta prikazuje 16+ i datum objave', async ({ page }) => {
  await page.goto('/uvjeti');
  await expect(page.getByRole('heading', { name: 'Uvjeti korištenja' })).toBeVisible();
  await expect(page.getByText(/najmanje 16 godina/i).first()).toBeVisible();
  await expect(page.getByText(/11\. studenoga 2026/)).toBeVisible();
  await expect(page.getByText(/nemaju javne korisničke profile/i)).toBeVisible();
});

test('email registracija ne kreće dok email nije valjan', async ({ page }) => {
  await page.goto('/registracija');
  const gumb = page.getByRole('button', { name: 'Registriraj se' });
  await expect(gumb).toBeDisabled();
  await expect(page.getByRole('checkbox', { name: /najmanje 16 godina/i })).toHaveCount(0);
  await page.getByLabel('Email', { exact: true }).fill('nevaljano');
  await expect(gumb).toBeDisabled();
  await page.getByLabel('Email', { exact: true }).fill(`valjan-${Date.now()}@example.com`);
  await expect(gumb).toBeEnabled();
  await expect(page).toHaveURL('/registracija');
});

test('isključene capability zastavice vraćaju legacy registraciju i skrivaju Google', async ({
  page,
}) => {
  await page.route('**/api/racuni/auth-konfiguracija', async (ruta) => {
    await ruta.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'cache-control': 'no-store' },
      body: JSON.stringify({
        ok: true,
        emailOnboardingOmogucen: false,
        googleAuthOmogucen: false,
        googleNovaRegistracijaOmogucena: false,
      }),
    });
  });

  await page.goto('/registracija');
  await expect(page.getByPlaceholder('Tvoj nadimak')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nastavi s Googleom' })).toHaveCount(0);

  await page.goto('/prijava');
  await expect(page.getByLabel('Email')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nastavi s Googleom' })).toHaveCount(0);
});

test('aktivan onboarding ne dopušta legacy API zaobilazak', async ({ page }) => {
  const odgovor = await page.request.post('/api/racuni/registracija', {
    data: { legacy: true },
  });
  expect(odgovor.status()).toBe(409);
  expect(await odgovor.json()).toMatchObject({
    kod: 'NOVI_TOK_REGISTRACIJE_POTREBAN',
  });
});

test('gost ulazi u red bez dijaloga Uvjeta', async ({ page }) => {
  await page.goto('/red');
  await expect(page.getByRole('dialog', { name: /16 godina/i })).toHaveCount(0);
  await expect(page).toHaveURL(/\/red/);
});

test('izbornik uvjeta i privatnosti vodi na pravne stranice', async ({ page }) => {
  await page.goto('/');

  const footer = page.locator('.landing-footer');
  await expect(footer.getByRole('link', { name: 'Uvjeti' })).toHaveAttribute('href', '/uvjeti');
  await expect(footer.getByRole('link', { name: 'Privatnost' })).toHaveAttribute(
    'href',
    '/privatnost',
  );
});

test('prijava s krivom lozinkom prikazuje grešku', async ({ page }) => {
  await page.goto('/prijava');
  await page.getByLabel('Email').fill(`ne-postoji-${Date.now()}@example.com`);
  await page.getByLabel('Lozinka').fill('kriva-lozinka');
  await page.getByRole('button', { name: /prijavi se/i }).click();

  await expect(page.getByRole('alert')).toBeVisible();
});

test('prijava nepotvrđenog legacy računa ne zamjenjuje ga aktivnim pending tokom', async ({ page }) => {
  const racun = await stvoriE2ERegistriraniRacun(page, {
    email: `legacy-nepotvrden-${Date.now()}@example.com`,
    emailPotvrdjen: false,
  });
  await page.goto('/registracija');
  await page.getByLabel('Email', { exact: true }).fill(
    `novi-pending-${Date.now()}@example.com`,
  );
  await page.getByRole('button', { name: 'Registriraj se' }).click();
  await expect(page).toHaveURL('/potvrdi-email');

  await page.goto('/prijava');
  await page.getByLabel('Email').fill(racun.email);
  await page.getByLabel('Lozinka').fill('lozinka123');
  await page.getByRole('button', { name: 'Prijavi se' }).click();

  await expect(page).toHaveURL('/potvrdi-email');
  await expect(page.getByText(racun.email, { exact: true })).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Ponovno pošalji potvrdu' }),
  ).toBeVisible();
});

test('zakašnjeli HTTP login ne prepisuje noviji identitet druge kartice', async ({
  context,
  page,
}) => {
  const lozinka = 'lozinka123';
  const prvi = await stvoriE2ERegistriraniRacun(page, {
    email: `zaka-kartica-a-${Date.now()}@example.com`,
    lozinka,
  });
  const drugi = await stvoriE2ERegistriraniRacun(page, {
    email: `zaka-kartica-b-${Date.now()}@example.com`,
    lozinka,
  });
  let otpustiOdgovor!: () => void;
  const cekanjeNaOtpustanje = new Promise<void>((resolve) => {
    otpustiOdgovor = resolve;
  });
  let prijavaStigla!: () => void;
  const prijavaJeStigla = new Promise<void>((resolve) => {
    prijavaStigla = resolve;
  });
  await page.route('**/api/racuni/prijava', async (ruta) => {
    const tijelo = ruta.request().postDataJSON() as { email?: string };
    if (tijelo.email !== prvi.email) {
      await ruta.continue();
      return;
    }
    prijavaStigla();
    const odgovor = await ruta.fetch();
    await cekanjeNaOtpustanje;
    await ruta.fulfill({ response: odgovor });
  });

  await page.goto('/prijava');
  await page.getByLabel('Email').fill(prvi.email);
  await page.getByLabel('Lozinka').fill(lozinka);
  await page.getByRole('button', { name: 'Prijavi se' }).click();
  await prijavaJeStigla;

  const druga = await context.newPage();
  await druga.goto('/prijava');
  await druga.getByLabel('Email').fill(drugi.email);
  await druga.getByLabel('Lozinka').fill(lozinka);
  await druga.getByRole('button', { name: 'Prijavi se' }).click();
  await expect(druga).toHaveURL('/');
  const novijiToken = await druga.evaluate(() => localStorage.getItem('kaladont_sesijski_token'));
  expect(novijiToken).toMatch(/^sesija\./);

  const opozivZakasnjeleSesije = page.waitForResponse(
    (odgovor) =>
      odgovor.url().includes('/api/racuni/sesija/opozovi-zastarjelu')
      && odgovor.request().method() === 'POST',
  );
  otpustiOdgovor();
  expect((await opozivZakasnjeleSesije).ok()).toBe(true);
  await expect(
    page.getByRole('heading', {
      name: 'Identitet je promijenjen u drugoj kartici',
    }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kaladont_sesijski_token'))).toBe(
    novijiToken,
  );
  const kolacicProfil = await page.request.get('/api/profil');
  if (kolacicProfil.status() === 200) {
    expect(await kolacicProfil.json()).toMatchObject({
      igracId: drugi.igracId,
    });
  } else {
    expect(kolacicProfil.status()).toBe(401);
  }
  await druga.close();
});

test('poznati Google subject prijavljuje račun kroz HttpOnly handoff', async ({ page }) => {
  const email = `google-known-${Date.now()}@gmail.com`;
  const subject = `google-known-${Date.now()}`;
  const racun = await stvoriE2ERegistriraniRacun(page, {
    email,
    googleSubject: subject,
  });
  await presretniGooglePovratak(page, {
    claims: {
      sub: subject,
      email,
      email_verified: true,
    },
  });

  await page.goto('/prijava?nastavak=/postavke');
  const handoffOdgovor = page.waitForResponse(
    (odgovor) =>
      odgovor.url().includes('/api/racuni/auth/handoff')
      && odgovor.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Nastavi s Googleom' }).click();
  expect((await handoffOdgovor).ok()).toBe(true);

  await expect(page).toHaveURL('/profil?tab=postavke#pregled');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_sesijski_token')))
    .toMatch(/^sesija\./);
  const profil = await page.request.get('/api/profil', {
    headers: {
      authorization: `Bearer ${await page.evaluate(() =>
        localStorage.getItem('kaladont_sesijski_token'),
      )}`,
    },
  });
  expect(await profil.json()).toMatchObject({ igracId: racun.igracId });
  expect(new URL(page.url()).searchParams.has('nastavak')).toBe(false);
});

test('postavke eksplicitno povezuju Google uz trenutnu lozinku', async ({ page }) => {
  const email = `google-link-${Date.now()}@gmail.com`;
  const racun = await stvoriE2ERegistriraniRacun(page, { email });
  await presretniGooglePovratak(page, {
    claims: {
      sub: `google-link-${Date.now()}`,
      email,
      email_verified: true,
      auth_time: Math.floor(Date.now() / 1000),
    },
  });
  await page.goto('/');
  await page.evaluate((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
    localStorage.removeItem('kaladont_gost_token');
  }, racun.sesijskiToken);
  await page.goto('/postavke');

  await expect(
    page.getByRole('heading', { name: 'Promjena lozinke' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Poveži Google račun' }).click();
  await expect(
    page.getByRole('heading', {
      name: 'Potvrdi povezivanje Google računa',
    }),
  ).toBeVisible();
  await page.getByLabel('Trenutna lozinka').fill('lozinka123');
  await page
    .getByRole('button', { name: 'Potvrdi i poveži Google račun' })
    .click();

  await expect(page).toHaveURL('/profil?tab=postavke#pregled');
  await expect(
    page.getByText('Google račun je povezan s ovim Kaladont profilom.'),
  ).toBeVisible();
  const noviToken = await page.evaluate(() =>
    localStorage.getItem('kaladont_sesijski_token'),
  );
  expect(noviToken).toBeTruthy();
  const profil = await page.request.get('/api/profil', {
    headers: { authorization: `Bearer ${noviToken}` },
  });
  expect(await profil.json()).toMatchObject({
    autentikacija: {
      imaLozinku: true,
      googlePovezan: true,
      nedavnaGoogleProvjera: true,
    },
  });
});

test('Google-only postavke ne traže nepostojeću lozinku', async ({ page }) => {
  const racun = await stvoriE2ERegistriraniRacun(page, {
    googleSubject: `google-only-${Date.now()}`,
    googleOnly: true,
    nedavnaGoogleProvjera: true,
  });
  await page.goto('/');
  await page.evaluate((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
    localStorage.removeItem('kaladont_gost_token');
  }, racun.sesijskiToken);
  await page.goto('/postavke');

  await expect(
    page.getByRole('heading', { name: 'Dodaj lokalnu lozinku' }),
  ).toBeVisible();
  await expect(
    page.getByLabel('Trenutna lozinka (za potvrdu)'),
  ).toHaveCount(0);
  await page.getByLabel('Nova lozinka (min. 8 znakova)').fill('lokalna-lozinka123');
  await page.getByRole('button', { name: 'Dodaj lozinku' }).click();
  await expect(
    page.getByText('Lokalna lozinka uspješno dodana.'),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Promjena lozinke' }),
  ).toBeVisible();

  const profil = await page.request.get('/api/profil', {
    headers: { authorization: `Bearer ${racun.sesijskiToken}` },
  });
  expect(await profil.json()).toMatchObject({
    autentikacija: {
      imaLozinku: true,
      googlePovezan: true,
      nedavnaGoogleProvjera: true,
    },
  });
});

test('promjena emaila ostaje na potvrdi i može provjeriti cooldown', async ({ page }) => {
  const racun = await stvoriE2ERegistriraniRacun(page);
  await page.goto('/');
  await page.evaluate((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
    localStorage.removeItem('kaladont_gost_token');
  }, racun.sesijskiToken);
  await page.goto('/profil?tab=postavke#postavke');

  const emailSekcija = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Promjena email adrese' }) });
  const noviEmail = `promjena-${Date.now()}@example.com`;
  await emailSekcija.getByLabel('Novi email').fill(noviEmail);
  await emailSekcija
    .getByLabel('Trenutna lozinka (za potvrdu)')
    .fill('lozinka123');
  await emailSekcija
    .getByRole('button', { name: 'Promijeni email' })
    .click();

  await expect(page).toHaveURL('/potvrdi-email');
  await expect(page.getByText(noviEmail, { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Ponovno pošalji potvrdu' })
    .click();
  await expect(page).toHaveURL('/potvrdi-email');
  await expect(page.getByRole('alert')).toContainText(
    'Ponovno slanje bit će dostupno',
  );
});

test('novi Gmail korisnik završava zajedničku registraciju', async ({ page }) => {
  const email = `google-new-${Date.now()}@gmail.com`;
  await presretniGooglePovratak(page, {
    claims: {
      sub: `google-new-${Date.now()}`,
      email,
      email_verified: true,
      auth_time: Math.floor(Date.now() / 1000),
    },
  });

  await page.goto('/registracija');
  const google = page.getByRole('button', { name: 'Nastavi s Googleom' });
  const kutija = await google.boundingBox();
  expect(kutija?.width).toBeGreaterThanOrEqual(44);
  expect(kutija?.height).toBeGreaterThanOrEqual(44);
  await expect(google).toBeEnabled();
  await google.click();
  await expect(page).toHaveURL('/dovrsi-registraciju');
  await expect(page.getByRole('checkbox', { name: /najmanje 16 godina/i })).toBeVisible();
  await page.getByLabel('Tvoj nadimak').fill(jedinstveniNadimak('Ggl'));
  await expect(page.getByText('Nadimak je dostupan.')).toBeVisible({
    timeout: 10_000,
  });
  const zavrsiGoogle = page.getByRole('button', { name: 'Završi registraciju' });
  await expect(zavrsiGoogle).toBeDisabled();
  await page.getByRole('checkbox', { name: /najmanje 16 godina/i }).check();
  await page.getByRole('checkbox', { name: /Uvjete korištenja/i }).check();
  await expect(zavrsiGoogle).toBeEnabled();
  await zavrsiGoogle.click();
  await expect(page).toHaveURL('/');
});

test('nepoznat Google s prijave traži kvačice na dovršetku', async ({ page }) => {
  const email = `google-prijava-${Date.now()}@gmail.com`;
  await presretniGooglePovratak(page, {
    claims: {
      sub: `google-prijava-${Date.now()}`,
      email,
      email_verified: true,
      auth_time: Math.floor(Date.now() / 1000),
    },
  });

  await page.goto('/prijava');
  await page.getByRole('button', { name: 'Nastavi s Googleom' }).click();
  await expect(page).toHaveURL('/dovrsi-registraciju');
  const zavrsi = page.getByRole('button', { name: 'Završi registraciju' });
  await expect(zavrsi).toBeDisabled();
  await page.getByLabel('Tvoj nadimak').fill(jedinstveniNadimak('Gpr'));
  await expect(page.getByText('Nadimak je dostupan.')).toBeVisible({
    timeout: 10_000,
  });
  await expect(zavrsi).toBeDisabled();
  await page.getByRole('checkbox', { name: /najmanje 16 godina/i }).check();
  await page.getByRole('checkbox', { name: /Uvjete korištenja/i }).check();
  await expect(zavrsi).toBeEnabled();
  await zavrsi.click();
  await expect(page).toHaveURL('/');
});

test('vanjski Google email čeka dodatnu potvrdu prije finisha', async ({ page }) => {
  const email = `google-external-${Date.now()}@primjer.net`;
  await presretniGooglePovratak(page, {
    claims: {
      sub: `google-external-${Date.now()}`,
      email,
      email_verified: true,
      auth_time: Math.floor(Date.now() / 1000),
    },
  });

  await page.goto('/registracija');
  await page.getByRole('button', { name: 'Nastavi s Googleom' }).click();
  await expect(page).toHaveURL('/potvrdi-email');
  await expect(page.getByText(/^g\*\*\*@p\*\*\*\.net$/)).toBeVisible();

  const token = await tokenPosljednjePotvrde(page, email);
  await page.goto(`/potvrda-registracije?token=${encodeURIComponent(token)}`);
  await page.getByRole('button', { name: 'Potvrdi email i nastavi' }).click();
  await expect(page).toHaveURL('/dovrsi-registraciju');
});

test('Google email konflikt ne povezuje račun automatski, a odustajanje čuva gosta', async ({
  page,
}) => {
  const email = `google-collision-${Date.now()}@gmail.com`;
  await stvoriE2ERegistriraniRacun(page, { email });
  await presretniGooglePovratak(page, {
    claims: {
      sub: `google-collision-${Date.now()}`,
      email,
      email_verified: true,
    },
  });

  await page.goto('/prijava');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_gost_token')))
    .toMatch(/^gost\./);
  const gostToken = await page.evaluate(() => localStorage.getItem('kaladont_gost_token'));
  await page.getByRole('button', { name: 'Nastavi s Googleom' }).click();
  await expect(page).toHaveURL('/autentikacija/google');
  await expect(
    page.getByRole('heading', { name: 'Ovaj email već ima Kaladont račun' }),
  ).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kaladont_gost_token'))).toBe(gostToken);

  await page.unroute('**/authorize**');
  await presretniGooglePovratak(page, { otkazan: true });
  await page.goto('/prijava');
  const gostPrijeOdustajanja = await page.evaluate(() =>
    localStorage.getItem('kaladont_gost_token'),
  );
  await page.getByRole('button', { name: 'Nastavi s Googleom' }).click();
  await expect(page.getByRole('heading', { name: 'Google prijava nije dovršena' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('kaladont_gost_token'))).toBe(
    gostPrijeOdustajanja,
  );
});

test('zaboravljena lozinka skriva postojanje računa i nudi registraciju', async ({ page }) => {
  await page.goto('/zaboravljena-lozinka');
  await page.getByLabel('Email').fill(`ne-postoji-${Date.now()}@example.com`);
  await page.getByRole('button', { name: 'Pošalji upute' }).click();

  await expect(
    page.getByText('Ako račun postoji, poslali smo upute na unesenu email adresu.'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Registriraj se' })).toBeVisible();
});

test('lozinka se može prikazati, a nevaljani reset link se odbija', async ({ page }) => {
  await page.goto('/prijava');
  const lozinka = page.locator('input[type="password"]');
  await lozinka.fill('vidljiva-lozinka');
  await page.locator('.vidljivost').click();
  await expect(page.locator('input[type="text"]')).toHaveValue('vidljiva-lozinka');

  await page.goto('/racuni/resetiraj-lozinku');
  await expect(page.getByRole('alert')).toHaveText('Poveznica za reset nije ispravna.');
});

test('zakašnjeli 401 iz druge kartice ne briše noviji registrirani token', async ({
  context,
  page,
}) => {
  const email = `auth-race-${Date.now()}@example.com`;
  const lozinka = 'lozinka123';
  await stvoriE2ERegistriraniRacun(page, {
    email,
    lozinka,
    nadimak: jedinstveniNadimak('Race'),
  });

  await page.goto('/');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_gost_token')))
    .toMatch(/^gost\./);

  let otpusti401!: () => void;
  const cekanje401 = new Promise<void>((resolve) => {
    otpusti401 = resolve;
  });
  let kasniZahtjev!: () => void;
  const kasniZahtjevStigao = new Promise<void>((resolve) => {
    kasniZahtjev = resolve;
  });
  let brojZahtjeva = 0;
  let bearerStari: string | null = null;
  await page.route('**/api/naslovnica/sazetak', async (ruta) => {
    brojZahtjeva += 1;
    if (brojZahtjeva === 1) {
      bearerStari = ruta.request().headers().authorization ?? null;
      kasniZahtjev();
      await cekanje401;
      await ruta.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({ ok: false, greska: 'Sesija je istekla.' }),
      });
      return;
    }
    await ruta.continue();
  });

  await page.evaluate(() => {
    window.dispatchEvent(new CustomEvent('kaladont:identitet-promijenjen'));
  });
  await kasniZahtjevStigao;
  expect(bearerStari).toMatch(/^Bearer gost\./);

  const druga = await context.newPage();
  await druga.goto('/prijava');
  await druga.getByLabel('Email').fill(email);
  await druga.getByLabel('Lozinka').fill(lozinka);
  await druga.getByRole('button', { name: /prijavi se/i }).click();
  await expect(druga).toHaveURL('/');
  await expect
    .poll(() => druga.evaluate(() => localStorage.getItem('kaladont_sesijski_token')))
    .toMatch(/^sesija\./);
  const noviToken = await druga.evaluate(() => localStorage.getItem('kaladont_sesijski_token'));
  await expect(
    page.getByText(
      'Prijava je promijenjena u drugoj kartici. Osvježi ovu stranicu prije nastavka.',
    ),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', {
      name: 'Identitet je promijenjen u drugoj kartici',
    }),
  ).toBeVisible();
  await expect(page.getByRole('banner')).toHaveCount(0);

  otpusti401();
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );
  expect(brojZahtjeva).toBe(1);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_sesijski_token')))
    .toBe(noviToken);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_gost_token')))
    .toBeNull();
  await druga.close();
});

test('Socket.IO bootstrap čeka stvaranje prvog gost tokena', async ({ page }) => {
  let otpustiGostSesiju!: () => void;
  const cekanjeGostSesije = new Promise<void>((resolve) => {
    otpustiGostSesiju = resolve;
  });
  let zahtjevStigao!: () => void;
  const zahtjevGostSesije = new Promise<void>((resolve) => {
    zahtjevStigao = resolve;
  });
  await page.route('**/api/racuni/gost-sesija', async (ruta) => {
    zahtjevStigao();
    await cekanjeGostSesije;
    await ruta.continue();
  });

  await page.goto('/soba/kreiraj', { waitUntil: 'domcontentloaded' });
  await zahtjevGostSesije;
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_gost_token')))
    .toBeNull();

  otpustiGostSesiju();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('kaladont_gost_token')))
    .toMatch(/^gost\./);
  await page.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
  await expect(page).toHaveURL(/\/soba\/[A-Z0-9]{6}$/);
});
