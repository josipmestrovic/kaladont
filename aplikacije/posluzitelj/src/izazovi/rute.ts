import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { konfiguracija } from '../konfiguracija.js';
import { zahtijevajAdmina, zahtijevajIdentifikaciju, type ZahtjevSIgracem } from '../racuni/autentikacija.js';
import { dohvatiPokusajPoId, izgradiOdgovorKataloga } from './pohrana.js';
import { migrirajGostIzazovDana } from './dnevni.js';

function izazovOmogucen(): boolean {
  return konfiguracija.IZAZOV_OMOGUCEN === 'true';
}

export async function registrirajIzazoviRute(app: FastifyInstance): Promise<void> {
  app.get('/izazovi', { preHandler: zahtijevajIdentifikaciju }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'private, no-store');
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    return izgradiOdgovorKataloga(igrac.id, izazovOmogucen());
  });

  app.get('/izazovi/pokusaji/:id', { preHandler: zahtijevajIdentifikaciju }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'private, no-store');
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    const id = z.string().uuid().safeParse((zahtjev.params as { id?: string }).id);
    if (!id.success) {
      return odgovor.code(400).send({ ok: false, kod: 'NEVALJAN_ZAHTJEV', greska: 'Neispravan ID pokušaja.' });
    }
    const pokusaj = await dohvatiPokusajPoId(id.data);
    if (!pokusaj) {
      return odgovor.code(404).send({ ok: false, kod: 'NIJE_PRONADENO', greska: 'Pokušaj nije pronađen.' });
    }
    const jeAdmin = igrac.vrsta === 'admin';
    if (pokusaj.igracId !== igrac.id && !jeAdmin) {
      return odgovor.code(403).send({ ok: false, kod: 'ZABRANJENO', greska: 'Nemate pristup ovom pokušaju.' });
    }
    const metrics = (pokusaj.metrics ?? {}) as {
      goalProgress?: unknown;
      dugeRijeci?: number;
      rijetkeRijeci?: number;
      uspjesniDokazi?: number;
      imaPravuPogresku?: boolean;
      prihvaceneRijeci?: number;
      settlement?: {
        firstCompletion?: boolean;
        challengeXp?: { nominal: number; awarded: number };
        missionXp?: { nominal: number; awarded: number };
        izazivac?: { zvjezdice: number; novaRazina: number };
        novaDostignuca?: { id: string; novaRazina: number; maksimalnaRazina: number }[];
        novoOtkljucaniIds?: string[];
        milestone?: { prag: 15 | 30 | 45 | 60; awardedXp: number }[];
        dnevniXp?: { nominal: number; awarded: number; upravoDodijeljen: boolean };
      };
    };
    const s = metrics.settlement;
    return {
      ok: true,
      pokusaj: {
        attemptId: pokusaj.id,
        challengeId: pokusaj.challengeId,
        status: pokusaj.status,
        reason: pokusaj.reason,
        partijaId: pokusaj.partijaId,
        startedAt: pokusaj.startedAt.toISOString(),
        terminalAt: pokusaj.terminalAt?.toISOString() ?? null,
        resultsVisibleAt: pokusaj.resultsVisibleAt?.toISOString() ?? null,
        gameWon: pokusaj.gameWon,
        metrics: pokusaj.metrics,
        goalProgress: metrics.goalProgress ?? null,
        snapshot: pokusaj.snapshot,
        settlementState: pokusaj.settlementState,
        accountTypeAtStart: pokusaj.accountTypeAtStart,
        definitionVersion: pokusaj.definitionVersion,
        firstCompletion: s?.firstCompletion ?? false,
        challengeXp: s?.challengeXp ?? { nominal: 0, awarded: 0 },
        missionXp: s?.missionXp ?? { nominal: 0, awarded: 0 },
        izazivac: s?.izazivac ?? { zvjezdice: 0, novaRazina: 0 },
        novoOtkljucaniIds: s?.novoOtkljucaniIds ?? [],
        milestone: s?.milestone ?? [],
        dnevniXp: s?.dnevniXp ?? { nominal: 0, awarded: 0, upravoDodijeljen: false },
      },
    };
  });

  app.post('/izazovi/migriraj-dnevni-gosta', { preHandler: zahtijevajIdentifikaciju }, async (zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'private, no-store');
    const igrac = (zahtjev as ZahtjevSIgracem).igrac!;
    if (igrac.vrsta === 'gost') {
      return odgovor.code(403).send({ ok: false, kod: 'REGISTRACIJA_POTREBNA', greska: 'Migracija Izazova dana zahtijeva registrirani račun.' });
    }
    const rezultat = await migrirajGostIzazovDana(igrac.id);
    return { ok: true, ...rezultat };
  });

  // Admin-only smoke za flag (opcionalno; ne izlaže tuđi napredak).
  app.get('/admin/izazovi/status', { preHandler: zahtijevajAdmina }, async (_zahtjev, odgovor) => {
    odgovor.header('Cache-Control', 'private, no-store');
    return { ok: true, omogucen: izazovOmogucen() };
  });
}
