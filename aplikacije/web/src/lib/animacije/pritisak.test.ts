import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'animacije.css'), 'utf8');

describe('animacija-pritisak CSS ugovor', () => {
  it('ima hover token i dual transition opacity + transform', () => {
    expect(css).toMatch(/--anim-trajanje-hover:\s*150ms/);
    expect(css).toMatch(/opacity var\(--anim-trajanje-hover\) ease/);
    expect(css).toMatch(/transform var\(--anim-trajanje-brzo\) var\(--anim-ease-standard\)/);
    expect(css).toMatch(/scale\(var\(--anim-skala-pritisak\)\)/);
  });

  it('ne forsira transform:none ni opacity:1 u kill switchu', () => {
    expect(css).not.toMatch(/transform:\s*none\s*!important/);
    expect(css).not.toMatch(/opacity:\s*1\s*!important/);
  });

  it('gasi samo unutarnji transform transition; ne dira globalni opacity hover', () => {
    // Ne smije biti blanket transition:none na .animacija-pritisak (app.css opacity).
    expect(css).not.toMatch(
      /html\[data-animacije-sucelja='iskljucene'\]\s*\.animacija-pritisak\s*,/,
    );
    expect(css).not.toMatch(
      /html\[data-animacije-sucelja='iskljucene'\]\s*\.animacija-pritisak\s*\{/,
    );
    expect(css).toMatch(
      /html\[data-animacije-sucelja='iskljucene'\]\s*\.animacija-pritisak--unutarnji[\s\S]*?transition:\s*none/,
    );
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)[\s\S]*?\.animacija-pritisak--unutarnji[\s\S]*?transition:\s*none/,
    );
  });

  it('podržava unutarnji press sloj bez scalea na hitboxu', () => {
    expect(css).toMatch(/\.animacija-pritisak--unutarnji/);
    expect(css).toMatch(
      /\.animacija-pritisak:not\(\.animacija-pritisak--unutarnji\):not\(:disabled\)/,
    );
  });
});

describe('animacija-fade CSS ugovor', () => {
  it('definira opacity-only fade i fade-stagger s capom', () => {
    expect(css).toMatch(/@keyframes animacija-fade-kf/);
    expect(css).toMatch(/\.animacija-fade\s*\{/);
    expect(css).toMatch(/\.animacija-fade-stagger\s*\{/);
    expect(css).toMatch(/animation-delay:\s*min\(/);
    expect(css).toMatch(/var\(--anim-stagger-max\)/);
  });

  it('fade keyframes nemaju transform', () => {
    const fadeBlok = css.match(/@keyframes animacija-fade-kf\s*\{[\s\S]*?\n\}/);
    expect(fadeBlok?.[0]).toBeTruthy();
    expect(fadeBlok?.[0]).not.toMatch(/transform/);
  });

  it('uključuje fade u kill switch', () => {
    expect(css).toMatch(
      /html\[data-animacije-sucelja='iskljucene'\]\s*\.animacija-fade/,
    );
    expect(css).toMatch(
      /html\[data-animacije-sucelja='iskljucene'\]\s*\.animacija-fade-stagger/,
    );
  });
});
