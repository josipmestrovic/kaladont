import { afterEach, describe, expect, it, vi } from 'vitest';
import { kreirajProvjeruDostupnostiNadimka, type StatusNadimka } from './nadimak-dostupnost.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('kreirajProvjeruDostupnostiNadimka', () => {
  it('jedna stabilna vrijednost pokreće točno jedan dohvat', async () => {
    vi.useFakeTimers();
    const statusi: StatusNadimka[] = [];
    const dohvati = vi.fn(async () => ({ status: 200 }));
    const provjera = kreirajProvjeruDostupnostiNadimka({
      debounceMs: 50,
      onStatus: (s) => statusi.push(s),
      dohvati,
    });

    const ocisti = provjera.obradi('Stabilan1');
    expect(statusi.at(-1)).toBe('provjera');
    await vi.advanceTimersByTimeAsync(50);
    await Promise.resolve();
    expect(dohvati).toHaveBeenCalledTimes(1);
    expect(statusi.at(-1)).toBe('dostupan');
    ocisti();
  });

  it('stale odgovor nakon brisanja i promjene inputa se ignorira', async () => {
    vi.useFakeTimers();
    const statusi: StatusNadimka[] = [];
    let odblokirajPrvi!: () => void;
    const prviOdgovor = new Promise<{ status: number }>((resolve) => {
      odblokirajPrvi = () => resolve({ status: 200 });
    });
    const dohvati = vi
      .fn()
      .mockImplementationOnce(async (_nadimak, signal: AbortSignal) => {
        await prviOdgovor;
        if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
        return { status: 200 };
      })
      .mockImplementationOnce(async () => ({ status: 409, kod: 'NADIMAK_ZAUZET' }));

    const provjera = kreirajProvjeruDostupnostiNadimka({
      debounceMs: 20,
      onStatus: (s) => statusi.push(s),
      dohvati,
    });

    const ocistiPrvi = provjera.obradi('StariNick');
    await vi.advanceTimersByTimeAsync(20);
    expect(dohvati).toHaveBeenCalledTimes(1);

    ocistiPrvi();
    const ocistiPrazno = provjera.obradi('');
    expect(statusi.at(-1)).toBe('prazno');
    ocistiPrazno();

    const ocistiNovi = provjera.obradi('NoviNick');
    await vi.advanceTimersByTimeAsync(20);
    await Promise.resolve();
    expect(dohvati).toHaveBeenCalledTimes(2);
    expect(statusi.at(-1)).toBe('zauzet');

    odblokirajPrvi();
    await Promise.resolve();
    await Promise.resolve();
    expect(statusi.at(-1)).toBe('zauzet');
    expect(statusi.filter((s) => s === 'dostupan')).toHaveLength(0);
    ocistiNovi();
  });

  it('mrežna greška omogućuje retry bez promjene nadimka; 409 nikad nije dostupan', async () => {
    vi.useFakeTimers();
    const statusi: StatusNadimka[] = [];
    const dohvati = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({ status: 409, kod: 'NADIMAK_ZAUZET' });

    const provjera = kreirajProvjeruDostupnostiNadimka({
      debounceMs: 10,
      onStatus: (s) => statusi.push(s),
      dohvati,
    });

    const ocisti = provjera.obradi('RetryNick');
    await vi.advanceTimersByTimeAsync(10);
    await Promise.resolve();
    expect(statusi.at(-1)).toBe('greska');
    expect(dohvati).toHaveBeenCalledTimes(1);

    const ocistiRetry = provjera.ponovi();
    await vi.advanceTimersByTimeAsync(10);
    await Promise.resolve();
    expect(dohvati).toHaveBeenCalledTimes(2);
    expect(statusi.at(-1)).toBe('zauzet');
    expect(statusi).not.toContain('dostupan');
    ocisti();
    ocistiRetry();
  });
});
