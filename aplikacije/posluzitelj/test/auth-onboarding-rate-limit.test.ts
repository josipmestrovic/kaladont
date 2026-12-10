import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registrirajOnboardingRegistracijeRute } from '../src/racuni/registracija-onboarding-rute.js';

let app: FastifyInstance;
const prethodniEmailOnboarding = process.env.EMAIL_ONBOARDING_OMOGUCEN;

beforeAll(async () => {
  process.env.EMAIL_ONBOARDING_OMOGUCEN = 'true';
  app = Fastify({ trustProxy: true });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });
  await app.register(async (api) => {
    await registrirajOnboardingRegistracijeRute(api, {
      omogucen: true,
      maxPokusaja: 10,
      vremenskiProzor: '1 minute',
    });
  }, { prefix: '/api' });
  await app.ready();
});

afterAll(async () => {
  await app.close();
  if (prethodniEmailOnboarding === undefined) delete process.env.EMAIL_ONBOARDING_OMOGUCEN;
  else process.env.EMAIL_ONBOARDING_OMOGUCEN = prethodniEmailOnboarding;
});

async function zapocniRegistraciju(ip: string, email: string) {
  return app.inject({
    method: 'POST',
    url: '/api/racuni/registracija/pocetak',
    headers: {
      'x-forwarded-for': ip,
      'content-type': 'application/json',
    },
    payload: { email, potvrdaDob16: true, prihvacamUvjete: true },
  });
}

describe('onboarding rate limit', () => {
  it('ograničava start neovisno po IP-u', async () => {
    const ip = '203.0.113.20';
    for (let pokusaj = 0; pokusaj < 10; pokusaj += 1) {
      expect((await zapocniRegistraciju(ip, `ip-${pokusaj}-${Date.now()}@example.com`)).statusCode).toBe(400);
    }

    const ogranicen = await zapocniRegistraciju(ip, `ip-zadnji-${Date.now()}@example.com`);
    expect(ogranicen.statusCode).toBe(429);
    expect(ogranicen.headers['retry-after']).toBeDefined();
    expect((await zapocniRegistraciju('203.0.113.21', `ip-drugi-${Date.now()}@example.com`)).statusCode).toBe(400);
  });

  it('ograničava start neovisno po HMAC hashu emaila', async () => {
    const email = `email-${Date.now()}@example.com`;
    for (let pokusaj = 0; pokusaj < 10; pokusaj += 1) {
      expect((await zapocniRegistraciju(`203.0.113.${30 + pokusaj}`, email)).statusCode).toBe(400);
    }

    const ogranicen = await zapocniRegistraciju('203.0.113.50', email);
    expect(ogranicen.statusCode).toBe(429);
    expect(ogranicen.headers['retry-after']).toBeDefined();
    expect((await zapocniRegistraciju('203.0.113.51', `drugi-${Date.now()}@example.com`)).statusCode).toBe(400);
  });
});
