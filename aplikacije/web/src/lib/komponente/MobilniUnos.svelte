<script lang="ts">
  import {
    imeKontekstVrijedi,
    izracunajRestoreSelekciju,
    jeImePotvrdaEnter,
    jeLegitimniTipkovnickiZnak,
    odlukaBeforeInputNakonOdbaceneIme,
    odlukaKeydownZaImeSubmitZastavice,
    odlukaKeyupZaImeEnter,
    odlukaPouzdanogGestaZaImeReset,
    odlukaSlanjaNakonIme,
    odlukaUlazaNakonImeSesije,
    odlukaZastitePrefiksaPriUnosu,
    normalizirajNastavak,
    prihvatiIzmjenuNastavka,
    primijeniUredivanjeNastavka,
    smijeZapocetiIme,
    type ImeKontekst,
    type ImeResidual,
  } from '$lib/mobilni-unos-vrijednost.js';
  import CekanjeReda from './CekanjeReda.svelte';
  import IkonaPosalji from './IkonaPosalji.svelte';
  import KaladontTipkovnica from './KaladontTipkovnica.svelte';
  import {
    clickJeDuplikatPointera,
    ponoviPotres,
    profilTipkovnice,
    smijeAktiviratiOtpustanjePointera,
    tockaJeUnutarPravokutnika,
    zapamtiAktivacijuPointera,
    type AktivacijePointera,
  } from '$lib/kaladont-tipkovnica.js';
  import type { StatusMobilnogUnosa } from '$lib/mobilni-gameplay.js';

  /** Stalni mobilni unos riječi (#222 C02/C03). */
  let {
    inputEl = $bindable<HTMLInputElement | null>(null),
    nastavak,
    prefiks,
    maxlength,
    ariaLabel,
    status,
    siv,
    niski = false,
    mozeUrediti,
    mozePoslati,
    slanjeUTijeku,
    nizBezGreske,
    ariaInvalid,
    potres = 0,
    ariaDescribedBy,
    partijaId,
    turnToken,
    onNastavak,
    onPosalji,
    onFokus = () => {},
    onGubitakFokusa = () => {},
    skrivena = false,
  }: {
    inputEl?: HTMLInputElement | null;
    nastavak: string;
    prefiks: string;
    maxlength: number;
    ariaLabel: string;
    status: StatusMobilnogUnosa;
    siv: boolean;
    niski?: boolean;
    mozeUrediti: boolean;
    mozePoslati: boolean;
    slanjeUTijeku: boolean;
    nizBezGreske: number;
    ariaInvalid: boolean;
    /** Broj odbijanja dok unos pokazuje grešku. 0 gasi crvenilo i potres. */
    potres?: number;
    ariaDescribedBy?: string | undefined;
    partijaId: string | null;
    turnToken: string | null;
    onNastavak: (v: string) => void;
    onPosalji: () => void;
    onFokus?: (event: FocusEvent) => void;
    onGubitakFokusa?: (event: FocusEvent) => void;
    /** Info sloj je preko; čvor ostaje u DOM-u i drži visinu. */
    skrivena?: boolean;
  } = $props();

  const prefiksUnosa = $derived(normalizirajNastavak(prefiks));
  const profil = $derived(profilTipkovnice(niski));
  let lokalniNastavak = $state('');
  let logickaSelekcija = $state<{ start: number; end: number } | null>(null);
  let cekaRoditelja = false;

  $effect(() => {
    const roditelj = nastavak;
    if (cekaRoditelja) {
      if (roditelj === lokalniNastavak) cekaRoditelja = false;
      return;
    }
    if (roditelj === lokalniNastavak) return;
    lokalniNastavak = roditelj;
    const kraj = prefiksUnosa.length + roditelj.length;
    logickaSelekcija = { start: kraj, end: kraj };
  });

  function zapamtiLokalniNastavak(vrijednost: string) {
    if (vrijednost === lokalniNastavak && vrijednost === nastavak) return;
    cekaRoditelja = vrijednost !== nastavak;
    lokalniNastavak = vrijednost;
  }

  let logickaSvjeza = false;

  function uLogickuSelekciju(start: number, end: number): { start: number; end: number } {
    const granica = prefiksUnosa.length;
    return { start: granica + start, end: granica + end };
  }

  function uSelekcijuNastavka(start: number, end: number): { start: number; end: number } {
    const granica = prefiksUnosa.length;
    return {
      start: Math.max(0, start - granica),
      end: Math.max(0, end - granica),
    };
  }

  function trenutnaSelekcija(): { start: number; end: number } {
    const puna = prefiksUnosa.length + lokalniNastavak.length;
    const el = inputEl;
    if (
      !logickaSvjeza &&
      el &&
      typeof document !== 'undefined' &&
      document.activeElement === el &&
      el.selectionStart != null
    ) {
      return uLogickuSelekciju(el.selectionStart, el.selectionEnd ?? el.selectionStart);
    }
    return logickaSelekcija ?? { start: puna, end: puna };
  }

  let imeKontekst = $state<ImeKontekst | null>(null);
  let odbaciRep = $state(false);
  let residual = $state<ImeResidual | null>(null);
  let blokirajSljedeciSubmit = $state(false);
  /** Živi samo dok traje isti fizički Enter pritisak (keydown → keyup / non-compose input). */
  let zadnjiEnterBioImePotvrda = $state(false);

  function skiniImeZastitePouzdaniGestom() {
    const odluka = odlukaPouzdanogGestaZaImeReset({
      odbaciRep,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
    });
    if (odluka.skiniOdbacivanje) {
      odbaciRep = false;
      residual = null;
    }
    if (odluka.skiniBlokaduSubmit) blokirajSljedeciSubmit = false;
    if (odluka.skiniImeEnter) zadnjiEnterBioImePotvrda = false;
  }

  function vratiSelekciju(
    el: HTMLInputElement,
    staraVrijednost: string,
    novaVrijednost: string,
    selectionStart: number | null,
    selectionEnd: number | null,
  ) {
    const selekcija = izracunajRestoreSelekciju({
      staraVrijednost,
      novaVrijednost,
      selectionStart,
      selectionEnd,
    });
    el.setSelectionRange(selekcija.start, selekcija.end);
  }

  function primijeniKandidat(
    el: HTMLInputElement,
    kandidat: string,
    imeUTijeku = false,
  ) {
    const prihvaceno = prihvatiIzmjenuNastavka({
      mozeUrediti,
      kandidat,
      maxlength,
      imeUTijeku,
      prefiks: prefiksUnosa,
    });
    const startInputa = el.selectionStart ?? kandidat.length;
    const endInputa = el.selectionEnd ?? startInputa;

    if (prihvaceno === null) {
      el.value = lokalniNastavak;
      vratiSelekciju(el, kandidat, lokalniNastavak, startInputa, endInputa);
      return;
    }

    const selekcija = izracunajRestoreSelekciju({
      staraVrijednost: kandidat,
      novaVrijednost: prihvaceno,
      selectionStart: startInputa,
      selectionEnd: endInputa,
    });
    zapamtiLokalniNastavak(prihvaceno);
    logickaSelekcija = uLogickuSelekciju(selekcija.start, selekcija.end);
    onNastavak(prihvaceno);
    if (prihvaceno !== kandidat) {
      el.value = prihvaceno;
      el.setSelectionRange(selekcija.start, selekcija.end);
    }
  }

  function pokusajPoslati(izricitaAktivacijaGumba: boolean) {
    const odluka = odlukaSlanjaNakonIme({
      mozePoslati,
      imeUTijeku: Boolean(imeKontekst),
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
      izricitaAktivacijaGumba,
    });
    if (odluka.potrosiBlokadu) blokirajSljedeciSubmit = false;
    if (odluka.potrosiImeEnter) zadnjiEnterBioImePotvrda = false;
    if (odluka.posalji) onPosalji();
  }

  function naBeforeInput(event: InputEvent) {
    const odluka = odlukaBeforeInputNakonOdbaceneIme({
      mozeUrediti,
      cancelable: event.cancelable,
    });
    if (odluka.preventDefault) {
      event.preventDefault();
      return;
    }

    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;

    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? start;
    const logicka = uLogickuSelekciju(start, end);
    const zastita = odlukaZastitePrefiksaPriUnosu({
      prefiks: prefiksUnosa,
      vrijednost: `${prefiksUnosa}${el.value}`,
      selectionStart: logicka.start,
      selectionEnd: logicka.end,
      inputType: event.inputType,
      cancelable: event.cancelable,
    });
    if (zastita.preventDefault) event.preventDefault();
  }

  function naPointerDownInput() {
    skiniImeZastitePouzdaniGestom();
  }

  let enterPointerId: number | null = null;
  let aktivacijaEntera: AktivacijePointera = {};

  function naPointerDownEnter(event: PointerEvent) {
    if (event.button !== 0) return;
    event.preventDefault();
    enterPointerId = event.pointerId;
  }

  function naPointerUpEnter(event: PointerEvent) {
    const zapamceni = enterPointerId;
    if (zapamceni === event.pointerId) enterPointerId = null;
    const gumb = event.currentTarget;
    const unutar =
      gumb instanceof HTMLElement &&
      tockaJeUnutarPravokutnika(event.clientX, event.clientY, gumb.getBoundingClientRect());
    if (zapamceni === event.pointerId && event.button === 0) {
      aktivacijaEntera = zapamtiAktivacijuPointera(aktivacijaEntera, 'enter', performance.now());
    }
    if (
      !smijeAktiviratiOtpustanjePointera({
        button: event.button,
        pointerId: event.pointerId,
        zapamceniPointerId: zapamceni,
        unutar,
        onemogucen: !mozePoslati || (gumb instanceof HTMLButtonElement && gumb.disabled),
      })
    ) {
      return;
    }
    naKlikEnter();
  }

  function naPrekidEnterPointera(event: PointerEvent) {
    if (enterPointerId !== event.pointerId) return;
    enterPointerId = null;
    aktivacijaEntera = zapamtiAktivacijuPointera(aktivacijaEntera, 'enter', performance.now());
  }

  function naAktivacijuEnter() {
    if (clickJeDuplikatPointera(aktivacijaEntera, 'enter', performance.now())) return;
    naKlikEnter();
  }

  function naKeyDown(event: KeyboardEvent) {
    if (!mozeUrediti && event.key !== 'Tab' && event.cancelable) {
      event.preventDefault();
      return;
    }
    if (
      jeImePotvrdaEnter({
        isComposing: event.isComposing,
        key: event.key,
        keyCode: event.keyCode,
      })
    ) {
      zadnjiEnterBioImePotvrda = true;
      return;
    }
    const submitZastavice = odlukaKeydownZaImeSubmitZastavice({
      key: event.key,
      isComposing: event.isComposing,
      repeat: event.repeat,
      blokirajSljedeciSubmit,
      zadnjiEnterBioImePotvrda,
    });
    if (submitZastavice.skiniBlokaduSubmit) blokirajSljedeciSubmit = false;
    if (submitZastavice.skiniImeEnter) zadnjiEnterBioImePotvrda = false;
    if (
      jeLegitimniTipkovnickiZnak({
        key: event.key,
        isComposing: event.isComposing,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
      })
    ) {
      skiniImeZastitePouzdaniGestom();
    }
  }

  function naKeyUp(event: KeyboardEvent) {
    const odluka = odlukaKeyupZaImeEnter({
      key: event.key,
      zadnjiEnterBioImePotvrda,
    });
    if (odluka.skiniImeEnter) zadnjiEnterBioImePotvrda = false;
  }

  function naInput(event: Event) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;
    const isComposing = event instanceof InputEvent ? event.isComposing : false;
    if (isComposing) return;
    const inputType = event instanceof InputEvent ? event.inputType : null;
    const odluka = odlukaUlazaNakonImeSesije({
      imeUTijeku: Boolean(imeKontekst),
      odbaciRep,
      mozeUrediti,
      kandidat: el.value,
      residual,
      inputType,
      isComposing: false,
    });
    odbaciRep = odluka.zadrziOdbacivanje;
    if (odluka.ocistiResidual) residual = null;
    if (!odluka.primijeni) {
      if (el.value !== lokalniNastavak) el.value = lokalniNastavak;
      return;
    }
    primijeniKandidat(el, el.value, false);
  }

  function naPaste(event: ClipboardEvent) {
    if (!mozeUrediti) event.preventDefault();
  }

  function naDrop(event: DragEvent) {
    if (!mozeUrediti) event.preventDefault();
  }

  function naCompositionStart() {
    const sesija = smijeZapocetiIme({ mozeUrediti, partijaId, turnToken });
    imeKontekst = sesija;
    // Nova valjana sesija skida residual zaštitu stare kompozicije.
    if (sesija) {
      odbaciRep = false;
      residual = null;
      blokirajSljedeciSubmit = false;
    }
  }

  function naCompositionEnd(event: CompositionEvent) {
    const el = event.currentTarget;
    if (!(el instanceof HTMLInputElement)) return;
    const kontekst = imeKontekst;
    imeKontekst = null;
    if (!imeKontekstVrijedi(kontekst, partijaId, turnToken)) {
      residual = { vrijednost: el.value };
      if (el.value !== lokalniNastavak) el.value = lokalniNastavak;
      odbaciRep = true;
      blokirajSljedeciSubmit = true;
      return;
    }
    primijeniKandidat(el, el.value);
  }

  /** Sistemski Enter (form submit) — zasebno od klika na Enter gumb. */
  function naSubmit(event: SubmitEvent) {
    event.preventDefault();
    pokusajPoslati(false);
  }

  /** Izričiti klik/aktivacija vizualnog Enter gumba (type=button). */
  function naKlikEnter() {
    pokusajPoslati(true);
  }

  function zapamtiSelekcijuIzInputa(el: HTMLInputElement) {
    const duljina = lokalniNastavak.length;
    logickaSvjeza = false;
    logickaSelekcija = uLogickuSelekciju(
      el.selectionStart ?? duljina,
      el.selectionEnd ?? el.selectionStart ?? duljina,
    );
  }

  function primijeniTipku(umetanje: string | null, turnTokenGesta: string) {
    const aktualni = turnToken?.trim() || null;
    if (!aktualni || aktualni !== turnTokenGesta.trim()) return;
    const selekcija = trenutnaSelekcija();
    const rezultat = primijeniUredivanjeNastavka({
      prefiks: prefiksUnosa,
      nastavak: lokalniNastavak,
      selectionStart: selekcija.start,
      selectionEnd: selekcija.end,
      umetanje,
      mozeUrediti,
      maxlength,
    });
    if (!rezultat) return;
    zapamtiLokalniNastavak(rezultat.nastavak);
    logickaSvjeza = true;
    logickaSelekcija = { start: rezultat.selectionStart, end: rezultat.selectionEnd };
    onNastavak(rezultat.nastavak);
    queueMicrotask(() => {
      logickaSvjeza = false;
      const dom = uSelekcijuNastavka(rezultat.selectionStart, rezultat.selectionEnd);
      inputEl?.setSelectionRange(dom.start, dom.end);
    });
  }
