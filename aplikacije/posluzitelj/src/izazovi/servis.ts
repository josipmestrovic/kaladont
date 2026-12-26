/**
 * Rezervacija starta Izazova + stub motora (PR01).
 * Pravo spajanje na motor-partije dolazi u PR03.
 */
import { randomBytes } from 'node:crypto';
import {
  definicijaIzazova,
  dostupnostIzazova,
  izazovDanaZaDatum,
  jeIdIzazova,
  lokalniDatumIso,
  NAZIVI_LEVELA_IZAZOVA,
  type IdIzazova,
  type KodGreske,
  type PotvrdaIzazova,
} from 'zajednicko';
import {
  dohvatiPokusajPoId,
  dohvatiPokusajPoRequestId,
  dohvatiZavrseneChallengeIds,
  oznaciTehnickiPrekinuto,
  umetniRezerviraniPokusaj,
  type RedakPokusajaIzazova,
} from './pohrana.js';

export interface RezultatRezervacijeIzazova {
  ok: true;
  pokusaj: RedakPokusajaIzazova;
  pokrenut: boolean;
  partijaId: string | null;
}

export interface GreskaRezervacijeIzazova {
  ok: false;
  kod: KodGreske;
  poruka: string;
}

/**
 * Hook za pokretanje partije. PR01 stub uvijek vraća greska;
 * PR03 zamjenjuje pravom implementacijom.
 */
export type PokreniPartijuIzazova = (ulaz: {
  attemptId: string;
  igracId: string;
  challengeId: IdIzazova;
}) => Promise<{ ok: true; partijaId: string } | { ok: false; razlog: string }>;

export const stubPokreniPartijuIzazova: PokreniPartijuIzazova = async () => ({
  ok: false,
  razlog: 'motor_nije_spojen',
});

