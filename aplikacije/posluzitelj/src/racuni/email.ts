/** Zajednička normalizacija email adresa za auth tokove. */
export function normalizirajEmail(email: string): string {
  return email.trim().toLowerCase();
}
