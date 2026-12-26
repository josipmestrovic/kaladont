import type { FastifyInstance } from 'fastify';
import { zahtijevajIdentifikaciju, type ZahtjevSIgracem } from '../racuni/autentikacija.js';
import { dohvatiDnevniCiljTreninga } from './dnevni-cilj.js';

export async function registrirajTreningRute(app: FastifyInstance): Promise<void> {
  app.get('/trening/dnevni-cilj', { preHandler: zahtijevajIdentifikaciju }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'private, no-store');
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    return { ok: true, ...(await dohvatiDnevniCiljTreninga(igrac.id)) };
  });
}
