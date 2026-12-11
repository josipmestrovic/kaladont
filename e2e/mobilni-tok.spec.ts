import { expect, test } from '@playwright/test';
import {
  cekajIgracaNaPotezu,
  cekajIstuPartiju,
  dodajIgrace,
  pokreniPrivatnuPartiju,
  udjiUJavniRed,
  zatvoriIgrace,
  type E2EIgrac,
} from './pomocnici/igraci.js';
import { stvoriE2ERegistriraniRacun } from './pomocnici/registrirani-racun.js';

// Sintetički prikaz geometrije (injektirano stanje); stvarni Troboj tok je zaseban test.
for (const brojSjedala of [2, 3, 4, 8]) {
  test(`mobilni unos prati tipkovnicu za ${brojSjedala} sjedala`, async ({ browser }, podaciTesta) => {
    test.setTimeout(60_000);
    const igraci = await dodajIgrace(browser, 3);
    const stranica = igraci[0]!.stranica;
    try {
      await stranica.setViewportSize({ width: 390, height: 844 });
      await stranica.addInitScript(() => {
        const viewport = Object.assign(new EventTarget(), {
          width: innerWidth, height: innerHeight, offsetTop: 0, offsetLeft: 0, scale: 1,
        });
        Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
      });
      await udjiUJavniRed(igraci);
      await cekajIstuPartiju(igraci);
      await stranica.evaluate(async (broj) => {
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
        if (!stanje || typeof prozor.__KALADONT_E2E_EMIT__ !== 'function') {
          throw new Error('Nema E2E kuke stanja');
        }
        const sjedalo = stanje.sjedala.find((igrac: { igracId: string }) => igrac.igracId === stanje.mojIgracId);
        const lokalna = stanje.verzijaStanja ?? 0;
        prozor.__KALADONT_E2E_EMIT__('partija:stanje', {
          ...JSON.parse(JSON.stringify(stanje)),
          partijaId: stanje.partijaId,
          mojIgracId: stanje.mojIgracId,
          turnToken: stanje.turnToken ?? 'e2e-sinteticki-potez',
          sjedala: Array.from({ length: broj }, (_, indeks) => ({ ...sjedalo, igracId: indeks === 0 ? stanje.mojIgracId : `protivnik-${indeks}`, nadimak: `Igrac${indeks}` })),
          naPotezuId: stanje.mojIgracId, jePrivatna: broj === 8, sustavBiraRijec: false,
          timerAktivan: false,
          zadnjaRijec: 'prepoznavanje', zadnjaRijecIgracId: 'protivnik-1', zadnjaRijecVrsta: 'rijec',
          trazenaSlova: 'ča',
          // Bez tajmera → X predaje vidljiv na MobilniUnosu.
          trajanjePotezaSek: 0,
          istekPotezaIso: '',
          eliminacije: [],
          statusSpremanja: 'nije_zavrsena',
          faza: 'obican_potez',
          fazaPocetka: null,
          runda: 1,
          // #142: visoka verzija da živi server ne pregazi sintetički red.
          verzijaStanja: Math.max(lokalna + 1, 90_000),
        });
      }, brojSjedala);

      const host = stranica.locator('.mobilni-gameplay-host--aktivan');
      const mobilniUnos = stranica.getByTestId('mobilni-unos');
      const unos = mobilniUnos.getByRole('textbox', { name: 'Dovrši riječ na ČA' });
      const posalji = mobilniUnos.getByRole('button', { name: 'Pošalji', exact: true });

      await expect(host).toBeVisible();
      await expect(mobilniUnos).toBeVisible();
      await expect(unos).toBeVisible();
      await expect(unos).toHaveAttribute('inputmode', 'none');
      await expect(stranica.getByTestId('kaladont-tipkovnica')).toBeVisible();
      await expect(stranica.locator('.zona-poteza')).toHaveCount(0);
      await expect(stranica.getByTestId('postavka-autofokus-poteza')).toHaveCount(0);
      await expect(unos).toHaveAttribute('autocapitalize', 'none');
      await expect(unos).toHaveAttribute('autocorrect', 'off');
      await expect(unos).toHaveAttribute('spellcheck', 'true');
      await expect(posalji).toBeVisible();
      // Stabilnost: isti input čvor kroz VV/potez (nema remounta).
      await unos.evaluate((el) => {
        (el as HTMLInputElement).dataset.stabilnost = 'ok';
      });

      await unos.fill('ŠAČĆŽĐ');
      await expect(stranica.getByTestId('mobilni-prefiks')).toHaveText('ča');
      await expect(unos).toHaveValue('šačćžđ');
      if (brojSjedala === 2) {
        await expect(unos).toHaveCSS('text-transform', 'uppercase');
        const prikazUnosa = await unos.evaluate((el) => {
          const polje = el as HTMLInputElement;
          const stil = getComputedStyle(polje);
          const token = getComputedStyle(document.documentElement)
            .getPropertyValue('--razmak-slova-rijeci')
            .trim();
          const font = parseFloat(stil.fontSize);
          const razmak = parseFloat(stil.letterSpacing);
          const linija = parseFloat(stil.lineHeight);
          const visina = polje.getBoundingClientRect().height;
          const padding = parseFloat(stil.paddingTop) + parseFloat(stil.paddingBottom);
          const obrub = parseFloat(stil.borderTopWidth) + parseFloat(stil.borderBottomWidth);
          return {
            token,
            transform: stil.textTransform,
            razmakBlizu: Math.abs(razmak - parseFloat(token) * font) < 0.35,
            kvaciceStaju: visina - padding - obrub + 0.5 >= linija,
            vrijednost: polje.value,
          };
        });
        expect(prikazUnosa.token).toBe('0.09em');
        expect(prikazUnosa.transform).toBe('uppercase');
        expect(prikazUnosa.razmakBlizu).toBe(true);
        expect(prikazUnosa.kvaciceStaju).toBe(true);
        expect(prikazUnosa.vrijednost).toBe('šačćžđ');
        expect(prikazUnosa.vrijednost).toContain('č');
        expect(prikazUnosa.vrijednost).toContain('ć');

        await unos.evaluate((el) => (el as HTMLInputElement).setSelectionRange(3, 3));
        await stranica.getByTestId('tipka-backspace').evaluate((el) => {
          (el as HTMLButtonElement).click();
        });
        await expect(unos).toHaveValue('šaćžđ');
        await expect.poll(async () => unos.evaluate((el) => (el as HTMLInputElement).selectionStart)).toBe(2);
        await unos.fill('ŠAČĆŽĐ');
        await expect(unos).toHaveValue('šačćžđ');
      }
      // IME: compositionstart obavezan za MobilniUnos (inače compositionend odbaci residual).
      await unos.evaluate((element) => {
        element.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        element.value = 'čaŽ';
        element.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
      });
      await expect(unos).toHaveValue('čaŽ');
      await unos.evaluate((element) => {
        element.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'Ž' }));
      });
      await expect(unos).toHaveValue('čaž');
      await unos.fill('ŠAČĆŽĐ');
      await unos.evaluate((element) => { element.dataset.provjera = 'isti-input'; element.setSelectionRange(2, 2); });

      // VV → CSS var(--mg-usable-height) na hostu; Enter ostaje unutar hosta.
      for (const geometrija of [{ height: 320, offsetTop: 0 }, { height: 260, offsetTop: 75 }, { height: 420, offsetTop: 15 }]) {
        await stranica.evaluate((dimenzije) => {
          Object.assign(window.visualViewport!, { ...dimenzije, width: innerWidth, scale: 1 });
          window.visualViewport!.dispatchEvent(new Event('resize'));
          window.visualViewport!.dispatchEvent(new Event('scroll'));
        }, geometrija);
        await expect.poll(async () => {
          return stranica.evaluate((g) => {
            const el = document.querySelector('.mobilni-gameplay-host--aktivan') as HTMLElement | null;
            if (!el) return false;
            const usable = parseFloat(el.style.getPropertyValue('--mg-usable-height'));
            const offset = parseFloat(el.style.getPropertyValue('--mg-vv-offset-top'));
            if (!Number.isFinite(usable) || !Number.isFinite(offset)) return false;
            const hostTop = el.getBoundingClientRect().top;
            const ocekivano = Math.max(0, g.offsetTop + g.height - hostTop);
            return Math.abs(usable - ocekivano) <= 2 && Math.abs(offset - g.offsetTop) <= 1;
          }, geometrija);
        }).toBe(true);
        // Host ostaje unutar VisualViewport (layout koordinate).
        const granice = await stranica.evaluate((g) => {
          const el = document.querySelector('.mobilni-gameplay-host--aktivan') as HTMLElement | null;
          if (!el) return null;
          const box = el.getBoundingClientRect();
          return {
            hostBottom: box.y + box.height,
            vvBottom: g.offsetTop + g.height,
          };
        }, geometrija);
        expect(granice).toBeTruthy();
        expect(granice!.hostBottom).toBeLessThanOrEqual(granice!.vvBottom + 2);
        await unos.scrollIntoViewIfNeeded();
        await expect(unos).toHaveAttribute('data-provjera', 'isti-input');
        await expect(unos).toHaveAttribute('data-stabilnost', 'ok');
        expect(await unos.evaluate((element) => element.selectionStart)).toBe(2);
      }

      // Odgođeni VV resize i dalje osvježava CSS varijable.
      await stranica.evaluate(async () => {
        Object.assign(window.visualViewport!, { height: 390, width: innerWidth, offsetTop: 20, offsetLeft: 0 });
        await new Promise((r) => setTimeout(r, 120));
        window.visualViewport!.dispatchEvent(new Event('resize'));
        window.visualViewport!.dispatchEvent(new Event('scroll'));
      });
      await expect.poll(async () => {
        return stranica.evaluate(() => {
          const el = document.querySelector('.mobilni-gameplay-host--aktivan') as HTMLElement | null;
          if (!el) return false;
          const usable = parseFloat(el.style.getPropertyValue('--mg-usable-height'));
          const offset = parseFloat(el.style.getPropertyValue('--mg-vv-offset-top'));
          const hostTop = el.getBoundingClientRect().top;
          const ocekivano = Math.max(0, 20 + 390 - hostTop);
          return Math.abs(usable - ocekivano) <= 2 && Math.abs(offset - 20) <= 1;
        });
      }).toBe(true);

      // Odbijanje: korelirani ACK iz emit payloada + sticky (C04).
      await stranica.evaluate(async () => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        const izvorno = socket.emit;
        socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
          if (dogadaj === 'potez:rijec') {
            const payload = argumenti[0] as {
              partijaId: string;
              requestId: string;
              turnToken: string;
              rijec?: string;
            };
            (window as Window & { __E2E_POSLANA_RIJEC__?: string }).__E2E_POSLANA_RIJEC__ =
              payload.rijec;
            const ack = argumenti[argumenti.length - 1];
            if (typeof ack === 'function') {
              (ack as (e: Error | null, p?: unknown) => void)(null, {
                partijaId: payload.partijaId,
                requestId: payload.requestId,
                turnToken: payload.turnToken,
                ishod: 'odbijen',
                kod: 'RIJEC_NE_POSTOJI',
                poruka: 'šačćžđda ne postoji u našoj bazi.',
              });
            }
            return socket;
          }
          return izvorno.call(socket, dogadaj, ...argumenti);
        };
        (document.querySelector('form.mobilni-unos') as HTMLFormElement).requestSubmit();
        socket.emit = izvorno;
      });
      const greska = stranica.getByTestId('mobilna-greska-poteza');
      await expect(greska).toBeVisible();
      await expect(greska).toContainText('Riječ ne postoji');
      const prijavi = greska.getByTestId('prijava-odbijene-rijeci');
      await expect(prijavi).toHaveText('Prijavi');
      await prijavi.click();
      await expect(prijavi).toHaveText('Hvala!');
      // #156/#191: odbijanje ne smije maknuti fokus (DOM; tipkovnica = ručni QA).
      await expect(unos).toBeFocused();
      await expect(unos).toHaveAttribute('aria-describedby', 'mobilna-greska-poteza-tekst');
      await expect(unos).toHaveValue('šačćžđ');
      if (brojSjedala === 2) {
        expect(
          await stranica.evaluate(
            () => (window as Window & { __E2E_POSLANA_RIJEC__?: string }).__E2E_POSLANA_RIJEC__,
          ),
        ).toBe('čašačćžđ');
      }
      await expect(unos).toHaveAttribute('data-provjera', 'isti-input');
      await expect(posalji).toBeDisabled();

      // C05: javni red zaključava 3 → kompaktni stol. Sintetička duljina sjedala ne mijenja zaključani broj
      // (5+ layout = e2e/mobilni-stol-c05.spec.ts privatna soba).
      const stol = stranica.getByTestId('mobilni-stol');
      await expect(stol).toBeVisible();
      await expect(stol).toHaveAttribute('data-stupci', '3');
      await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(3);
      await expect(stranica.getByTestId('mobilni-kontekst-rijec')).toHaveCount(0);
      const kontekst = stranica.getByTestId('mobilna-trenutna-rijec');
      await expect(kontekst).toContainText('prepoznavanje');
      if (brojSjedala === 2) {
        const kartica = stranica.locator('.mobilna-trenutna-rijec__rijec');
        await expect(kartica).toHaveCSS('text-transform', 'uppercase');
        await expect(kartica).toHaveCSS('white-space', 'nowrap');
        expect(await kartica.evaluate((el) => el.textContent)).toBe('prepoznavanje');
        const stanjeRijec = await stranica.evaluate(async () => {
          const { dohvatiStanjeIgre } = await import('/src/lib/stanje-igre.svelte.ts');
          return dohvatiStanjeIgre().zadnjaRijec;
        });
        expect(stanjeRijec).toBe('prepoznavanje');
      }
      await stranica.evaluate(async () => {
        const putanja = '/src/lib/stanje-igre.svelte.ts';
        const { dohvatiStanjeIgre } = await import(putanja);
        dohvatiStanjeIgre().zadnjaRijec = 'mir';
      });
      await expect(kontekst).toContainText('mir');
      const dugaRijec = 'č'.repeat(22);
      await stranica.evaluate(async (rijec) => {
        const putanja = '/src/lib/stanje-igre.svelte.ts';
        const { dohvatiStanjeIgre } = await import(putanja);
        dohvatiStanjeIgre().zadnjaRijec = rijec;
      }, dugaRijec);
      await expect(kontekst).toContainText(dugaRijec);
      const jedanRed = await kontekst.locator('.mobilna-trenutna-rijec__rijec').evaluate((el) => {
        const stil = getComputedStyle(el);
        return stil.whiteSpace === 'nowrap' && el.getClientRects().length <= 1;
      });
      expect(jedanRed).toBe(true);

      await stranica.screenshot({ path: podaciTesta.outputPath('mobilni-unos.png') });

      // Skini sticky pa otvori predaju poteza preko X.
      await unos.fill('x');
      await expect(posalji).toBeEnabled();
      await stranica.getByRole('button', { name: 'Ne znam' }).click();
      const dijalog = stranica.getByRole('dialog', { name: 'Predati potez?' });
      await expect(dijalog).toBeVisible();
      const gumbNe = dijalog.getByRole('button', { name: 'Ne', exact: true });
      await expect(gumbNe).toBeVisible();
      // Sigurni početni fokus: „Ne”, ne „Da”.
      await expect(gumbNe).toBeFocused();
      await gumbNe.click();

      await stranica.evaluate(() => {
        Object.assign(window.visualViewport!, { height: innerHeight, width: innerWidth, offsetTop: 0 });
        window.visualViewport!.dispatchEvent(new Event('resize'));
      });
      const historyPrijeBlur = await stranica.evaluate(() => history.length);
      await unos.blur();
      // Blur: MobilniUnos ostaje; blur/focus ne dodaje history entry (#222 C03).
      await expect(mobilniUnos).toBeVisible();
      await expect(unos).toHaveAttribute('data-stabilnost', 'ok');
      expect(await stranica.evaluate(() => history.length)).toBe(historyPrijeBlur);

      // Drugi nastavak — ista sticky-odbijena riječ (čašačćžđ) i dalje blokira Pošalji.
      await unos.fill('ok');
      await expect(posalji).toBeEnabled();
      const poslano = await stranica.evaluate(async () => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        const izvorno = socket.emit;
        let potez: { rijec: string } | null = null;
        socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
          if (dogadaj === 'potez:rijec') { potez = argumenti[0] as { rijec: string }; return socket; }
          return izvorno.call(socket, dogadaj, ...argumenti);
        };
        (document.querySelector('form.mobilni-unos') as HTMLFormElement).requestSubmit();
        socket.emit = izvorno;
        return potez;
      });
      expect(poslano).toMatchObject({ rijec: 'čaok' });
    } finally {
      await zatvoriIgrace(igraci);
    }
  });
}

