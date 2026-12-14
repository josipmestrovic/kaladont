import { describe, expect, it } from 'vitest';
import { GET as sitemap } from '../../routes/sitemap.xml/+server.js';
import { htmlMarkdowna } from './markdown.js';
import {
  MAKS_OPISA,
  istaknute,
  parsirajObjavu,
  putanjeBloga,
  slicne,
  sortirajObjave,
  stranicaPopisa,
  sveObjave,
  type BlogObjava,
} from './ucitaj.js';

function objava(nadomjestak: Partial<BlogObjava> & Pick<BlogObjava, 'slug' | 'date'>): BlogObjava {
  return {
    title: nadomjestak.slug,
    description: 'Kratak opis.',
    datumHr: '1. 1. 2026.',
    featured: false,
    blokovi: [{ vrsta: 'p', dijelovi: [{ vrsta: 'tekst', tekst: 'Tekst' }] }],
    ...nadomjestak,
  };
}

const IZVOR = `---
title: Kako čitati za stolom
description: Font i čitanje naglas olakšavaju igru.
date: 2026-12-14
featured: true
---

Riječ se nastavlja na [zadnja dva slova](/pravila-kaladonta).

**Pazi** na kvačice.

- konj
- kralj

Više u [pravilima](https://kaladont.hr/pravila-kaladonta).
`;

describe('parsirajObjavu', () => {
  it('čita frontmatter i pretvara tijelo', () => {
    const objava = parsirajObjavu('disleksija', IZVOR);
    expect(objava).toMatchObject({
      slug: 'disleksija',
      title: 'Kako čitati za stolom',
      description: 'Font i čitanje naglas olakšavaju igru.',
      date: '2026-12-14',
      datumHr: '14. 12. 2026.',
      featured: true,
    });
    expect(objava.blokovi).toEqual([
      {
        vrsta: 'p',
        dijelovi: [
          { vrsta: 'tekst', tekst: 'Riječ se nastavlja na ' },
          { vrsta: 'poveznica', tekst: 'zadnja dva slova', href: '/pravila-kaladonta' },
          { vrsta: 'tekst', tekst: '.' },
        ],
      },
      {
        vrsta: 'p',
        dijelovi: [
          { vrsta: 'jako', tekst: 'Pazi' },
          { vrsta: 'tekst', tekst: ' na kvačice.' },
        ],
      },
      {
        vrsta: 'ul',
        stavke: [[{ vrsta: 'tekst', tekst: 'konj' }], [{ vrsta: 'tekst', tekst: 'kralj' }]],
      },
      {
        vrsta: 'p',
        dijelovi: [
          { vrsta: 'tekst', tekst: 'Više u ' },
          { vrsta: 'poveznica', tekst: 'pravilima', href: 'https://kaladont.hr/pravila-kaladonta' },
          { vrsta: 'tekst', tekst: '.' },
        ],
      },
    ]);
  });

  it('odbija opis dulji od 140 znakova', () => {
    const predug = `${'a'.repeat(MAKS_OPISA + 1)}`;
    const izvor = IZVOR.replace('Font i čitanje naglas olakšavaju igru.', predug);
    expect(() => parsirajObjavu('disleksija', izvor)).toThrow(/140/);
  });

  it('prima opis od točno 140 znakova', () => {
    const tocno = 'a'.repeat(MAKS_OPISA);
    const izvor = IZVOR.replace('Font i čitanje naglas olakšavaju igru.', tocno);
    expect(parsirajObjavu('disleksija', izvor).description).toHaveLength(MAKS_OPISA);
  });
});

describe('htmlMarkdowna', () => {
  it('ne propušta sirovi HTML ni nesigurnu poveznicu', () => {
    const html = htmlMarkdowna('<script>alert(1)</script>\n\n[loše](javascript:alert(1))');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('javascript:');
    expect(html).toContain('loše');
  });

  it('spušta naslov prve razine na h2', () => {
    expect(htmlMarkdowna('Riječ *jabuka*.')).toBe('<p>Riječ <em>jabuka</em>.</p>');
    expect(htmlMarkdowna('# Naslov')).toBe('<h2>Naslov</h2>');
    expect(htmlMarkdowna('## Srednji')).toBe('<h2>Srednji</h2>');
    expect(htmlMarkdowna('### Sitnije')).toBe('<h2>Sitnije</h2>');
  });
});

