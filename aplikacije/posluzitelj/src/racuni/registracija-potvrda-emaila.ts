import type { FastifyInstance } from 'fastify';
import {
  porukaPotvrdeEmaila,
  pokusajPoslatiEmailDetaljno,
  type IshodSlanjaEmaila,
} from '../email.js';
import { konfiguracija } from '../konfiguracija.js';

export async function posaljiPotvrduRegistracijeNaCekanju(
  app: FastifyInstance,
  email: string,
  potvrdaEmailToken: string,
): Promise<IshodSlanjaEmaila> {
  const poveznica = new URL(
    `/potvrda-registracije?token=${encodeURIComponent(potvrdaEmailToken)}`,
    konfiguracija.JAVNA_ADRESA,
  ).toString();
  return pokusajPoslatiEmailDetaljno(
    app.log,
    email,
    porukaPotvrdeEmaila(poveznica),
    'pending-potvrda',
  );
}
