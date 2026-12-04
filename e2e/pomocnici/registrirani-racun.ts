import type { Page } from '@playwright/test';
import { jedinstveniNadimak } from './nadimak.js';

export interface E2ERegistriraniRacun {
  igracId: string;
  email: string;
  sesijskiToken: string;
}

export async function stvoriE2ERegistriraniRacun(
  page: Page,
  opcije: {
    email?: string;
    lozinka?: string;
    nadimak?: string;
    googleSubject?: string;
    emailPotvrdjen?: boolean;
    googleOnly?: boolean;
    nedavnaGoogleProvjera?: boolean;
  } = {},
): Promise<E2ERegistriraniRacun> {
  const lozinka = opcije.lozinka ?? 'lozinka123';
  const odgovor = await page.request.post('/api/__e2e/registrirani-racun', {
    data: {
      email:
        opcije.email ??
        `e2e-fixture-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`,
      lozinka,
      nadimak: opcije.nadimak ?? jedinstveniNadimak('E2E'),
      googleSubject: opcije.googleSubject,
      emailPotvrdjen: opcije.emailPotvrdjen,
      googleOnly: opcije.googleOnly,
      nedavnaGoogleProvjera: opcije.nedavnaGoogleProvjera,
    },
  });
  if (!odgovor.ok()) {
    throw new Error(`E2E račun nije stvoren (${odgovor.status()}): ${await odgovor.text()}`);
  }
  return (await odgovor.json()) as E2ERegistriraniRacun;
}
