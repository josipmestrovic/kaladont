import { TUTORIAL_VERZIJA } from 'zajednicko';
import { apiUrl } from './api-url.js';
import { dohvatiAuthToken, jeRegistriranKorisnik } from './identitet.js';
import { zabiljeziUmamiDogadjaj } from './umami.js';

export type UredjajTutoriala = 'desktop' | 'mobile';

export function uredjajTutoriala(): UredjajTutoriala {
  if (typeof window === 'undefined') return 'desktop';
  return window.matchMedia('(max-width: 999px)').matches ? 'mobile' : 'desktop';
}

export function korakZaAnalitiku(korak: string | null): string {
  if (!korak) return 'free_play';
  if (korak === 'unos') return 'word_input';
  if (korak === 'predaja') return 'surrender_intro';
  if (korak === 'cestitka') return 'free_play';
  if (korak === 'prilika') return 'dangerous_help';
  if (korak === 'ispadanje') return 'free_play';
  if (korak === 'zavrsetak') return 'game_end';
  return korak;
}

export function jePrivremenoSkrivanjeStranice(ulaz: {
  persisted?: boolean;
}): boolean {
  return ulaz.persisted === true;
}

export function brojIspalihBotova(
  eliminacije: { igracId: string }[],
  sjedala: { igracId: string; jeBot: boolean }[],
): number {
  const botovi = new Set(sjedala.filter((sjedalo) => sjedalo.jeBot).map((sjedalo) => sjedalo.igracId));
  return eliminacije.filter((eliminacija) => botovi.has(eliminacija.igracId)).length;
}

export function pomocUspjelaUProzoru(ulaz: {
  botoviPrije: number;
  botoviSada: number;
  rijecOdigrana: boolean;
  brojIskoristenihPrijeRijeci: number | null;
  brojIskoristenihSada: number;
}): boolean {
  if (!ulaz.rijecOdigrana || ulaz.botoviSada <= ulaz.botoviPrije) return false;
  return ulaz.brojIskoristenihPrijeRijeci == null
    || ulaz.brojIskoristenihSada <= ulaz.brojIskoristenihPrijeRijeci + 1;
}

export function ishodPomociTutoriala(ulaz: {
  botoviPrije: number;
  botoviSada: number;
  rijecOdigrana: boolean;
  brojIskoristenihPrijeRijeci: number | null;
  brojIskoristenihSada: number;
  tutorialZavrsen: boolean;
  uspjehZapamcen?: boolean;
}): 'da' | 'ne' | null {
  if (ulaz.uspjehZapamcen) return 'da';
  if (!ulaz.rijecOdigrana) return ulaz.tutorialZavrsen ? 'ne' : null;
  const uProzoruPomoci = ulaz.brojIskoristenihPrijeRijeci == null
    || ulaz.brojIskoristenihSada <= ulaz.brojIskoristenihPrijeRijeci + 1;
  // Poslužitelj prvo šalje potez:prihvacen (brojač +1), zatim eliminaciju, a ACK tek nakon toga.
  // Kasniji potez smije dati ne samo ako uspjeh pomoći nije već zapamćen.
  if (pomocUspjelaUProzoru(ulaz)) return 'da';
  if (!uProzoruPomoci) return 'ne';
  if (ulaz.tutorialZavrsen) return 'ne';
  return null;
}

export function greskaTutorialaIzKoda(kod: string | undefined): string {
  if (kod === 'RIJEC_NE_POSTOJI' || kod === 'VLASTITO_IME') return 'not_in_dict';
  if (kod === 'KRIVA_SLOVA') return 'wrong_prefix';
  if (kod === 'PREKRATKA_RIJEC') return 'too_short';
  if (kod === 'RIJEC_ISKORISTENA') return 'repeated';
  if (kod === 'TUTORIAL_PRILIKA') return 'tutorial_help';
  if (kod === 'NEDOPUSTENA_VRSTA' || kod === 'NIJE_OSNOVNI_OBLIK') return 'invalid_form';
  return 'other';
}

function tekst(vrijednost: string | number | boolean): string {
  return String(vrijednost);
}

export function posaljiTutorialAnalitiku(
  tijelo: Record<string, unknown>,
  opcije: { keepalive?: boolean } = {},
): void {
  if (typeof window === 'undefined') return;
  const token = dohvatiAuthToken();
  if (!token) return;
  try {
    void fetch(apiUrl('/tutorial/analitika'), {
      method: 'POST',
      credentials: 'include',
      keepalive: opcije.keepalive === true,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(tijelo),
    }).catch(() => undefined);
  } catch {
    // analitika ne smije rušiti UI
  }
}

export function zabiljeziPocetakTutorialaUmami(): void {
  zabiljeziUmamiDogadjaj('tutorial-pokrenut', {
    uredjaj: uredjajTutoriala(),
    gost: jeRegistriranKorisnik() ? 'ne' : 'da',
    verzija: TUTORIAL_VERZIJA,
  });
}

export function zabiljeziKorakTutoriala(ulaz: {
  korak: string;
  akcija: 'viewed' | 'completed';
  trajanjeSec: number;
  partijaId?: string | null;
}): void {
  zabiljeziUmamiDogadjaj('tutorial-korak', {
    korak: ulaz.korak,
    akcija: ulaz.akcija,
    vrijeme_sec: tekst(Math.max(0, Math.round(ulaz.trajanjeSec))),
  });
  if (!ulaz.partijaId) return;
  posaljiTutorialAnalitiku({
    partijaId: ulaz.partijaId,
    uredjaj: uredjajTutoriala(),
    zadnjiKorak: ulaz.korak,
    korak: ulaz.korak,
    akcija: ulaz.akcija,
    trajanjeKorakaSec: Math.max(0, Math.round(ulaz.trajanjeSec)),
  });
}

export { tekst as tekstUmami };
