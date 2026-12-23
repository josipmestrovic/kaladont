import type { KontekstPartije } from './protokol.js';

/** Trening i tutorial dijele stol bez timera, fiksni raspored i Client Ready. */
export function jeKontekstBezTimeraPoteza(kontekst: KontekstPartije | null | undefined): boolean {
  return kontekst === 'trening' || kontekst === 'tutorial';
}

/** Trening, Izazov i tutorial čekaju `partija:spreman` prije početnog odbrojavanja. */
export function koristiClientReady(kontekst: KontekstPartije | null | undefined): boolean {
  return kontekst === 'trening' || kontekst === 'izazov' || kontekst === 'tutorial';
}

/** Ulazni red [čovjek, …botovi] ostaje — ljudski igrač kreće prvi i sjedi lijevo. */
export function cuvaUlazniRasporedSjedala(kontekst: KontekstPartije | null | undefined): boolean {
  return kontekst === 'trening' || kontekst === 'izazov' || kontekst === 'tutorial';
}

export function jeTutorialKontekst(kontekst: KontekstPartije | null | undefined): boolean {
  return kontekst === 'tutorial';
}
