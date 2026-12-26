let poruka = $state<string | null>(null);
let timer: ReturnType<typeof setTimeout> | null = null;
let preostaloMs = 3000;
let pocetakMs = 0;
let pauzirano = false;
let zadnjiPokazMs = 0;

export function dohvatiUspjehObavijest() {
  return {
    get poruka() {
      return pauzirano ? null : poruka;
    },
  };
}

function ocistiTimer(): void {
  if (timer !== null) clearTimeout(timer);
  timer = null;
}

function pokreniTimer(trajanjeMs: number): void {
  ocistiTimer();
  pocetakMs = Date.now();
  preostaloMs = trajanjeMs;
  timer = setTimeout(() => {
    poruka = null;
    timer = null;
    pauzirano = false;
  }, trajanjeMs);
}

export function pokaziUspjeh(tekst: string, trajanjeMs = 3000): void {
  const sada = Date.now();
  // Isti tekst unutar 1 s ne restarta prikaz; samo dopuni ako je ostalo manje od 1 s.
  if (poruka === tekst && sada - zadnjiPokazMs < 1_000) {
    zadnjiTekst = tekst;
    if (!pauzirano && preostaloMs < 1_000) pokreniTimer(1_000);
    return;
  }
  poruka = tekst;
  zadnjiPokazMs = sada;
  if (pauzirano) {
    preostaloMs = trajanjeMs;
    return;
  }
  pokreniTimer(trajanjeMs);
}

export function pauzirajUspjehZbogKriticne(): void {
  if (!poruka || pauzirano) return;
  pauzirano = true;
  if (timer !== null) {
    preostaloMs = Math.max(0, preostaloMs - (Date.now() - pocetakMs));
    ocistiTimer();
  }
}

export function nastaviUspjehNakonKriticne(): void {
  if (!pauzirano) return;
  pauzirano = false;
  if (!poruka) return;
  if (preostaloMs <= 0) {
    poruka = null;
    return;
  }
  pokreniTimer(preostaloMs);
}

export function zatvoriUspjeh(): void {
  ocistiTimer();
  poruka = null;
  pauzirano = false;
}
