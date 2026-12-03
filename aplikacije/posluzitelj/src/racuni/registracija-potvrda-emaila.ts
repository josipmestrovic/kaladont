import type { FastifyInstance } from 'fastify';
import { porukaPotvrdeEmaila, pokusajPoslatiEmail } from '../email.js';
import { konfiguracija } from '../konfiguracija.js';

export async function posaljiPotvrduRegistracijeNaCekanju(
  app: FastifyInstance,
  email: string,
  potvrdaEmailToken: string,
): Promise<void> {
  const poveznica = new URL(
    `/potvrda-registracije?token=${encodeURIComponent(potvrdaEmailToken)}`,
    konfiguracija.JAVNA_ADRESA,
  ).toString();
  await pokusajPoslatiEmail(
    app.log,
    email,
    porukaPotvrdeEmaila(poveznica),
    'pending-potvrda',
  );
}