describe('poredak i izbor', () => {
  const objave = [
    objava({ slug: 'stara', date: '2026-01-01', featured: true }),
    objava({ slug: 'srednja', date: '2026-06-01' }),
    objava({ slug: 'nova', date: '2026-12-01', featured: true }),
    objava({ slug: 'druga-nova', date: '2026-12-01', featured: true }),
    objava({ slug: 'cetvrta', date: '2026-11-01', featured: true }),
  ];

  it('sortira od najnovije, a isti datum po slugu', () => {
    expect(sortirajObjave(objave).map((stavka) => stavka.slug)).toEqual([
      'druga-nova',
      'nova',
      'cetvrta',
      'srednja',
      'stara',
    ]);
  });

  it('vraća najviše četiri istaknute', () => {
    expect(istaknute(objave).map((stavka) => stavka.slug)).toEqual([
      'druga-nova',
      'nova',
      'cetvrta',
      'stara',
    ]);
    expect(istaknute(objave, 3).map((stavka) => stavka.slug)).toEqual(['druga-nova', 'nova', 'cetvrta']);
  });

  it('slične su najnovije ostale objave', () => {
    expect(slicne(objave, 'nova').map((stavka) => stavka.slug)).toEqual([
      'druga-nova',
      'cetvrta',
      'srednja',
      'stara',
    ]);
  });

  it('reže popis na deset po stranici', () => {
    const puno = Array.from({ length: 12 }, (_, indeks) =>
      objava({ slug: `ob-${String(indeks).padStart(2, '0')}`, date: `2026-01-${String(indeks + 1).padStart(2, '0')}` }),
    );
    const prva = stranicaPopisa(puno, 1);
    const druga = stranicaPopisa(puno, 2);
    expect(prva.objave).toHaveLength(10);
    expect(prva.imaDalje).toBe(true);
    expect(druga.objave).toHaveLength(2);
    expect(druga.imaPrije).toBe(true);
    expect(druga.brojStranica).toBe(2);
  });
});

describe('objave na disku', () => {
  it('učitava jedan popis i stavlja ga u sitemap', async () => {
    const objave = sveObjave();
    expect(objave.map((stavka) => stavka.slug)).toEqual([
      'fonoloska-svjesnost-kroz-igru',
      'igre-rijeci-vokabular-pravopis',
      'kako-je-nastao-kaladont',
      'kako-radimo-rjecnik',
      'kako-se-igra-kaladont',
      'kaladont-u-skoli',
      'kaladont-vs-kalodont',
      'kaladont-za-logopede-i-roditelje',
      'moze-li-kaladont-pomoci-djeci-s-disleksijom',
      'slicne-igre-rijeci',
      'strategije-u-kaladontu',
      'zasto-smo-napravili-kaladont',
    ]);
    const nastanak = objave.find((stavka) => stavka.slug === 'kako-je-nastao-kaladont');
    expect(nastanak).toMatchObject({
      title: 'Od paste za zube do igre: Kako je nastao Kaladont',
      date: '2026-12-14',
      datumHr: '14. 12. 2026.',
      featured: false,
    });
    expect(nastanak?.description.length).toBeLessThanOrEqual(MAKS_OPISA);
    const slicne = objave.find((stavka) => stavka.slug === 'slicne-igre-rijeci');
    const poveznice = JSON.stringify(slicne?.blokovi);
    expect(slicne?.description.length).toBeLessThanOrEqual(MAKS_OPISA);
    expect(poveznice).toContain('https://en.wikipedia.org/wiki/Shiritori');
    expect(poveznice).toContain('https://ko.wikipedia.org/wiki/%EB%81%9D%EB%A7%90%EC%9E%87%EA%B8%B0');
    expect(poveznice).toContain('https://en.wikipedia.org/wiki/Word_chain');
    expect(poveznice).toContain('https://en.wikipedia.org/wiki/Antakshari');
    expect(putanjeBloga()).toEqual([
      '/blog',
      '/blog/fonoloska-svjesnost-kroz-igru',
      '/blog/igre-rijeci-vokabular-pravopis',
      '/blog/kako-je-nastao-kaladont',
      '/blog/kako-radimo-rjecnik',
      '/blog/kako-se-igra-kaladont',
      '/blog/kaladont-u-skoli',
      '/blog/kaladont-vs-kalodont',
      '/blog/kaladont-za-logopede-i-roditelje',
      '/blog/moze-li-kaladont-pomoci-djeci-s-disleksijom',
      '/blog/slicne-igre-rijeci',
      '/blog/strategije-u-kaladontu',
      '/blog/zasto-smo-napravili-kaladont',
    ]);
    expect(stranicaPopisa([], 3).trenutna).toBe(1);
    const xml = await sitemap().text();
    expect(xml).toContain('https://kaladont.hr/blog/kako-je-nastao-kaladont');
    expect(xml).toContain('https://kaladont.hr/blog/igre-rijeci-vokabular-pravopis');
    expect(xml).toContain('https://kaladont.hr/blog/fonoloska-svjesnost-kroz-igru');
    expect(xml).toContain('https://kaladont.hr/blog/kako-se-igra-kaladont');
    expect(xml).toContain('https://kaladont.hr/blog/kaladont-u-skoli');
    expect(xml).toContain('https://kaladont.hr/blog/kaladont-vs-kalodont');
    expect(xml).toContain('https://kaladont.hr/blog/kaladont-za-logopede-i-roditelje');
    expect(xml).toContain('https://kaladont.hr/blog/kako-radimo-rjecnik');
    expect(xml).toContain('https://kaladont.hr/blog/slicne-igre-rijeci');
    expect(xml).toContain('https://kaladont.hr/blog/moze-li-kaladont-pomoci-djeci-s-disleksijom');
    expect(xml).toContain('https://kaladont.hr/blog/strategije-u-kaladontu');
    expect(xml).toContain('https://kaladont.hr/blog/zasto-smo-napravili-kaladont');
    expect(xml).toContain('https://kaladont.hr/novosti');
  });
});
