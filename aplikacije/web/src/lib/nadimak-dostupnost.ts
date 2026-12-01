import { jeValjanNadimak } from 'zajednicko';

export type StatusNadimka = 'prazno' | 'nevaljan' | 'provjera' | 'dostupan' | 'zauzet' | 'greska';

export type OdgovorDostupnostiNadimka = {
  status: number;
  kod?: string;
};

export type DohvatDostupnostiNadimka = (
  nadimak: string,
  signal: AbortSignal,
) => Promise<OdgovorDostupnostiNadimka>;

/**
 * Orkestracija debounce + generacije + AbortController za UI/API provjeru nadimka.
 * Namjerno izvan Svelte effecta radi testabilnosti i izolacije od status stanja.
 */
export function kreirajProvjeruDostupnostiNadimka(opcije: {
  dohvati: DohvatDostupnostiNadimka;
  onStatus: (status: StatusNadimka) => void;
  debounceMs?: number;
}) {
  const debounceMs = opcije.debounceMs ?? 400;
  let generacija = 0;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  let abortController: AbortController | undefined;
  let zadnjiTekst = '';

  function ocistiTimerIAbort(): void {
    clearTimeout(timeoutId);
    timeoutId = undefined;
    abortController?.abort();
    abortController = undefined;
  }

  function invalidiraj(): void {
    generacija += 1;
    ocistiTimerIAbort();
  }

  async function pokreniDohvat(trimmed: string, mojaGeneracija: number): Promise<void> {
    const kontroler = new AbortController();
    abortController = kontroler;
    try {
      const odgovor = await opcije.dohvati(trimmed, kontroler.signal);
      if (mojaGeneracija !== generacija || kontroler.signal.aborted) return;

      if (odgovor.status === 409 || odgovor.kod === 'NADIMAK_ZAUZET') {
        opcije.onStatus('zauzet');
        return;
      }
      if (odgovor.status === 400 || odgovor.kod === 'NEVALJAN_NADIMAK') {
        opcije.onStatus('nevaljan');
        return;
      }
      if (odgovor.status >= 200 && odgovor.status < 300 && (!odgovor.kod || odgovor.kod === 'dostupan')) {
        opcije.onStatus('dostupan');
        return;
      }
      opcije.onStatus('greska');
    } catch {
      if (mojaGeneracija !== generacija || kontroler.signal.aborted) return;
      opcije.onStatus('greska');
    }
  }

  function obradi(vrijednost: string): () => void {
    zadnjiTekst = vrijednost;
    invalidiraj();
    const mojaGeneracija = generacija;
    const trimmed = vrijednost.trim();

    if (!trimmed) {
      opcije.onStatus('prazno');
      return () => {
        invalidiraj();
      };
    }

    if (!jeValjanNadimak(trimmed)) {
      opcije.onStatus('nevaljan');
      return () => {
        invalidiraj();
      };
    }

    opcije.onStatus('provjera');
    timeoutId = setTimeout(() => {
      if (mojaGeneracija !== generacija) return;
      void pokreniDohvat(trimmed, mojaGeneracija);
    }, debounceMs);

    return () => {
      // Svaka promjena inputa / unmount povećava generaciju i prekida stale dohvat.
      invalidiraj();
    };
  }

  /** Ponovna provjera istog teksta (npr. nakon mrežne greške) bez obavezne izmjene inputa. */
  function ponovi(): () => void {
    return obradi(zadnjiTekst);
  }

  function dohvatiGeneraciju(): number {
    return generacija;
  }

  return { obradi, ponovi, dohvatiGeneraciju, invalidiraj };
}
