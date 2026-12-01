/** Interni tipovi ishoda auth tokova (C02+). Pending nikad ne nosi punopravni sesijski token. */
export type AuthIshodTip =
  | 'prijavljen'
  | 'potrebno_dovrsavanje_registracije'
  | 'potrebna_potvrda_emaila'
  | 'potrebno_povezivanje'
  | 'istekao_ili_neuspjesan';

export type AuthReferencaVrsta = 'igrac' | 'registracija_na_cekanju';

export type InicijalnaSesijaVrsta = 'gost' | 'registriran';

export type MetodaRegistracijeNaCekanju = 'email' | 'google';

export type StatusRegistracijeNaCekanju = 'aktivna' | 'potrosena' | 'opozvana' | 'istekla';

export type OAuthNamjera = 'prijava' | 'registracija' | 'povezivanje';

export interface AuthIshodDto {
  tip: AuthIshodTip;
  referencaVrsta: AuthReferencaVrsta;
  referencaId: string;
}

export const TTL_OAUTH_MS = 15 * 60 * 1000;
export const TTL_HANDOFF_MS = 5 * 60 * 1000;
export const TTL_PENDING_EMAIL_MS = 24 * 60 * 60 * 1000;
