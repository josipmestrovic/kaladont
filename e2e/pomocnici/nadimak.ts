/** Jedinstveni valjani nadimak za E2E (max 12 znakova). */
export function jedinstveniNadimak(prefiks = 'E2E'): string {
  const sufiks = Date.now().toString(36).slice(-6);
  return `${prefiks}${sufiks}`.slice(0, 12);
}
