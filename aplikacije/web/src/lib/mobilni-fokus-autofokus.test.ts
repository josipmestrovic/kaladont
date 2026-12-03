import { describe, expect, it } from 'vitest';
import {
  jeTehnickiGubitakFokusa,
  kljucAutofokusaPoteza,
  smijePokusatiAutofokus,
  stvoriAutofokusPoteza,
} from './mobilni-fokus-autofokus.js';

function mockInput(opcije: { disabled?: boolean; visible?: boolean } = {}): HTMLInputElement {
  const visible = opcije.visible !== false;
  return {
    disabled: Boolean(opcije.disabled),
    getClientRects: () => (visible ? [{ width: 10, height: 10 } as DOMRect] : []),
  } as unknown as HTMLInputElement;
}

describe('mobilni-fokus-autofokus', () => {
  it('readiness: traži isti partijaId/turnToken, enabled i vidljiv input', () => {
    const input = mockInput();
    expect(
      smijePokusatiAutofokus({
        partijaId: 'p1',
        ocekivaniPartijaId: 'p1',
        turnToken: 't1',
        ocekivaniTurnToken: 't1',
        jeNaPotezu: true,
        jePocetniPrijelaz: false,
        gameplayZavrsen: false,
        namjernoZatvoren: false,
        input,
      }),
    ).toBe(true);

    expect(
      smijePokusatiAutofokus({
        partijaId: 'p1',
        ocekivaniPartijaId: 'p1',
        turnToken: 't1',
        ocekivaniTurnToken: 't1',
        jeNaPotezu: true,
        jePocetniPrijelaz: false,
        gameplayZavrsen: false,
        namjernoZatvoren: false,
        input: mockInput({ disabled: true }),
      }),
    ).toBe(false);

    expect(
      smijePokusatiAutofokus({
        partijaId: 'p1',
        ocekivaniPartijaId: 'p1',
        turnToken: 'stari',
        ocekivaniTurnToken: 't1',
        jeNaPotezu: true,
        jePocetniPrijelaz: false,
        gameplayZavrsen: false,
        namjernoZatvoren: false,
        input,
      }),
    ).toBe(false);
  });

  it('blokira početni prijelaz, terminal i namjerni blur', () => {
    const baza = {
      partijaId: 'p1',
      ocekivaniPartijaId: 'p1',
      turnToken: 't1',
      ocekivaniTurnToken: 't1',
      jeNaPotezu: true,
      jePocetniPrijelaz: false,
      gameplayZavrsen: false,
      namjernoZatvoren: false,
      input: mockInput(),
    };
    expect(smijePokusatiAutofokus({ ...baza, jePocetniPrijelaz: true })).toBe(false);
    expect(smijePokusatiAutofokus({ ...baza, gameplayZavrsen: true })).toBe(false);
    expect(smijePokusatiAutofokus({ ...baza, namjernoZatvoren: true })).toBe(false);
    expect(smijePokusatiAutofokus({ ...baza, jeNaPotezu: false })).toBe(false);
  });

  it('namjerni blur zaustavlja recovery tijekom istog poteza; novi potez resetira', () => {
    const a = stvoriAutofokusPoteza();
    const k1 = kljucAutofokusaPoteza({ partijaId: 'p', turnToken: 't1', prefiks: 'ka' });
    a.noviPotez(k1);
    expect(a.trebaPokusaj()).toBe(true);
    a.obiljeziNamjerniBlur();
    expect(a.trebaPokusaj()).toBe(false);
    expect(a.namjernoZatvoren()).toBe(true);
    a.istiPotez(k1);
    expect(a.trebaPokusaj()).toBe(false);

    const k2 = kljucAutofokusaPoteza({ partijaId: 'p', turnToken: 't2', prefiks: 'la' });
    a.noviPotez(k2);
    expect(a.namjernoZatvoren()).toBe(false);
    expect(a.trebaPokusaj()).toBe(true);
  });

  it('neuspjeh ostavlja pending; uspjeh i terminal ga gase', () => {
    const a = stvoriAutofokusPoteza();
    a.noviPotez('p|t|ab');
    expect(a.preostaliRecovery()).toBe(2);
    a.potrosiRecovery();
    expect(a.preostaliRecovery()).toBe(1);
    expect(a.trebaPokusaj()).toBe(true);
    a.biljeziDomFokus();
    expect(a.trebaPokusaj()).toBe(false);
    a.noviPotez('p|t2|cd');
    a.otkazi();
    expect(a.trebaPokusaj()).toBe(false);
  });

  it('input koji naknadno postaje enabled: readiness postaje true', () => {
    const disabled = mockInput({ disabled: true });
    const uvjeti = {
      partijaId: 'p1',
      ocekivaniPartijaId: 'p1',
      turnToken: 't1',
      ocekivaniTurnToken: 't1',
      jeNaPotezu: true,
      jePocetniPrijelaz: false,
      gameplayZavrsen: false,
      namjernoZatvoren: false,
      input: disabled,
    };
    expect(smijePokusatiAutofokus(uvjeti)).toBe(false);
    expect(smijePokusatiAutofokus({ ...uvjeti, input: mockInput({ disabled: false }) })).toBe(true);
  });

  it('zastarjeli turnToken i terminalna eliminacija gase pending autofokus', () => {
    const a = stvoriAutofokusPoteza();
    a.noviPotez(kljucAutofokusaPoteza({ partijaId: 'p', turnToken: 't1', prefiks: 'ka' }));
    expect(a.trebaPokusaj()).toBe(true);
    expect(
      smijePokusatiAutofokus({
        partijaId: 'p',
        ocekivaniPartijaId: 'p',
        turnToken: 't2',
        ocekivaniTurnToken: 't1',
        jeNaPotezu: true,
        jePocetniPrijelaz: false,
        gameplayZavrsen: false,
        namjernoZatvoren: false,
        input: mockInput(),
      }),
    ).toBe(false);
    a.otkazi();
    expect(a.trebaPokusaj()).toBe(false);

    a.noviPotez(kljucAutofokusaPoteza({ partijaId: 'p', turnToken: 't3', prefiks: 'la' }));
    expect(
      smijePokusatiAutofokus({
        partijaId: 'p',
        ocekivaniPartijaId: 'p',
        turnToken: 't3',
        ocekivaniTurnToken: 't3',
        jeNaPotezu: true,
        jePocetniPrijelaz: false,
        gameplayZavrsen: true,
        namjernoZatvoren: false,
        input: mockInput(),
      }),
    ).toBe(false);
  });

  it('isti turnToken nakon otkaza: istiPotez vraća pending, namjerni ostaje', () => {
    const a = stvoriAutofokusPoteza();
    const k = kljucAutofokusaPoteza({ partijaId: 'p', turnToken: 't1', prefiks: 'ka' });
    a.noviPotez(k);
    a.potrosiRecovery();
    expect(a.preostaliRecovery()).toBe(1);
    a.otkazi();
    expect(a.trebaPokusaj()).toBe(false);
    a.istiPotez(k);
    expect(a.trebaPokusaj()).toBe(true);
    expect(a.preostaliRecovery()).toBe(1);

    a.obiljeziNamjerniBlur();
    a.otkazi();
    a.istiPotez(k);
    expect(a.trebaPokusaj()).toBe(false);
    expect(a.namjernoZatvoren()).toBe(true);
  });

  it('razlikuje tehnički blur (remount/dijalog) od namjernog', () => {
    const connected = {
      isConnected: true,
      closest: () => ({ contains: () => false }),
    } as unknown as HTMLInputElement;
    expect(
      jeTehnickiGubitakFokusa({
        zatvaramBezPovijesti: false,
        dijalogOtvoren: false,
        input: connected,
        relatedTarget: null,
      }),
    ).toBe(false);
    expect(
      jeTehnickiGubitakFokusa({
        zatvaramBezPovijesti: false,
        dijalogOtvoren: false,
        input: { isConnected: false } as HTMLInputElement,
        relatedTarget: null,
      }),
    ).toBe(true);
    expect(
      jeTehnickiGubitakFokusa({
        zatvaramBezPovijesti: false,
        dijalogOtvoren: true,
        input: connected,
        relatedTarget: null,
      }),
    ).toBe(true);
    expect(
      jeTehnickiGubitakFokusa({
        zatvaramBezPovijesti: true,
        dijalogOtvoren: false,
        input: connected,
        relatedTarget: null,
      }),
    ).toBe(true);

    const gumbUnutarMobilneForme = {};
    const mobilniInput = {
      isConnected: true,
      closest: (selektor: string) => {
        expect(selektor).toBe('.zona-poteza, .mobilni-unos');
        return { contains: (cilj: object) => cilj === gumbUnutarMobilneForme };
      },
    } as unknown as HTMLInputElement;
    expect(
      jeTehnickiGubitakFokusa({
        zatvaramBezPovijesti: false,
        dijalogOtvoren: false,
        input: mobilniInput,
        relatedTarget: gumbUnutarMobilneForme as EventTarget,
      }),
    ).toBe(true);
  });
});
