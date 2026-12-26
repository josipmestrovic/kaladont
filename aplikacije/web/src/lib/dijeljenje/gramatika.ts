/** Hrvatska množina: 1 / 2–4 / 5+ uz iznimke 11–14. */
export function oblikPoBroju(broj: number, jedan: string, malo: string, puno: string): string {
  const n = Math.abs(Math.trunc(broj));
  const zadnjeDvije = n % 100;
  const zadnja = n % 10;
  if (zadnja === 1 && zadnjeDvije !== 11) return jedan;
  if (zadnja >= 2 && zadnja <= 4 && (zadnjeDvije < 12 || zadnjeDvije > 14)) return malo;
  return puno;
}

export function oblikRijeci(broj: number): 'riječ' | 'riječi' {
  return oblikPoBroju(broj, 'riječ', 'riječi', 'riječi') as 'riječ' | 'riječi';
}

export function oblikIzazova(broj: number): 'izazov' | 'izazova' {
  return oblikPoBroju(broj, 'izazov', 'izazova', 'izazova') as 'izazov' | 'izazova';
}

export function oblikPobjeda(broj: number): 'pobjeda' | 'pobjede' {
  return oblikPoBroju(broj, 'pobjeda', 'pobjede', 'pobjeda') as 'pobjeda' | 'pobjede';
}
