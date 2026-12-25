import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { zahtijevajIdentifikaciju, type ZahtjevSIgracem } from '../racuni/autentikacija.js';
import { isprazniRedAnalitike } from './red-upisa.js';
import { primijeniKlijentskiDogadjajTutoriala } from './tutorial.js';

const CEKANJE_POCETKA_TUTORIALA_MS = 300;

const ShemaDogadjaja = z.object({
  partijaId: z.string().uuid(),
  uredjaj: z.enum(['desktop', 'mobile']).optional(),
  zadnjiKorak: z.string().max(40).optional(),
  korak: z.string().max(40).optional(),
  akcija: z.enum(['viewed', 'completed']).optional(),
  trajanjeKorakaSec: z.number().int().min(0).max(86_400).optional(),
  predajaBlokirana: z.boolean().optional(),
  pomocKoristena: z.boolean().optional(),
  pomocIzbacilaBota: z.boolean().optional(),
  poteziIgraca: z.number().int().min(0).max(10_000).optional(),
  trajanjeSec: z.number().int().min(0).max(86_400).optional(),
  odustao: z.boolean().optional(),
}).strict();

export async function registrirajTutorialAnalitikaRute(app: FastifyInstance): Promise<void> {
  app.post('/tutorial/analitika', { preHandler: zahtijevajIdentifikaciju }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'no-store');
    const parsed = ShemaDogadjaja.safeParse(zahtjev.body);
    if (!parsed.success) {
      return odgovor.code(400).send({ ok: false, greska: 'Neispravni podaci analitike tutoriala.' });
    }
    const igrac = (zahtjev as ZahtjevSIgracem).igrac;
    if (!igrac) return odgovor.code(401).send({ ok: false, greska: 'Potrebna je identifikacija.' });
    const dogadaj = {
      ...parsed.data,
      igracId: igrac.id,
    };
    let primijenjeno = await primijeniKlijentskiDogadjajTutoriala(dogadaj);
    if (!primijenjeno) {
      const rok = Date.now() + CEKANJE_POCETKA_TUTORIALA_MS;
      while (!primijenjeno && Date.now() < rok) {
        await isprazniRedAnalitike(rok - Date.now());
        primijenjeno = await primijeniKlijentskiDogadjajTutoriala(dogadaj);
        if (!primijenjeno && Date.now() < rok) {
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      }
    }
    if (!primijenjeno) {
      return odgovor.code(403).send({ ok: false, greska: 'Analitika tutoriala nije dostupna.' });
    }
    return { ok: true };
  });
}
