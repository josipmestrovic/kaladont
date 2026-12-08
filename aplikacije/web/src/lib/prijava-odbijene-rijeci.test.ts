import { describe, expect, it, vi } from 'vitest';
import { ApiGreska } from './api.js';
import {
  TEKST_HVALA_ODBIJENU,
  TEKST_LIMIT_ODBIJENU,
  TEKST_PRIJAVI_ODBIJENU,
  ishodIzStatusaPrijave,
  natpisGumbaPrijaveOdbijene,
  posaljiPrijavuOdbijeneRijeci,
  procitajPrijavljeneOdbijene,
  smijePrijavitiOdbijenuUzGresku,
  zapisiPrijavljeneOdbijene,
} from './prijava-odbijene-rijeci.js';

describe('prijava odbijene riječi', () => {
  it('gumb uz grešku postoji samo za riječ koje nema u rječniku', () => {
    expect(smijePrijavitiOdbijenuUzGresku('RIJEC_NE_POSTOJI')).toBe(true);
    expect(smijePrijavitiOdbijenuUzGresku('RIJEC_ISKORISTENA')).toBe(false);
    expect(smijePrijavitiOdbijenuUzGresku('VLASTITO_IME')).toBe(false);
    expect(smijePrijavitiOdbijenuUzGresku(null)).toBe(false);
  });

  it('samo uspjeh i 409 daju prijavljeno, 429 je limit', () => {
    expect(ishodIzStatusaPrijave(200)).toEqual({ vrsta: 'prijavljeno', brojiLimit: true });
    expect(ishodIzStatusaPrijave(409)).toEqual({ vrsta: 'prijavljeno', brojiLimit: false });
    expect(ishodIzStatusaPrijave(429)).toEqual({ vrsta: 'limit' });
    expect(ishodIzStatusaPrijave(401).vrsta).toBe('greska');
    expect(ishodIzStatusaPrijave(403).vrsta).toBe('greska');
    expect(ishodIzStatusaPrijave(404).vrsta).toBe('greska');
    expect(ishodIzStatusaPrijave(500).vrsta).toBe('greska');
  });

  it('ne šalje drugi put istu riječ ni kad je limit ili slanje u tijeku', async () => {
    const posalji = vi.fn(async () => {});
    const zajednicko = { partijaId: 'p1', rijec: 'KsFdFd', posalji };
    expect(await posaljiPrijavuOdbijeneRijeci({ ...zajednicko, vecPrijavljeno: true, uTijeku: false, limit: false })).toEqual({ vrsta: 'preskoceno' });
    expect(await posaljiPrijavuOdbijeneRijeci({ ...zajednicko, vecPrijavljeno: false, uTijeku: true, limit: false })).toEqual({ vrsta: 'preskoceno' });
    expect(await posaljiPrijavuOdbijeneRijeci({ ...zajednicko, vecPrijavljeno: false, uTijeku: false, limit: true })).toEqual({ vrsta: 'preskoceno' });
    expect(posalji).not.toHaveBeenCalled();
  });

  it('409 tretira kao već prijavljeno i ne šalje Hvala za ostale greške', async () => {
    const posalji = vi.fn(async () => {
      throw new ApiGreska(409, 'Ovu si riječ već prijavio/la.');
    });
    expect(await posaljiPrijavuOdbijeneRijeci({
      partijaId: 'p1',
      rijec: 'ksfdfd',
      vecPrijavljeno: false,
      uTijeku: false,
      limit: false,
      posalji,
    })).toEqual({ vrsta: 'prijavljeno', brojiLimit: false });
    expect(posalji).toHaveBeenCalledWith({ partijaId: 'p1', tip: 'za_dodavanje', rijec: 'ksfdfd' });

    const odbijeno = vi.fn(async () => {
      throw new ApiGreska(429, 'Dosegnut je limit.');
    });
    expect((await posaljiPrijavuOdbijeneRijeci({
      partijaId: 'p1',
      rijec: 'druga',
      vecPrijavljeno: false,
      uTijeku: false,
      limit: false,
      posalji: odbijeno,
    })).vrsta).toBe('limit');
  });

  it('natpis i spremnik dijele istu riječ nakon reloada', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => { mem.set(k, v); },
    };
    zapisiPrijavljeneOdbijene(storage, 'partija-1', ['ksfdfd']);
    const prijavljene = new Set(procitajPrijavljeneOdbijene(storage, 'partija-1'));
    expect(natpisGumbaPrijaveOdbijene({
      rijec: 'KSFDFD',
      prijavljene,
      uTijeku: new Set(),
      limit: false,
    })).toBe(TEKST_HVALA_ODBIJENU);
    expect(natpisGumbaPrijaveOdbijene({
      rijec: 'nova',
      prijavljene,
      uTijeku: new Set(),
      limit: true,
    })).toBe(TEKST_LIMIT_ODBIJENU);
    expect(natpisGumbaPrijaveOdbijene({
      rijec: 'nova',
      prijavljene,
      uTijeku: new Set(),
      limit: false,
    })).toBe(TEKST_PRIJAVI_ODBIJENU);
  });
});
