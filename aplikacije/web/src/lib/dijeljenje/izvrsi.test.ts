import { afterEach, describe, expect, it, vi } from 'vitest';
import { podijeliTekst } from './izvrsi.js';

function abortGreska(): Error {
  const greska = new Error('Share canceled');
  greska.name = 'AbortError';
  return greska;
}

describe('podijeliTekst', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('vraća podijeljeno kad native share uspije', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { share, clipboard: { writeText } });

    await expect(podijeliTekst('Kaladont')).resolves.toEqual({
      status: 'podijeljeno',
      nacin: 'native',
    });
    expect(share).toHaveBeenCalledWith({ text: 'Kaladont' });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('AbortError iz navigator.share nikad ne zove clipboard ni legacy i vraća otkazano', async () => {
    const share = vi.fn().mockRejectedValue(abortGreska());
    const writeText = vi.fn();
    const execCommand = vi.fn();
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { share, clipboard: { writeText } });
    vi.stubGlobal('document', { execCommand, createElement: vi.fn(), body: { appendChild: vi.fn() } });

    await expect(podijeliTekst('Kaladont')).resolves.toEqual({ status: 'otkazano' });
    expect(writeText).not.toHaveBeenCalled();
    expect(execCommand).not.toHaveBeenCalled();
  });

  it('bez native sharea kopira preko Clipboard API-ja', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    await expect(podijeliTekst('Kaladont')).resolves.toEqual({
      status: 'kopirano',
      nacin: 'clipboard',
    });
    expect(writeText).toHaveBeenCalledWith('Kaladont');
  });

  it('nakon ne-abort greške native sharea pada na clipboard', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('nije dopušteno'), { name: 'NotAllowedError' }));
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', { share, clipboard: { writeText } });

    await expect(podijeliTekst('Kaladont')).resolves.toEqual({
      status: 'kopirano',
      nacin: 'clipboard',
    });
    expect(writeText).toHaveBeenCalledWith('Kaladont');
  });

  it('bez Clipboard API-ja koristi legacy execCommand', async () => {
    const execCommand = vi.fn().mockReturnValue(true);
    const remove = vi.fn();
    const select = vi.fn();
    const polje = {
      value: '',
      style: { position: '', left: '' },
      setAttribute: vi.fn(),
      select,
      remove,
    };
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', {
      createElement: vi.fn().mockReturnValue(polje),
      body: { appendChild: vi.fn() },
      execCommand,
    });

    await expect(podijeliTekst('Kaladont')).resolves.toEqual({
      status: 'kopirano',
      nacin: 'legacy',
    });
    expect(execCommand).toHaveBeenCalledWith('copy');
    expect(remove).toHaveBeenCalled();
  });

  it('prazan tekst i potpuni neuspjeh vraćaju neuspjeh', async () => {
    vi.stubGlobal('window', {});
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('document', {
      createElement: vi.fn().mockReturnValue({
        value: '',
        style: { position: '', left: '' },
        setAttribute: vi.fn(),
        select: vi.fn(),
        remove: vi.fn(),
      }),
      body: { appendChild: vi.fn() },
      execCommand: vi.fn().mockReturnValue(false),
    });

    await expect(podijeliTekst('   ')).resolves.toEqual({ status: 'neuspjeh' });
    await expect(podijeliTekst('Kaladont')).resolves.toEqual({ status: 'neuspjeh' });
  });
});