export async function rezervirajPokusajIzazova(ulaz: {
  igracId: string;
  vrsta: 'gost' | 'registriran' | 'admin';
  challengeId: string;
  requestId: string;
  omogucen: boolean;
  dnevni?: boolean;
  pokreniPartiju?: PokreniPartijuIzazova;
}): Promise<RezultatRezervacijeIzazova | GreskaRezervacijeIzazova> {
  if (!ulaz.omogucen) {
    return { ok: false, kod: 'IZAZOV_NEDOSTUPAN', poruka: 'Izazov trenutačno nije dostupan.' };
  }
  if (!jeIdIzazova(ulaz.challengeId)) {
    return { ok: false, kod: 'NEVALJAN_PAYLOAD', poruka: 'Nepoznat izazov.' };
  }
  if (typeof ulaz.requestId !== 'string' || ulaz.requestId.length < 8 || ulaz.requestId.length > 128) {
    return { ok: false, kod: 'NEVALJAN_PAYLOAD', poruka: 'Neispravan requestId.' };
  }

  const postojeći = await dohvatiPokusajPoRequestId(ulaz.igracId, ulaz.requestId);
  if (postojeći) {
    if (postojeći.challengeId !== ulaz.challengeId) {
      return { ok: false, kod: 'NEVALJAN_PAYLOAD', poruka: 'requestId je već iskorišten za drugi izazov.' };
    }
    return {
      ok: true,
      pokusaj: postojeći,
      pokrenut: Boolean(postojeći.partijaId) && postojeći.status === 'u_tijeku',
      partijaId: postojeći.partijaId,
    };
  }

  const definicija = definicijaIzazova(ulaz.challengeId);
  const zavrseni = await dohvatiZavrseneChallengeIds(ulaz.igracId);
  const { status, razlog } = dostupnostIzazova(definicija, zavrseni);
  const sada = new Date();
  const danas = lokalniDatumIso(sada);
  const jeDanasnjiDnevni = izazovDanaZaDatum(danas).id === definicija.id;
  if (ulaz.dnevni && !jeDanasnjiDnevni) {
    return { ok: false, kod: 'NEVALJAN_PAYLOAD', poruka: 'Ovaj izazov nije današnji Izazov dana.' };
  }
  const zaobidiZakljucavanje = Boolean(ulaz.dnevni && jeDanasnjiDnevni && status === 'zakljucan');
  if (status === 'zakljucan' && !zaobidiZakljucavanje) {
    const poruka = razlog?.vrsta === 'prethodni_level'
      ? `Najprije dovrši level ${razlog.level} (${NAZIVI_LEVELA_IZAZOVA[razlog.level]}).`
      : razlog?.vrsta === 'prethodni_izazovi_formata'
        ? `Najprije dovrši prethodna 4 izazova ovog formata (${4 - razlog.nedostaje.length}/4).`
        : 'Izazov je zaključan.';
    return { ok: false, kod: 'IZAZOV_ZAKLJUCAN', poruka };
  }

  const accountTypeAtStart = ulaz.vrsta === 'gost' ? 'gost' as const : 'registriran' as const;
  let pokusaj: RedakPokusajaIzazova;
  try {
    pokusaj = await umetniRezerviraniPokusaj({
      igracId: ulaz.igracId,
      requestId: ulaz.requestId,
      definicija,
      accountTypeAtStart,
      seed: randomBytes(16).toString('hex'),
      dnevniDatum: jeDanasnjiDnevni ? danas : null,
      dnevniZaobilazakZakljucavanja: zaobidiZakljucavanje,
    });
  } catch (greska: unknown) {
    if (
      greska instanceof Error
      && greska.message === 'RACUN_NEAKTIVAN'
    ) {
      return {
        ok: false,
        kod: 'IZAZOV_NEDOSTUPAN',
        poruka: 'Račun više nije dostupan.',
      };
    }
    // Unique aktivni pokušaj / requestId utrka
    const ponovno = await dohvatiPokusajPoRequestId(ulaz.igracId, ulaz.requestId);
    if (ponovno) {
      return {
        ok: true,
        pokusaj: ponovno,
        pokrenut: Boolean(ponovno.partijaId) && ponovno.status === 'u_tijeku',
        partijaId: ponovno.partijaId,
      };
    }
    if (jeKonfliktAktivnogPokusaja(greska)) {
      return {
        ok: false,
        kod: 'IZAZOV_AKTIVAN',
        poruka: 'Već imaš aktivan pokušaj Izazova. Dovrši ga ili pričekaj završetak.',
      };
    }
    throw greska;
  }

  const pokreni = ulaz.pokreniPartiju ?? stubPokreniPartijuIzazova;
  let motor: Awaited<ReturnType<PokreniPartijuIzazova>>;
  try {
    motor = await pokreni({
      attemptId: pokusaj.id,
      igracId: ulaz.igracId,
      challengeId: definicija.id,
    });
  } catch {
    // Rezervacija mora izaći iz aktivnog statusa — inače unique index zaključa igrača.
    const terminalni = await oznaciTehnickiPrekinuto(pokusaj.id);
    return {
      ok: true,
      pokusaj: terminalni ?? { ...pokusaj, status: 'tehnicki_prekinuto' },
      pokrenut: false,
      partijaId: null,
    };
  }

  if (!motor.ok) {
    const terminalni = await oznaciTehnickiPrekinuto(pokusaj.id);
    return {
      ok: true,
      pokusaj: terminalni ?? { ...pokusaj, status: 'tehnicki_prekinuto' },
      pokrenut: false,
      partijaId: null,
    };
  }

  // Voditelj (PR03) CAS-a rezerviran → u_tijeku; osvježi redak za potvrdu.
  const osvjezen = await dohvatiPokusajPoId(pokusaj.id);
  return {
    ok: true,
    pokusaj: osvjezen ?? {
      ...pokusaj,
      status: 'u_tijeku',
      partijaId: motor.partijaId,
    },
    pokrenut: true,
    partijaId: motor.partijaId,
  };
}

function jeKonfliktAktivnogPokusaja(greska: unknown): boolean {
  const tekst = greska instanceof Error ? `${greska.message} ${String((greska as { cause?: unknown }).cause ?? '')}` : String(greska);
  if (tekst.includes('uq_pokusaji_izazova_aktivan_igrac')) return true;
  const cause = greska && typeof greska === 'object' && 'cause' in greska
    ? (greska as { cause?: { code?: string; constraint_name?: string } }).cause
    : undefined;
  return cause?.code === '23505' && (
    cause.constraint_name === 'uq_pokusaji_izazova_aktivan_igrac'
    || Boolean(cause.constraint_name?.includes('aktivan_igrac'))
  );
}

export function potvrdaIzRezultata(rezultat: RezultatRezervacijeIzazova | GreskaRezervacijeIzazova): Parameters<PotvrdaIzazova>[0] {
  if (!rezultat.ok) {
    return { rezerviran: false, kod: rezultat.kod, poruka: rezultat.poruka };
  }
  return {
    rezerviran: true,
    attemptId: rezultat.pokusaj.id,
    challengeId: rezultat.pokusaj.challengeId as IdIzazova,
    pokrenut: rezultat.pokrenut,
    partijaId: rezultat.partijaId,
    status: rezultat.pokusaj.status,
  };
}
