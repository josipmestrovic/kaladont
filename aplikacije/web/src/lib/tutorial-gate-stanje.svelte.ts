/** Dijeljeno stanje: naslovnica prikazuje onboarding gate, pa layout skriva header. */
export const stanjeTutorialGatea = $state({ aktivan: false });

export function postaviTutorialGateAktivan(aktivan: boolean): void {
  stanjeTutorialGatea.aktivan = aktivan;
}
