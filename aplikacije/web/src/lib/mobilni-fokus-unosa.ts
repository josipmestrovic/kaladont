/**
 * Odluka treba li nakon blura vratiti fokus na mobilni custom input.
 * Ne dira desktop. Ako je input već aktivan, nema povratka ni petlje.
 */

export type OdlukaPovratkaFokusa = {
  dijalogOtvoren: boolean;
  napustaPartiju: boolean;
  input: HTMLElement | null;
  relatedTarget: EventTarget | null;
  aktivniElement: EventTarget | null;
};

const ODABIR_DIJALOGA = '[role="dialog"], dialog, .dijalog-overlay';
const ODABIR_NAPUSTANJA = 'a[href], .napusti-igru';
const ODABIR_DOCKA = '[data-testid="mobilni-unos"], .mobilni-unos-host, form.mobilni-unos';

function kaoElement(cilj: EventTarget | null): Element | null {
  if (!cilj || typeof cilj !== 'object' || !('closest' in cilj)) return null;
  if (typeof (cilj as Element).closest !== 'function') return null;
  return cilj as Element;
}

function jeInteraktivniCvor(el: Element): boolean {
  const tag = el.tagName;
  if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'A' && el.hasAttribute('href')) return true;
  const uredljivo = el.getAttribute('contenteditable');
  if (uredljivo !== null && uredljivo !== 'false') return true;
  const role = el.getAttribute('role');
  if (role === 'button' || role === 'link' || role === 'tab') return true;
  const tabindex = el.getAttribute('tabindex');
  if (tabindex === null) return false;
  const broj = Number(tabindex);
  return Number.isFinite(broj) && broj >= 0;
}

/**
 * Dijalog, izlaz ili interaktivni element izvan docka smije zadržati fokus.
 * Dijete gumba vrijedi kao sam gumb. Dock i prazan gameplay ne.
 */
export function jeLegitimanOdabirFokusa(cilj: EventTarget | null, input: HTMLElement | null): boolean {
  const el = kaoElement(cilj);
  if (!el || (input && el === input)) return false;
  if (el.closest(ODABIR_DIJALOGA) || el.closest(ODABIR_NAPUSTANJA)) return true;
  const dock = input?.closest(ODABIR_DOCKA) ?? null;
  if (dock?.contains(el)) return false;
  let cvor: Element | null = el;
  while (cvor && cvor !== dock) {
    if (jeInteraktivniCvor(cvor)) return true;
    cvor = cvor.parentElement;
  }
  return false;
}

/**
 * Gumb izvan docka smije držati fokus dok traje dijalog ili izbornik.
 * Kad akcija završi i ništa od toga nije otvoreno, fokus se vraća na unos.
 * Poveznica za izlaz i sam unos se ne diraju.
 */
export function trebaVratitiFokusNakonVanjskogKlika(ulaz: {
  dijalogOtvoren: boolean;
  izbornikOtvoren: boolean;
  napustaPartiju: boolean;
  input: HTMLElement | null;
  aktivniElement: EventTarget | null;
  /** Meta klika. Na mobitelu poveznica često ne postane activeElement prije sljedećeg framea. */
  ciljKlika?: EventTarget | null;
}): boolean {
  if (ulaz.napustaPartiju || ulaz.dijalogOtvoren || ulaz.izbornikOtvoren) return false;
  const input = ulaz.input;
  if (!input || input.isConnected === false) return false;
  if (ulaz.aktivniElement === input) return false;
  const aktivni = kaoElement(ulaz.aktivniElement);
  const cilj = kaoElement(ulaz.ciljKlika ?? null);
  // .napusti-igru je gumb Ne znam, ne navigacija. Ako dijalog nije otvoren, fokus se vraća.
  if (aktivni?.closest(ODABIR_DIJALOGA) || aktivni?.closest('a[href]')) return false;
  if (cilj?.closest(ODABIR_DIJALOGA) || cilj?.closest('a[href]')) return false;
  return true;
}

/** True = vrati fokus na input. False = dijalog, napuštanje ili drugi legitimni odabir. */
export function trebaVratitiFokusMobilnogUnosa(ulaz: OdlukaPovratkaFokusa): boolean {
  if (ulaz.napustaPartiju || ulaz.dijalogOtvoren) return false;
  const input = ulaz.input;
  if (!input || input.isConnected === false) return false;
  if (ulaz.aktivniElement === input) return false;
  const cilj = (ulaz.relatedTarget ?? ulaz.aktivniElement) as EventTarget | null;
  if (jeLegitimanOdabirFokusa(cilj, input)) return false;
  return true;
}
