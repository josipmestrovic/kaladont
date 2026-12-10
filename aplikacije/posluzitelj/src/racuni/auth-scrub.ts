/** Privremeni osjetljivi podaci koji se brišu čim auth red više nije aktivan. */
export const SCRUB_REGISTRACIJE_NA_CEKANJU = {
  email: null,
  emailLimitHash: null,
  lozinkaHash: null,
  potvrdaDob16: false,
  uvjetiVerzija: null,
  uvjetiPrihvaceniAt: null,
  potvrdaEmailTokenHash: null,
  providerSubject: null,
} as const;

/** Opoziv scrub-a radne tajne, ali zadržava pseudonim i broj slanja do apsolutnog isteka. */
export const SCRUB_OPPOZVANE_REGISTRACIJE_NA_CEKANJU = {
  email: null,
  lozinkaHash: null,
  potvrdaDob16: false,
  uvjetiVerzija: null,
  uvjetiPrihvaceniAt: null,
  potvrdaEmailTokenHash: null,
  providerSubject: null,
} as const;

/** Google proof postoji samo dok linking handoff nije konačno potrošen. */
export const SCRUB_GOOGLE_LINK_PROOFA = {
  googleProviderSubject: null,
  googleEmail: null,
  googleEmailPotvrdjen: null,
  googleAuthTimeAt: null,
} as const;
