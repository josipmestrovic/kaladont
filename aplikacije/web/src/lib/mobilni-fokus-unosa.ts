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

function kaoElement(cilj: EventTarget | null): Element | null {
  if (!cilj || typeof cilj !== 'object' || !('closest' in cilj)) return null;
  if (typeof (cilj as Element).closest !== 'function') return null;
  return cilj as Element;
}

function jeLegitimanOdabir(el: Element, input: HTMLElement): boolean {
  if (el === input) return false;
  if (el.closest(ODABIR_DIJALOGA) || el.closest(ODABIR_NAPUSTANJA)) return true;
  const dock = input.closest('[data-testid="mobilni-unos"], .mobilni-unos-host, form.mobilni-unos');
  if (dock?.contains(el)) return false;
  const tag = el.tagName;
  if (tag === 'A' || tag === 'BUTTON' || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  const role = el.getAttribute('role');
  if (role === 'button' || role === 'link' || role === 'tab') return true;
  const tabindex = el.getAttribute('tabindex');
  return tabindex !== null && tabindex !== '-1';
}

/** True = vrati fokus na input. False = dijalog, napuštanje ili drugi legitimni odabir. */
export function trebaVratitiFokusMobilnogUnosa(ulaz: OdlukaPovratkaFokusa): boolean {
  if (ulaz.napustaPartiju || ulaz.dijalogOtvoren) return false;
  const input = ulaz.input;
  if (!input || input.isConnected === false) return false;
  if (ulaz.aktivniElement === input) return false;
  const cilj = kaoElement(ulaz.relatedTarget) ?? kaoElement(ulaz.aktivniElement);
  if (cilj && jeLegitimanOdabir(cilj, input)) return false;
  return true;
}