test('mobilni unos ostaje fokusiran kroz tipku, slanje i tuđi red', async ({ browser }) => {
  test.setTimeout(60_000);
  const igraci = await dodajIgrace(browser, 3);
  const stranica = igraci[0]!.stranica;
  try {
    await stranica.setViewportSize({ width: 390, height: 844 });
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);
    await stranica.evaluate(async () => {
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
      if (!stanje || typeof prozor.__KALADONT_E2E_EMIT__ !== 'function') {
        throw new Error('Nema E2E kuke stanja');
      }
      const sjedalo = stanje.sjedala.find((igrac) => igrac.igracId === stanje.mojIgracId);
      prozor.__KALADONT_E2E_EMIT__('partija:stanje', {
        ...JSON.parse(JSON.stringify(stanje)),
        turnToken: stanje.turnToken ?? 'e2e-fokus-ja',
        sjedala: [
          { ...sjedalo, igracId: stanje.mojIgracId, nadimak: 'Igrac0' },
          { ...sjedalo, igracId: 'protivnik-1', nadimak: 'Igrac1' },
        ],
        naPotezuId: stanje.mojIgracId,
        sustavBiraRijec: false,
        timerAktivan: false,
        zadnjaRijec: 'prepoznavanje',
        zadnjaRijecIgracId: 'protivnik-1',
        zadnjaRijecVrsta: 'rijec',
        trazenaSlova: 'ča',
        trajanjePotezaSek: 0,
        istekPotezaIso: '',
        eliminacije: [],
        statusSpremanja: 'nije_zavrsena',
        faza: 'obican_potez',
        fazaPocetka: null,
        runda: 1,
        verzijaStanja: Math.max(stanje.verzijaStanja ?? 0, 90_000) + 1,
      });
    });

    const unos = stranica.getByTestId('mobilni-unos').getByRole('textbox');
    await expect(unos).toBeVisible();
    await expect(unos).toBeFocused();
    await expect(unos).toHaveAttribute('inputmode', 'none');
    await expect(unos).not.toHaveAttribute('readonly');

    const opcije = stranica.getByRole('button', { name: /^Opcije za / }).first();
    const prijava = stranica.getByRole('menu', { name: 'Prijava igrača' });
    await opcije.click();
    await expect(prijava).toBeVisible();
    await opcije.click();
    await expect(prijava).toBeHidden();
    await expect(unos).toBeFocused();

    const brzePoruke = stranica.getByRole('button', { name: 'Otvori brze poruke' });
    if ((await brzePoruke.count()) > 0) {
      await brzePoruke.click();
      const izbornikPoruka = stranica.getByRole('menu', { name: 'Brze poruke' });
      await expect(izbornikPoruka).toBeVisible();
      await expect(unos).not.toBeFocused();
      await izbornikPoruka.getByRole('menuitem', { name: /Bok/ }).click();
      await expect(izbornikPoruka).toBeHidden();
      await expect(unos).toBeFocused();
    }

    await stranica.getByTestId('tipka-slovo').filter({ hasText: 'K' }).click();
    await expect(unos).toHaveValue(/k$/i);
    await expect(unos).toBeFocused();

    await stranica.getByTestId('mobilni-unos').getByRole('button', { name: 'Pošalji', exact: true }).click({ force: true });
    await expect(unos).toBeFocused();

    await stranica.evaluate(async () => {
      const prozor = window as Window & {
        __KALADONT_E2E_STANJE__?: { verzijaStanja?: number };
        __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
      };
      const stanje = prozor.__KALADONT_E2E_STANJE__;
      if (!stanje || typeof prozor.__KALADONT_E2E_EMIT__ !== 'function') {
        throw new Error('Nema E2E kuke stanja');
      }
      prozor.__KALADONT_E2E_EMIT__('partija:stanje', {
        ...JSON.parse(JSON.stringify(stanje)),
        naPotezuId: 'protivnik-1',
        turnToken: 'e2e-fokus-protivnik',
        trazenaSlova: 'ča',
        verzijaStanja: Math.max(stanje.verzijaStanja ?? 0, 90_000) + 2,
      });
    });

    const forma = stranica.locator('form.mobilni-unos');
    await expect(forma).toHaveClass(/sivo/);
    await expect(stranica.getByText('Čekaš svoj red')).toBeVisible();
    await expect(unos).toBeFocused();
    await expect(unos).toHaveAttribute('readonly', '');
    await expect(unos).toHaveAttribute('aria-disabled', 'true');
    await expect(unos).toHaveAttribute('inputmode', 'none');
    await expect(unos).toHaveValue('');
    await unos.press('a');
    await expect(unos).toHaveValue('');
    await expect(unos).toBeFocused();
    await stranica.getByText('Čekaš svoj red').click({ force: true });
    await expect(unos).toBeFocused();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilni fokus: validacijska poruka ne preklapa riječ ni skakuće unos (#191)', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const igraci = await dodajIgrace(browser, 3);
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
      Object.defineProperty(window, 'visualViewport', { value: viewport, configurable: true });
    });
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    await stranica.evaluate(async () => {
      const prozor = window as Window & {
        __KALADONT_E2E_STANJE__?: {
          sjedala: Array<{ igracId: string }>;
          mojIgracId: string | null;
          partijaId: string | null;
          verzijaStanja?: number;
        };
        __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
      };
      const stanje = prozor.__KALADONT_E2E_STANJE__;
      if (!stanje || typeof prozor.__KALADONT_E2E_EMIT__ !== 'function') {
        throw new Error('Nema E2E kuke stanja');
      }
      const sjedalo = stanje.sjedala.find(
        (igrac: { igracId: string }) => igrac.igracId === stanje.mojIgracId,
      );
      const lokalna = stanje.verzijaStanja ?? 0;
      const sada = new Date().toISOString();
      prozor.__KALADONT_E2E_EMIT__('partija:stanje', {
          ...JSON.parse(JSON.stringify(stanje)),
          sjedala: [
            { ...sjedalo, igracId: stanje.mojIgracId, nadimak: 'Igrac0' },
            { ...sjedalo, igracId: 'protivnik-1', nadimak: 'Igrac1' },
          ],
          naPotezuId: stanje.mojIgracId,
          sustavBiraRijec: false,
          faza: 'obican_potez',
          fazaPocetka: null,
          runda: 1,
          zadnjaRijec: 'arkada',
          zadnjaRijecIgracId: 'protivnik-1',
          zadnjaRijecVrsta: 'rijec',
          trazenaSlova: 'da',
          serverVrijemeIso: sada,
          istekPotezaIso: '',
          trajanjePotezaSek: 0,
          eliminacije: [],
          statusSpremanja: 'nije_zavrsena',
          verzijaStanja: Math.max(lokalna + 1, 90_000),
      });
    });

    const mobilniUnos = stranica.getByTestId('mobilni-unos');
    const unos = mobilniUnos.getByRole('textbox', { name: 'Dovrši riječ na DA' });
    const posalji = mobilniUnos.getByRole('button', { name: 'Pošalji', exact: true });
    const greska = stranica.getByTestId('mobilna-greska-poteza');

    await expect(unos).toBeVisible();
    await expect(unos).toBeFocused();
    await expect(stranica.locator('.zona-poteza')).toHaveCount(0);
    // TODO(C04): mobilni header/timer vizualne tvrdnje — čeka C04/C05 layout.
    await expect(stranica.locator('.mobilni-zaglavlje')).toHaveCount(0);
    await expect(posalji).toBeEnabled();
    // C04 FIX: rezervirani slot postoji; sama greška nije u DOM-u dok nema odbijanja.
    await expect(stranica.getByTestId('mobilna-greska-slot')).toBeVisible();
    await expect(greska).toHaveCount(0);

    const yUnosaPrije = (await unos.boundingBox())!.y;

    await stranica.emulateMedia({ reducedMotion: 'reduce' });
    await unos.fill('vbj');
    await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      const izvorno = socket.emit;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') {
          const payload = argumenti[0] as {
            partijaId: string;
            requestId: string;
            turnToken: string;
          };
          const ack = argumenti[argumenti.length - 1];
          if (typeof ack === 'function') {
            (ack as (e: Error | null, p?: unknown) => void)(null, {
              partijaId: payload.partijaId,
              requestId: payload.requestId,
              turnToken: payload.turnToken,
              ishod: 'odbijen',
              kod: 'RIJEC_NE_POSTOJI',
              poruka: 'davbj ne postoji u našoj bazi.',
            });
          }
          return socket;
        }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
      (document.querySelector('form.mobilni-unos') as HTMLFormElement).requestSubmit();
      socket.emit = izvorno;
    });

    // C04 popup — kratki jezični tekst; sticky i dalje onemogućuje Pošalji.
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('Riječ ne postoji');
    // #281: crta roka ostaje animirana i kad je reduced motion uključen.
    const animacijaCrte = await greska.locator('.mobilna-greska-poteza__progress').evaluate((el) => {
      const stil = getComputedStyle(el);
      return { ime: stil.animationName, trajanje: stil.animationDuration };
    });
    expect(animacijaCrte.ime).not.toBe('none');
    expect(animacijaCrte.ime).toContain('mobilna-greska-progress');
    expect(animacijaCrte.trajanje).not.toBe('0s');
    await stranica.emulateMedia({ reducedMotion: 'no-preference' });
    // Isti sadržaj u drugom zapisu ne skida popup. Provjera je odmah, prije
    // niza tvrdnji koje na WebKitu pojedu 4 s životnog vijeka poruke.
    await unos.evaluate((el) => {
      (el as HTMLInputElement).value = 'VBJ';
      el.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    await expect(greska).toBeVisible();
    await expect(posalji).toBeDisabled();
    await expect(unos).toBeFocused();
    await expect(unos).toHaveAttribute('aria-describedby', 'mobilna-greska-poteza-tekst');
    await expect(posalji).toHaveAttribute('aria-label', 'Pošalji');
    await expect(posalji).not.toHaveText(/Riječ ne postoji/);
    await expect(posalji).toBeDisabled();
    await expect(unos).toHaveValue('vbj');
    await expect(unos).toHaveAttribute('aria-invalid', 'true');

    const yUnosaPoslije = (await unos.boundingBox())!.y;
    // Subpixel / font metrics na android-chrome projekciji (CI 2.06–3.7 px).
    expect(Math.abs(yUnosaPoslije - yUnosaPrije)).toBeLessThanOrEqual(5);

    // Sticky: ista riječ ne prolazi (submit + klik Pošalji).
    const pokusajiIstog = await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      let broj = 0;
      const izvorno = socket.emit;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') {
          broj += 1;
          return socket;
        }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
      const forma = document.querySelector('form.mobilni-unos') as HTMLFormElement;
      forma.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      (
        document.querySelector('[data-testid="mobilni-unos"] button[aria-label="Pošalji"]') as HTMLButtonElement
      ).click();
      socket.emit = izvorno;
      return broj;
    });
    expect(pokusajiIstog).toBe(0);

    await unos.fill('vb');
    // C04: istek popupa nije uvjet za skidanje stickyja — nova riječ otključava Pošalji.
    await expect(posalji).toBeEnabled();
    await expect(unos).not.toHaveAttribute('aria-invalid', 'true');

    const injektirajOdbijanje = async (odbijen: { kod: string; poruka: string }) => {
      await stranica.evaluate(async (payload) => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        const izvorno = socket.emit;
        socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
          if (dogadaj === 'potez:rijec') {
            const tijelo = argumenti[0] as {
              partijaId: string;
              requestId: string;
              turnToken: string;
            };
            const ack = argumenti[argumenti.length - 1];
            if (typeof ack === 'function') {
              (ack as (e: Error | null, p?: unknown) => void)(null, {
                partijaId: tijelo.partijaId,
                requestId: tijelo.requestId,
                turnToken: tijelo.turnToken,
                ishod: 'odbijen',
                kod: payload.kod,
                poruka: payload.poruka,
              });
            }
            // Legacy nakon ACK — mobilni path mora ignorirati duplikat.
            queueMicrotask(() => {
              dohvatiSocket().emitEvent(['potez:odbijen', payload]);
            });
            return socket;
          }
          return izvorno.call(socket, dogadaj, ...argumenti);
        };
        (document.querySelector('form.mobilni-unos') as HTMLFormElement).requestSubmit();
        socket.emit = izvorno;
      }, odbijen);
    };

    // RIJEC_ISKORISTENA (točna riječ): greska slot + sticky disable.
    await unos.fill('xyz');
    await injektirajOdbijanje({ kod: 'RIJEC_ISKORISTENA', poruka: 'Ta riječ je već bila.' });
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('Riječ je već bila.');
    await expect(unos).toBeFocused();
    await expect(unos).toHaveAttribute('aria-describedby', 'mobilna-greska-poteza-tekst');
    await expect(posalji).toHaveAttribute('aria-label', 'Pošalji');
    await expect(posalji).not.toHaveText(/Riječ već bila/);
    await expect(posalji).toBeDisabled();
    await expect(unos).toHaveValue('xyz');
    await expect(unos).toHaveAttribute('aria-invalid', 'true');

    const pokusajiIskoristene = await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      let broj = 0;
      const izvorno = socket.emit;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') {
          broj += 1;
          return socket;
        }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
      const forma = document.querySelector('form.mobilni-unos') as HTMLFormElement;
      forma.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      (
        document.querySelector('[data-testid="mobilni-unos"] button[aria-label="Pošalji"]') as HTMLButtonElement
      ).click();
      socket.emit = izvorno;
      return broj;
    });
    expect(pokusajiIskoristene).toBe(0);

    // C05: izmjena inputa skida sticky, popup ostaje do isteka / nove greške.
    await unos.fill('xy');
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('Riječ je već bila.');
    await expect(posalji).toBeEnabled();

    // RIJEC_ISKORISTENA (povezani oblik): slot prikazuje oblik (kao desktop poruka).
    // Stari sticky gumb / sr-only „Riječ već bila” namjerno nije skrivao 'dobar';
    // Privremeni slot (do C04) koristi porukaOdbijenogPoteza s oblikom — zadržano.
    await unos.fill('ane');
    await injektirajOdbijanje({
      kod: 'RIJEC_ISKORISTENA',
      poruka: "Već je iskorišten oblik te riječi: 'dobar'.",
    });
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('dobar');
    await expect(unos).toBeFocused();
    await expect(posalji).toBeDisabled();
    await expect(unos).toHaveValue('ane');
    await expect(unos).toHaveAttribute('aria-invalid', 'true');

    await unos.fill('an');
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('dobar');
    await expect(posalji).toBeEnabled();
    // Izmjena odbijenog unosa: fokus ostaje.
    await expect(unos).toBeFocused();

    // VLASTITO_IME — dogovoreni kratki tekst; bez sticky / bez riječi u popupu.
    await unos.fill('zagreb');
    await injektirajOdbijanje({
      kod: 'VLASTITO_IME',
      poruka: 'Nema osobnih imena i naziva.',
    });
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('Nema osobnih imena i naziva.');
    await expect(greska).not.toContainText('dazagreb');
    await expect(unos).toBeFocused();
    await expect(unos).not.toHaveAttribute('aria-invalid', 'true');
    await expect(posalji).toHaveAttribute('aria-label', 'Pošalji');
    await expect(posalji).toBeEnabled();
    expect(await greska.boundingBox()).toBeTruthy();
    expect((await greska.boundingBox())!.height).toBeGreaterThan(8);

    // Tehničko odbijanje dolazi istim koreliranim ACK-om, ali nije sticky jezična greška.
    await unos.fill('brzo');
    await injektirajOdbijanje({
      kod: 'PREBRZO',
      poruka: 'Previše pokušaja. Pričekaj trenutak.',
    });
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('Previše pokušaja. Pričekaj trenutak.');
    await expect(unos).not.toHaveAttribute('aria-invalid', 'true');
    await expect(posalji).toBeEnabled();

    // Prefiks je izvan inputa; nastavak od 20 znakova + dulja poruka o obliku: popup i gumbi u VV.
    await unos.fill('abcdefghijklmnopqrst'); // 20 znakova nastavka
    expect((await unos.inputValue()).length).toBe(20);
    await injektirajOdbijanje({
      kod: 'RIJEC_ISKORISTENA',
      poruka: "Već je iskorišten oblik te riječi: 'prekombiniranioblikriječi'.",
    });
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('prekombiniranioblikriječi');
    const xGumb = stranica.getByRole('button', { name: 'Ne znam' });
    await expect(posalji).toBeVisible();
    await expect(xGumb).toBeVisible();
    const unutarViewporta = await stranica.evaluate(() => {
      const host = document.querySelector('.mobilni-gameplay-host--aktivan') as HTMLElement | null;
      const unosEl = document.querySelector('[data-testid="mobilni-unos"]') as HTMLElement | null;
      const enter = document.querySelector(
        '[data-testid="mobilni-unos"] button[aria-label="Pošalji"]',
      ) as HTMLElement | null;
      const x = document.querySelector('button[aria-label="Ne znam"]') as HTMLElement | null;
      if (!host || !unosEl || !enter || !x) return false;
      const vv = window.visualViewport;
      const vvTop = vv ? vv.offsetTop : 0;
      const vvBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const hostBox = host.getBoundingClientRect();
      const unosBox = unosEl.getBoundingClientRect();
      const enterBox = enter.getBoundingClientRect();
      const xBox = x.getBoundingClientRect();
      const unutarHosta = (b: DOMRect) =>
        b.top >= hostBox.top - 2 &&
        b.bottom <= Math.min(hostBox.bottom, vvBottom) + 2;
      const unutarEkrana = xBox.top >= vvTop - 2 && xBox.bottom <= vvBottom + 2;
      return unutarHosta(unosBox) && unutarHosta(enterBox) && unutarEkrana;
    });
    expect(unutarViewporta).toBe(true);

    // Nova greška: prvi ACK → čekaj DOM expiry → duplikat ACK ne smije resetirati.
    await unos.fill('aaa');
    await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      const izvorno = socket.emit;
      const w = window as unknown as {
        __kaladontDupAck?: (e: Error | null, p?: unknown) => void;
        __kaladontDupPotvrda?: unknown;
      };
      w.__kaladontDupAck = undefined;
      w.__kaladontDupPotvrda = undefined;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') {
          const tijelo = argumenti[0] as {
            partijaId: string;
            requestId: string;
            turnToken: string;
          };
          const ack = argumenti[argumenti.length - 1];
          if (typeof ack === 'function') {
            const potvrda = {
              partijaId: tijelo.partijaId,
              requestId: tijelo.requestId,
              turnToken: tijelo.turnToken,
              ishod: 'odbijen' as const,
              kod: 'RIJEC_NE_POSTOJI',
              poruka: 'daaaa ne postoji',
            };
            w.__kaladontDupAck = ack as (e: Error | null, p?: unknown) => void;
            w.__kaladontDupPotvrda = potvrda;
            w.__kaladontDupAck(null, potvrda);
          }
          return socket;
        }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
      (document.querySelector('form.mobilni-unos') as HTMLFormElement).requestSubmit();
      socket.emit = izvorno;
    });
    await expect(greska).toContainText('Riječ ne postoji');
    await expect(greska).toHaveAttribute('data-expires-at', /[1-9]/);
    const expiresPrva = Number(await greska.getAttribute('data-expires-at'));
    expect(expiresPrva).toBeGreaterThan(0);
    await stranica.evaluate(() => {
      const w = window as unknown as {
        __kaladontDupAck?: (e: Error | null, p?: unknown) => void;
        __kaladontDupPotvrda?: unknown;
      };
      w.__kaladontDupAck?.(null, w.__kaladontDupPotvrda);
    });
    const expiresNakonDuplikata = Number(await greska.getAttribute('data-expires-at'));
    expect(expiresNakonDuplikata).toBe(expiresPrva);

    // Promjena inputa ne uklanja popup prije isteka.
    await unos.fill('aaab');
    await expect(greska).toBeVisible();
    await expect(greska).toContainText('Riječ ne postoji');

    // Nova druga greška resetira expires.
    await unos.fill('bbb');
    await injektirajOdbijanje({
      kod: 'RIJEC_ISKORISTENA',
      poruka: 'Ta riječ je već bila.',
    });
    await expect(greska).toContainText('Riječ je već bila.');
    const expiresDruga = Number(await greska.getAttribute('data-expires-at'));
    expect(expiresDruga).toBeGreaterThan(expiresPrva);

    // Istek popupa ne uklanja sticky.
    await expect(greska).toHaveCount(0, { timeout: 5_500 });
    await expect(posalji).toBeDisabled();
    await expect(unos).toHaveAttribute('aria-invalid', 'true');

    // Reconnect: Enter/X vidljivo disabled; nakon oporavka opet dostupni.
    await unos.fill('ccc');
    await expect(posalji).toBeEnabled();
    await stranica.evaluate(async () => {
      const { postaviStanjeVeze, postaviSpremnostPartije } = await import(
        '/src/lib/stanje-veze.svelte.ts'
      );
      postaviStanjeVeze('ponovno_spajanje');
      postaviSpremnostPartije('sinkronizacija');
    });
    await expect(posalji).toBeDisabled();
    await expect(xGumb).toBeDisabled();
    await stranica.evaluate(async () => {
      const { postaviStanjeVeze, postaviSpremnostPartije } = await import(
        '/src/lib/stanje-veze.svelte.ts'
      );
      postaviStanjeVeze('spremno');
      postaviSpremnostPartije('spremna');
    });
    await expect(posalji).toBeEnabled();
    await expect(xGumb).toBeEnabled();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('desktop: RIJEC_NE_POSTOJI ostaje poruka iznad unosa, ne na gumbu (#191)', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const igraci = await dodajIgrace(browser, 3);
  const stranica = igraci[0]!.stranica;
  try {
    await stranica.setViewportSize({ width: 1280, height: 800 });
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);

    await stranica.evaluate(async () => {
      const putanjaStanja = '/src/lib/stanje-igre.svelte.ts';
      const putanjaSocketa = '/src/lib/socket.ts';
      const { dohvatiStanjeIgre } = await import(putanjaStanja);
      const { dohvatiSocket } = await import(putanjaSocketa);
      const stanje = dohvatiStanjeIgre();
      const sjedalo = stanje.sjedala.find(
        (igrac: { igracId: string }) => igrac.igracId === stanje.mojIgracId,
      );
      const lokalna = stanje.verzijaStanja ?? 0;
      const sada = new Date().toISOString();
      dohvatiSocket().emitEvent([
        'partija:stanje',
        {
          ...JSON.parse(JSON.stringify(stanje)),
          sjedala: [
            { ...sjedalo, igracId: stanje.mojIgracId, nadimak: 'Igrac0' },
            { ...sjedalo, igracId: 'protivnik-1', nadimak: 'Igrac1' },
          ],
          naPotezuId: stanje.mojIgracId,
          sustavBiraRijec: false,
          zadnjaRijec: 'arkada',
          zadnjaRijecIgracId: 'protivnik-1',
          zadnjaRijecVrsta: 'rijec',
          trazenaSlova: 'da',
          serverVrijemeIso: sada,
          istekPotezaIso: '',
          trajanjePotezaSek: null,
          eliminacije: [],
          statusSpremanja: 'nije_zavrsena',
          verzijaStanja: lokalna + 1,
        },
      ]);
    });

    const unos = stranica.getByRole('textbox', { name: 'Dovrši riječ na DA' });
    const posalji = stranica.locator('.posalji-gumb');
    await expect(unos).toBeVisible();
    await expect(stranica.locator('.zona-poteza')).not.toHaveClass(/mobilni-potez/);
    const ikonaPosalji = posalji.locator('.ikona-posalji--desktop');
    await expect(ikonaPosalji).toBeVisible();
    await ikonaPosalji.evaluate((element) => {
      (element as HTMLElement).dataset.stabilanKrozPending = 'da';
    });

    // Desktop unos nakon value= (ne bind:value): pisanje, brisanje, case, kursor, Enter, Pošalji.
    await unos.click();
    await unos.pressSequentially('AbC');
    await expect(unos).toHaveValue('abc');
    expect(await unos.evaluate((el) => (el as HTMLInputElement).selectionStart)).toBe(3);
    await unos.press('Backspace');
    await expect(unos).toHaveValue('ab');

    // Pending i odbijanje ne smiju remountati IkonaPosalji ni vratiti je na početnu varijantu.
    await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      const izvorno = socket.emit;
      const prozor = window as unknown as {
        __kaladontPendingAck?: (greska: Error | null, potvrda?: unknown) => void;
        __kaladontPendingTijelo?: {
          partijaId: string;
          requestId: string;
          turnToken: string;
        };
        __kaladontPendingEmitIzvorno?: typeof socket.emit;
      };
      prozor.__kaladontPendingEmitIzvorno = izvorno;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') {
          const potvrdi = argumenti[argumenti.length - 1];
          prozor.__kaladontPendingTijelo = argumenti[0] as {
            partijaId: string;
            requestId: string;
            turnToken: string;
          };
          if (typeof potvrdi === 'function') {
            prozor.__kaladontPendingAck = potvrdi as (
              greska: Error | null,
              potvrda?: unknown,
            ) => void;
          }
          return socket;
        }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
    });
    await posalji.click();
    await expect(posalji).toBeDisabled();
    await expect(posalji.locator('.posalji-status')).toHaveText('Šaljemo…');
    await expect(posalji.locator('.ikona-posalji--desktop')).toHaveAttribute(
      'data-stabilan-kroz-pending',
      'da',
    );

    await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      const prozor = window as unknown as {
        __kaladontPendingAck?: (greska: Error | null, potvrda?: unknown) => void;
        __kaladontPendingTijelo?: {
          partijaId: string;
          requestId: string;
          turnToken: string;
        };
        __kaladontPendingEmitIzvorno?: typeof socket.emit;
      };
      if (!prozor.__kaladontPendingAck || !prozor.__kaladontPendingTijelo) {
        throw new Error('Nema spremljenog pending ACK-a za provjeru');
      }
      const tijelo = prozor.__kaladontPendingTijelo;
      socket.emit = prozor.__kaladontPendingEmitIzvorno ?? socket.emit;
      prozor.__kaladontPendingAck(null, {
        ...tijelo,
        ishod: 'odbijen',
        kod: 'PREBRZO',
        poruka: 'Previše pokušaja. Pričekaj trenutak.',
      });
    });
    await expect(posalji.locator('.posalji-status')).toHaveText('Odbijeno');
    await expect(posalji.locator('.ikona-posalji--desktop')).toHaveAttribute(
      'data-stabilan-kroz-pending',
      'da',
    );
    await expect(posalji.locator('.posalji-status')).toHaveCount(0);
    await unos.evaluate((el) => {
      (el as HTMLInputElement).value = 'AB';
      el.dispatchEvent(new InputEvent('input', { bubbles: true }));
    });
    await expect(unos).toHaveValue('ab');
    // C05/C04: fizički Enter i zasebni klik Pošalji — oba moraju emitirati dok je gumb omogućen.
    const stubEmit = async () => {
      await stranica.evaluate(async () => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        const w = window as unknown as { __kaladontEmitBroj?: number; __kaladontEmitIzvorno?: typeof socket.emit };
        w.__kaladontEmitBroj = 0;
        w.__kaladontEmitIzvorno = socket.emit;
        socket.emit = ((dogadaj: string, ...argumenti: unknown[]) => {
          if (dogadaj === 'potez:rijec') {
            w.__kaladontEmitBroj = (w.__kaladontEmitBroj ?? 0) + 1;
            const tijelo = argumenti[0] as {
              partijaId: string;
              requestId: string;
              turnToken: string;
            };
            const ack = argumenti[argumenti.length - 1];
            if (typeof ack === 'function') {
              (ack as (e: Error | null, p?: unknown) => void)(null, {
                partijaId: tijelo.partijaId,
                requestId: tijelo.requestId,
                turnToken: tijelo.turnToken,
                ishod: 'odbijen',
                kod: 'PREKRATKA_RIJEC',
                poruka: 'Premalo slova.',
              });
            }
            return socket;
          }
          return w.__kaladontEmitIzvorno!.call(socket, dogadaj, ...argumenti);
        }) as typeof socket.emit;
      });
    };
    const brojEmita = async () =>
      stranica.evaluate(() => (window as unknown as { __kaladontEmitBroj?: number }).__kaladontEmitBroj ?? 0);
    const makniStub = async () => {
      await stranica.evaluate(async () => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const w = window as unknown as { __kaladontEmitIzvorno?: typeof dohvatiSocket extends () => infer S ? S['emit'] : never };
        const socket = dohvatiSocket();
        if (w.__kaladontEmitIzvorno) socket.emit = w.__kaladontEmitIzvorno as typeof socket.emit;
      });
    };

    await stubEmit();
    await unos.press('Enter');
    expect(await brojEmita()).toBe(1);
    await makniStub();
    await expect(unos).toHaveValue('ab');

    await unos.fill('xy');
    await expect(posalji).toBeEnabled();
    await stubEmit();
    await posalji.click();
    expect(await brojEmita()).toBe(1);
    await makniStub();
    await expect(unos).toHaveValue('xy');
    await unos.fill('ab');

    await unos.fill('vbj');
    await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      const izvorno = socket.emit;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') {
          const tijelo = argumenti[0] as {
            partijaId: string;
            requestId: string;
            turnToken: string;
          };
          const ack = argumenti[argumenti.length - 1];
          if (typeof ack === 'function') {
            (ack as (e: Error | null, p?: unknown) => void)(null, {
              partijaId: tijelo.partijaId,
              requestId: tijelo.requestId,
              turnToken: tijelo.turnToken,
              ishod: 'odbijen',
              kod: 'RIJEC_NE_POSTOJI',
              poruka: 'Ta riječ ne postoji u rječniku.',
            });
          }
          return socket;
        }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
      (document.querySelector('.zona-poteza') as HTMLFormElement).requestSubmit();
      socket.emit = izvorno;
    });

    await expect(stranica.locator('.poruka-poteza')).toBeVisible();
    await expect(stranica.locator('.poruka-poteza')).toContainText('davbj');
    await expect(stranica.locator('.poruka-poteza')).toContainText('ne postoji');
    const prijaviRijec = stranica.getByTestId('prijava-odbijene-rijeci');
    await expect(prijaviRijec).toHaveText('Prijavi');
    await prijaviRijec.click();
    await expect(prijaviRijec).toHaveText('Hvala!');
    await expect(posalji).not.toHaveClass(/posalji-rijec-ne-postoji/);
    await expect(posalji).toHaveAttribute('aria-label', /Pošalji/);
    await expect(posalji).toBeDisabled();
    await expect(unos).toHaveAttribute('aria-invalid', 'true');
    await expect(stranica.locator('.unos-rijeci')).toHaveClass(/unos-ima-gresku/);

    await unos.fill('vb');
    await expect(posalji).toBeEnabled();
    await expect(stranica.locator('.poruka-poteza')).toHaveCount(0);

    const injektirajOdbijanjeDesktop = async (odbijen: { kod: string; poruka: string }) => {
      await stranica.evaluate(async (payload) => {
        const putanja = '/src/lib/socket.ts';
        const { dohvatiSocket } = await import(putanja);
        const socket = dohvatiSocket();
        const izvorno = socket.emit;
        socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
          if (dogadaj === 'potez:rijec') {
            const tijelo = argumenti[0] as {
              partijaId: string;
              requestId: string;
              turnToken: string;
            };
            const ack = argumenti[argumenti.length - 1];
            if (typeof ack === 'function') {
              (ack as (e: Error | null, p?: unknown) => void)(null, {
                partijaId: tijelo.partijaId,
                requestId: tijelo.requestId,
                turnToken: tijelo.turnToken,
                ishod: 'odbijen',
                kod: payload.kod,
                poruka: payload.poruka,
              });
            }
            return socket;
          }
          return izvorno.call(socket, dogadaj, ...argumenti);
        };
        (document.querySelector('.zona-poteza') as HTMLFormElement).requestSubmit();
        socket.emit = izvorno;
      }, odbijen);
    };

    // Desktop: točna iskorištena riječ → precizna poruka iznad unosa, ne na gumbu.
    await unos.fill('xyz');
    await injektirajOdbijanjeDesktop({
      kod: 'RIJEC_ISKORISTENA',
      poruka: 'Ta riječ je već bila.',
    });
    await expect(stranica.locator('.poruka-poteza')).toBeVisible();
    await expect(stranica.locator('.poruka-poteza')).toContainText('daxyz');
    await expect(stranica.locator('.poruka-poteza')).toContainText('je već bila');
    await expect(posalji).not.toHaveClass(/posalji-rijec-ne-postoji/);
    await expect(posalji).toHaveAttribute('aria-label', /Pošalji/);
    await expect(posalji).toBeDisabled();

    await unos.fill('xy');
    await expect(posalji).toBeEnabled();
    await expect(stranica.locator('.poruka-poteza')).toHaveCount(0);

    // Desktop: drugi oblik → serverska poruka s prethodno odigranim oblikom.
    await unos.fill('ane');
    await injektirajOdbijanjeDesktop({
      kod: 'RIJEC_ISKORISTENA',
      poruka: "Već je iskorišten oblik te riječi: 'dobar'.",
    });
    await expect(stranica.locator('.poruka-poteza')).toBeVisible();
    await expect(stranica.locator('.poruka-poteza')).toContainText('Već je iskorišten oblik');
    await expect(stranica.locator('.poruka-poteza')).toContainText('dobar');
    await expect(posalji).not.toHaveText('Riječ već bila');
    await expect(posalji).toBeDisabled();

    await unos.fill('greb');
    await injektirajOdbijanjeDesktop({
      kod: 'VLASTITO_IME',
      poruka: 'Nema osobnih imena i naziva.',
    });
    await expect(stranica.locator('.poruka-poteza')).toBeVisible();
    await expect(stranica.locator('.poruka-poteza')).toContainText('Nema osobnih imena i naziva.');
    await expect(stranica.locator('.poruka-poteza')).not.toContainText('ne priznajemo');
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilni prazan nastavak šalje prefiks kao cijelu riječ (#111)', async ({ browser }) => {
  test.setTimeout(60_000);
  const igraci = await dodajIgrace(browser, 3);
  const stranica = igraci[0]!.stranica;
  try {
    await stranica.setViewportSize({ width: 390, height: 844 });
    await udjiUJavniRed(igraci);
    await cekajIstuPartiju(igraci);
    await stranica.evaluate(async () => {
      const prozor = window as Window & {
        __KALADONT_E2E_STANJE__?: {
          sjedala: Array<{ igracId: string }>;
          mojIgracId: string | null;
          partijaId: string | null;
          verzijaStanja?: number;
        };
        __KALADONT_E2E_EMIT__?: (event: string, data: unknown) => void;
      };
      const stanje = prozor.__KALADONT_E2E_STANJE__;
      if (!stanje || typeof prozor.__KALADONT_E2E_EMIT__ !== 'function') {
        throw new Error('Nema E2E kuke stanja');
      }
      const sjedalo = stanje.sjedala.find((igrac: { igracId: string }) => igrac.igracId === stanje.mojIgracId);
      const lokalna = stanje.verzijaStanja ?? 0;
      prozor.__KALADONT_E2E_EMIT__('partija:stanje', {
        ...JSON.parse(JSON.stringify(stanje)),
        sjedala: [
          { ...sjedalo, igracId: stanje.mojIgracId, nadimak: 'Igrac0' },
          { ...sjedalo, igracId: 'protivnik-1', nadimak: 'Igrac1' },
        ],
        naPotezuId: stanje.mojIgracId,
        sustavBiraRijec: false,
        faza: 'obican_potez',
        fazaPocetka: null,
        runda: 1,
        zadnjaRijec: 'kuća',
        zadnjaRijecIgracId: 'protivnik-1',
        zadnjaRijecVrsta: 'rijec',
        trazenaSlova: 'ča',
        istekPotezaIso: '',
        eliminacije: [],
        statusSpremanja: 'nije_zavrsena',
        verzijaStanja: Math.max(lokalna + 1, 90_000),
      });
    });
    const unos = stranica.getByRole('textbox', { name: 'Dovrši riječ na ČA' });
    await expect(unos).toBeVisible();
    await unos.focus();
    await unos.press('Home');
    await unos.press('Backspace');
    await expect(stranica.getByTestId('mobilni-prefiks')).toHaveText('ča');
    await expect(unos).toHaveValue('');
    await unos.fill('');
    await expect(unos).toHaveValue('');
    // Mobilni (potvrdenMobilni) → form.mobilni-unos; desktop → form.zona-poteza.
    const poslano = await stranica.evaluate(async () => {
      const putanja = '/src/lib/socket.ts';
      const { dohvatiSocket } = await import(putanja);
      const socket = dohvatiSocket();
      const izvorno = socket.emit;
      let potez: { rijec: string } | null = null;
      socket.emit = (dogadaj: string, ...argumenti: unknown[]) => {
        if (dogadaj === 'potez:rijec') { potez = argumenti[0] as { rijec: string }; return socket; }
        return izvorno.call(socket, dogadaj, ...argumenti);
      };
      const forma = (document.querySelector('form.mobilni-unos') ??
        document.querySelector('form.zona-poteza')) as HTMLFormElement | null;
      if (!forma) throw new Error('Nema forme za unos poteza');
      forma.requestSubmit();
      socket.emit = izvorno;
      return potez;
    });
    expect(poslano).toMatchObject({ rijec: 'ča' });
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilne tablice pravila zadržavaju sve vrijednosti bez vodoravnog pomicanja', async ({
  browser,
}) => {
  for (const sirina of [320, 360, 390, 768, 999]) {
    const page = await browser.newPage();
    try {
      await page.setViewportSize({ width: sirina, height: 760 });
      await page.goto('/pravila-kaladonta', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      const tablice = page.locator('table');
      await expect(tablice.first()).toBeVisible();
      const neoznacene = await page
        .locator('table.tablica-mobilni-retci tbody td:not(:first-child):not([data-label])')
        .count();
      expect(neoznacene).toBe(0);
      const prelijevanje = await tablice.evaluateAll((elementi) =>
        elementi.some((tablica) => {
          const okvir = tablica.getBoundingClientRect();
          return (
            tablica.scrollWidth > tablica.clientWidth + 1 ||
            okvir.right > window.innerWidth + 1 ||
            okvir.left < -1
          );
        }),
      );
      expect(prelijevanje).toBe(false);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
        ),
      ).toBe(true);
    } finally {
      await page.close();
    }
  }

  const desktop = await browser.newPage();
  try {
    await desktop.setViewportSize({ width: 1000, height: 760 });
    await desktop.goto('/pravila-kaladonta', { waitUntil: 'domcontentloaded' });
    await expect(desktop.getByRole('heading', { name: 'Pravila igre' })).toBeVisible();
    await expect(desktop.locator('table').first()).toHaveCSS('display', 'table');
  } finally {
    await desktop.close();
  }
});

