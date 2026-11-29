/**
 * #192 — Back / ponovni ulazak u završenu partiju → informativno stanje.
 * Kraj se injektira preko window.__KALADONT_E2E_EMIT__ (vidi stanje-igre).
 */
import { expect, test } from '@playwright/test';
import {
  cekajIstuPartiju,
  stvoriIgrace,
  udjiUJavniRed,
  zatvoriIgrace,
} from './pomocnici/igraci.js';

test('#192: završetak → Back na naslovnu; stara ruta pokazuje „Ova partija je završena”', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const igraci = await stvoriIgrace(browser, 3);
  try {
    await udjiUJavniRed(igraci);
    const partijaId = await cekajIstuPartiju(igraci);
    const stranica = igraci[0]!.stranica;
    const mojId = await stranica.locator('.igraci-red > li:has(.oznaka-ti)').getAttribute('data-igrac-id');
    expect(mojId).toBeTruthy();

    await stranica.evaluate(
      ({ id, igracId }) => {
        (
          window as unknown as {
            __KALADONT_E2E_EMIT__: (e: string, d: unknown) => void;
          }
        ).__KALADONT_E2E_EMIT__('partija:kraj', {
          partijaId: id,
          serverVrijemeIso: new Date().toISOString(),
          plasmani: [
            {
              igracId,
              nadimak: 'Ja',
              plasman: 1,
              bodovi: 3,
              eliminacije: 0,
              nacinIspadanja: 'pobjednik',
              javniProfil: false,
              jeBot: false,
            },
          ],
          mojNoviProsjek: 0,
          mojRang: null,
          mojeIskustvo: null,
          novaDostignuca: [],
          kontekst: 'javna',
          mod: 'tri_igraca',
          pravila: 'klasicni',
        });
      },
      { id: partijaId, igracId: mojId! },
    );

    await expect(stranica.getByRole('link', { name: 'Povratak na naslovnu' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(stranica.getByTestId('partija-zavrsena-info')).toHaveCount(0);

    // Back sa zaštite rezultata → naslovna (#192).
    await stranica.goBack();
    await expect(stranica).toHaveURL(/\/(?:$|\?)/, { timeout: 10_000 });

    // Ponovni pristup staroj ruti bez live kraja → informativno stanje.
    await stranica.goto(`/partija/${partijaId}`);
    await expect(stranica.getByTestId('partija-zavrsena-info')).toBeVisible({ timeout: 10_000 });
    await expect(stranica.getByRole('heading', { name: 'Ova partija je završena.' })).toBeVisible();
    await expect(stranica.locator('.igraci-red')).toHaveCount(0);
    await expect(stranica.getByRole('link', { name: 'Povratak na naslovnu' })).toBeVisible();
  } finally {
    await zatvoriIgrace(igraci);
  }
});
