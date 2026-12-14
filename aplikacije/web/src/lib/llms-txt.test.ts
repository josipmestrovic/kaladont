import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const korijenWeba = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const putanjaLlms = path.join(korijenWeba, 'static', 'llms.txt');
const putanjaRobots = path.join(korijenWeba, 'static', 'robots.txt');

/**
 * Prefiksna pravila iz `User-agent: *` skupine. Prazan Disallow ne blokira ništa.
 * Dovoljno za robots.txt ovog projekta (nema `*` ni `$` u pravilima).
 */
function blokiranePutanje(robots: string): string[] {
  const blokade: string[] = [];
  let uZvjezdici = false;
  for (const siroviRed of robots.split(/\r?\n/)) {
    const red = siroviRed.replace(/#.*$/, '').trim();
    if (!red) continue;
    const razdvajanje = red.indexOf(':');
    if (razdvajanje === -1) continue;
    const kljuc = red.slice(0, razdvajanje).trim().toLowerCase();
    const vrijednost = red.slice(razdvajanje + 1).trim();
    if (kljuc === 'user-agent') {
      uZvjezdici = vrijednost === '*';
      continue;
    }
    if (!uZvjezdici || kljuc !== 'disallow') continue;
    if (vrijednost) blokade.push(vrijednost);
  }
  return blokade;
}

function robotsBlokira(putanja: string, blokade: string[]): string | null {
  // Robots prefiksno podudaranje: Disallow: /profil pokriva i /profil/javni.
  return blokade.find((pravilo) => putanja.startsWith(pravilo)) ?? null;
}

describe('llms.txt', () => {
  const sadrzaj = readFileSync(putanjaLlms, 'utf8');

  it('leži u static korijenu pa ga Vite i SvelteKit poslužuju kao /llms.txt', () => {
    expect(path.basename(putanjaLlms)).toBe('llms.txt');
    expect(path.dirname(putanjaLlms)).toBe(path.join(korijenWeba, 'static'));
    expect(sadrzaj.startsWith('# Kaladont\n')).toBe(true);
    expect(sadrzaj).toContain('## Zašto igrati Kaladont');
    expect(sadrzaj).toContain('## Pristupačnost i podrška za disleksiju');
    expect(sadrzaj).toContain('OpenDyslexic');
    expect(sadrzaj).toContain('https://kaladont.hr/pravila-kaladonta');
    expect(sadrzaj).toContain('https://kaladont.hr/blog');
    expect(sadrzaj).toContain('https://kaladont.hr/privatnost');
    expect(sadrzaj).toContain('https://github.com/josipmestrovic/kaladont');
    expect(sadrzaj).toContain('info@kaladont.hr');
    expect(sadrzaj).toContain('Klasični Kaladont');
    expect(sadrzaj).toContain('KA-zna');
    expect(sadrzaj).toContain('Dokaži nastavak');
    expect(sadrzaj.endsWith('\n')).toBe(true);
  });

  it('robots.txt ne zabranjuje /llms.txt', () => {
    const robots = readFileSync(putanjaRobots, 'utf8');
    expect(robots).toContain('Allow: /');
    expect(robotsBlokira('/llms.txt', blokiranePutanje(robots))).toBeNull();
    expect(robotsBlokira('/blog', blokiranePutanje(robots))).toBeNull();
    expect(robotsBlokira('/blog/disleksija', blokiranePutanje(robots))).toBeNull();
  });
});