// Jedan goto po kombinaciji (svježi page) — WebKit na CI pada na reload/dvostruki goto ("internal error").
for (const svijetla of [false, true]) {
  for (const disleksijskiFont of [false, true]) {
    const oznakaTeme = svijetla ? 'svijetla' : 'tamna';
    const oznakaFonta = disleksijskiFont ? ' + disleksija' : '';
    test(`tablice ostaju čitljive (${oznakaTeme}${oznakaFonta})`, async ({ page }) => {
      await page.addInitScript(
        ({ svijetlaTema, font }) => {
          localStorage.setItem('kaladont_tema_v1', svijetlaTema ? 'svijetla' : 'tamna');
          localStorage.setItem('kaladont_font_postavke_v1', String(font));
        },
        { svijetlaTema: svijetla, font: disleksijskiFont },
      );
      await page.setViewportSize({ width: 320, height: 760 });
      await page.goto('/pravila-kaladonta', { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => document.fonts.ready);
      const prelijevanje = await page.locator('table').evaluateAll((elementi) =>
        elementi.some((tablica) => {
          const okvir = tablica.getBoundingClientRect();
          return (
            tablica.scrollWidth > tablica.clientWidth + 1 || okvir.right > window.innerWidth + 1
          );
        }),
      );
      expect(prelijevanje).toBe(false);
    });
  }
}

test('dvostupčana statistika rječnika stane na uski mobitel', async ({ page }) => {
  await page.route(/\/rjecnik\/statistika$/, (ruta) =>
    ruta.fulfill({
      json: {
        ukupno: 123456,
        kategorije: [{ vrsta: 'vlastito_ime', brojOblika: 123456 }],
      },
    }),
  );
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/o-igri');
  const tablica = page.getByRole('region', { name: 'Broj riječi po vrsti' }).getByRole('table');
  await expect(
    tablica.getByRole('rowheader', { name: 'Ukupno jedinstvenih oblika' }),
  ).toBeVisible();
  expect(await tablica.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(
    true,
  );
});

test('mobilne ljestvice prikazuju oznake i dugačke nazive bez pomicanja', async ({ page }) => {
  const pozicija = { status: 'rangiran', mjesto: 1, odigraneIgre: 45, minimumIgara: 10, nedostajeIgara: 0 };
  await page.route(/\/api\/ljestvice\?/, (ruta) =>
    ruta.fulfill({
      json: {
        ok: true,
        mod: 'cetiri_igraca',
        metrika: 'prosjek_bodova',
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
        redci: [
          {
            mjesto: 1,
            igracId: 'test',
            nadimak: 'JakoDugackoImeIgracaBezRazmaka',
            jeJavanProfil: true,
            jeJa: true,
            odigraneIgre: 45,
            vrijednost: { vrsta: 'prosjek_bodova', prosjek: 5.12, bodoviUkupno: 230 },
            avatarId: 0,
            avatarConfig: null,
            avatarRevision: 0,
          },
        ],
        mojRedak: {
          mjesto: 1,
          igracId: 'test',
          nadimak: 'JakoDugackoImeIgracaBezRazmaka',
          jeJavanProfil: true,
          jeJa: true,
          odigraneIgre: 45,
          vrijednost: { vrsta: 'prosjek_bodova', prosjek: 5.12, bodoviUkupno: 230 },
          avatarId: 0,
          avatarConfig: null,
          avatarRevision: 0,
        },
        mojaPozicija: pozicija,
        pozicijePoRazdobljima: {
          dnevno: pozicija,
          tjedno: { ...pozicija, status: 'nedovoljan_broj_igara', mjesto: null, minimumIgara: 20, nedostajeIgara: 3 },
          mjesecno: { ...pozicija, status: 'nije_igrano', mjesto: null, odigraneIgre: 0 },
          godisnje: pozicija,
          svih_vremena: { ...pozicija, status: 'zakljucano', mjesto: null },
        },
        svihVremenaOtkljucavaSe: '2027-01-01T00:00:00.000Z',
        izracunatoU: '2026-10-02T10:00:00.000Z',
      },
    }),
  );
  await page.route(/\/rijeci\/najopasnije\?/, (ruta) =>
    ruta.fulfill({
      json: {
        ok: true,
        imaJos: false,
        rijeci: [
          { mjesto: 1, rijec: 'najduzarijecbezrazmaka', brojEliminacija: 12 },
        ],
      },
    }),
  );

  for (const sirina of [320, 390, 999]) {
    await page.setViewportSize({ width: sirina, height: 760 });
    await page.goto('/ljestvice');
    await page.getByRole('button', { name: 'Prosjek bodova' }).click();
    await expect(page.getByText('Ovo si ti')).toBeVisible();
    const tablicaIgraca = page.locator('table.tablica-ljestvice');
    await expect(tablicaIgraca.locator('tbody tr')).toHaveCount(1);
    await expect(tablicaIgraca.locator('tbody td[data-label]').first()).toBeVisible();
    const prelijevanjeIgraca = await tablicaIgraca.evaluate((element) => {
      const okvir = element.getBoundingClientRect();
      return element.scrollWidth > element.clientWidth + 1 || okvir.right > window.innerWidth + 1;
    });
    expect(prelijevanjeIgraca).toBe(false);

    await page.getByRole('tab', { name: 'Najopasnije riječi' }).click();
    const tablicaRijeci = page.locator('table.tablica-rijeci');
    await expect(tablicaRijeci.locator('tbody tr')).toHaveCount(1);
    await expect(tablicaRijeci.locator('tbody td[data-label]').first()).toBeVisible();
    const prelijevanjeRijeci = await tablicaRijeci.evaluate((element) => {
      const okvir = element.getBoundingClientRect();
      return element.scrollWidth > element.clientWidth + 1 || okvir.right > window.innerWidth + 1;
    });
    expect(prelijevanjeRijeci).toBe(false);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  }
});

test('mobilna ljestvica privatne sobe prikazuje označene rezultate', async ({ page }) => {
  await page.goto('/soba/kreiraj');
  await page.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
  const ljestvicaSobe = page.locator('.ljestvica-tablica');
  await expect(ljestvicaSobe.locator('tbody tr')).toHaveCount(1);
  await expect(ljestvicaSobe.locator('td[data-label="Pobjede"]')).toBeVisible();
  expect(
    await ljestvicaSobe.evaluate((tablica) => tablica.scrollWidth <= tablica.clientWidth),
  ).toBe(true);
});

test('mobilna naslovnica prikazuje poveznicu Misije', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const misije = page.getByTestId('naslovnica-misije');
  await expect(misije).toBeVisible();
  await expect(misije).toHaveAttribute('href', '/misije');
  await misije.click();
  await expect(page).toHaveURL('/misije');
  await expect(page.getByRole('heading', { name: 'Misije', exact: true })).toBeVisible();
});

test('mobilni korisnik ne vidi aktivnost profila ni neovlaštene API podatke', async ({ page }) => {
  const sufiks = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const odgovor = await stvoriE2ERegistriraniRacun(page, {
    email: `aktivnost-${sufiks}@example.com`,
    nadimak: `Ak${sufiks}`.slice(0, 12),
  });
  const { igracId, sesijskiToken } = odgovor;

  await page.addInitScript((token) => {
    localStorage.setItem('kaladont_sesijski_token', token);
  }, sesijskiToken);
  await page.setViewportSize({ width: 320, height: 760 });

  // Samo /profil UI — WebKit ima nestabilan race pri izmjeni /profil ↔ /profil/javni.
  await page.goto('/profil');
  await expect(page.getByRole('navigation', { name: 'Sadržaj profila' }).getByRole('button', { name: 'Aktivnost' })).toHaveCount(0);

  const zaglavlja = { authorization: `Bearer ${sesijskiToken}` };
  const aktivnost = await page.request.get(`http://127.0.0.1:3001/api/aktivnost/${igracId}`, { headers: zaglavlja });
  const povijest = await page.request.get(`http://127.0.0.1:3001/api/povijest/${igracId}`, { headers: zaglavlja });
  expect(aktivnost.status()).toBe(403);
  expect(povijest.status()).toBe(403);
});

test('mobilni tok registracije čuva fokus, tipkovničku navigaciju i raspored', async ({ page }) => {
  await page.goto('/registracija');

  const email = page.getByLabel('Email', { exact: true });
  await email.fill(`mobilni-${Date.now()}@example.com`);
  await expect(email).toBeFocused();
  await page.keyboard.press('Tab');
  const kvacica = page.getByRole('checkbox', { name: /najmanje 16 godina/i });
  await expect(kvacica).toBeFocused();
  await page.keyboard.press('Space');
  await expect(kvacica).toBeChecked();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(
    page.getByRole('button', { name: 'Registriraj se' }),
  ).toBeFocused();

  const nemaHorizontalnogPrelijevanja = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(nemaHorizontalnogPrelijevanja).toBe(true);

  const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).not.toContain('user-scalable=no');
});

