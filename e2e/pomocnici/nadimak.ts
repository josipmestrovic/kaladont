import { expect, type Page } from '@playwright/test';

/** Jedinstveni valjani nadimak za E2E (max 12 znakova). */
export function jedinstveniNadimak(prefiks = 'E2E'): string {
  const sufiks = Date.now().toString(36).slice(-6);
  return `${prefiks}${sufiks}`.slice(0, 12);
}

/** Ispuni korak 1 registracije i pričekaj server-side dostupnost. */
export async function ispuniNadimakRegistracije(page: Page, nadimak: string): Promise<void> {
  const unos = page.getByPlaceholder('Tvoj nadimak');
  await unos.fill(nadimak);
  await expect(page.getByText('Nadimak je dostupan.')).toBeVisible({ timeout: 10_000 });
  const dalje = page.getByRole('button', { name: 'Dalje', exact: true });
  await expect(dalje).toBeEnabled();
  await dalje.click();
}
