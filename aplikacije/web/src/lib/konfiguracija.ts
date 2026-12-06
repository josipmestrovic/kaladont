/**
 * Adresa poslužitelja (HTTP + Socket.IO).
 * DEV zadano prazno = same-origin kroz Vite proxy (5173 → 3000), što Google auth zahtijeva
 * zbog Sec-Fetch-Site: same-origin. Eksplicitni override: VITE_ADRESA_POSLUZITELJA=http://...
 * Produkcijski/staging build uvijek same-origin (prazno). Proxy cilj: VITE_PROXY_ADRESA_POSLUZITELJA.
 */
export const ADRESA_POSLUZITELJA: string = import.meta.env.DEV
	? (import.meta.env.VITE_ADRESA_POSLUZITELJA ?? '')
	: '';