test('mobilni igrač ulazi u privatnu partiju i vidi aktivni input', async ({
  browser,
  context,
  page,
}) => {
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 1)),
  ];
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;

    await vlasnik.goto('/soba/kreiraj');
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    await expect(vlasnik).toHaveURL(/\/soba\/[A-Z0-9]+$/);
    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await gost.goto(`/soba/${kodSobe}`);
    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();
    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/);
    await expect(gost).toHaveURL(vlasnik.url());

    const igracNaPotezu = await cekajIgracaNaPotezu(igraci);
    const aktivniUnos = igracNaPotezu.stranica.getByRole('textbox', { name: /Dovrši riječ na/ });
    await expect(aktivniUnos).toBeVisible();
    await aktivniUnos.scrollIntoViewIfNeeded();
    await aktivniUnos.focus();
    await expect(aktivniUnos).toBeFocused();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilni scroll partije ne drži avatare sticky preko zone igre', async ({
  browser,
  context,
  page,
}) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 1)),
  ];
  try {
    for (const igrac of igraci) {
      await igrac.stranica.setViewportSize({ width: 390, height: 844 });
    }
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;

    await vlasnik.goto('/soba/kreiraj');
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    await expect(vlasnik).toHaveURL(/\/soba\/[A-Z0-9]+$/);
    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await gost.goto(`/soba/${kodSobe}`);
    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();
    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/);
    await expect(gost).toHaveURL(vlasnik.url());

    const igracNaPotezu = await cekajIgracaNaPotezu(igraci);
    const stranica = igracNaPotezu.stranica;
    const zona = stranica.getByTestId('mobilna-rijec-zona');
    const stol = stranica.getByTestId('mobilni-stol');
    await expect(zona).toBeVisible();
    await expect(stol).toBeVisible();
    await expect(stol).toHaveAttribute('data-stupci', '2');

    await zona.scrollIntoViewIfNeeded();
    await stranica.evaluate(() => window.scrollBy(0, 120));

    const rezultat = await stranica.evaluate(() => {
      const red = document.querySelector('[data-testid="mobilni-stol"]');
      const zonaIgre = document.querySelector('[data-testid="mobilna-rijec-zona"]');
      if (!red || !zonaIgre) return { sticky: true, preklapanje: true, horizontalno: true };
      const stil = getComputedStyle(red);
      const redBox = red.getBoundingClientRect();
      const zonaBox = zonaIgre.getBoundingClientRect();
      const preklapanje =
        redBox.bottom > zonaBox.top + 4 &&
        redBox.top < zonaBox.bottom - 4 &&
        redBox.left < zonaBox.right - 4 &&
        redBox.right > zonaBox.left + 4;
      return {
        sticky: stil.position === 'sticky',
        preklapanje,
        horizontalno: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
      };
    });

    expect(rezultat.sticky).toBe(false);
    expect(rezultat.preklapanje).toBe(false);
    expect(rezultat.horizontalno).toBe(false);
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilni prekid mreže zaključava potez i reconnect vraća stanje partije', async ({
  browser,
  context,
  page,
}) => {
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 1)),
  ];
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;
    await vlasnik.goto('/soba/kreiraj');
    await vlasnik.getByRole('radio', { name: 'Bez tajmera' }).click();
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await gost.goto(`/soba/${kodSobe}`);
    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();
    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/);

    const igrac = await cekajIgracaNaPotezu(igraci);
    await expect(igrac.stranica.getByRole('button', { name: 'Pošalji', exact: true })).toBeVisible();
    await igrac.kontekst.setOffline(true);
    await expect(igrac.stranica.getByText('Veza je prekinuta.')).toBeVisible();
    await expect(igrac.stranica.getByRole('button', { name: 'Pošalji', exact: true })).toBeDisabled();

    await igrac.kontekst.setOffline(false);
    await expect(igrac.stranica.getByText('Veza je prekinuta.')).toBeHidden({ timeout: 15_000 });
    // Mobilni: vidljivi MobilniUnos (izbjegni skriveni stol-trazena tekst preko .or()).
    await expect(igrac.stranica.getByTestId('mobilni-unos')).toBeVisible({ timeout: 15_000 });
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilni Troboj: lobby → stol bez refresha (isti partijaId, 3 sjedala)', async ({
  browser,
  context,
  page,
}) => {
  test.setTimeout(90_000);
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 2)),
  ];
  try {
    for (const igrac of igraci) {
      await igrac.stranica.setViewportSize({ width: 390, height: 844 });
    }
    const partijaId = await pokreniPrivatnuPartiju(igraci, 'dokazi_nastavak');
    for (const { stranica } of igraci) {
      await expect(stranica).toHaveURL(new RegExp(`/partija/${partijaId}$`));
      await expect(stranica.getByTestId('mobilni-stol')).toBeVisible();
      await expect(stranica.getByTestId('mobilni-stol')).toHaveAttribute('data-stupci', '3');
      await expect(stranica.getByTestId('mobilno-sjedalo')).toHaveCount(3);
      await expect(stranica.locator('.igraci-red')).toHaveCount(0);
    }
    const naPotezu = await cekajIgracaNaPotezu(igraci);
    const unos = naPotezu.stranica.getByRole('textbox', { name: /Dovrši riječ na|Dokaži nastavak/ });
    await expect(unos).toBeVisible();
    await unos.scrollIntoViewIfNeeded();
    await unos.focus();
    await expect(unos).toBeFocused();
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilni Troboj: propušteni partija:pocetak oporavlja stol bez reload()', async ({
  browser,
  context,
  page,
}) => {
  test.setTimeout(90_000);
  // Javni red sluša partija:stanje → goto; soba to nema. Hook samo suzbija početnu poruku.
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 2)),
  ];
  try {
    for (const igrac of igraci) {
      await igrac.stranica.setViewportSize({ width: 390, height: 844 });
    }
    const mobilni = igraci[0]!;
    await mobilni.stranica.goto('/red?mod=tri_igraca&pravila=klasicni');
    await expect(mobilni.stranica.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });

    await mobilni.stranica.evaluate(async () => {
      const { dohvatiSocket } = await import('/src/lib/socket.ts');
      dohvatiSocket().removeAllListeners('partija:pocetak');
    });

    await udjiUJavniRed(igraci.slice(1));
    await expect
      .poll(async () => {
        const urlovi = await Promise.all(igraci.slice(1).map((ig) => ig.stranica.url()));
        return urlovi.every((u) => /\/partija\/[0-9a-f-]+$/.test(u));
      }, { timeout: 45_000 })
      .toBe(true);

    const partijaId = new URL(igraci[1]!.stranica.url()).pathname.split('/').at(-1)!;
    expect(mobilni.stranica.url()).not.toMatch(/\/partija\//);

    // Stvarni server snapshot — test ne injektira prikaz ni ne zove reload().
    await mobilni.stranica.evaluate(async () => {
      const { dohvatiSocket } = await import('/src/lib/socket.ts');
      dohvatiSocket().emit('partija:stanje');
    });

    await expect(mobilni.stranica).toHaveURL(new RegExp(`/partija/${partijaId}$`), {
      timeout: 30_000,
    });
    await expect(mobilni.stranica.getByTestId('mobilni-stol')).toBeVisible({ timeout: 20_000 });
    await expect(mobilni.stranica.getByTestId('mobilno-sjedalo')).toHaveCount(3);
    await expect(mobilni.stranica.getByTestId('mobilni-unos')).toBeVisible({ timeout: 20_000 });
  } finally {
    await zatvoriIgrace(igraci);
  }
});

