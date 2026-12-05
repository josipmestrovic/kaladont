import Fastify from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { konfiguracija } from '../src/konfiguracija.js';
import {
  EmailProviderGreska,
  pokusajPoslatiEmail,
  pokusajPoslatiEmailDetaljno,
  posaljiEmail,
} from '../src/email.js';

const stariApiKljuc = konfiguracija.EMAIL_API_KLJUC;

afterEach(() => {
  konfiguracija.EMAIL_API_KLJUC = stariApiKljuc;
  vi.unstubAllGlobals();
});

describe('sigurnost logova email providera', () => {
  it('ne prenosi response body ni sadržaj poruke u Error ili dnevnik', async () => {
    konfiguracija.EMAIL_API_KLJUC = 'testni-api-kljuc';
    const osjetljiviPodaci = 'tajna@example.com pending.TAJNI_TOKEN https://kaladont.test/?token=skriven';
    const zapisi: string[] = [];
    const app = Fastify({
      logger: {
        level: 'info',
        stream: {
          write(zapis: string) {
            zapisi.push(zapis);
          },
        },
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      poruka: osjetljiviPodaci,
      sadrzaj: '<p>TAJNI SADRZAJ</p>',
    }), {
      status: 422,
      headers: { 'content-type': 'application/json' },
    })));

    const poruka = {
      predmet: 'TAJNI PREDMET',
      tekst: `Tijelo s tajnom: ${osjetljiviPodaci}`,
      html: `<p>${osjetljiviPodaci}</p>`,
    };
    await expect(posaljiEmail(app.log, 'tajni-primatelj@example.com', poruka, 'test-provider'))
      .rejects.toMatchObject<Partial<EmailProviderGreska>>({
        name: 'EmailProviderGreska',
        status: 422,
        kod: 'zahtjev',
        message: 'Resend slanje nije uspjelo (HTTP 422).',
      });
    expect(await pokusajPoslatiEmail(app.log, 'tajni-primatelj@example.com', poruka, 'test-provider')).toBe(false);

    const dnevnik = zapisi.join('\n');
    expect(dnevnik).not.toContain(osjetljiviPodaci);
    expect(dnevnik).not.toContain('tajni-primatelj@example.com');
    expect(dnevnik).not.toContain('TAJNI PREDMET');
    expect(dnevnik).not.toContain('TAJNI SADRZAJ');
    await app.close();
  });

  it('mrežnu grešku ne tretira kao sigurno odbijeno slanje', async () => {
    konfiguracija.EMAIL_API_KLJUC = 'testni-api-kljuc';
    vi.stubGlobal('fetch', vi.fn(async () => {
      throw new Error('veza je prekinuta nakon upućivanja zahtjeva');
    }));
    const app = Fastify({ logger: false });

    await expect(pokusajPoslatiEmailDetaljno(
      app.log,
      'primatelj@example.com',
      'test poruka',
      'test-network-uncertain',
    )).resolves.toBe('nepotvrdeno');
    await app.close();
  });
});
