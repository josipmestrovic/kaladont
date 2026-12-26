import { describe, expect, it } from 'vitest';
import {
  MIN_RAZMAK_ULAZA_PX,
  PRAG_DUGE_PAUZE_MS,
  nastaviSat,
  odgodaDokUlazSlobodanMs,
  odgodaNakonPauze,
  osvjeziSat,
  pauzirajSat,
  procijenjeniY,
  smijeSpawnati,
  stvoriSatKolone,
  trebaResetiratiKolonu,
  ulazSlobodan,
} from './padajuce-rijeci-raspored.js';
import { INTERVAL_BOCNIH_RIJECI_MS } from './padajuce-rijeci-tempo.js';

describe('raspored bočnih riječi', () => {
  it('zamrznuti sat ne teče dok je kartica skrivena', () => {
    const sat = stvoriSatKolone(0);
    osvjeziSat(sat, 1000);
    pauzirajSat(sat, 1000);
    osvjeziSat(sat, 12_000);
    expect(sat.satMs).toBe(1000);
    const pauza = nastaviSat(sat, 12_000);
    expect(pauza).toBe(11_000);
    osvjeziSat(sat, 12_500);
    expect(sat.satMs).toBe(1500);
  });

  it('duga pauza zahtijeva reset kolone', () => {
    expect(trebaResetiratiKolonu(PRAG_DUGE_PAUZE_MS)).toBe(true);
    expect(trebaResetiratiKolonu(PRAG_DUGE_PAUZE_MS - 1)).toBe(false);
  });

  it('kratka pauza ne radi catch-up spawn i drži puni interval', () => {
    const sat = stvoriSatKolone(0);
    osvjeziSat(sat, 500);
    pauzirajSat(sat, 500);
    const pauza = nastaviSat(sat, 3500);
    expect(pauza).toBe(3000);
    expect(trebaResetiratiKolonu(pauza)).toBe(false);
    expect(odgodaNakonPauze(0)).toBe(INTERVAL_BOCNIH_RIJECI_MS);
    expect(smijeSpawnati(sat.satMs, 0)).toBe(false);
    osvjeziSat(sat, 3500 + INTERVAL_BOCNIH_RIJECI_MS);
    expect(smijeSpawnati(sat.satMs, 0)).toBe(true);
  });

  it('ne pušta novu riječ dok ulaz nije odmaknut', () => {
    expect(ulazSlobodan([-40, 90])).toBe(false);
    expect(ulazSlobodan([MIN_RAZMAK_ULAZA_PX, 400])).toBe(true);
    expect(procijenjeniY(4000, 30)).toBe(-40 + 120);
    expect(procijenjeniY(4000, 30)).toBeGreaterThanOrEqual(MIN_RAZMAK_ULAZA_PX);
    expect(odgodaDokUlazSlobodanMs([40], 30)).toBeGreaterThan(0);
    expect(odgodaDokUlazSlobodanMs([80], 30)).toBe(0);
  });

  it('pet zakazanih timeouta tijekom pauze ne smije spawnati na povratku', () => {
    const sat = stvoriSatKolone(0);
    let spawnano = 0;
    const zadnjiSpawn = 0;
    osvjeziSat(sat, 0);
    pauzirajSat(sat, 0);
    for (let i = 0; i < 5; i += 1) {
      osvjeziSat(sat, (i + 1) * 1000);
      if (!sat.pauzirano && smijeSpawnati(sat.satMs, zadnjiSpawn)) spawnano += 1;
    }
    expect(spawnano).toBe(0);
    const pauza = nastaviSat(sat, 5000);
    expect(trebaResetiratiKolonu(pauza)).toBe(false);
    expect(smijeSpawnati(sat.satMs, zadnjiSpawn)).toBe(false);
  });
});