test('mobilna privatna partija završava i Igraj ponovno vraća u sobu', async ({
  browser,
  context,
  page,
}) => {
  test.setTimeout(60_000);
  const igraci: E2EIgrac[] = [
    { kontekst: context, stranica: page },
    ...(await dodajIgrace(browser, 1)),
  ];
  try {
    const vlasnik = igraci[0]!.stranica;
    const gost = igraci[1]!.stranica;
    await vlasnik.goto('/soba/kreiraj');
    await vlasnik.getByRole('radio', { name: 'Bez tajmera' }).click();
    await vlasnik.getByRole('button', { name: 'Stvori privatnu sobu' }).click();
    const kodSobe = await vlasnik.locator('.oznaka-koda strong').innerText();
    await gost.goto(`/soba/${kodSobe}`);
    await vlasnik.getByRole('button', { name: 'Započni igru' }).click();
    await expect(vlasnik).toHaveURL(/\/partija\/[0-9a-f-]+$/);

    const igracNaPotezu = await cekajIgracaNaPotezu(igraci);
    await igracNaPotezu.stranica.getByRole('button', { name: 'Ne znam' }).click();
    const dijalog = igracNaPotezu.stranica.getByRole('dialog', { name: 'Predati potez?' });
    await expect(dijalog).toBeVisible();
    await dijalog.getByRole('button', { name: 'Da' }).click();

    await expect(vlasnik.getByRole('heading', { name: 'Završni poredak' })).toBeVisible({
      timeout: 20_000,
    });
    // PanelPrijavaRijeci je već otvoren (otvorenoPocetno); klik na naslov bi ga zatvorio.
    const panelPrijava = vlasnik.getByRole('button', { name: 'Prijavi riječ' });
    await expect(panelPrijava).toHaveAttribute('aria-expanded', 'true');
    await panelPrijava.scrollIntoViewIfNeeded();
    const prijavaRijeci = vlasnik.getByRole('button', { name: 'Prijavi', exact: true }).first();
    await expect(prijavaRijeci).toBeVisible({ timeout: 15_000 });
    await prijavaRijeci.click();
    await expect(vlasnik.getByRole('button', { name: 'Prijavljeno' }).first()).toBeVisible();
    await expect(vlasnik.locator('.uspjeh-obavijest')).toContainText('Hvala');
    await expect(vlasnik.locator('textarea')).toHaveCount(0);
    await vlasnik.getByRole('link', { name: 'Igraj ponovno' }).click();
    await expect(vlasnik).toHaveURL(new RegExp(`/soba/${kodSobe}$`));
  } finally {
    await zatvoriIgrace(igraci);
  }
});
