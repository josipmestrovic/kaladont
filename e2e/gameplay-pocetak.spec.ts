import { expect, test, type Page } from '@playwright/test';
import { otvoriZagrijavanjeKorak1 } from './pomocnici/naslovnica.js';

/** Odgodi idiNaPartiju.goto dok test ne resolvea hanging promise. */
async function postaviOdgodeniGoto(page: Page) {
  await page.evaluate(async () => {
    const mod = await import('/src/lib/navigacija-partija.ts');
    let resolveGoto!: () => void;
    const hanging = new Promise<void>((resolve) => {
      resolveGoto = resolve;
    });
    (
      window as unknown as {
        __kaladontResolveGoto?: () => void;
      }
    ).__kaladontResolveGoto = () => resolveGoto();
    mod.postaviNavigacijaOvisnostiZaTestove({
      goto: async () => hanging,
      preloadCode: async () => undefined,
    });
  });
}

async function skiniOdgodeniGotoINavigiraj(page: Page, partijaId?: string) {
  await page.evaluate(async (cid) => {
    const w = window as unknown as { __kaladontResolveGoto?: () => void };
    w.__kaladontResolveGoto?.();
    const mod = await import('/src/lib/navigacija-partija.ts');
    mod.postaviNavigacijaOvisnostiZaTestove(null);
    // Hanging goto je već označio isti ID kao gotovo — oslobodi za pravi SvelteKit goto.
    mod.oslobodiNavigacijuPartije();
    const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
    const id = cid || dohvatiStanjeIgre().partijaId;
    if (id) {
      mod.idiNaPartiju(id, {
        izvor: 'e2e_odgodjeni_goto',
        replaceState: Boolean(cid),
      });
    }
  }, partijaId);
}

test('Trening: pending na /trening bez punog /zagrijavanje; odgođeni goto drži pending', async ({
  page,
}) => {
  const setup = await otvoriZagrijavanjeKorak1(page);
  await postaviOdgodeniGoto(page);

  await setup.getByTestId('trening-zapocni').click();
  await expect(page.getByTestId('trening-pending')).toBeVisible({ timeout: 10_000 });
  await expect(page).toHaveURL(/\/trening$/);
  await expect(page).not.toHaveURL(/\/zagrijavanje/);
  await expect(page.getByTestId('trening-zapocni')).toHaveCount(0);

  await skiniOdgodeniGotoINavigiraj(page);
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
  await expect(page.getByTestId('pocetno-odbrojavanje')).toBeVisible({ timeout: 15_000 });
});

test('Legacy /zagrijavanje: kompaktan pending, bez punog međuekrana savjeta', async ({ page }) => {
  await page.goto('/zagrijavanje?pravila=klasicni&botovi=1&profil=iskusni');
  await expect(page.getByTestId('zagrijavanje-pending')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Korisne informacije' })).toHaveCount(0);
  await expect(page.getByText(/Ovo je trening\. XP/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/partija\/[0-9a-f-]+$/, { timeout: 20_000 });
});

test('Brza igra: nakon isteka odbrojavanja Ulazak u igru, ne Čekamo još', async ({ page }) => {
  const mod = 'tri_igraca' as const;
  await page.goto('/red?mod=tri_igraca&pravila=klasicni');
  await expect(page.locator('.mjesta li.moje-sjedalo')).toHaveCount(1);

  await page.evaluate(async (nacin) => {
    const nav = await import('/src/lib/navigacija-partija.ts');
    let resolveGoto!: () => void;
    const hanging = new Promise<void>((resolve) => {
      resolveGoto = resolve;
    });
    (
      window as unknown as {
        __kaladontResolveGoto?: () => void;
      }
    ).__kaladontResolveGoto = () => resolveGoto();
    nav.postaviNavigacijaOvisnostiZaTestove({
      goto: async () => hanging,
      preloadCode: async () => undefined,
    });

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
    socket.emitEvent([
      'partija:pocetak',
      {
        partijaId: 'test-prijelaz-red-odgoda',
        mojIgracId: stanje.mojIgracId,
        mod: nacin,
        kontekst: 'javna',
        pocetakIso: new Date(Date.now() + 900).toISOString(),
        sjedala: lobbyMjesta,
      },
    ]);
  }, mod);

  await expect(page.getByTestId('red-prijelaz-partija')).toBeVisible({ timeout: 5_000 });
  await expect(page.getByRole('heading', { name: /Čekamo još/ })).toHaveCount(0);

  await skiniOdgodeniGotoINavigiraj(page, 'test-prijelaz-red-odgoda');
  await expect(page).toHaveURL(/\/partija\/test-prijelaz-red-odgoda$/, { timeout: 10_000 });
});