</script>

<form
  class="mobilni-unos"
  class:sivo={siv}
  class:dock-skriven={skrivena}
  style:--kk-akcija="{profil.visinaAkcije}px"
  onsubmit={naSubmit}
>
  <div class="mobilni-unos-red">
    <div class="mobilni-unos-polje">
      {#if status === 'cekas-red'}
        <span class="mobilni-unos-cekanje" inert={skrivena || undefined}>
          <CekanjeReda tekst="Čekaš svoj red" animirajUvijek={true} />
        </span>
      {:else if status === 'povezivanje'}
        <span class="mobilni-unos-cekanje" inert={skrivena || undefined}>Povezivanje…</span>
      {:else if status === 'ispao'}
        <span class="mobilni-unos-cekanje" inert={skrivena || undefined}>Ispao si</span>
      {/if}
      {#if (status === 'aktivan' || status === 'neaktivan') && prefiksUnosa}
        <span class="mobilni-prefiks" aria-hidden="true" data-testid="mobilni-prefiks">{prefiksUnosa}</span>
      {/if}
      <input
        bind:this={inputEl}
        type="text"
        value={mozeUrediti ? lokalniNastavak : ''}
        autocomplete="off"
        autocapitalize="none"
        autocorrect="off"
        spellcheck={true}
        inputmode="none"
        enterkeyhint="send"
        maxlength={maxlength}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        use:ponoviPotres={potres}
        aria-busy={slanjeUTijeku}
        readonly={!mozeUrediti}
        aria-disabled={!mozeUrediti}
        onfocus={onFokus}
        onblur={onGubitakFokusa}
        onbeforeinput={naBeforeInput}
        onpointerdown={naPointerDownInput}
        onpointerup={(event) => {
          if (event.currentTarget instanceof HTMLInputElement) {
            zapamtiSelekcijuIzInputa(event.currentTarget);
          }
        }}
        onclick={(event) => {
          if (event.currentTarget instanceof HTMLInputElement) {
            zapamtiSelekcijuIzInputa(event.currentTarget);
          }
        }}
        onkeydown={naKeyDown}
        onkeyup={(event) => {
          naKeyUp(event);
          if (event.currentTarget instanceof HTMLInputElement) {
            zapamtiSelekcijuIzInputa(event.currentTarget);
          }
        }}
        oninput={naInput}
        onpaste={naPaste}
        ondrop={naDrop}
        oncompositionstart={naCompositionStart}
        oncompositionend={naCompositionEnd}
      />
    </div>
    <button
      type="button"
      class="mobilni-enter"
      class:mobilni-enter--vatra={nizBezGreske >= 3}
      data-testid="tipka-enter"
      aria-label="Pošalji"
      disabled={!mozePoslati}
      inert={skrivena || undefined}
      onpointerdown={naPointerDownEnter}
      onpointerup={naPointerUpEnter}
      onpointercancel={naPrekidEnterPointera}
      onclick={naAktivacijuEnter}
    >
      <span class="mobilni-enter-ikona" class:potres={potres > 0}>
        <IkonaPosalji varijanta="mobilni" {nizBezGreske} />
      </span>
    </button>
  </div>
  <KaladontTipkovnica
    {mozeUrediti}
    {turnToken}
    {skrivena}
    {niski}
    onZnak={(znak, token) => primijeniTipku(znak, token)}
    onBackspace={(token) => primijeniTipku(null, token)}
  />
</form>

<style>
  .mobilni-unos {
    width: 100%;
    padding-top: 0;
    overflow: visible;
  }

  .mobilni-unos.dock-skriven .mobilni-unos-cekanje,
  .mobilni-unos.dock-skriven .mobilni-enter,
  .mobilni-unos.dock-skriven :global(.kaladont-tipkovnica) {
    visibility: hidden;
  }
  .mobilni-unos.dock-skriven .mobilni-prefiks,
  .mobilni-unos.dock-skriven input {
    opacity: 0;
    clip-path: inset(50%);
    caret-color: transparent;
  }

  .mobilni-unos-red {
    display: flex;
    align-items: stretch;
    gap: 8px;
    width: 100%;
    height: var(--kk-akcija, 44px);
    min-height: var(--kk-akcija, 44px);
    max-height: var(--kk-akcija, 44px);
    padding-inline: var(--razmak-12);
    overflow: visible;
  }

  .mobilni-enter {
    position: relative;
    flex: 0 0 var(--kk-akcija, 44px);
    box-sizing: border-box;
    width: var(--kk-akcija, 44px);
    height: var(--kk-akcija, 44px);
    min-height: 0;
    max-height: var(--kk-akcija, 44px);
    margin: 0;
    padding: 0;
    border: 0;
    border-radius: 0.55rem;
    overflow: visible;
    background: var(--boja-mint);
    color: var(--boja-tekst);
    cursor: pointer;
  }

  .mobilni-enter:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .mobilni-enter--vatra {
    z-index: 3;
    overflow: visible;
    border-radius: 0;
  }

  .mobilni-enter-ikona {
    position: absolute;
    inset: 0;
    display: block;
    pointer-events: none;
  }

  button.mobilni-enter .mobilni-enter-ikona :global(.ikona-posalji.ikona-posalji--mobilni) {
    width: 100%;
    height: 100%;
    max-width: none;
    max-height: none;
  }

  /* Platno 256 px, nacrtani kvadrat ~180 px. Povećanje puni gumb visine polja. */
  button.mobilni-enter .mobilni-enter-ikona :global(img) {
    transform: scale(1.45);
  }

  .mobilni-enter-ikona.potres {
    animation: potres-entera 320ms ease-in-out;
  }

  @keyframes potres-entera {
    0%,
    100% { transform: translateX(0); }
    20% { transform: translateX(-3px); }
    40% { transform: translateX(3px); }
    60% { transform: translateX(-2px); }
    80% { transform: translateX(2px); }
  }

  @media (prefers-reduced-motion: reduce) {
    .mobilni-enter-ikona.potres {
      animation: none;
    }
  }

  .mobilni-unos-polje {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    align-items: stretch;
    height: 100%;
    min-width: 0;
    min-height: 0;
    border: 1px solid color-mix(in srgb, currentColor 28%, transparent);
    border-radius: 0.55rem;
    background: color-mix(in srgb, Canvas 92%, transparent);
    overflow: hidden;
  }

  .mobilni-prefiks {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    padding: 0.4rem 0 0.3rem 0.7rem;
    color: var(--boja-isticanje-slova);
    font: inherit;
    font-weight: 600;
    line-height: 1.4;
    letter-spacing: var(--razmak-slova-rijeci);
    text-transform: uppercase;
    user-select: none;
    -webkit-user-select: none;
    pointer-events: none;
  }

  input {
    flex: 1 1 auto;
    width: auto;
    min-width: 0;
    height: 100%;
    min-height: 0;
    max-height: 100%;
    margin: 0;
    padding: 0.4rem 0.7rem 0.3rem 0.15rem;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    font-weight: 600;
    line-height: 1.4;
    letter-spacing: var(--razmak-slova-rijeci);
    text-transform: uppercase;
  }

  .mobilni-unos-polje:not(:has(.mobilni-prefiks)) input {
    padding-left: 0.7rem;
  }

  .mobilni-unos-polje:has(input[aria-invalid='true']) {
    border-color: var(--boja-crvena);
    background: color-mix(in srgb, var(--boja-crvena) 18%, #100e0c);
    animation: potres-unosa 320ms ease-in-out;
  }

  @keyframes potres-unosa {
    0%,
    100% { transform: translateX(0); }
    20% { transform: translateX(-3px); }
    40% { transform: translateX(3px); }
    60% { transform: translateX(-2px); }
    80% { transform: translateX(2px); }
  }

  /* Potres odbijene riječi ostaje i kad je reduced motion uključen. */
  @media (prefers-reduced-motion: reduce) {
    .mobilni-unos-polje:has(input[aria-invalid='true']) {
      animation: potres-unosa 320ms ease-in-out;
    }
  }

  .mobilni-unos-cekanje {
    position: absolute;
    inset: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    padding: 0.55rem 0.7rem;
    color: var(--boja-tekst-sekundarni);
    font: inherit;
    font-weight: 600;
    letter-spacing: 0.12em;
    pointer-events: none;
  }

  .mobilni-unos.sivo .mobilni-unos-polje,
  .mobilni-unos.sivo :global(.kaladont-tipkovnica) {
    filter: saturate(0.55);
  }
  .mobilni-unos.sivo input {
    caret-color: transparent;
  }
</style>
