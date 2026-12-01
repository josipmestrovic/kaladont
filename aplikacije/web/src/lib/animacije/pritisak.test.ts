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
});
